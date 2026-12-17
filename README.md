# Connected University — EDMO 360 Campaign Planner

An AI-powered university enrollment campaign planner built on the **MERN** stack (**MongoDB, Express, React, Node.js**) with **LangChain.js** structured generation, **LangGraph.js** stateful workflow orchestration, persistent **Human-in-the-Loop (HITL)** approvals, **short-term + long-term memory**, **Campaign Asset Studio** compliance checks, and an **idempotent simulated launch** workflow. All campaign budgets and estimates are denominated in **Indian Rupees (INR / ₹)** (e.g. `₹1,70,000`).

---

## Live Deployment

- **Frontend App:** `https://your-vercel-app.vercel.app` *(placeholder — replace with deployed Vercel URL)*
- **Backend API:** `https://your-render-api.onrender.com/api/health` *(placeholder — replace with deployed Render URL)*

---

## Screenshots

> Add screenshots from your running workspace under `docs/screenshots/` and link them below:
> - Dashboard & INR Campaign Summary (`screenshots/dashboard.png`)
> - LangGraph Recommendations & HITL Approval (`screenshots/workflow-hitl.png`)
> - Campaign Asset Studio & Live Preview (`screenshots/asset-studio.png`)

---

## Main Features

- **Role-Based Access Control (JWT HttpOnly Cookies):** Separates `MARKETING_USER` (full planning workflow) from `ADMISSIONS_ADVISOR` (`HTTP 403` blocked on planner APIs and routes).
- **Campaign Brief Management (INR):** Grouped React forms with server validation, `en-IN` rupee formatting (`₹1,70,000`), and ownership enforcement.
- **LangChain.js Recommendations:** Generates 4–6 channel recommendations via Gemini (`withStructuredOutput` + Zod) when configured, falling back automatically to an offline template generator.
- **LangGraph.js Orchestration & HITL:** Stateful workflow graph (`loadCampaign → loadMemory → generateRecommendations → calculateBudget → validatePlan → awaitApproval → completePlanning`) with `interrupt()` / `Command` pause-and-resume stored in MongoDB checkpoints.
- **Memory & Asset Studio:** User-scoped `CampaignMemory`, structured **Ad Copy**, **Landing Page**, and **Registration Form** JSON generation/previews, Google Search 30/90 char and consent validation, plus asset approval versioning.
- **Simulated Launch & Audit Trail:** Server-gated idempotent launches (`CU-EDMO360-YYYYMMDD-XXXXXXXX`) and tamper-resistant `AuditLog` tracking.
- **Resilient Draft Persistence:** Versioned `localStorage` drafts preserve unsaved form/recommendation/asset/memory edits across refreshes without exposing passwords, tokens, or approval flags.

---

## Tech Stack

- **Frontend:** React 19, Vite 6, React Router 7, Axios, Tailwind CSS 4
- **Backend:** Node.js (ESM), Express 4, Mongoose 8, JWT, bcrypt, Helmet, CORS, Zod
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

See [02 · Architecture](docs/02-architecture.md) for sequence diagrams of every workflow.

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

Demo accounts can be created idempotently with `npm run seed` in `server/` (and displayed on `/login` in development or when `VITE_ENABLE_DEMO_CREDENTIALS=true`; see security details in [07 · Authentication & RBAC](docs/07-authentication-and-rbac.md)):

| Role | Email | Password | Access |
| :--- | :--- | :--- | :--- |
| **Marketing User** | `marketing@connected.edu` | `Marketing@123` | Full campaign planner, workflow, HITL, Asset Studio, and launch access |
| **Admissions Advisor** | `admissions@connected.edu` | `Admissions@123` | Blocked (`HTTP 403`) from planner endpoints and campaign routes |

> Production deployments keep `ENABLE_DEMO_ACCOUNTS="false"` in `render.yaml` unless explicitly enabled for reviewer evaluation.

---

## Testing & Build

```bash
# Backend integration tests (61 tests across 8 suites, offline via mongodb-memory-server)
cd campaign-planner/server && npm test -- --test-concurrency=2

# Frontend unit tests (8 tests) & production build
cd ../client && npm test && npm run build
```

---

## Documentation (`docs/`)

| Guide | Topic |
| :--- | :--- |
| [01 · Project Overview](docs/01-project-overview.md) | Purpose, users, features, tech stack, and end-to-end journey |
| [02 · Architecture](docs/02-architecture.md) | Layer responsibilities and 8 Mermaid architecture/sequence diagrams |
| [03 · Project Structure](docs/03-project-structure.md) | Complete frontend & backend file-by-file map and imports |
| [04 · Frontend Guide](docs/04-frontend-guide.md) | Feature architecture, lazy routing, Context, `localStorage` draft caching, INR UI |
| [05 · Backend Guide](docs/05-backend-guide.md) | Express layers, auth/RBAC, ownership checks, error handling, request lifecycle |
| [06 · Database Design](docs/06-database-design.md) | All 9 Mongoose models, ER diagram, indexes, and schema validation |
| [07 · Authentication & RBAC](docs/07-authentication-and-rbac.md) | JWT HttpOnly cookies, bcrypt, demo account seeding & production guard |
| [08 · Campaign Planning Flow](docs/08-campaign-planning-flow.md) | Campaign CRUD, INR budget allocations, registration math, and draft flows |
| [09 · AI & LangChain.js](docs/09-ai-and-langchain.md) | Generator interface, Gemini `withStructuredOutput`, Zod schemas, offline fallback |
| [10 · LangGraph Workflow](docs/10-langgraph-workflow.md) | `CampaignWorkflowState`, all 7 nodes, conditional edges, compiled graphs |
| [11 · Human-in-the-Loop](docs/11-human-in-the-loop.md) | `interrupt()`, `Command`, `MongooseCheckpointSaver`, `thread_id`, approve/reject |
| [12 · Memory System](docs/12-memory-system.md) | Short-term checkpoints vs. long-term `CampaignMemory` and guardrails |
| [13 · Campaign Asset Studio](docs/13-asset-studio.md) | Ad Copy, Landing Page, Registration Form generation, previews, and versioning |
| [14 · Validation & Approval](docs/14-validation-and-approval.md) | Domain validators, Google Search 30/90 rules, banned claims, email consent |
| [15 · Simulated Launch](docs/15-simulated-launch.md) | Readiness checks, outdated-approval detection, atomic idempotent launch, audit logs |
| [16 · API Reference](docs/16-api-reference.md) | Every endpoint with auth, roles, payloads, success shapes, and error codes |
| [17 · Testing Guide](docs/17-testing-guide.md) | Suite breakdown, test commands, concurrency tips, and adding new tests |
| [18 · Deployment Guide](docs/18-deployment-guide.md) | Local setup, env vars, Atlas, Render, Vercel, demo deployment flag, troubleshooting |
| [19 · Design Decisions & Alternatives](docs/19-design-decisions-and-alternatives.md) | 11 key architectural trade-offs and scaling thresholds |
| [20 · Interview Preparation](docs/20-interview-preparation.md) | 16 architecture & security Q&As linked to actual source files |
