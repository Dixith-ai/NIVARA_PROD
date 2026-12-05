import { NextResponse } from 'next/server';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';

interface PredictionInput {
    condition: string;
    confidence: number;
}

interface GroqCompletionResponse {
    choices?: Array<{
        finish_reason?: string | null;
        message?: {
            content?: string;
        };
    }>;
}

interface ExplanationSections {
    understanding: string;
    conditionMeaning: string;
    regionalNames: {
        kannada: string;
        telugu: string;
        tamil: string;
        hindi: string;
    };
    otherPossibilities: string;
    importantToKnow: string;
    whatYouCanDoForNow: string[];
    whenToConsultDermatologist: string;
}

interface ChatMessage {
    role: 'user' | 'assistant';
    content: string;
}

interface ConversationResponse {
    reply?: string;
    nextQuestion?: string | null;
    urgent?: boolean;
}

async function isAuthenticatedRequest(req: Request) {
    const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
    if (!token) return false;

    try {
        const app = getApps()[0] ?? initializeApp({
            credential: cert({
                projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
                clientEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
                privateKey: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
            }),
        });
        await getAdminAuth(app).verifyIdToken(token);
        return true;
    } catch (error) {
        console.error('[groq] authentication failed', { message: error instanceof Error ? error.message : 'Unknown error' });
        return false;
    }
}

function isPredictionInput(value: unknown): value is PredictionInput {
    if (typeof value !== 'object' || value === null) return false;

    const prediction = value as PredictionInput;
    return (
        typeof prediction.condition === 'string' &&
        prediction.condition.trim().length > 0 &&
        prediction.condition.length <= 120 &&
        typeof prediction.confidence === 'number' &&
        Number.isFinite(prediction.confidence)
    );
}

function isExplanationSections(value: unknown): value is ExplanationSections {
    if (typeof value !== 'object' || value === null) return false;
    const explanation = value as ExplanationSections;
    return (
        typeof explanation.understanding === 'string' &&
        typeof explanation.conditionMeaning === 'string' &&
        typeof explanation.regionalNames === 'object' && explanation.regionalNames !== null &&
        typeof explanation.regionalNames.kannada === 'string' &&
        typeof explanation.regionalNames.telugu === 'string' &&
        typeof explanation.regionalNames.tamil === 'string' &&
        typeof explanation.regionalNames.hindi === 'string' &&
        typeof explanation.otherPossibilities === 'string' &&
        typeof explanation.importantToKnow === 'string' &&
        Array.isArray(explanation.whatYouCanDoForNow) &&
        explanation.whatYouCanDoForNow.every((step) => typeof step === 'string') &&
        typeof explanation.whenToConsultDermatologist === 'string'
    );
}

function isChatMessage(value: unknown): value is ChatMessage {
    if (typeof value !== 'object' || value === null) return false;
    const message = value as ChatMessage;
    return (message.role === 'user' || message.role === 'assistant') && typeof message.content === 'string' && message.content.trim().length > 0 && message.content.length <= 700;
}

interface ParseResult {
    sections: ExplanationSections | null;
    reason?: string;
}

function normalizeKey(value: string) {
    return value.toLowerCase().replace(/[^a-z]/g, '');
}

function toText(value: unknown) {
    if (typeof value === 'string') return value.trim();
    if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string').join(' ').trim();
    return '';
}

function toSteps(value: unknown) {
    if (Array.isArray(value)) {
        return value.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean);
    }

    if (typeof value === 'string') {
        return value
            .split(/\n|(?:^|\s)[•-]\s+/)
            .map((item) => item.replace(/^\d+[.)]\s*/, '').trim())
            .filter(Boolean);
    }

    return [];
}

function toRegionalNames(value: unknown): ExplanationSections['regionalNames'] | null {
    const source = typeof value === 'object' && value !== null && !Array.isArray(value)
        ? value as Record<string, unknown>
        : Object.fromEntries(
            toText(value).split('\n').map((line) => {
                const [language, ...name] = line.split(/[:–-]/);
                return [language, name.join(':').trim()];
            }),
        );
    const entries = Object.entries(source).map(([key, name]) => ({ key: normalizeKey(key), name: toText(name) }));
    const findName = (language: string) => entries.find(({ key }) => key.includes(language))?.name ?? '';
    const regionalNames = {
        kannada: findName('kannada'),
        telugu: findName('telugu'),
        tamil: findName('tamil'),
        hindi: findName('hindi'),
    };

    return Object.values(regionalNames).every(Boolean) ? regionalNames : null;
}

function sectionsFromObject(value: Record<string, unknown>): ExplanationSections | null {
    const entries = Object.entries(value).map(([key, section]) => ({ key: normalizeKey(key), section }));
    const findSection = (patterns: string[]) => entries.find(({ key }) => patterns.some((pattern) => key.includes(pattern)))?.section;

    const understanding = toText(findSection(['understand', 'primary', 'summary', 'result']));
    const conditionMeaning = toText(findSection(['conditionmeaning', 'whatthiscondition', 'condition', 'meaning', 'about']));
    const regionalNames = toRegionalNames(findSection(['regional', 'language', 'kannada', 'telugu', 'tamil', 'hindi']));
    const otherPossibilities = toText(findSection(['other', 'alternative', 'possibilit', 'differential']));
    const importantToKnow = toText(findSection(['important', 'know', 'disclaimer', 'certainty', 'note']));
    const whatYouCanDoForNow = toSteps(findSection(['fornow', 'whatyoucando', 'interim', 'care', 'selfcare']));
    const whenToConsultDermatologist = toText(findSection(['consult', 'dermatologist', 'warning', 'when', 'seek']));

    if (
        !understanding ||
        !conditionMeaning ||
        !regionalNames ||
        !otherPossibilities ||
        !importantToKnow ||
        whatYouCanDoForNow.length < 2 ||
        !whenToConsultDermatologist
    ) {
        return null;
    }

    return {
        understanding,
        conditionMeaning,
        regionalNames,
        otherPossibilities,
        importantToKnow,
        whatYouCanDoForNow: whatYouCanDoForNow.slice(0, 4),
        whenToConsultDermatologist,
    };
}

function sectionsFromHeadings(content: string): ExplanationSections | null {
    const sections: Record<string, string[]> = {};
    let currentHeading = '';

    for (const line of content.split('\n')) {
        const heading = line.match(/^\s*(?:#{1,6}\s+|\*\*)(.+?)(?:\*\*)?\s*$/);
        if (heading) {
            currentHeading = heading[1];
            sections[currentHeading] ??= [];
        } else if (currentHeading && line.trim()) {
            sections[currentHeading].push(line.trim());
        }
    }

    return Object.keys(sections).length > 0 ? sectionsFromObject(sections) : null;
}

function normalizeEducationalText(value: string) {
    return value
        .replace(/\bmost likely\b/gi, 'highest-ranked')
        .replace(/\bnext most likely\b/gi, 'next-ranked')
        .replace(/\bskin findings\b/gi, 'screening results')
        .replace(/\byour skin presentation\b/gi, 'the screening results')
        .replace(/\bthe model(?:'s)?\b/gi, 'the screening');
}

function normalizeSections(sections: ExplanationSections): ExplanationSections {
    const productOrTreatment = /\b(moisturi[sz]er|cream|ointment|cleanser|soap|medication|medicine|drug|remedy|treatment)\b/i;
    const safeSteps = sections.whatYouCanDoForNow
        .map(normalizeEducationalText)
        .filter((step) => !productOrTreatment.test(step));

    const fallbackSteps = [
        'Avoid scratching or rubbing the area, and keep fingernails short to reduce irritation.',
        'Avoid known irritants or triggers that seem to make the area feel worse.',
        'Choose loose, breathable clothing when friction or heat is uncomfortable.',
    ];

    for (const step of fallbackSteps) {
        if (safeSteps.length >= 2) break;
        safeSteps.push(step);
    }

    const consultationText = normalizeEducationalText(sections.whenToConsultDermatologist);
    const hasArbitraryTimeCutoff = /\b(?:\d+|one|two|three|couple|several)\s+(?:day|week|month)s?\b/i.test(consultationText);

    return {
        ...sections,
        understanding: normalizeEducationalText(sections.understanding),
        conditionMeaning: normalizeEducationalText(sections.conditionMeaning),
        otherPossibilities: normalizeEducationalText(sections.otherPossibilities),
        importantToKnow: normalizeEducationalText(sections.importantToKnow),
        whatYouCanDoForNow: safeSteps.slice(0, 4),
        whenToConsultDermatologist: hasArbitraryTimeCutoff
            ? 'Consider a dermatologist consultation if the area is changing, spreading, painful, bleeding, oozing, or interfering with daily life, or if you remain concerned.'
            : consultationText,
    };
}

function parseExplanation(content: string): ParseResult {
    const cleaned = content.trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
    const jsonCandidate = cleaned.match(/\{[\s\S]*\}/)?.[0];

    try {
        if (jsonCandidate) {
            const parsed = JSON.parse(jsonCandidate) as unknown;
            if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
                const sections = sectionsFromObject(parsed as Record<string, unknown>);
                if (sections) return { sections };
            }
        }
    } catch {
        // Fall through to heading-based parsing for malformed JSON with usable sections.
    }

    const sections = sectionsFromHeadings(cleaned);
    return sections ? { sections } : { sections: null, reason: 'No complete set of explanation sections was found' };
}

async function handleConversation(
    apiKey: string,
    model: string,
    predictions: PredictionInput[],
    explanation: ExplanationSections,
    history: ChatMessage[],
    message: string,
) {
    const context = JSON.stringify({
        predictions: predictions.map(({ condition, confidence }) => ({ condition, screeningScore: confidence })),
        explanation,
        history: history.slice(-10),
        latestUserMessage: message,
    });

    try {
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model,
                messages: [
                    {
                        role: 'system',
                        content: 'You are NIVARA, a professional, reassuring, empathetic educational guide. Use only the supplied screening labels, screening scores, structured explanation, and chat history. Never diagnose, claim certainty, claim to have examined an image, call scores probabilities, prescribe medication, recommend unverified remedies, or change predictions or severity. Give a concise, relevant reply without repeating the complete explanation. Ask at most one adaptive follow-up question, selecting only when useful from duration, symptoms (itching, pain, irritation, bleeding), change in appearance, similar episodes, and what has been tried. Do not ask mechanically; stop asking once sufficient context is available, accept skipped questions, and never ask more than four proactive questions in total. If the user reports urgent warning signs such as rapid change, severe pain, bleeding, pus, fever, or spreading redness, set urgent true, prioritize prompt medical evaluation, and set nextQuestion to null. Return only JSON: {"reply":"...", "nextQuestion":"... or null", "urgent":true|false}.',
                    },
                    { role: 'user', content: context },
                ],
                max_completion_tokens: 500,
            }),
        });

        if (!response.ok) {
            console.error('[groq] conversation request failed', { status: response.status });
            return NextResponse.json({ error: 'Groq request failed' }, { status: 502 });
        }

        const data = await response.json() as GroqCompletionResponse;
        const finishReason = data.choices?.[0]?.finish_reason ?? 'unknown';
        const content = data.choices?.[0]?.message?.content;
        if (!content || finishReason === 'length') {
            console.error('[groq] conversation incomplete', { finishReason });
            return NextResponse.json({ error: 'Groq returned an incomplete conversation response' }, { status: 502 });
        }

        const json = content.trim().replace(/^```(?:json)?\s*|\s*```$/g, '').match(/\{[\s\S]*\}/)?.[0];
        const parsed = json ? JSON.parse(json) as ConversationResponse : null;
        const reply = parsed?.reply?.trim();
        const nextQuestion = typeof parsed?.nextQuestion === 'string' ? parsed.nextQuestion.trim() : null;

        if (!reply || reply.length > 1200 || (nextQuestion !== null && nextQuestion.length > 300) || typeof parsed?.urgent !== 'boolean') {
            console.error('[groq] conversation parsing failed', { finishReason });
            return NextResponse.json({ error: 'Groq returned an invalid conversation response' }, { status: 502 });
        }

        const askedQuestions = history
            .filter((item) => item.role === 'assistant' && item.content.includes('?'))
            .map((item) => item.content.toLowerCase().replace(/[^a-z0-9]/g, ''));
        const normalizedNextQuestion = nextQuestion?.toLowerCase().replace(/[^a-z0-9]/g, '') ?? '';
        const resolvedNextQuestion = askedQuestions.length >= 4 || askedQuestions.includes(normalizedNextQuestion) ? null : nextQuestion;
        const replyWithoutQuestion = resolvedNextQuestion
            ? reply.replace(/[^.?!]*\?/g, '').trim() || 'Thank you for sharing that.'
            : reply;

        return NextResponse.json({ success: true, reply: replyWithoutQuestion, nextQuestion: resolvedNextQuestion, urgent: parsed.urgent });
    } catch (error) {
        console.error('[groq] conversation error', { message: error instanceof Error ? error.message : 'Unknown error' });
        return NextResponse.json({ error: 'Groq request failed' }, { status: 502 });
    }
}

export async function GET() {
    const apiKey = process.env.GROQ_API_KEY;
    const model = process.env.GROQ_MODEL;

    if (!apiKey || !model) {
        return NextResponse.json({ error: 'Groq is not configured' }, { status: 500 });
    }

    try {
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                model,
                messages: [{ role: 'user', content: 'Reply with OK.' }],
                max_completion_tokens: 1,
            }),
        });

        if (!response.ok) {
            return NextResponse.json({ error: 'Groq request failed' }, { status: 502 });
        }

        return NextResponse.json({ success: true });
    } catch {
        return NextResponse.json({ error: 'Groq request failed' }, { status: 502 });
    }
}

export async function POST(req: Request) {
    const apiKey = process.env.GROQ_API_KEY;
    const model = process.env.GROQ_MODEL;

    if (!apiKey || !model) {
        return NextResponse.json({ error: 'Groq is not configured' }, { status: 500 });
    }

    if (!await isAuthenticatedRequest(req)) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let body: { predictions?: unknown; mode?: unknown; explanation?: unknown; history?: unknown; message?: unknown };
    try {
        body = await req.json() as { predictions?: unknown; mode?: unknown; explanation?: unknown; history?: unknown; message?: unknown };
    } catch {
        return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    const predictions = body.predictions;
    if (
        !Array.isArray(predictions) ||
        predictions.length === 0 ||
        predictions.length > 3 ||
        !predictions.every(isPredictionInput)
    ) {
        return NextResponse.json({ error: 'Predictions must contain one to three valid items' }, { status: 400 });
    }

    if (body.mode === 'conversation') {
        const history = body.history;
        if (
            !isExplanationSections(body.explanation) ||
            !Array.isArray(history) ||
            history.length > 10 ||
            !history.every(isChatMessage) ||
            typeof body.message !== 'string' ||
            body.message.trim().length === 0 ||
            body.message.length > 700
        ) {
            return NextResponse.json({ error: 'Invalid conversation request' }, { status: 400 });
        }

        return handleConversation(apiKey, model, predictions, body.explanation, history, body.message.trim());
    }

    const predictionSummary = predictions
        .map((prediction) => `- ${prediction.condition.trim()}: ${prediction.confidence.toFixed(1)}%`)
        .join('\n');

    try {
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                model,
                messages: [
                    {
                        role: 'system',
                        content: 'You are NIVARA, speaking in a professional, reassuring, empathetic, and understandable voice about screening results. You receive only ranked condition labels and screening scores, never an uploaded image, symptoms, history, examination findings, or laboratory results. Never claim to have examined an image, observed visual features, or know that the person has a condition. Never say "the model suggests", "the model detected", "the model confidence", "most likely", or refer to a classifier as a separate third party. Prefer "Your screening results ranked eczema first". Describe scores only as screening scores; never call them probabilities, likelihoods, or evidence that a person has a condition. State clearly that screening results are not a diagnosis. For the top-ranked condition, explain its common name and medical meaning in simple everyday English, what it is, and general common characteristics without saying the person has it. Do not treat a broad condition label as a narrower subtype unless the supplied label says so. Include commonly understood Kannada, Telugu, Tamil, and Hindi names. Use only established, medically recognized names; if you are not certain that a standard regional name exists, say "No single standard clinical term; the English name is commonly used" rather than inventing a translation or transliteration. Provide 2 to 4 condition-appropriate, low-risk interim measures while arranging professional evaluation, such as gentle skin care, avoiding known irritants, avoiding scratching, or protecting skin from excessive sun where relevant. Do not prescribe medication, recommend medication or products, give unverified home remedies, or promise a cure. Explain relevant warning signs and when a dermatology consultation is appropriate; do not use alarmist language, give arbitrary time cutoffs, or automatically suggest a biopsy. Return only valid JSON with exactly these non-empty fields: {"understanding":"complete paragraph", "conditionMeaning":"complete paragraph", "regionalNames":{"kannada":"...", "telugu":"...", "tamil":"...", "hindi":"..."}, "otherPossibilities":"complete paragraph", "importantToKnow":"complete paragraph", "whatYouCanDoForNow":["complete sentence", "complete sentence"], "whenToConsultDermatologist":"complete paragraph"}. Use 2 to 4 items in whatYouCanDoForNow. Every field must be complete, concise, and end with sentence punctuation where applicable.',
                    },
                    {
                        role: 'user',
                        content: `These are screening labels and screening scores only; they are not an image and are not a diagnosis:\n${predictionSummary}`,
                    },
                ],
                max_completion_tokens: 1200,
            }),
        });

        if (!response.ok) {
            console.error('[groq] request failed', { status: response.status });
            return NextResponse.json({ error: 'Groq request failed' }, { status: 502 });
        }

        let data: GroqCompletionResponse;
        try {
            data = await response.json() as GroqCompletionResponse;
        } catch {
            console.error('[groq] response parsing failed', { reason: 'Provider returned invalid JSON' });
            return NextResponse.json({ error: 'Groq returned an invalid response' }, { status: 502 });
        }

        const finishReason = data.choices?.[0]?.finish_reason ?? 'unknown';
        const explanation = data.choices?.[0]?.message?.content;

        if (!explanation) {
            console.error('[groq] empty response', { finishReason });
            return NextResponse.json({ error: 'Groq returned an empty explanation' }, { status: 502 });
        }

        if (finishReason === 'length') {
            console.error('[groq] incomplete response', { finishReason });
            return NextResponse.json({ error: 'Groq response was incomplete' }, { status: 502 });
        }

        const parsedExplanation = parseExplanation(explanation);
        if (!parsedExplanation.sections) {
            console.error('[groq] response parsing failed', { finishReason, reason: parsedExplanation.reason ?? 'Unknown parsing failure' });
            return NextResponse.json({ error: 'Groq returned an incomplete explanation' }, { status: 502 });
        }

        return NextResponse.json({ success: true, explanation: normalizeSections(parsedExplanation.sections) });
    } catch (error) {
        console.error('[groq] request error', { message: error instanceof Error ? error.message : 'Unknown error' });
        return NextResponse.json({ error: 'Groq request failed' }, { status: 502 });
    }
}
