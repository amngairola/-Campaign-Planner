# Connected University — EDMO 360 Campaign Planner

An AI-powered university enrollment campaign planner built on the **MERN** stack (**MongoDB, Express, React, Node.js**) with **LangChain.js** structured generation, **LangGraph.js** stateful workflow orchestration, persistent **Human-in-the-Loop (HITL)** approvals, **short-term + long-term memory**, **Campaign Asset Studio** compliance checks, and an **idempotent simulated launch** workflow. All campaign budgets and estimates are denominated in **Indian Rupees (INR / ₹)** (e.g. `₹1,70,000`).

---

## Live Deployment

- **Frontend App:** https://c75.vercel.app
- **Backend API:** https://campaign-planner-nbjg.onrender.com/api/health

---

## Main Features

- **Role-Based Access Control (JWT HttpOnly Cookies):** Separates `MARKETING_USER` (full planning workflow) from `ADMISSIONS_ADVISOR` (`HTTP 403` blocked on planner APIs and routes).
- **Campaign Brief Management (INR):** Grouped React forms with server validation, `en-IN` rupee formatting (`₹1,70,000`), and ownership enforcement.
- **LangChain.js Recommendations:** Generates 4–6 channel recommendations via Gemini (`withStructuredOutput` + Zod) when configured, falling back automatically to an offline template generator.
- **LangGraph.js Orchestration & HITL:** Stateful workflow graph (`loadCampaign → loadMemory → generateRecommendations → calculateBudget → validatePlan → awaitApproval → completePlanning`) with `interrupt()` / `Command` pause-and-resume stored in MongoDB checkpoints, paired with a live interactive Campaign Workflow Progress Panel in the UI.
- **Memory & Asset Studio:** User-scoped `CampaignMemory`, structured **Ad Copy**, **Landing Page**, and **Registration Form** JSON generation/previews, Google Search 30/90 char and consent validation, plus asset approval versioning.
- **Simulated Launch & Audit Trail:** Server-gated idempotent launches (`CU-EDMO360-YYYYMMDD-XXXXXXXX`) and tamper-resistant `AuditLog` tracking.
- **Resilient Draft Persistence & Accessible UI:** Built with `shadcn/ui` components and Tailwind CSS, plus versioned `localStorage` drafts preserving unsaved form/recommendation/asset/memory edits across refreshes without exposing passwords, tokens, or approval flags.

---

## Tech Stack

- **Frontend:** React 19, Vite 6, React Router 7, Axios, Tailwind CSS 4, `shadcn/ui` (Radix UI primitives + Lucide icons)
- **Backend:** Node.js (ESM), Express 4, Mongoose 8, JWT (`HttpOnly` cookies), bcrypt, Helmet, CORS, Zod
- **AI & Orchestration:** `langchain`, `@langchain/core`, `@langchain/google-genai`, `@langchain/langgraph`
- **Database & Testing:** MongoDB / Atlas, Node built-in test runner (`node --test`), Supertest, `mongodb-memory-server`

---

## Architecture Overview

```mermaid
flowchart LR
  FE["React 19 Feature App (Vite / Vercel)"] -->|"HttpOnly Cookie + JSON"| API["Express API + RBAC + Validators"]
  API -->|"Mongoose ODM"| DB[("MongoDB / Atlas")]
  API <-->|"StateGraph + Checkpointer"| LG["LangGraph.js (HITL interrupt / Command)"]
  LG -->|"Structured Output + Fallback"| LC["LangChain.js / Gemini + Offline Templates"]
  LG <--> DB
```

See [Backend + AI Guide](docs/backend-ai-guide.md) and [Frontend Guide](docs/frontend-guide.md) for detailed architecture and workflow diagrams.

---

## Database Schema / Data Model

All persistence uses **MongoDB** via **Mongoose** schemas in `server/src/models/`:

| Model (`File`) | Purpose | Key Fields | Relationships & Workflow Role |
| :--- | :--- | :--- | :--- |
| **User** (`User.js`) | Stores Marketing Users and Admissions Advisors with salted `bcrypt` password hashes (`select: false`). | `name`, `email` (unique), `password`, `role` (`MARKETING_USER` \| `ADMISSIONS_ADVISOR`), `createdAt` | Referenced as `createdBy` / `userId` / `approvedBy` across all campaign records; enforces backend RBAC. |
| **Campaign** (`Campaign.js`) | Represents a university campaign brief, INR budget cap, lifecycle status, and simulated launch state. | `title`, `eventType`, `program`, `eventDate`, `eventTime`, `audience`, `registrationGoal`, `paidBudget`, `createdBy`, `status` (`DRAFT` \| `PLANNING` \| `APPROVED` \| `LAUNCHED`), `launchStatus`, `launchedAt`, `launchedBy`, `launchReference` | Belongs to `User`; owns recommendations, workflow runs, assets, campaign-scoped memories, and audit logs. |
| **Recommendation** (`Recommendation.js`) | Persists 4–6 generated marketing channel recommendations, editable INR budgets, and user selections. | `campaignId`, `createdBy`, `channel` (`META` \| `LINKEDIN` \| `GOOGLE_SEARCH` \| `RETARGETING` \| `ORGANIC` \| `EMAIL`), `audience`, `reason`, `budget`, `costPerRegistration`, `estimatedRegistrations`, `selected`, `approved`, `provider` | Belongs to `Campaign` and `User`; drives budget validation, HITL plan approval snapshots, and required `AD_COPY` asset slots. |
| **WorkflowRun** (`WorkflowRun.js`) | Tracks each LangGraph execution thread, approval decision, rejection feedback, and validation errors. | `threadId` (unique), `campaignId`, `createdBy`, `workflowStatus`, `approvalDecision` (`PENDING` \| `APPROVED` \| `REJECTED`), `approvedBy`, `approvedAt`, `rejectedBy`, `rejectedAt`, `rejectionReason`, `pendingPlan`, `validationErrors`, `provider`, `fallbackUsed` | Links a `Campaign` to its persistent LangGraph `threadId` and records Approval 1 (Plan Review) history. |
| **LangGraphCheckpoint** & **LangGraphCheckpointWrite** (`WorkflowCheckpoint.js`) | Custom MongoDB checkpoint storage backing `MongooseCheckpointSaver` for paused/resumable workflows. | `threadId`, `checkpointNs`, `checkpointId`, `parentCheckpointId`, `checkpoint`, `metadata`, `taskId`, `idx`, `channel`, `value` | Keyed by `WorkflowRun.threadId`; preserves LangGraph execution state across page reloads and server restarts. |
| **CampaignMemory** (`CampaignMemory.js`) | Stores user-scoped and campaign-scoped long-term memories retrieved before recommendation generation. | `userId`, `campaignId` (optional/null for user-level), `memoryType` (`CAMPAIGN_CONTEXT` \| `USER_PREFERENCE` \| `PAST_DECISION` \| `PERFORMANCE_INSIGHT`), `content`, `metadata` | Belongs to `User` (and optionally `Campaign`); supplies advisory prompt context and auto-logs past approval/rejection decisions. |
| **CampaignAsset** (`CampaignAsset.js`) | Stores structured JSON marketing assets, compliance drafts, versions, and prior approval snapshots. | `campaignId`, `userId`, `assetType` (`AD_COPY` \| `LANDING_PAGE` \| `REGISTRATION_FORM`), `channel`, `content`, `status` (`DRAFT` \| `APPROVED`), `version`, `approvedAt`, `approvedBy`, `approvalHistory[]`, `provider` | Belongs to `Campaign` and `User`; enforces Approval 2 (Asset Review) compliance rules and launch readiness gating. |
| **AuditLog** (`AuditLog.js`) | Immutable security and compliance log of every critical campaign mutation and approval decision. | `userId`, `campaignId`, `action`, `decision` (`NONE` \| `PENDING` \| `APPROVED` \| `REJECTED`), `details`, `timestamp` | Belongs to `User` and `Campaign`; records recommendation edits, HITL approve/reject, asset edits/approvals, and simulated launch. |

```mermaid
erDiagram
  USER ||--o{ CAMPAIGN : owns
  CAMPAIGN ||--o{ RECOMMENDATION : contains
  CAMPAIGN ||--o{ WORKFLOW_RUN : orchestrates
  WORKFLOW_RUN ||--o{ LANGGRAPH_CHECKPOINT : persists_state
  CAMPAIGN ||--o{ CAMPAIGN_ASSET : produces
  USER ||--o{ CAMPAIGN_MEMORY : saves
  CAMPAIGN ||--o{ CAMPAIGN_MEMORY : scopes
  CAMPAIGN ||--o{ AUDIT_LOG : records
```

---

## Architectural Decisions and Trade-offs

| Decision | Alternative Considered | Rationale & Trade-off |
| :--- | :--- | :--- |
| **MERN stack + feature-based React organization** | Redux Toolkit + layer-based folders / PostgreSQL + Prisma | Feature folders (`features/campaigns`, `workflow`, `assets`, `launch`, `memory`) keep API clients, hooks, and UI close together, while React Context avoids Redux boilerplate for medium app state. Trade-off: cross-feature workflow progress requires lifting lightweight snapshots via `WorkflowProgressProvider`. |
| **JWT in `HttpOnly` cookies (`SameSite=None; Secure; Partitioned` on HTTPS)** | JWT in `localStorage` + `Authorization` header, or server-side Redis sessions | `HttpOnly` cookies prevent XSS JavaScript access to tokens while keeping backend stateless. Cross-origin Vercel → Render deployments require `trust proxy`, CHIPS `Partitioned` cookies, and trimmed `CLIENT_URL` CORS matching. Trade-off: stricter origin configuration in production compared to bearer headers. |
| **Server-side RBAC + per-resource ownership checks** | Frontend-only route guards or role checks in React | Backend middleware (`authenticate`, `authorizeRoles('MARKETING_USER')`) and service ownership checks (`findOwnedCampaignOrThrow`) enforce HTTP `403` even against direct API calls. Trade-off: slight per-request query overhead in exchange for defense-in-depth. |
| **LangChain.js + Zod structured output + deterministic JS math** | Raw Gemini REST SDK calls returning unstructured markdown/HTML | `withStructuredOutput` paired with Zod schemas prevents malformed LLM payloads, while `Math.floor(budget / costPerRegistration)` and paid-cap enforcement stay strictly deterministic in Node.js rather than trusting the LLM with financial math. |
| **Offline template fallback generators** | Failing workflow/asset generation when `GEMINI_API_KEY` is missing or rate-limited | Automatically falls back to deterministic template generators (`templateGenerator.js`, `assetTemplateGenerator.js`) so evaluators, CI tests, and offline demos never break. Trade-off: fallback copy is structured/predictable rather than model-creative. |
| **LangGraph.js (`StateGraph`) + `interrupt()` / `Command` HITL** | Plain sequential `async/await` functions + boolean `isApproved` DB column | Explicit graph nodes/conditional edges model branching, error routing, and native pause/resume execution (`MongooseCheckpointSaver`) so workflows resume on the exact original `thread_id` after server restarts. Trade-off: extra checkpoint collections and serializer boilerplate vs a simple async chain. |
| **MongoDB keyword/indexed memory search (`CampaignMemory`)** | Pinecone / Qdrant / Atlas Vector Search | Indexed MongoDB queries (`{ userId, memoryType, createdAt }` + regex/text matching) eliminate external vector-DB infrastructure and API keys at assignment scale. Trade-off: relies on explicit metadata/keyword matching rather than semantic embeddings. |
| **Simulated idempotent launch (`launchStatus` + `launchReference`)** | Live Meta / Google Ads / LinkedIn Ads campaign API integrations | Enforces full pre-launch server gates (approved plan, valid non-outdated approved assets, atomic conditional update) without requiring ad-account OAuth tokens or real ad spend. |

---

## Future Improvements

The following capabilities are **planned future enhancements and are not currently implemented**:

- **Live Ad Platform Integrations:** Connect approved `Ad Copy` assets directly to Meta Marketing API, Google Ads API, and LinkedIn Campaign Manager API.
- **Post-Launch Analytics & Feedback Loop:** Ingest real CTR, CPC, and registration conversion metrics back into `CampaignMemory` (`PERFORMANCE_INSIGHT`) to refine channel budgets.
- **Vector-Based Semantic Memory Retrieval:** Upgrade `CampaignMemory` search from MongoDB keyword/index queries to vector embeddings (e.g., MongoDB Atlas Vector Search) for richer cross-campaign context retrieval.
- **Automated Budget Allocation Optimizer:** Add solver/historical ROI weighting to suggest optimal INR splits across channels against `registrationGoal`.
- **Approval Notifications & Webhooks:** Trigger email or Slack alerts when a LangGraph workflow pauses at Human Approval 1 or an asset awaits compliance review.
- **Background Job Queues:** Offload bulk Gemini generation and asset regeneration to worker queues (e.g., BullMQ) with real-time progress updates.
- **Production Observability:** Add structured request tracing, latency dashboards, and LLM token/fallback monitoring.

---

## AI Tools and Technologies Used

### 1. AI Tools Used During Development

AI-assisted development tools were used to improve development efficiency, understand technical documentation, debug issues, and validate implementation decisions.

| Tool | How it was used |
| :--- | :--- |
| **ChatGPT** | Used for understanding system architecture, planning implementation phases, debugging complex issues, reviewing code, exploring LangChain.js and LangGraph.js concepts, and preparing test scenarios. |
| **Antigravity, Codex** | Assisted with code implementation, refactoring, identifying potential bugs, generating boilerplate, and improving code readability. |

### 2. AI Technologies Integrated into the Application

| Technology | How it is used |
| :--- | :--- |
| **Google Gemini (`gemini-2.5-flash` default)** | Generates marketing channel recommendations, advertising copy, landing page content, and registration form content based on campaign details via `GEMINI_MODEL`. |
| **LangChain.js** | Connects the application with Gemini, manages prompts, handles structured LLM responses, and provides a uniform generator interface. |
| **Zod** | Defines schemas and validates AI-generated structured responses before they are processed or stored in MongoDB. |
| **LangGraph.js** | Orchestrates the multi-step campaign planning workflow (`loadCampaign → loadMemory → generateRecommendations → calculateBudget → validatePlan → awaitApproval → completePlanning`) with conditional routing. |
| **LangGraph Human-in-the-Loop** | Pauses the workflow via `interrupt()` at plan review so a Marketing User can approve or reject via `Command({ resume })` before continuing. |
| **MongoDB Checkpoint Persistence** | Stores checkpoints and pending writes via `MongooseCheckpointSaver` so interrupted workflows resume reliably across refreshes and restarts. |
| **Campaign Memory** | Persists campaign context, user preferences, past decisions, and insights in MongoDB and feeds advisory context into future planning runs. |
| **Template-based AI Fallback** | Provides deterministic offline generators when `GEMINI_API_KEY` is absent or a provider call fails. |

> **Server Control Guarantee:** AI generates recommendations and draft content only; RBAC permissions, INR budget math, compliance validation, approval status, and launch readiness are strictly enforced by Express backend logic.

---

## Local Setup

```bash
# 1. Backend setup & seed demo accounts
cd campaign-planner/server
cp .env.example .env          # Set MONGODB_URI and JWT_SECRET
npm install && npm run seed

# 2. Start backend dev server (http://localhost:5000)
npm run dev

# 3. Frontend setup & dev server (http://localhost:5173) in a second terminal
cd ../client
cp .env.example .env
npm install && npm run dev
```

---

## Demo Login Credentials

Demo accounts can be created idempotently with `npm run seed` in `server/` (and displayed on `/login` in development or when `VITE_ENABLE_DEMO_CREDENTIALS=true`; see security details in [Backend + AI Guide](docs/backend-ai-guide.md)):

| Role | Email | Password | Access |
| :--- | :--- | :--- | :--- |
| **Marketing User** | `marketing@connected.edu` | `Marketing@123` | Full campaign planner, workflow, HITL, Asset Studio, and launch access |
| **Admissions Advisor** | `admissions@connected.edu` | `Admissions@123` | Blocked (`HTTP 403`) from planner endpoints and campaign routes |

> Production deployments keep `ENABLE_DEMO_ACCOUNTS="false"` in `render.yaml` unless explicitly enabled for reviewer evaluation.

---

## Testing & Build

- **Backend:** **63 tests passed** across 8 suites (`node --test tests/*.test.js --test-concurrency=2`, running offline via `mongodb-memory-server`).
- **Frontend:** **18 tests passed** (`8` draft persistence & INR formatting tests + `10` Campaign Workflow Progress Panel state tests) and Vite production build succeeded (`npm run build`).

```bash
# Backend integration tests (63 tests across 8 suites, offline via mongodb-memory-server)
cd campaign-planner/server && npm test -- --test-concurrency=2

# Frontend unit tests (18 tests) & production build
cd ../client && npm test && npm run build
```

---

## Documentation (`docs/`)

| Guide | Topic |
| :--- | :--- |
| [Frontend Guide](docs/frontend-guide.md) | React architecture, routing, Axios + cookies, `localStorage` draft persistence, and INR UI (Hinglish) |
| [Backend + AI Guide](docs/backend-ai-guide.md) | Express layers, Auth/RBAC, 9 Mongoose models, LangChain, LangGraph, HITL, Checkpointer, Memory, Asset Studio & Launch (Hinglish) |
| [Interview Preparation](docs/interview-preparation.md) | 30 repository-grounded Q&As (Hinglish + interview-ready English), Top 10 crash prep & study order |
