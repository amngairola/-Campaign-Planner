# Connected University — EDMO 360 Campaign Planner

An AI-powered enrollment marketing campaign planning workspace built for **Connected University** across all 8 roadmap phases: secure RBAC authentication, campaign brief management, LangChain.js + Gemini channel recommendations, LangGraph.js workflow orchestration, Human-in-the-Loop (HITL) pause/resume approvals, short-term and long-term memory, structured Campaign Asset Studio, and idempotent simulated campaign launch.

---

## Key Features

- **Authentication & RBAC (Phase 1):** Email/password registration (locked to `MARKETING_USER`), login, logout, `bcrypt` password hashing, `HttpOnly` JWT cookies, Helmet + credentialed CORS, and strict backend enforcement isolating `ADMISSIONS_ADVISOR` accounts (`403 Forbidden`).
- **Campaign Management (Phase 2):** Full owner-scoped CRUD for university event briefs (`OPEN_HOUSE`, `WEBINAR`, `CAMPUS_TOUR`, `INFO_SESSION`, `ADMISSIONS_FAIR`, `WORKSHOP`), server-side validation, and responsive SaaS dashboard.
- **LangChain.js Recommendations (Phase 3):** Multi-provider recommendation engine (`AI_PROVIDER=llm` via Gemini + `withStructuredOutput` or offline `AI_PROVIDER=template` with automatic fallback), Zod validation, zero-budget rules for `ORGANIC`/`EMAIL`, paid-budget cap enforcement, and deterministic `Math.floor(budget / costPerRegistration)` math.
- **LangGraph.js Orchestration (Phase 4):** `StateGraph` + `Annotation.Root` pipeline (`loadCampaign -> loadMemory -> generateRecommendations -> calculateBudget -> validatePlan -> completePlanning`) with conditional error and validation edges.
- **Human-in-the-Loop Approval (Phase 5):** Real pause-and-resume using LangGraph `interrupt()` and `Command({ resume })`, persistent `MongooseCheckpointSaver`, persistent `thread_id` (`WorkflowRun`), and server-authored `AuditLog`.
- **Memory Integration (Phase 6):** Short-term workflow state in LangGraph checkpoints + long-term MongoDB `CampaignMemory` (`CAMPAIGN_CONTEXT`, `USER_PREFERENCE`, `PAST_DECISION`, `PERFORMANCE_INSIGHT`) injected as advisory context via `loadMemory` without overriding budgets, permissions, or approvals.
- **Campaign Asset Studio (Phase 7):** Structured JSON generation for channel-specific Ad Copy, Landing Page, and Registration Form (`CampaignAsset`) with versioned regeneration (`approvalHistory`), mandatory backend policy validations (Google Search `30`/`90` char limits, anti-guarantee checks, mandatory email consent), and live React previews.
- **Simulated Launch & Final Security (Phase 8):** Backend launch readiness gate requiring plan approval + all required assets approved & non-outdated, atomic idempotent `POST /api/campaigns/:id/launch` generating a unique `CU-EDMO360-...` reference, post-launch immutability locks, full lifecycle `AuditLog`, and a dedicated Launched Campaigns registry page.

---

## Tech Stack

- **Frontend:** React 19, Vite 6, Tailwind CSS v4, React Router v7, Axios (`withCredentials: true`)
- **Backend:** Node.js (ES Modules), Express.js, Mongoose (MongoDB), JWT (`jsonwebtoken`), `bcrypt`, `helmet`, `cors`, `cookie-parser`, `zod`
- **AI & Orchestration:** `langchain`, `@langchain/core`, `@langchain/google-genai` (Gemini), `@langchain/langgraph`, `@langchain/langgraph-checkpoint`
- **Testing:** Node.js built-in test runner (`node --test`), `supertest`, `mongodb-memory-server`

---

## System Architecture

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                     React + Vite Frontend (client/)                          │
│  Login / Register │ Dashboard │ Campaign Details │ Asset Studio │ Launched   │
└───────────────────────────────────────┬──────────────────────────────────────┘
                                        │ Axios (HttpOnly JWT Cookie, CORS)
┌───────────────────────────────────────▼──────────────────────────────────────┐
│                     Express API Server (server/)                             │
│  Helmet · CORS · Cookie Parser · authenticate() · authorize(MARKETING_USER)  │
├───────────────────────────────────────┬──────────────────────────────────────┤
│  LangGraph Orchestrator (ai/graph/)   │  AI Generators (ai/ & ai/assets/)    │
│  loadCampaign -> loadMemory           │  LangChain ChatGoogleGenerativeAI    │
│  -> generateRecommendations           │  + withStructuredOutput(Zod)         │
│  -> calculateBudget -> validatePlan   │  <-> Offline Template Fallback       │
│  -> awaitApproval [interrupt/Command] │                                      │
├───────────────────────────────────────┴──────────────────────────────────────┤
│                MongoDB / Atlas (via Mongoose)                                │
│  User · Campaign · Recommendation · CampaignMemory · CampaignAsset           │
│  WorkflowRun · LangGraphCheckpoint · LangGraphCheckpointWrite · AuditLog     │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## Folder Structure

```text
campaign-planner/
├── render.yaml                             # Backend deployment blueprint (Render)
├── README.md
├── client/                                 # React + Vite + Tailwind CSS frontend (feature-based)
│   ├── .env.example
│   ├── vercel.json                         # SPA routing rewrite for Vercel
│   ├── vite.config.js                      # Dev proxy (/api -> http://localhost:5000)
│   ├── tests/
│   │   └── draftStorage.test.js            # Form draft caching, TTL, isolation & security tests (7 tests)
│   └── src/
│       ├── main.jsx
│       ├── app/                            # App.jsx, AppRoutes.jsx (React.lazy route splitting), providers/
│       ├── components/
│       │   ├── common/                     # Alert, BrandLogo, ConfirmDialog, PageSkeleton, Spinner, StatusBadge
│       │   └── layout/                     # AuthLayout, DashboardLayout, ProtectedRoute
│       ├── features/
│       │   ├── auth/                       # components/, pages/, services/authApi.js
│       │   ├── campaigns/                  # components/CampaignForm, pages/, services/, utils/campaignFormatters.js
│       │   ├── recommendations/            # components/{RecommendationCard,RecommendationsSection}, services/
│       │   ├── workflow/                   # components/PlanApprovalSection, services/workflowApi.js
│       │   ├── memory/                     # components/CampaignMemorySection, services/memoryApi.js
│       │   ├── assets/                     # components/*Editor & AssetStudioSection, previews/, services/
│       │   └── launch/                     # components/CampaignLaunchSection, pages/LaunchedCampaignsPage, services/
│       ├── hooks/                          # useDraftStorage.js, usePersistentForm.js
│       ├── lib/                            # apiClient.js, draftStorage.js
│       └── styles/                         # index.css
└── server/                                 # Node.js + Express + Mongoose backend
    ├── .env.example
    ├── Dockerfile
    ├── tests/
    │   ├── authAndRbac.test.js             # Phase 1: Auth & RBAC (9 tests)
    │   ├── campaigns.test.js               # Phase 2: Campaign CRUD & ownership (9 tests)
    │   ├── recommendations.test.js         # Phase 3: LangChain AI & Zod validation (8 tests)
    │   ├── workflow.test.js                # Phase 4: LangGraph workflow & routing (8 tests)
    │   ├── hitl.test.js                    # Phase 5: HITL interrupt/Command & persistence (8 tests)
    │   ├── memory.test.js                  # Phase 6: Long-term memory & isolation (6 tests)
    │   ├── assets.test.js                  # Phase 7: Asset Studio & approval rules (5 tests)
    │   └── launch.test.js                  # Phase 8: Launch readiness, idempotency & security (7 tests)
    └── src/
        ├── ai/
        │   ├── assets/                     # assetSchemas.js, assetPrompts.js, assetGenerator.js,
        │   │                               # assetTemplateGenerator.js, assetLlmGenerator.js
        │   ├── generators/                 # generatorInterface.js, templateGenerator.js, llmGenerator.js
        │   ├── graph/                      # state.js, nodes.js, edges.js, checkpointer.js, campaignGraph.js
        │   ├── utils/                      # briefFormatting.js
        │   ├── llm.js
        │   ├── prompts.js
        │   └── schemas.js
        ├── config/                         # env.js, db.js
        ├── controllers/                    # authController, plannerController, campaignController,
        │                                   # recommendationController, workflowController, memoryController,
        │                                   # assetController, launchController
        ├── middleware/                     # authMiddleware.js, errorMiddleware.js
        ├── models/                         # User, Campaign, Recommendation, WorkflowCheckpoint,
        │                                   # WorkflowRun, AuditLog, CampaignMemory, CampaignAsset
        ├── routes/                         # authRoutes.js, plannerRoutes.js, campaignRoutes.js
        ├── services/                       # authService, campaignService, recommendationService,
        │                                   # workflowService, auditService, memoryService, assetService, launchService
        ├── utils/                          # asyncHandler.js, roles.js, campaignConstants.js,
        │                                   # memoryConstants.js, jwt.js, errors.js, seed.js
        └── validators/                     # authValidator.js, campaignValidator.js,
                                            # memoryValidator.js, recommendationValidator.js
```

---

## Database Models

- **`User`:** `name`, `email` (unique), `password` (bcrypt-hashed, `select: false`), `role` (`MARKETING_USER` | `ADMISSIONS_ADVISOR`), `createdAt`.
- **`Campaign`:** `title`, `eventType`, `program`, `eventDate`, `eventTime`, `audience`, `registrationGoal`, `paidBudget`, `createdBy`, `status` (`DRAFT` | `PLANNING` | `APPROVED` | `LAUNCHED`), `launchStatus` (`NOT_LAUNCHED` | `LAUNCHED`), `launchedAt`, `launchedBy`, `launchReference` (sparse unique), `createdAt`, `updatedAt`.
- **`Recommendation`:** `campaignId`, `createdBy`, `channel`, `audience`, `reason`, `budget`, `costPerRegistration`, `estimatedRegistrations`, `selected`, `approved`, `provider`.
- **`LangGraphCheckpoint` & `LangGraphCheckpointWrite`:** Serialized LangGraph state & pending writes keyed by `(threadId, checkpointNs, checkpointId)`.
- **`WorkflowRun`:** `threadId` (unique), `campaignId`, `createdBy`, `workflowStatus`, `approvalDecision`, `approvedBy`, `approvedAt`, `rejectedBy`, `rejectedAt`, `rejectionReason`, `pendingPlan`, `validationErrors`.
- **`AuditLog`:** `userId`, `campaignId`, `action`, `decision`, `details`, `timestamp`.
- **`CampaignMemory`:** `userId`, optional `campaignId`, `memoryType` (`CAMPAIGN_CONTEXT` | `USER_PREFERENCE` | `PAST_DECISION` | `PERFORMANCE_INSIGHT`), `content`, `metadata`, `createdAt`, `updatedAt`.
- **`CampaignAsset`:** `campaignId`, `userId`, `assetType` (`AD_COPY` | `LANDING_PAGE` | `REGISTRATION_FORM`), `channel`, `content`, `status` (`DRAFT` | `APPROVED`), `version`, `approvedAt`, `approvedBy`, `approvalHistory`, `provider`.

---

## API Endpoints

### Authentication & Health

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Service health check |
| `POST` | `/api/auth/register` | Public (`MARKETING_USER` only) | Register user, hash password, set HttpOnly cookie |
| `POST` | `/api/auth/login` | Public | Authenticate user and set HttpOnly JWT cookie |
| `POST` | `/api/auth/logout` | Public | Clear JWT cookie |
| `GET` | `/api/auth/me` | Authenticated | Get sanitized user profile |
| `GET` | `/api/planner/dashboard` | `MARKETING_USER` | Protected planner test endpoint (`403` for advisor) |

### Campaigns, Workflow, Memory, Assets & Launch (`MARKETING_USER` + Owner-Only)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/campaigns` | Create campaign brief (`DRAFT`, `NOT_LAUNCHED`) |
| `GET` | `/api/campaigns` | List campaigns owned by current user |
| `GET` | `/api/campaigns/launched` | List launched campaigns owned by current user |
| `GET` | `/api/campaigns/:id` | Get owned campaign details |
| `PATCH` | `/api/campaigns/:id` | Update brief (blocked if `LAUNCHED`; resets prior approval if `APPROVED`) |
| `DELETE` | `/api/campaigns/:id` | Delete campaign and linked resources (blocked if `LAUNCHED`) |
| `POST` | `/api/campaigns/:id/recommendations/generate` | Generate & save 4–6 validated channel recommendations |
| `GET` | `/api/campaigns/:id/recommendations` | Fetch saved recommendations and budget summary |
| `PATCH` | `/api/campaigns/:id/recommendations/:recommendationId` | Toggle selection or edit budget within cap (blocked if `APPROVED`/`LAUNCHED`) |
| `POST` | `/api/campaigns/:id/workflow/run` | Execute LangGraph workflow (`requireApproval: true` pauses via `interrupt()`) |
| `POST` | `/api/campaigns/:id/workflow/approve` | Resume paused `thread_id` with `Command` (`APPROVED`), verify plan, update DB |
| `POST` | `/api/campaigns/:id/workflow/reject` | Resume paused `thread_id` with `Command` (`REJECTED`), revert to `DRAFT` |
| `GET` | `/api/campaigns/:id/workflow/status` | Get latest `WorkflowRun`, recommendations, and audit trail |
| `POST` | `/api/campaigns/:id/memories` | Save long-term `CampaignMemory` record |
| `GET` | `/api/campaigns/:id/memories` | Retrieve and search user-scoped memories |
| `POST` | `/api/campaigns/:id/assets/generate` | Generate Ad Copy, Landing Page, and Registration Form (requires `APPROVED` plan) |
| `GET` | `/api/campaigns/:id/assets` | List campaign assets with server-evaluated `validationErrors` |
| `PATCH` | `/api/campaigns/:id/assets/:assetId` | Update draft asset (`409` if `APPROVED` or `LAUNCHED`) |
| `POST` | `/api/campaigns/:id/assets/:assetId/regenerate` | Create `version + 1` `DRAFT` preserving `approvalHistory` (`409` if `LAUNCHED`) |
| `POST` | `/api/campaigns/:id/assets/:assetId/approve` | Run mandatory server validations and approve asset |
| `GET` | `/api/campaigns/:id/launch/readiness` | Evaluate launch readiness, approved/pending counts, and blockers |
| `POST` | `/api/campaigns/:id/launch` | Idempotent simulated launch (`CU-EDMO360-YYYYMMDD-XXXXXXXX`) |
| `GET` | `/api/campaigns/:id/audit-logs` | Retrieve owner-scoped `AuditLog` entries for the campaign |

---

## Workflow, HITL, Memory, Asset & Launch Design

- **Authentication & RBAC:** `authenticate` verifies the `HttpOnly` JWT cookie and loads the authoritative user record from MongoDB. `authorize(ROLES.MARKETING_USER)` protects `/api/planner/*` and `/api/campaigns/*`. `ADMISSIONS_ADVISOR` accounts always receive `403`.
- **LangChain.js + LangGraph.js:** `campaignGraph` runs `loadCampaign -> loadMemory -> generateRecommendations -> calculateBudget -> validatePlan -> (awaitApproval | completePlanning)`. Financial calculations (`Math.floor(budget / costPerRegistration)`) and budget caps are computed deterministically in JavaScript.
- **HITL Approval:** `awaitApproval` calls LangGraph's `interrupt(pendingPlan)` backed by `MongooseCheckpointSaver` (`LangGraphCheckpoint` + `LangGraphCheckpointWrite`). `approve` and `reject` verify the checkpoint has an active interrupt and resume the exact `thread_id` with `new Command({ resume })`.
- **Short-Term vs. Long-Term Memory:** Short-term memory uses LangGraph checkpoints keyed by `thread_id`; long-term memory uses `CampaignMemory` indexed by `(userId, memoryType)` and `(userId, campaignId)` as advisory context only.
- **Asset Studio & Validation:** Generates structured JSON only (never raw HTML/code). Approval blocks Google Search headlines `> 30` chars, descriptions `> 90` chars, guaranteed-admission/outcome promises, missing required fields, or missing mandatory email consent.
- **Simulated Launch:** `launchCampaign` requires `campaign.status === 'APPROVED'`, an approved `WorkflowRun`, all required assets (`AD_COPY` per selected channel, `LANDING_PAGE`, `REGISTRATION_FORM`) in `APPROVED` status, valid content, and non-outdated `approvedAt` timestamps. Atomic `findOneAndUpdate` ensures idempotency and prevents duplicate launches.

---

## Environment Variables

**Backend (`campaign-planner/server/.env`):**

| Variable | Description | Example / Default |
| :--- | :--- | :--- |
| `PORT` | Express API port | `5000` |
| `NODE_ENV` | `development`, `test`, or `production` | `development` |
| `MONGODB_URI` | MongoDB or MongoDB Atlas connection string | `mongodb://127.0.0.1:27017/edmo360_campaign_planner` |
| `JWT_SECRET` | Cryptographic secret for signing JWTs | *(required random secret)* |
| `JWT_EXPIRES_IN` | Token lifetime | `1d` |
| `COOKIE_NAME` | HttpOnly auth cookie name | `edmo360_token` |
| `CLIENT_URL` | Allowed CORS frontend origin | `http://localhost:5173` |
| `AI_PROVIDER` | `template` (offline) or `llm` (Gemini) | `template` |
| `GEMINI_API_KEY` | Google Gemini API key (optional) | *(keep secret, never commit)* |
| `GEMINI_MODEL` | Gemini model ID | `gemini-2.5-flash` |

**Frontend (`campaign-planner/client/.env`):**

| Variable | Description | Example / Default |
| :--- | :--- | :--- |
| `VITE_API_URL` | Backend `/api` base URL | `/api` (dev) or `https://your-api.onrender.com/api` (prod) |

---

## Local Setup (5 Commands)

Copy `campaign-planner/server/.env.example` to `campaign-planner/server/.env` (with a local MongoDB or Atlas `MONGODB_URI`), then run:

```bash
cd campaign-planner/server && npm install && npm run seed
npm run dev
cd ../client && npm install && npm run dev
```

*(PowerShell note: replace `&&` with `;` in Windows PowerShell 5.1.)*

Seeded accounts (default password `ConnectedU#2026`):
- `marketing@connected.edu` (`MARKETING_USER`)
- `admissions@connected.edu` (`ADMISSIONS_ADVISOR`)

---

## Testing & Build

```bash
cd campaign-planner/server && npm test
cd ../client && npm test && npm run build
```

All backend integration tests use `mongodb-memory-server` and run offline without requiring an external MongoDB daemon. Frontend unit tests verify versioned `localStorage` draft storage, expiration, malformed-JSON recovery, campaign isolation, and stripping of approval/sensitive keys.

---

## Deployment Instructions (MongoDB Atlas + Render + Vercel)

1. **MongoDB Atlas:** Create an M0/dedicated cluster, add a database user, allow network access (`0.0.0.0/0` or Render egress IPs), and copy the `mongodb+srv://...` connection string.
2. **Backend (Render via `render.yaml` or Docker via `server/Dockerfile`):**
   - Connect the repository to Render using `campaign-planner/render.yaml` (root directory `server`, health check `/api/health`).
   - Set `MONGODB_URI`, `CLIENT_URL` (your Vercel frontend URL), and optionally `AI_PROVIDER=llm` + `GEMINI_API_KEY`.
   - `NODE_ENV=production` automatically enables `Secure` and `SameSite=None` on the HttpOnly JWT cookie for cross-origin HTTPS requests.
3. **Frontend (Vercel via `client/vercel.json`):**
   - Import `campaign-planner/client` in Vercel (framework preset `Vite`, build command `npm run build`, output directory `dist`).
   - Set `VITE_API_URL=https://<your-render-service>.onrender.com/api` and deploy (`vercel.json` handles SPA client-side routing).

---

## AI Tools Used

- **LangChain.js** (`langchain`, `@langchain/core`, `@langchain/google-genai`) for structured prompt templates and Gemini JSON schema output (`withStructuredOutput`).
- **LangGraph.js** (`@langchain/langgraph`, `@langchain/langgraph-checkpoint`) for stateful workflow orchestration, conditional edges, `interrupt()` / `Command` HITL execution, and persistent MongoDB checkpointing.
- **Zod** for strict runtime schema validation across recommendations and generated campaign assets.

---

## Known Limitations & Future Improvements

- **Simulated Launch Only:** Launch generates an internal simulated reference (`CU-EDMO360-...`) and does not connect to Meta, LinkedIn, or Google Ads APIs.
- **Keyword/Metadata Memory Search:** Long-term `CampaignMemory` uses MongoDB compound indexes and case-insensitive regex rather than vector embeddings.
- **Single-User Campaign Ownership:** Campaigns are scoped to the creating `MARKETING_USER`; team/multi-reviewer roles and ad-platform webhooks are future enhancements.
