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

See [Backend + AI Guide](docs/backend-ai-guide.md) and [Frontend Guide](docs/frontend-guide.md) for detailed architecture and workflow diagrams.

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
| [Frontend Guide](docs/frontend-guide.md) | React architecture, routing, Axios + cookies, `localStorage` draft persistence, and INR UI (Hinglish) |
| [Backend + AI Guide](docs/backend-ai-guide.md) | Express layers, Auth/RBAC, 9 Mongoose models, LangChain, LangGraph, HITL, Checkpointer, Memory, Asset Studio & Launch (Hinglish) |
| [Interview Preparation](docs/interview-preparation.md) | 30 repository-grounded Q&As (Hinglish + interview-ready English), Top 10 crash prep & study order |
