<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://capsule-render.vercel.app/api?type=waving&color=gradient&customColorList=12,20,24&height=200&section=header&text=NIVARA&fontSize=80&fontAlignY=38&desc=Skin%20screening%20and%20health%20guidance%2C%20built%20in%20India&descAlignY=58&descSize=16&fontColor=C4973A&descColor=e8dcc8&animation=fadeIn">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=gradient&customColorList=12,20,24&height=200&section=header&text=NIVARA&fontSize=80&fontAlignY=38&desc=Skin%20screening%20and%20health%20guidance%2C%20built%20in%20India&descAlignY=58&descSize=16&fontColor=C4973A&descColor=e8dcc8&animation=fadeIn" width="100%" alt="NIVARA">
</picture>

<br/>

नि + वार  ═══  Prevention + Strike

<br/>

<table>
<tr>
<td align="center"><a href="https://github.com/Dixith-ai/NIVARA_PROD/actions/workflows/ci.yml"><img src="https://github.com/Dixith-ai/NIVARA_PROD/actions/workflows/ci.yml/badge.svg" alt="CI Status"/></a></td>
<td align="center"><img src="https://img.shields.io/badge/Next.js-16.1.6-000000?style=flat-square&logo=next.js&logoColor=white"/></td>
<td align="center"><img src="https://img.shields.io/badge/React-19.2.3-61DAFB?style=flat-square&logo=react&logoColor=black"/></td>
<td align="center"><img src="https://img.shields.io/badge/TensorFlow-2.20.0-FF6F00?style=flat-square&logo=tensorflow&logoColor=white"/></td>
<td align="center"><img src="https://img.shields.io/badge/FastAPI-0.111.0-009688?style=flat-square&logo=fastapi&logoColor=white"/></td>
</tr>
<tr>
<td align="center"><img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white"/></td>
<td align="center"><img src="https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-FFCA28?style=flat-square&logo=firebase&logoColor=black"/></td>
<td align="center"><img src="https://img.shields.io/badge/Groq-AI%20explanations-F55036?style=flat-square"/></td>
<td align="center"><img src="https://img.shields.io/badge/Vercel-Web%20platform-000000?style=flat-square&logo=vercel&logoColor=white"/></td>
<td align="center"><img src="https://img.shields.io/badge/Render-ML%20API-46E3B7?style=flat-square&logo=render&logoColor=black"/></td>
</tr>
</table>

<br/>

<a href="https://www.nivara.life/demo"><img src="https://img.shields.io/badge/⚡_Try_NIVARA-nivara.life%2Fdemo-C4973A?style=for-the-badge&labelColor=1a1a1a" alt="Try NIVARA"/></a>
&nbsp;&nbsp;
<a href="https://github.com/Dixith-ai/NIVARA_PROD/actions"><img src="https://img.shields.io/badge/📊_CI_Pipeline-GitHub_Actions-2d333b?style=for-the-badge&labelColor=1a1a1a" alt="CI Pipeline"/></a>

</div>

<br/>

---

<div align="center">

## ∿ About NIVARA

</div>

NIVARA is a skin-screening and skin-health guidance platform. It combines a web application, an image-validation and classification API, and an AI-assisted educational layer.

Users can upload a skin image, receive ranked screening outputs, review an explanation of those outputs, and continue with an educational follow-up conversation. The platform also includes profiles, scan history, a doctor directory and appointment-request flow, kiosk information, and structured product feedback.

**NIVARA is a screening aid, not a medical diagnostic system.** Model scores and AI-generated explanations do not confirm that a person has a condition. They must not replace assessment by a qualified healthcare professional.

### Screening flow

~~~text
Upload image
    │
    ▼
Skin-image validator
    │
    ├── Rejected ──► Explain rejection and request another image
    │
    ▼
10-class skin-condition classifier
    │
    ▼
Ranked screening outputs
    │
    ├──► Results and report
    │
    └──► Optional Groq explanation and follow-up conversation
                  │
                  ▼
          Educational guidance and professional-care next steps
~~~

---

<div align="center">

## ⬡ Platform Architecture

</div>

NIVARA is split across two repositories and several managed services.

~~~text
┌───────────────────────────────────┐
│ WEB PLATFORM                      │
│ NIVARA_PROD                       │
│                                   │
│ Next.js 16 / React 19             │
│ TypeScript                        │
│ Firebase Auth + Firestore         │
│ Scan UI, profiles, reports        │
│ Onboarding and feedback           │
│ Server API routes                 │
│ Deployed on Vercel                │
└───────────────┬───────────────────┘
                │
       ┌────────┴───────────┐
       │                    │
       ▼                    ▼
┌─────────────────┐  ┌────────────────────────┐
│ ML INFERENCE API│  │ AI EXPLANATION LAYER   │
│ nivara-api      │  │ /api/groq              │
│                 │  │                        │
│ FastAPI         │  │ Firebase ID-token auth │
│ Keras           │  │ Groq chat completions  │
│ Skin validator  │  │ Labels + scores only   │
│ CNN-GRU model   │  │ No uploaded image      │
│ Deployed Render │  │ Server-side on Vercel  │
└─────────────────┘  └────────────────────────┘

WEB PLATFORM INTEGRATIONS
├── Firebase       Authentication and Firestore
├── Resend         Transactional email
├── Google Sheets  Feedback export (B-phase tab)
├── Vercel         Hosting and analytics
├── GA4            Web analytics
├── Microsoft Clarity
├── PostHog        Product analytics
├── Mixpanel       Product analytics
├── Canny          Product-feedback integration
└── Sentry         Error monitoring
~~~

### Request boundaries

- The browser sends the selected image to the FastAPI prediction endpoint.
- The ML API validates that an uploaded image appears to contain skin before running the disease classifier.
- The Groq endpoint is a separate server-side Next.js route. It receives up to the top three condition labels and their screening scores.
- The Groq endpoint does **not** receive the uploaded image. It must not claim to have visually examined the image or diagnose the user.
- Firebase Authentication and Firestore support user identity, profile data, scans, appointments, and feedback.

---

<div align="center">

## ◈ ML Inference Engine

</div>

The backend is maintained in the separate repository [Dixith-ai/nivara-api](https://github.com/Dixith-ai/nivara-api) and deployed as a FastAPI service on Render.

### Two-stage inference

**Stage 1 — Skin-image validation**

The API loads the **skin_validator.keras** model and evaluates the uploaded image before classification.

- Validator input is resized to **224 × 224 RGB**.
- The current acceptance threshold is **0.30**.
- If the validator score is below the threshold, the API returns HTTP **422** with the error code **non_skin_image**.
- A rejected image does not proceed to the disease classifier or the successful-scan persistence path in the web application.

**Stage 2 — Skin-condition classification**

Images accepted by the validator are passed to the existing 10-class classifier.

- Input size: **128 × 128 × 3 RGB**.
- Pixel values are normalized to the **0–1** range.
- Classifier weights are loaded from **skin_disease_model22.h5**.
- The architecture is a custom CNN-GRU model.

### Classifier architecture

~~~text
Input: 128 × 128 × 3
        │
Conv2D(32) → ReLU → MaxPool
        │
Conv2D(64) → ReLU → MaxPool
        │
Conv2D(128) → ReLU → MaxPool
        │
Reshape spatial features into a sequence
        │
GRU(64)
        │
Dropout(0.5)
        │
Dense(10, softmax)
        │
10 ranked screening scores
~~~

### Classification categories

| # | Output label |
|---:|---|
| 01 | Eczema |
| 02 | Melanoma |
| 03 | Atopic Dermatitis |
| 04 | Basal Cell Carcinoma |
| 05 | Melanocytic Nevi |
| 06 | Benign Keratosis-like Lesions |
| 07 | Psoriasis / Lichen Planus |
| 08 | Seborrheic Keratoses |
| 09 | Tinea / Ringworm / Candidiasis |
| 10 | Warts / Molluscum / Viral Infections |

The API sorts all ten outputs by score in descending order. The frontend uses the ranked results in the screening report and passes up to the top three to the AI explanation endpoint.

> **Interpretation note:** The API field is named **confidence**, but these are model screening scores. They are not calibrated probabilities, a measure of diagnostic certainty, or proof that a user has the named condition. This README does not claim clinical validation or a particular diagnostic accuracy.

### ML API contract

**Health endpoint**

~~~http
GET /
~~~

Returns service and model-loading status, including **validator_loaded** and **model_loaded**.

**Prediction endpoint**

~~~http
POST /predict
Content-Type: multipart/form-data

file=<image>
~~~

Successful response:

~~~json
{
  "predictions": [
    { "condition": "Melanoma", "confidence": 85.3 },
    { "condition": "Basal Cell Carcinoma", "confidence": 8.1 },
    { "condition": "Eczema", "confidence": 3.2 }
  ]
}
~~~

The example values are illustrative only. A successful response contains the classifier's ranked outputs.

| HTTP status | Error code | Meaning |
|---:|---|---|
| 400 | **invalid_image** | The uploaded file could not be decoded as an image |
| 422 | **non_skin_image** | The validator rejected the image as not showing skin |
| 503 | **validator_unavailable** | The skin validator is not loaded |

---

<div align="center">

## ✦ Groq AI Explanation and Conversation

</div>

After a successful scan, an authenticated user can request an AI-generated explanation from the results screen. The web platform calls the server-side **/api/groq** route, which uses the Groq chat-completions API.

### Structured explanation

The explanation is based on the top three ranked labels and screening scores. It is organised into:

- A plain-language summary of the screening output.
- The meaning of the highest-ranked condition label.
- Commonly recognised names in Kannada, Telugu, Tamil, and Hindi.
- Other possible explanations and relevant uncertainty.
- Important limitations of image-based screening.
- Low-risk interim measures while arranging professional evaluation.
- Warning signs and guidance on when to consult a dermatologist.

### Follow-up conversation

Users can ask follow-up questions about the explanation. The conversation uses the structured explanation, ranked screening outputs, and recent chat history. It can ask a limited number of relevant follow-up questions and prioritise prompt professional evaluation when urgent warning signs are reported.

### AI safety boundaries

The AI layer is designed to:

- Explain screening labels without presenting them as a diagnosis.
- Avoid claiming to have examined the uploaded image.
- Avoid treating screening scores as probabilities.
- Avoid prescribing medication or recommending unverified remedies.
- Preserve the classifier's outputs rather than changing predicted labels or scores.
- Encourage professional evaluation where appropriate.

The Groq key and model name remain server-side. The browser sends a Firebase ID token; **/api/groq** verifies it before processing requests.

---

<div align="center">

## ◈ Product Features

</div>

| Area | Current implementation |
|---|---|
| Authentication | Firebase Authentication with patient, doctor, and admin roles |
| Onboarding | Guided five-step profile setup: welcome, required personal details, location, optional skin type, optional profile photo |
| Skin screening | Image upload, skin-image validation, ranked 10-class outputs, non-skin rejection state |
| AI assistance | Groq-powered structured explanation and follow-up conversation for authenticated users |
| Results | Scan summary, ranked outputs, screening disclaimer, PDF report, and next-step links |
| Profile | User profile, scan history, and appointment information |
| Doctor directory | Search and filter doctor profiles; appointment-request flow is implemented |
| Appointment email | Confirmation email on request and scheduled reminders for accepted appointments |
| Kiosk information | Kiosk discovery interface with demonstration entries |
| Feedback | 18-question form across five sections, available as a page and authenticated floating widget |
| Admin | Internal admin area and command-centre route |

### Prototype data and availability

Some discovery content is explicitly demonstration content:

- Doctor profiles displayed in the directory are demonstration profiles while NIVARA is in beta. Do not assume listed availability or credentials have been independently verified.
- Kiosk cards are demonstration entries. Real kiosk deployments are in progress.

The appointment-request UI writes appointment records to Firestore and sends a request-confirmation email. The scheduled reminder job handles appointments marked as accepted.

---

<div align="center">

## ◱ Feedback System

</div>

The current feedback form contains **18 questions across five steps**:

1. Account & Onboarding
2. The Scan
3. Doctor Booking
4. Kiosk & General
5. Trust & Closing

The same form is used by the dedicated **/feedback** page and the floating feedback widget. The widget is hidden on authentication and admin routes; visitors who open it while signed out are directed to login.

### Submission flow

1. The form validates answers and writes a feedback document to the Firestore **feedback** collection.
2. The record includes question responses, optional written details, user identity fields when available, submission source (**page** or **widget**), and completion timestamp.
3. The browser triggers **/api/email/feedback-submitted**.
4. The endpoint sends an admin summary email through Resend and attempts to append a row to the Google Sheet's **B-phase** worksheet tab.

Firestore is the application-side feedback record. Google Sheets is an additional reporting/export destination; a Sheets append failure is logged separately and does not roll back the Firestore feedback submission.

### Feedback invitation job

After an eligible successful demo scan, the app can create a **pending_feedback_emails** record. The record has a **sendAfter** timestamp and is processed by **/api/cron/feedback-emails**.

- The scheduler checks whether the user has already submitted feedback and skips an invitation when it finds an existing response.
- **vercel.json** configures the feedback and appointment reminder cron routes to run daily at **06:00 UTC**.
- The invitation record is initially due two minutes after scheduling, but the actual send occurs when the next scheduled cron run processes it.

---

<div align="center">

## ⬡ Technology Stack

</div>

### Web platform — NIVARA_PROD

| Layer | Technology |
|---|---|
| Framework | Next.js **16.1.6** — App Router |
| UI | React **19.2.3** |
| Language | TypeScript **5.x** |
| Runtime | Node.js **20** (.nvmrc) |
| Authentication and database | Firebase **12.10.x** — Auth and Firestore |
| Server-side Firebase | Firebase Admin **13.7.x** |
| AI | Groq API through a server-side Next.js route |
| Email | Resend **6.9.x** and React Email |
| Sheets integration | Google Sheets API via googleapis |
| PDF generation | pdf-lib **1.17.x** |
| Product analytics | GA4, PostHog, Mixpanel, Microsoft Clarity, Vercel Analytics |
| Feedback integration | Canny |
| Error monitoring | Sentry |
| Hosting | Vercel |

### ML inference API — nivara-api

| Layer | Technology |
|---|---|
| Framework | FastAPI **0.111.0** |
| Runtime | Python **3.11** |
| ML runtime | TensorFlow **2.20.0** |
| Model API | Keras **3.15.1** |
| Image processing | Pillow **10.3.0** |
| Numerical processing | NumPy **1.26.4** |
| ASGI server | Uvicorn **0.29.0** |
| Upload parsing | python-multipart **0.0.9** |
| Hosting | Render |

---

<div align="center">

## ⟳ CI/CD

</div>

The GitHub Actions workflow at **.github/workflows/ci.yml** runs for pushes to **master** and pull requests targeting **master**.

### Quality Gate

| Step | Command | Purpose |
|---|---|---|
| Install | **npm ci** | Install from the lockfile |
| Type check | **npm run typecheck** | Run tsc --noEmit |
| Lint | **npm run lint** | Run ESLint over app, components, lib, and emails |
| Build | **npm run build** | Validate the Next.js production build |
| Verify | **test -d .next** | Confirm the build output exists |

Workflow runs use concurrency cancellation so an older run for the same workflow/ref can be cancelled when a newer run starts.

### Deployment flow

- Vercel hosts the web platform at [https://www.nivara.life](https://www.nivara.life).
- Pull requests can receive Vercel preview deployments when the repository/Vercel integration is enabled.
- The ML API is deployed independently on Render from **Dixith-ai/nivara-api**.
- Changes to the ML repository and web repository are deployed independently.

---

<div align="center">

## ▷ Getting Started

</div>

### Prerequisites

- Node.js 20 and npm.
- A Firebase project with Authentication and Firestore enabled.
- A Resend account for transactional email.
- A Google Cloud service account with access to the feedback spreadsheet.
- A Groq API key and model identifier for AI explanations and conversation.
- Python 3.11 for local ML API development.

### Run the web platform

~~~bash
git clone https://github.com/Dixith-ai/NIVARA_PROD.git
cd NIVARA_PROD

# Install dependencies from the lockfile
npm ci

# Create the local environment file
cp .env.local.example .env.local

# Add the required values described below, then start Next.js
npm run dev
~~~

Open [http://localhost:3000](http://localhost:3000).

### Run the ML API locally

The ML service is a separate repository:

~~~bash
git clone https://github.com/Dixith-ai/nivara-api.git
cd nivara-api

python -m venv .venv

# macOS / Linux
source .venv/bin/activate

# Windows PowerShell
# .venv\Scripts\Activate.ps1

pip install -r requirements.txt

# Ensure the trained model files are present in the repository root:
# skin_validator.keras
# skin_disease_model22.h5

uvicorn main:app --host 0.0.0.0 --port 8000
~~~

The deployed frontend currently points to **https://nivara-api.onrender.com/predict** in **app/demo/page.tsx**. To use a local ML API from the frontend, update **API_ENDPOINT** in that file to your local server URL for local development.

### Available web scripts

~~~bash
npm run dev        # Start the development server
npm run build      # Create a production build
npm run start      # Start the production server
npm run typecheck  # Run TypeScript checks
npm run lint       # Run ESLint
~~~

---

<div align="center">

## ⚙ Environment Variables

</div>

Create **.env.local** in the web repository. Do not commit this file or expose private credentials in client-side code.

~~~bash
# Firebase client configuration
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=

# Transactional email
RESEND_API_KEY=
RESEND_FROM=

# Public application URL
NEXT_PUBLIC_APP_URL=

# Scheduled jobs
CRON_SECRET=

# Google Sheets feedback export
GOOGLE_SHEETS_ID=
GOOGLE_SERVICE_ACCOUNT_EMAIL=
GOOGLE_PRIVATE_KEY=

# Groq AI — server-side only
GROQ_API_KEY=
GROQ_MODEL=

# Product analytics
NEXT_PUBLIC_POSTHOG_KEY=
NEXT_PUBLIC_POSTHOG_HOST=
NEXT_PUBLIC_MIXPANEL_TOKEN=

# Canny integration
CANNY_API_KEY=
~~~

**Environment notes**

- **GROQ_API_KEY** and **GROQ_MODEL** are required for **/api/groq**; keep them server-side and never prefix them with NEXT_PUBLIC_.
- **GOOGLE_PRIVATE_KEY** must be supplied in the format expected by the Google service account configuration. When stored as an escaped multiline value, the code converts **\n** sequences into newlines.
- **CRON_SECRET** must match the Bearer token used by Vercel Cron requests.
- The ML API loads its model artifacts from the paths configured in **main.py**; its Python dependencies are listed in **requirements.txt**.

---

<div align="center">

## ◱ Repository Structure

</div>

### Web platform — NIVARA_PROD

~~~text
NIVARA_PROD/
├── app/
│   ├── demo/                 # Image upload, screening flow, AI explanation/chat
│   ├── results/              # Screening result and report view
│   ├── onboarding/           # Guided user profile setup
│   ├── profile/              # Profile, scans, appointments
│   ├── feedback/             # Dedicated feedback page
│   ├── doctors/              # Doctor directory and [id] profile/booking
│   ├── kiosks/               # Kiosk information and demo locations
│   ├── admin/                # Internal admin routes
│   └── api/
│       ├── groq/             # Authenticated Groq explanation/conversation
│       ├── email/            # Resend email endpoints
│       └── cron/             # Scheduled jobs
├── components/               # Shared UI and feedback components
├── context/                  # Authentication context
├── emails/                   # React Email templates
├── hooks/                    # Shared React hooks
├── lib/
│   ├── firebase.ts           # Firebase client setup
│   ├── firebaseAdmin.ts      # Firebase Admin setup
│   ├── firestore.ts          # Firestore data operations
│   ├── email.ts              # Resend wrapper
│   └── googleSheets.ts        # Google Sheets integration
├── public/                   # Static assets
├── types/                    # Shared TypeScript types
├── .github/workflows/        # CI workflow
├── .env.local.example        # Environment variable template
├── .nvmrc                    # Node.js version
└── package.json
~~~

### ML service — nivara-api

~~~text
nivara-api/
├── main.py                   # FastAPI app, validator, classifier, /predict
├── skin_validator.keras      # Skin-image validation model
├── skin_disease_model22.h5  # 10-class classifier weights
├── requirements.txt          # Python dependencies
├── runtime.txt               # Python runtime pin, if present
└── Render.yaml               # Render deployment configuration
~~~

---

<div align="center">

## ⟡ Contributing

</div>

The web platform uses a pull-request workflow targeting **master**.

~~~bash
# 1. Create a focused branch
git checkout -b feature/your-feature

# 2. Run the local quality checks
npm run typecheck
npm run lint
npm run build

# 3. Push your branch
git push -u origin feature/your-feature

# 4. Open a pull request targeting master
# 5. Review the GitHub Actions Quality Gate
# 6. Merge after review and required checks
~~~

### Branch naming

| Prefix | Use |
|---|---|
| feature/ | New product functionality |
| fix/ | Bug fixes |
| chore/ | Maintenance and dependencies |
| ci/ | CI/CD changes |
| ml/ | Model or ML API changes |
| docs/ | Documentation changes |

---

<div align="center">

## ◉ Team

</div>

<table>
<tr>
<td align="center" width="20%"><br/><b>Karthik H S</b><br/><sub>ML Engineer &<br/>Frontend Engineer</sub></td>
<td align="center" width="20%"><br/><b>Dixith Adithya</b><br/><sub>Full Stack Engineer &<br/>IoT Architect</sub></td>
<td align="center" width="20%"><br/><b>Mufeez</b><br/><sub>Research &<br/>Clinical Validation</sub></td>
<td align="center" width="20%"><br/><b>Pratham Limbani</b><br/><sub>ML Engineer &<br/>Product</sub></td>
<td align="center" width="20%"><br/><b>Chethan</b><br/><sub>Operations,<br/>Deployment & IoT</sub></td>
</tr>
</table>

---

<div align="center">

## ⬡ Deployment

</div>

| Service | Platform | Repository | Production URL |
|---|---|---|---|
| Web platform | Vercel | Dixith-ai/NIVARA_PROD | [https://www.nivara.life](https://www.nivara.life) |
| ML inference API | Render | Dixith-ai/nivara-api | [https://nivara-api.onrender.com](https://nivara-api.onrender.com) |

The frontend and ML API are deployed independently. A successful web deployment does not deploy the ML repository, and vice versa.

---

<div align="center">

## § License

</div>

Copyright © 2026 NIVARA Health Technology. All rights reserved.

This repository contains proprietary and confidential source code. Unauthorised copying, distribution, or use of any part of this codebase — in whole or in part — is prohibited without explicit written permission from NIVARA Health Technology.

---

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://capsule-render.vercel.app/api?type=waving&color=gradient&customColorList=12,20,24&height=120&section=footer&text=nivara.life&fontSize=24&fontColor=C4973A&fontAlignY=65&animation=fadeIn">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=gradient&customColorList=12,20,24&height=120&section=footer&text=nivara.life&fontSize=24&fontColor=C4973A&fontAlignY=65&animation=fadeIn" width="100%" alt="footer">
</picture>

<div align="center">

निवार · NIVARA · नि + वार · Prevention + Strike

*Skin screening technology and health guidance. Indigenously crafted in India.*

</div>
