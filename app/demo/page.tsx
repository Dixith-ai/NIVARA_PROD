'use client';

import { useRef, useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import Footer from '@/components/Footer';
import { useIntersectionObserver } from '@/hooks/useIntersectionObserver';
import styles from './demo.module.css';
import { useAuth } from '@/context/AuthContext';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { saveScan, getUserProfile, getLatestScan, getSeverity } from '@/lib/firestore';
import type { ScanRecord } from '@/types/scan';
import { hasUnlimitedDemoAccess } from '@/lib/demoWhitelist';

/* ══════════════════════════════════════════════
   TYPES & CONSTANTS
   ══════════════════════════════════════════════ */

interface Prediction {
    condition: string;
    confidence: number;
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

function isExplanationSections(value: unknown): value is ExplanationSections {
    if (typeof value !== 'object' || value === null) return false;

    const explanation = value as ExplanationSections;
    return (
        typeof explanation.understanding === 'string' &&
        typeof explanation.conditionMeaning === 'string' &&
        typeof explanation.regionalNames === 'object' &&
        explanation.regionalNames !== null &&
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

const API_ENDPOINT = 'https://nivara-api.onrender.com/predict';


const processingSteps = [
    'Preprocessing image...',
    'Detecting skin region...',
    'Analysing texture and pigmentation...',
    'Running differential diagnosis...',
    'Generating report...',
];

const guidelines = [
    {
        text: 'Use natural or indoor light. No flash.',
        icon: (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" />
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                <line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" />
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
            </svg>
        ),
    },
    {
        text: 'Hold your camera 10 to 15 cm from the skin.',
        icon: (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="12" cy="12" r="4" />
            </svg>
        ),
    },
    {
        text: 'Keep the area in sharp focus.',
        icon: (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
            </svg>
        ),
    },
    {
        text: 'No filters or edited images.',
        icon: (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
        ),
    },
    {
        text: 'Clean, bare skin. No cream or makeup.',
        icon: (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
            </svg>
        ),
    },
];

/* ══════════════════════════════════════════════
   HELPERS
   ══════════════════════════════════════════════ */

type DemoState = 'idle' | 'processing' | 'finalizing' | 'result' | 'error' | 'rejected' | 'used' | 'gate';
type AnalysisOutcome = 'result' | 'error' | 'rejected';

function getSevClass(sev: string) {
    if (sev === 'Low') return styles.sevLow;
    if (sev === 'High') return styles.sevHigh;
    return styles.sevModerate;
}
function getDotClass(sev: string) {
    if (sev === 'Low') return styles.dotLow;
    if (sev === 'High') return styles.dotHigh;
    return styles.dotMod;
}

/* ── RevealSection ── */
function RevealSection({ children, className }: { children: React.ReactNode; className?: string }) {
    const ref = useRef<HTMLDivElement>(null);
    const visible = useIntersectionObserver(ref as React.RefObject<Element | null>, { threshold: 0.07 });
    return (
        <div ref={ref} className={`reveal${visible ? ' active' : ''}${className ? ` ${className}` : ''}`}>
            {children}
        </div>
    );
}

/* ══════════════════════════════════════════════
   MAIN PAGE
   ══════════════════════════════════════════════ */
export default function DemoPage() {
    const { user, loading: authLoading } = useAuth();

    const [demoState, setDemoState] = useState<DemoState>('idle');
    const [prevScan, setPrevScan] = useState<ScanRecord | null>(null);
    const [selectedImage, setSelectedImage] = useState<string | null>(null);
    const [selectedFileName, setSelectedFileName] = useState<string>('');
    const [isDragging, setIsDragging] = useState(false);
    const [processingStep, setProcessingStep] = useState(0);
    const [progress, setProgress] = useState(0);

    const uploadInputRef = useRef<HTMLInputElement>(null);
    const cameraInputRef = useRef<HTMLInputElement>(null);
    const selectedFileRef = useRef<File | null>(null);

    /* ── API state ── */
    const [apiPredictions, setApiPredictions] = useState<Prediction[] | null>(null);
    const [apiError, setApiError] = useState<string | null>(null);
    const [isExplanationLoading, setIsExplanationLoading] = useState(false);
    const [aiExplanation, setAiExplanation] = useState<ExplanationSections | null>(null);
    const [explanationError, setExplanationError] = useState<string | null>(null);
    const [conversationMessages, setConversationMessages] = useState<ChatMessage[]>([]);
    const [conversationInput, setConversationInput] = useState('');
    const [isConversationLoading, setIsConversationLoading] = useState(false);
    const [conversationError, setConversationError] = useState<string | null>(null);
    // Ref so the animation interval can read latest value without stale closure
    const apiDoneRef = useRef(false);
    const apiOutcomeRef = useRef<AnalysisOutcome | null>(null);
    const exhaustedEmailSentRef = useRef(false);

    /* ── Determine real gate/idle/used state on auth load ── */
    useEffect(() => {
        if (authLoading) return;
        if (!user) {
            setDemoState('gate');
            return;
        }
        // User is logged in — check if they have unlimited access or already used the demo
        (async () => {
            try {
                // Check whitelist first
                if (hasUnlimitedDemoAccess(user.email)) {
                    setDemoState('idle');
                    return;
                }
                
                const profile = await getUserProfile(user.uid);
                const demoUsed = !!(profile as { demoScanUsed?: boolean } | null)?.demoScanUsed;
                if (demoUsed) {
                    // Load previous scan for display in used-state card
                    try {
                        const raw = localStorage.getItem('nivara_last_scan');
                        if (raw) {
                            setPrevScan(JSON.parse(raw) as ScanRecord);
                        } else {
                            const latest = await getLatestScan(user.uid);
                            setPrevScan(latest);
                        }
                    } catch { /* ignore */ }
                    setDemoState('used');
                    // Fire scan-exhausted email once per session
                    if (user.email && !exhaustedEmailSentRef.current) {
                        exhaustedEmailSentRef.current = true;
                        const fn = (profile as { fullName?: string } | null)?.fullName?.split(' ')[0] || 'there';
                        fetch('/api/email/scan-exhausted', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ to: user.email, firstName: fn }),
                        }).catch(console.error);
                    }
                } else {
                    setDemoState('idle');
                }
            } catch {
                setDemoState('idle');
            }
        })();
    }, [user, authLoading]);

    /* ── Processing animation sequence ── */
    useEffect(() => {
        if (demoState !== 'processing') return;

        const delays = [500, 1500, 2500, 3500, 4500];
        const timers = delays.map((delay, i) =>
            setTimeout(() => setProcessingStep(i), delay)
        );

        const interval = setInterval(() => {
            setProgress((p) => {
                if (p >= 100) {
                    clearInterval(interval);
                    // If the API has already returned, go straight to result/error.
                    // Otherwise hold at 'finalizing' — the API fetch will advance state.
                    setTimeout(() => {
                        if (apiDoneRef.current && apiOutcomeRef.current) {
                            setDemoState(apiOutcomeRef.current);
                        } else {
                            setDemoState('finalizing');
                        }
                    }, 500);
                    return 100;
                }
                return p + 2;
            });
        }, 100);

        return () => {
            timers.forEach(clearTimeout);
            clearInterval(interval);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [demoState]);

    /* ── Image selection handler — also keeps raw File for API ── */
    const handleImageFile = useCallback((file: File) => {
        const url = URL.createObjectURL(file);
        setSelectedImage(url);
        setSelectedFileName(file.name);
        selectedFileRef.current = file;
    }, []);

    const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            handleImageFile(file);
            setDemoState('idle');
        }
    };

    const clearImage = () => {
        setSelectedImage(null);
        setSelectedFileName('');
        selectedFileRef.current = null;
        if (uploadInputRef.current) uploadInputRef.current.value = '';
        if (cameraInputRef.current) cameraInputRef.current.value = '';
    };

    const startAnalysis = () => {
        // Reset API state
        setApiPredictions(null);
        setApiError(null);
        setAiExplanation(null);
        setExplanationError(null);
        setIsExplanationLoading(false);
        setConversationMessages([]);
        setConversationInput('');
        setConversationError(null);
        setIsConversationLoading(false);
        apiDoneRef.current = false;
        apiOutcomeRef.current = null;

        setProcessingStep(0);
        setProgress(0);
        setDemoState('processing');

        // Fire API request in parallel with animation
        const file = selectedFileRef.current;
        if (!file) return;
        const formData = new FormData();
        formData.append('file', file);

        fetch(API_ENDPOINT, { method: 'POST', body: formData })
            .then(async res => {
                if (!res.ok) {
                    const data = await res.json().catch(() => null) as { error?: string; message?: string } | null;

                    if (res.status === 422 && data?.error === 'non_skin_image') {
                        setApiError(data.message ?? 'This image does not appear to show skin. Please upload a clear image of the affected skin area.');
                        apiOutcomeRef.current = 'rejected';
                        apiDoneRef.current = true;
                        setDemoState(prev => prev === 'finalizing' ? 'rejected' : prev);
                        return;
                    }

                    throw new Error(data?.message || `Server error: ${res.status}`);
                }
                const data = await res.json();
                const preds: Prediction[] = data.predictions ?? [];
                setApiPredictions(preds);
                apiOutcomeRef.current = 'result';
                apiDoneRef.current = true;
                // Persist to localStorage for the results page
                if (preds.length > 0) {
                    try {
                        const scanRecord: ScanRecord = {
                            scanId: 'NVR-' + Date.now(),
                            date: new Date().toISOString(),
                            source: 'Demo',
                            predictions: preds,
                            severity: getSeverity(preds[0].condition),
                            topCondition: preds[0].condition,
                            topConfidence: preds[0].confidence,
                            createdAt: new Date().toISOString(),
                        };
                        localStorage.setItem('nivara_last_scan', JSON.stringify(scanRecord));
                        if (user) {
                            await saveScan(user.uid, scanRecord);
                            // Only mark as used if not on whitelist
                            if (!hasUnlimitedDemoAccess(user.email)) {
                                await updateDoc(doc(db, 'users', user.uid), {
                                    demoScanUsed: true,
                                });
                            }
                            // Fire scan-report email — non-blocking
                            if (user.email) {
                                const fn = (await getUserProfile(user.uid) as { fullName?: string } | null)?.fullName?.split(' ')[0] || 'there';
                                fetch('/api/email/scan-report', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                        to: user.email,
                                        firstName: fn,
                                        topCondition: scanRecord.topCondition,
                                        confidence: scanRecord.topConfidence,
                                        severity: scanRecord.severity,
                                        scanId: scanRecord.scanId,
                                        otherConditions: scanRecord.predictions.slice(1),
                                    }),
                                }).catch(console.error);
                                // Schedule feedback follow-up email (fires ~5 min later via cron)
                                fetch('/api/email/schedule-feedback', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ to: user.email, firstName: fn, uid: user.uid }),
                                }).catch(console.error);
                            }
                        }
                    } catch { /* localStorage unavailable */ }
                }
                // If the animation already finished and we're in 'finalizing', advance now
                setDemoState(prev => prev === 'finalizing' ? 'result' : prev);
            })
            .catch((err: Error) => {
                setApiError(err.message || 'Unexpected error');
                apiOutcomeRef.current = 'error';
                apiDoneRef.current = true;
                setDemoState(prev => prev === 'finalizing' ? 'error' : prev);
            });
    };

    const explainResults = async () => {
        if (!apiPredictions?.length || isExplanationLoading) return;

        setIsExplanationLoading(true);
        setExplanationError(null);

        try {
            const idToken = await user?.getIdToken();
            if (!idToken) throw new Error('Please sign in to use NIVARA AI.');
            const response = await fetch('/api/groq', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
                body: JSON.stringify({
                    predictions: apiPredictions.slice(0, 3).map(({ condition, confidence }) => ({ condition, confidence })),
                }),
            });
            const data = await response.json() as { success?: boolean; explanation?: unknown; error?: string };

            if (!response.ok || !data.success || !isExplanationSections(data.explanation)) {
                throw new Error(data.error || 'Unable to generate an explanation.');
            }

            setAiExplanation(data.explanation);
            setConversationMessages([{ role: 'assistant', content: 'To understand your concern better, how long has it been present?' }]);
        } catch (error) {
            setExplanationError(error instanceof Error ? error.message : 'Unable to generate an explanation.');
        } finally {
            setIsExplanationLoading(false);
        }
    };

    const sendConversationMessage = async (message = conversationInput) => {
        const trimmedMessage = message.trim();
        if (!trimmedMessage || !apiPredictions?.length || !aiExplanation || isConversationLoading) return;

        const userMessage: ChatMessage = { role: 'user', content: trimmedMessage };
        setConversationMessages((messages) => [...messages, userMessage]);
        setConversationInput('');
        setConversationError(null);
        setIsConversationLoading(true);

        try {
            const idToken = await user?.getIdToken();
            if (!idToken) throw new Error('Please sign in to continue with NIVARA AI.');
            const response = await fetch('/api/groq', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
                body: JSON.stringify({
                    mode: 'conversation',
                    predictions: apiPredictions.slice(0, 3).map(({ condition, confidence }) => ({ condition, confidence })),
                    explanation: aiExplanation,
                    history: conversationMessages.slice(-10),
                    message: trimmedMessage,
                }),
            });
            const data = await response.json() as { success?: boolean; reply?: string; nextQuestion?: string | null; urgent?: boolean; error?: string };
            if (!response.ok || !data.success || !data.reply) {
                throw new Error(data.error || 'Unable to continue the conversation.');
            }

            const assistantMessages: ChatMessage[] = [{ role: 'assistant', content: data.reply }];
            if (data.nextQuestion && !data.reply.includes(data.nextQuestion)) {
                assistantMessages.push({ role: 'assistant', content: data.nextQuestion });
            }
            setConversationMessages((messages) => [...messages, ...assistantMessages]);
        } catch (error) {
            setConversationError(error instanceof Error ? error.message : 'Unable to continue the conversation.');
        } finally {
            setIsConversationLoading(false);
        }
    };

    /* ── Drag and drop ── */
    const onDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); };
    const onDragLeave = () => setIsDragging(false);
    const onDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file?.type.startsWith('image/')) handleImageFile(file);
    };

    /* ══════════════════════════════════════════════
       RENDER
       ══════════════════════════════════════════════ */
    return (
        <main className={styles.demoPage}>

            {/* ════════════════════════════════════
          GATE STATE — not logged in
          ════════════════════════════════════ */}
            {demoState === 'gate' && (
                <div className="container">
                    <div className={styles.gateWrap}>
                        <div className={styles.gateIcon}>
                            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                                <circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
                            </svg>
                        </div>
                        <span className="section-label">Free Demo</span>
                        <h1 className={styles.gateHeading}>See what your skin might be telling you.</h1>
                        <p className={styles.gateDesc}>
                            Create a free account for one AI assisted skin scan. Upload a photo of your concern and receive a full differential diagnosis. No device. No appointment. No cost.
                        </p>
                        <div className={styles.gateBtns}>
                            <Link href="/signup" className="btn btn-primary btn-large">Create Account</Link>
                            <Link href="/login" className="btn btn-outline btn-large">Sign In</Link>
                        </div>
                    </div>
                </div>
            )}

            {/* ════════════════════════════════════
          USED STATE — demo already consumed
          ════════════════════════════════════ */}
            {demoState === 'used' && (
                <div className="container">
                    <div className={styles.usedWrap}>
                        <span className="section-label">Free Scan Used</span>
                        <h1 className={styles.usedHeading}>You have used your free demo scan.</h1>

                        {/* Previous scan summary */}
                        <div className="card" style={{ width: '100%', textAlign: 'left' }}>
                            <div className={styles.prevScanCard}>
                                <h3 style={{ fontFamily: 'var(--font-family-display)', fontSize: 'var(--font-size-xl)', marginBottom: 'var(--space-2)' }}>
                                    Your Last Scan
                                </h3>
                                {prevScan ? (
                                    <div className={styles.prevScanRow}>
                                        <div>
                                            <p className={styles.prevScanLabel}>Date</p>
                                            <p className={styles.prevScanValue}>
                                                {new Date(prevScan.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
                                            </p>
                                        </div>
                                        <div>
                                            <p className={styles.prevScanLabel}>Top Result</p>
                                            <p className={styles.prevScanValue}>{prevScan.topCondition}</p>
                                        </div>
                                        <div>
                                            <p className={styles.prevScanLabel}>Confidence</p>
                                            <p className={styles.prevScanValue}>{prevScan.topConfidence.toFixed(1)}%</p>
                                        </div>
                                        <div>
                                            <p className={styles.prevScanLabel}>Severity</p>
                                            <span className={`${styles.severityBadge} ${getSevClass(prevScan.severity)}`}>
                                                <span className={`${styles.severityDot} ${getDotClass(prevScan.severity)}`} />
                                                {prevScan.severity}
                                            </span>
                                        </div>
                                    </div>
                                ) : (
                                    <p style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-sm)', marginBottom: 'var(--space-4)' }}>
                                        Scan details unavailable. Your results are saved in your account.
                                    </p>
                                )}
                                <Link href="/results" className="btn btn-primary" style={{ alignSelf: 'flex-start', marginTop: 'var(--space-2)' }}>
                                    View Your Report
                                </Link>
                            </div>
                        </div>

                        {/* Divider */}
                        <div className={styles.wantMoreDivider}>
                            <div className={styles.wantMoreLine} />
                            <span className={styles.wantMoreText}>Want More Scans?</span>
                            <div className={styles.wantMoreLine} />
                        </div>

                        {/* Option cards */}
                        <div className={styles.usedOptionsGrid}>
                            <Link href="/profile" className={`card ${styles.optionCard}`} style={{ textDecoration: 'none' }}>
                                <div className={styles.optionIcon}>
                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                                        <rect x="3" y="3" width="18" height="18" rx="3" /><path d="M9 9h6M9 12h6M9 15h4" />
                                    </svg>
                                </div>
                                <span className={styles.optionTitle}>Link Your Device</span>
                                <p className={styles.optionDesc}>
                                    Own a NIVARA device? Link it to your account for unlimited scans.
                                </p>
                            </Link>

                            <Link href="/kiosks" className={`card ${styles.optionCard}`} style={{ textDecoration: 'none' }}>
                                <div className={styles.optionIcon}>
                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" />
                                    </svg>
                                </div>
                                <span className={styles.optionTitle}>Find a Kiosk</span>
                                <p className={styles.optionDesc}>
                                    Visit a NIVARA kiosk for a full clinical grade scan at a location near you.
                                </p>
                            </Link>
                        </div>

                        <p className={styles.buyNote}>
                            Don&apos;t have a device yet?{' '}
                            <Link href="/buy" style={{ color: 'var(--color-accent)', textDecoration: 'none', fontWeight: 500 }}>
                                Learn about the device
                            </Link>
                        </p>
                    </div>
                </div>
            )}

            {/* ════════════════════════════════════
          IDLE STATE — hero + guidelines + upload
          ════════════════════════════════════ */}
            {demoState === 'idle' && (
                <>
                    {/* Hero */}
                    <section className={styles.hero}>
                        <div className="container">
                            <div className="slide-up">
                                <span className={styles.freeScanBadge}>One free scan per account</span>
                                <h1 className={styles.heroHeadline}>See what your skin might be telling you.</h1>
                                <p className={styles.heroSub}>
                                    Upload a clear photo of the area you are concerned about. Our AI will evaluate it against a clinical differential framework and return a ranked analysis of possible conditions.
                                </p>
                                <p className={styles.disclaimerLine}>This is a screening tool, not a medical diagnosis. Always consult a qualified dermatologist for proper evaluation.</p>
                            </div>
                        </div>
                    </section>

                    {/* Guidelines */}
                    <RevealSection>
                        <div className="container">
                            <div className={styles.guidelinesRow} style={{ marginBottom: 'var(--space-10)' }}>
                                {guidelines.map((g, i) => (
                                    <div key={i} className={`card ${styles.guideCard}`}>
                                        <div className={styles.guideIcon}>{g.icon}</div>
                                        <p className={styles.guideText}>{g.text}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </RevealSection>

                    {/* Upload Zone */}
                    <RevealSection>
                        <div className="container">
                            <div className={styles.uploadSection}>
                                <div
                                    className={`${styles.dropZone}${isDragging ? ` ${styles.dropZoneDragging}` : ''}`}
                                    onDragOver={onDragOver}
                                    onDragLeave={onDragLeave}
                                    onDrop={onDrop}
                                >
                                    {selectedImage ? (
                                        /* ── Image preview ── */
                                        <div className={styles.imagePreview}>
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img src={selectedImage} alt="Selected skin photo" className={styles.previewImg} />
                                            <div className={styles.previewMeta}>
                                                <span className={styles.previewFileName}>{selectedFileName}</span>
                                                <button className={styles.clearBtn} onClick={clearImage}>Clear</button>
                                            </div>
                                        </div>
                                    ) : (
                                        /* ── Empty drop zone ── */
                                        <>
                                            <div className={styles.dropZoneIcon}>
                                                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                                    <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" />
                                                    <polyline points="21 15 16 10 5 21" />
                                                </svg>
                                            </div>
                                            <p className={styles.dropZonePrompt}>
                                                Drag and drop your image here, or choose below
                                            </p>
                                            <div className={styles.uploadBtns}>
                                                <button className="btn btn-outline" onClick={() => uploadInputRef.current?.click()}>
                                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                        <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />
                                                    </svg>
                                                    Upload a Photo
                                                </button>
                                                <button className="btn btn-outline" onClick={() => cameraInputRef.current?.click()}>
                                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                        <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" /><circle cx="12" cy="13" r="4" />
                                                    </svg>
                                                    Take a Photo
                                                </button>
                                            </div>
                                        </>
                                    )}

                                    {/* Hidden file inputs */}
                                    <input
                                        ref={uploadInputRef}
                                        type="file"
                                        accept="image/*"
                                        className={styles.fileInput}
                                        onChange={onFileChange}
                                    />
                                    <input
                                        ref={cameraInputRef}
                                        type="file"
                                        accept="image/*"
                                        capture="environment"
                                        className={styles.fileInput}
                                        onChange={onFileChange}
                                    />
                                </div>

                                {/* Analyse button */}
                                <button
                                    className="btn btn-primary btn-large"
                                    disabled={!selectedImage}
                                    onClick={startAnalysis}
                                    style={{ opacity: selectedImage ? 1 : 0.4, cursor: selectedImage ? 'pointer' : 'not-allowed' }}
                                >
                                    Analyse My Skin
                                </button>
                            </div>
                        </div>
                    </RevealSection>
                </>
            )}

            {/* ════════════════════════════════════
          PROCESSING STATE
          ════════════════════════════════════ */}
            {demoState === 'processing' && (
                <div className="container">
                    <div className={styles.processingWrap}>
                        {/* Scanned image with animated line */}
                        <div className={styles.processingImageWrap}>
                            {selectedImage && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img src={selectedImage} alt="Analysing" className={styles.processingImg} />
                            )}
                            <div className={styles.scanLine} />
                        </div>

                        {/* Analysis panel */}
                        <div className={`card ${styles.analysisPanel}`}>
                            <h2 className={styles.analysisPanelTitle}>Analysing Your Scan</h2>

                            <div className={styles.stepsList}>
                                {processingSteps.map((step, i) => {
                                    const isDone = i < processingStep;
                                    const isActive = i === processingStep;
                                    return (
                                        <div
                                            key={step}
                                            className={`${styles.stepItem}${isActive ? ` ${styles.stepItemActive}` : ''}`}
                                        >
                                            <span
                                                className={`${styles.stepDot}${isActive ? ` ${styles.stepDotActive}` : ''}${isDone ? ` ${styles.stepDotDone}` : ''}`}
                                            />
                                            {step}
                                        </div>
                                    );
                                })}
                            </div>

                            <div className={styles.progressWrap}>
                                <div className={styles.progressLabel}>
                                    <span>Processing</span>
                                    <span>{progress}%</span>
                                </div>
                                <div className={styles.progressTrack}>
                                    <div className={styles.progressFill} style={{ width: `${progress}%` }} />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
            {/* ════════════════════════════════════
          FINALIZING STATE — animation done, API still pending
          ════════════════════════════════════ */}
            {demoState === 'finalizing' && (
                <div className="container">
                    <div className={styles.processingWrap}>
                        <div className={styles.processingImageWrap}>
                            {selectedImage && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={selectedImage} alt="Analysing" className={styles.processingImg} />
                            )}
                            <div className={styles.scanLine} />
                        </div>
                        <div className={`card ${styles.analysisPanel}`}>
                            <h2 className={styles.analysisPanelTitle}>Finalising Analysis…</h2>
                            <div className={styles.stepsList}>
                                {processingSteps.map((step) => (
                                    <div key={step} className={`${styles.stepItem}`}>
                                        <span className={`${styles.stepDot} ${styles.stepDotDone}`} />
                                        {step}
                                    </div>
                                ))}
                            </div>
                            <div className={styles.progressWrap}>
                                <div className={styles.progressLabel}>
                                    <span>Finalising</span>
                                    <span>100%</span>
                                </div>
                                <div className={styles.progressTrack}>
                                    <div className={styles.progressFill} style={{ width: '100%' }} />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {demoState === 'rejected' && (
                <div className="container">
                    <div className={styles.resultWrap} style={{ textAlign: 'center', gap: 'var(--space-6)' }}>
                        <div className={styles.checkmarkCircle} style={{ background: 'rgba(202, 138, 4, 0.08)', border: '1.5px solid rgba(202, 138, 4, 0.2)', color: '#92640F', boxShadow: 'none' }}>
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 9v4" /><path d="M12 17h.01" /><path d="M10.3 3.7 2.5 17.2A2 2 0 0 0 4.2 20h15.6a2 2 0 0 0 1.7-2.8L13.7 3.7a2 2 0 0 0-3.4 0Z" />
                            </svg>
                        </div>
                        <h2 style={{ fontFamily: 'var(--font-family-display)', fontSize: 'var(--font-size-2xl)', color: 'var(--color-text-primary)', margin: 0 }}>Choose a skin image</h2>
                        {selectedImage && (
                            <div className={styles.imagePreview} style={{ maxWidth: 480, margin: '0 auto' }}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={selectedImage} alt="Rejected upload preview" className={styles.previewImg} />
                                <span className={styles.previewFileName}>{selectedFileName}</span>
                            </div>
                        )}
                        <p style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-sm)', maxWidth: 520, margin: '0 auto' }}>
                            {apiError}
                        </p>
                        <input
                            ref={uploadInputRef}
                            type="file"
                            accept="image/*"
                            className={styles.fileInput}
                            onChange={onFileChange}
                        />
                        <button className="btn btn-primary btn-large" onClick={() => uploadInputRef.current?.click()}>
                            Choose Another Image
                        </button>
                    </div>
                </div>
            )}

            {demoState === 'error' && (
                <div className="container">
                    <div className={styles.resultWrap} style={{ textAlign: 'center', gap: 'var(--space-6)' }}>
                        <div className={styles.checkmarkCircle} style={{ background: 'rgba(239,68,68,0.08)', border: '1.5px solid rgba(239,68,68,0.2)' }}>
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                            </svg>
                        </div>
                        <h2 style={{ fontFamily: 'var(--font-family-display)', fontSize: 'var(--font-size-2xl)', color: 'var(--color-text-primary)' }}>Analysis Failed</h2>
                        <p style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-sm)' }}>
                            {apiError ?? 'Something went wrong. Please try again.'}
                        </p>
                        <button
                            className="btn btn-primary btn-large"
                            onClick={() => { clearImage(); setDemoState('idle'); }}
                        >
                            Try Again
                        </button>
                    </div>
                </div>
            )}

            {demoState === 'result' && (() => {
                const primary = apiPredictions?.[0];
                const secondary = apiPredictions?.slice(1) ?? [];
                const severity = primary ? getSeverity(primary.condition) : 'Low';
                const topConf = primary ? parseFloat(primary.confidence.toFixed(1)) : 0;
                const topName = primary?.condition ?? 'Unknown';
                return (
                    <div className="container">
                        <div className={styles.resultWrap}>
                            {/* Header */}
                            <div className={styles.resultHeader}>
                                <div className={styles.checkmarkCircle}>
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <polyline points="20 6 9 17 4 12" />
                                    </svg>
                                </div>
                                <div className={styles.resultHeaderText}>
                                    <span className={styles.resultTitle}>Analysis Complete</span>
                                    <span className={styles.resultSubtitle}>Scan #NVR-2025-00424</span>
                                </div>
                            </div>

                            {/* Severity */}
                            <div>
                                <span className={`${styles.severityBadge} ${getSevClass(severity)}`}>
                                    <span className={`${styles.severityDot} ${getDotClass(severity)}`} />
                                    {severity} Severity
                                </span>
                            </div>

                            {/* Primary diagnosis */}
                            <div className="card">
                                <span style={{ fontSize: 'var(--font-size-xs)', textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--color-accent)', fontWeight: 500 }}>
                                    Primary Finding
                                </span>
                                <h2 className={styles.primaryCondition} style={{ marginTop: 'var(--space-3)' }}>
                                    {topName}
                                </h2>
                                <div className={styles.conditionMeta}>
                                    <span className={styles.confidenceTag}>{topConf}% confidence</span>
                                </div>
                            </div>

                            {/* Secondary conditions */}
                            {secondary.length > 0 && (
                                <div className="card">
                                    <h3 style={{ fontFamily: 'var(--font-family-display)', fontSize: 'var(--font-size-lg)', marginBottom: 'var(--space-4)' }}>
                                        Other Possibilities
                                    </h3>
                                    <div className={styles.secondaryConditions}>
                                        {secondary.map((p) => (
                                            <div key={p.condition} className={styles.secondaryItem}>
                                                <span className={styles.secondaryName}>{p.condition}</span>
                                                <span className={styles.secondaryConf}>{parseFloat(p.confidence.toFixed(1))}%</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div style={{ display: 'grid', gap: 'var(--space-4)' }}>
                                <button
                                    className="btn btn-accent btn-large"
                                    onClick={explainResults}
                                    disabled={isExplanationLoading || !apiPredictions?.length}
                                    aria-busy={isExplanationLoading}
                                    style={{ justifySelf: 'start', display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}
                                >
                                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                        <path d="m12 3-1.4 4.6L6 9l4.6 1.4L12 15l1.4-4.6L18 9l-4.6-1.4L12 3Z" />
                                        <path d="m19 15-.7 2.3L16 18l2.3.7L19 21l.7-2.3L22 18l-2.3-.7L19 15Z" />
                                    </svg>
                                    {isExplanationLoading ? 'Preparing your explanation…' : 'Explain My Results with AI'}
                                </button>
                                {explanationError && (
                                    <p style={{ color: 'var(--color-error)', margin: 0 }}>
                                        {explanationError}
                                    </p>
                                )}
                                {isExplanationSections(aiExplanation) && (
                                    <>
                                    <div className="card" style={{ display: 'grid', gap: 'var(--space-5)', borderColor: 'var(--color-accent-border)' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                                            <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 32, borderRadius: '50%', background: 'var(--color-accent-light)', color: 'var(--color-accent)' }}>
                                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m12 3-1.4 4.6L6 9l4.6 1.4L12 15l1.4-4.6L18 9l-4.6-1.4L12 3Z" /></svg>
                                            </span>
                                            <div>
                                                <span className="section-label">NIVARA AI</span>
                                                <h3 style={{ fontFamily: 'var(--font-family-display)', fontSize: 'var(--font-size-xl)', margin: 'var(--space-1) 0 0' }}>Your results, explained</h3>
                                            </div>
                                        </div>

                                        <section>
                                            <h4 style={{ fontFamily: 'var(--font-family-display)', fontSize: 'var(--font-size-lg)', margin: '0 0 var(--space-2)' }}>Understanding your results</h4>
                                            <p style={{ color: 'var(--color-text-secondary)', lineHeight: 1.7, margin: 0 }}>{aiExplanation.understanding}</p>
                                        </section>
                                        <section>
                                            <h4 style={{ fontFamily: 'var(--font-family-display)', fontSize: 'var(--font-size-lg)', margin: '0 0 var(--space-2)' }}>What this condition means</h4>
                                            <p style={{ color: 'var(--color-text-secondary)', lineHeight: 1.7, margin: 0 }}>{aiExplanation.conditionMeaning}</p>
                                        </section>
                                        <section>
                                            <h4 style={{ fontFamily: 'var(--font-family-display)', fontSize: 'var(--font-size-lg)', margin: '0 0 var(--space-3)' }}>Names in regional languages</h4>
                                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 'var(--space-3)' }}>
                                                {Object.entries(aiExplanation.regionalNames).map(([language, name]) => (
                                                    <div key={language} style={{ padding: 'var(--space-3)', border: '1px solid var(--color-border-warm)', borderRadius: 'var(--radius-md)', background: 'var(--color-surface-warm)' }}>
                                                        <span style={{ display: 'block', color: 'var(--color-accent)', fontSize: 'var(--font-size-xs)', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 'var(--space-1)' }}>{language}</span>
                                                        <span style={{ color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>{name}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </section>
                                        <section>
                                            <h4 style={{ fontFamily: 'var(--font-family-display)', fontSize: 'var(--font-size-lg)', margin: '0 0 var(--space-2)' }}>Other possibilities</h4>
                                            <p style={{ color: 'var(--color-text-secondary)', lineHeight: 1.7, margin: 0 }}>{aiExplanation.otherPossibilities}</p>
                                        </section>
                                        <section>
                                            <h4 style={{ fontFamily: 'var(--font-family-display)', fontSize: 'var(--font-size-lg)', margin: '0 0 var(--space-2)' }}>Important to know</h4>
                                            <p style={{ color: 'var(--color-text-secondary)', lineHeight: 1.7, margin: 0 }}>{aiExplanation.importantToKnow}</p>
                                        </section>
                                        <section>
                                            <h4 style={{ fontFamily: 'var(--font-family-display)', fontSize: 'var(--font-size-lg)', margin: '0 0 var(--space-2)' }}>What you can do for now</h4>
                                            <ul style={{ color: 'var(--color-text-secondary)', lineHeight: 1.7, margin: 0, paddingLeft: 'var(--space-5)' }}>
                                                {aiExplanation.whatYouCanDoForNow.map((step) => <li key={step} style={{ marginBottom: 'var(--space-2)' }}>{step}</li>)}
                                            </ul>
                                        </section>
                                        <section>
                                            <h4 style={{ fontFamily: 'var(--font-family-display)', fontSize: 'var(--font-size-lg)', margin: '0 0 var(--space-2)' }}>When to consult a dermatologist</h4>
                                            <p style={{ color: 'var(--color-text-secondary)', lineHeight: 1.7, margin: 0 }}>{aiExplanation.whenToConsultDermatologist}</p>
                                        </section>
                                    </div>
                                    <div className="card" style={{ display: 'grid', gap: 'var(--space-4)', borderColor: 'var(--color-accent-border)' }}>
                                        <div>
                                            <span className="section-label">NIVARA AI FOLLOW-UP</span>
                                            <h3 style={{ fontFamily: 'var(--font-family-display)', fontSize: 'var(--font-size-xl)', margin: 'var(--space-1) 0 0' }}>Tell us a little more</h3>
                                        </div>
                                        <div style={{ display: 'grid', gap: 'var(--space-3)', maxHeight: 360, overflowY: 'auto', paddingRight: 'var(--space-1)' }} aria-live="polite">
                                            {conversationMessages.map((message, index) => (
                                                <div key={`${message.role}-${index}-${message.content.slice(0, 24)}`} style={{ justifySelf: message.role === 'user' ? 'end' : 'start', maxWidth: '88%', padding: 'var(--space-3) var(--space-4)', borderRadius: 'var(--radius-md)', background: message.role === 'user' ? 'var(--color-primary)' : 'var(--color-surface-warm)', color: message.role === 'user' ? 'var(--color-text-inverse)' : 'var(--color-text-secondary)', lineHeight: 1.6 }}>
                                                    {message.content}
                                                </div>
                                            ))}
                                            {isConversationLoading && (
                                                <div style={{ justifySelf: 'start', padding: 'var(--space-3) var(--space-4)', borderRadius: 'var(--radius-md)', background: 'var(--color-surface-warm)', color: 'var(--color-text-secondary)' }}>
                                                    NIVARA AI is typing…
                                                </div>
                                            )}
                                        </div>
                                        {conversationError && <p style={{ color: 'var(--color-error)', margin: 0 }}>{conversationError}</p>}
                                        <form onSubmit={(event) => { event.preventDefault(); void sendConversationMessage(); }} style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
                                            <input
                                                value={conversationInput}
                                                onChange={(event) => setConversationInput(event.target.value)}
                                                maxLength={700}
                                                placeholder="Share what you have noticed…"
                                                disabled={isConversationLoading}
                                                style={{ flex: '1 1 220px', minWidth: 0, padding: '0.8rem 1rem', border: '1px solid var(--color-border-warm)', borderRadius: 'var(--radius-md)', background: 'var(--color-surface)', color: 'var(--color-text-primary)', font: 'inherit' }}
                                            />
                                            <button type="submit" className="btn btn-primary" disabled={isConversationLoading || !conversationInput.trim()}>Send</button>
                                            <button type="button" className="btn btn-outline" disabled={isConversationLoading} onClick={() => void sendConversationMessage('I would prefer to skip this question.')}>Skip</button>
                                        </form>
                                    </div>
                                    </>
                                )}
                            </div>

                            {/* Summary */}
                            <p className={styles.resultSummary}>
                                Your screening results ranked <strong>{topName}</strong> first with a {topConf}% screening score. The full differential is shown above. A dermatologist can help interpret these screening results alongside your symptoms and history.
                            </p>

                            {/* CTAs */}
                            <div className={styles.resultCtAs}>
                                <Link href="/results" className="btn btn-primary btn-large">
                                    View Full Report
                                </Link>
                                <Link href="/doctors" className="btn btn-outline btn-large">
                                    Find a Dermatologist
                                </Link>
                            </div>

                            {/* Free scan note */}
                            <p className={styles.freeNote}>
                                This was your free demo scan. Link a NIVARA device or visit a kiosk for additional scans.
                            </p>
                        </div>
                    </div>
                );
            })()}


            <Footer />
        </main>
    );
}
