# BolKhata

### A voice-first khata for the neighborhood kirana store.

BolKhata is a mobile-first bookkeeping assistant designed around the way many shopkeepers already talk about credit: **udhaar** and **jama**. Record a transaction in Hindi, review it before saving, and ask for a balance or a quick summary—all through a familiar chat interface.

BolKhata uses Supabase Auth and row-level security to keep each shop's customers, transactions, and conversation history private.

## The problem

Small shopkeepers often track customer credit between busy customers, handwritten notes, and memory. That makes it easy to lose track of who owes what. A bookkeeping tool should be quick to use at the counter, comfortable on a phone, and forgiving when speech recognition gets a name or amount wrong.

## The approach

BolKhata turns everyday Hindi bookkeeping phrases into a proposed ledger entry. It always asks for confirmation before changing a balance, and keeps typing available alongside voice input.

### Features

- **Hindi voice input:** Speak in `hi-IN`; the recognized transcript appears in the composer so it can be reviewed and edited before sending.
- **Spoken responses:** BolKhata reads its replies aloud using the browser's speech synthesis when available.
- **Udhaar and jama tracking:** Propose loans and repayments with a confirmation card; only **Haan** changes the ledger.
- **Balance queries:** Ask a question such as `Ramesh ka kitna baaki hai?`.
- **Daily summaries:** Ask `Aaj ka hisaab` to review confirmed transactions from the current day.
- **Account and shop setup:** Create an account, log in, recover a password, and add shop and owner details.
- **Private ledgers:** Each authenticated account can access only its own customers, transactions, messages, and shop profile.
- **Conversation history:** Clear all account chat history only after an explicit confirmation; ledger transactions are retained.
- **Responsive chat UI:** A WhatsApp-inspired interface designed mobile-first, with a contacts ledger on wider screens.

### Try the demo

1. Enter or say `Ramesh ne 500 udhaar liye`.
2. Check the `Ramesh ₹500 udhaar` confirmation and choose **Haan** or **Nahi**.
3. After confirming, ask `Ramesh ka kitna baaki hai?` to see the updated balance.
4. Record a repayment with `Sharma ji ne 1200 jama kiya`, then ask `Aaj ka hisaab`.
5. Switch between customers to view their independent conversation histories.

Starting demo balances:

| Customer | Balance |
| --- | ---: |
| Ramesh | ₹300 |
| Sharma ji | ₹1,500 |
| Geeta didi | ₹0 |

## Technology

- React 19 with hooks
- JavaScript and Vite
- Browser Web Speech APIs for speech recognition and speech synthesis
- Docker multi-stage build: Node 22 Alpine for building, Nginx Alpine for serving

Voice recognition depends on browser support and microphone permission. If recognition is unavailable, the app offers a friendly typing fallback. Speech responses also depend on browser support.

## Installation

Requirements: Node.js 22.12+ and npm.

```sh
npm ci
```

## Local development

Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for the new Supabase project (for example in an ignored `.env.local` file). Apply the clean-install migrations in `supabase/migrations` to a new project before deploying the app. The schema assigns each row to the authenticated user from its first insert; it does not migrate or assign legacy data. Older migrations are archived under `supabase/legacy-migrations` and must not be applied to the new project. The anon key is public client configuration; never put a Supabase service-role key in the browser or build arguments.

Set `VITE_WHATSAPP_V2_NAVIGATION=true` to enable the customer inbox as the mobile launch screen and the inbox-led desktop layout. Leave it unset or set it to `false` to keep the existing navigation.

In Supabase Authentication URL Configuration, allow the local app origin (`http://localhost:5173`) and the production Vercel origin. Configure email delivery and confirmation settings for account verification and password-reset links.

```sh
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite provides hot reload while you edit the app.

Useful checks:

```sh
npm run build
npm run lint
npm test
npm run bench:hardening
```

## Release verification

Release verification fails if the production migration history, deployed build
commit, or deployed migration fingerprint drifts from the source checkout.
Set the following variables before running it:

```sh
export RELEASE_DEPLOYMENT_URL="https://your-production-host.example"
export SUPABASE_PROJECT_REF="your-project-ref"
export SUPABASE_ACCESS_TOKEN="your-management-api-token"
npm run verify:release
```

## Docker

Requirements: Docker Engine and the Docker Compose plugin. Docker builds the static app with Supabase client configuration, so set both variables before building:

```sh
export VITE_SUPABASE_URL="https://your-project.supabase.co"
export VITE_SUPABASE_ANON_KEY="your-public-anon-key"
docker compose up --build
```

Open [http://localhost:8080](http://localhost:8080). Compose builds the optimized Vite bundle in a lightweight Node 22 Alpine stage, then serves the static files from Nginx Alpine. Host port `8080` maps to container port `80`; this keeps the production app separate from Vite's local development port `5173`.

The app requires a configured Supabase project and internet access to its Auth and Data API. Stop the container with:

```sh
docker compose down
```

## Project structure

```text
.
├── Dockerfile               # Multi-stage production image
├── docker-compose.yml       # One-command local container startup
├── nginx.conf               # Static hosting, SPA fallback, and asset caching
├── .dockerignore
├── index.html
├── package.json
├── package-lock.json
├── vite.config.js
├── public/
│   ├── favicon.svg
│   └── icons.svg
└── src/
    ├── App.jsx              # Chat UI, parsing, confirmations, and in-memory ledger
    ├── App.css              # Chat and responsive layout styles
    ├── index.css            # Global styles
    ├── main.jsx             # React entry point
    └── assets/
```

## Screenshots

### Home Screen

The mobile-first chat brings the sample ledger, customer balances, and voice and text composer into one screen.

### Confirmation Flow

Review a parsed udhaar or jama entry before saving. **Haan** applies the entry; **Nahi** discards it. Repayments above the pending balance show the amount applied and the excess ignored.

### Daily Summary

See today's confirmed entries and udhaar and jama totals. Clearing conversation history does not remove ledger transactions.

## Hackathon context

BolKhata is built as a focused hackathon demo of a conversational interface for a practical, everyday bookkeeping task. The prototype prioritizes a fast mobile workflow, Hindi-first voice interaction, explicit confirmation before ledger changes, and a resettable dataset that makes judging and live demos straightforward.

**Current scope:** Customers, transactions, and customer-scoped conversation messages persist in Supabase and are scoped by the signed-in user. The app loads up to 100 recent messages per customer. Shop setup stores the shop name, owner name, phone, and an optional UPI ID.
