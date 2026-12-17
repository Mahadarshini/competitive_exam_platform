# AI-Powered Competitive Exam Opportunity and Preparation Recommendation System

A full-stack B.Tech final-year project that helps aspirants discover examinations that may suit their stored eligibility, selected target exam, current preparation, syllabus overlap and timelines. **All bundled exam dates, vacancies and descriptions are clearly sample/curated demo data, not live notifications.**

## Features

- JWT registration, login, logout, hashed passwords, and administrator access.
- Editable student profile: age, qualification, degree, specialization, graduation year, state and target exam.
- 12 seeded major exams (RBI Grade B, SEBI Grade A, NABARD Grade A, SBI PO, IBPS PO, SSC CGL/CHSL, UPSC CSE/CDS, RRB NTPC, LIC AAO, ESIC UDC).
- Exam explorer/detail pages, official-site links, seed-date notices and application statuses.
- Rule-based eligibility screen with mandatory official-notification disclaimer.
- TF-IDF + cosine syllabus comparison, common topics and preparation gaps.
- Explainable recommendations using stored profile eligibility, target syllabus similarity, saved subject progress and timeline signal.
- Recharts preparation dashboard, notifications, and admin create/edit/delete exam management.

## Technologies and architecture

React + Vite + Tailwind CSS + React Router + Axios + Recharts forms the client. FastAPI is the REST API. SQLAlchemy supports PostgreSQL in production and SQLite as a zero-setup local demo fallback. Python uses scikit-learn TF-IDF and cosine similarity; the optional `sentence-transformers` extension is documented in `backend/ai/README.md`.

`React UI → FastAPI REST API → SQLAlchemy → PostgreSQL (or SQLite demo)`

## Folder structure

```
competitive-exam-platform/
├── frontend/                 # Vite React UI
├── backend/
│   ├── app/main.py           # API, models, engines and endpoints
│   ├── seed/exams.json       # clearly marked sample data
│   └── ai/README.md
├── database/schema.sql       # PostgreSQL reference schema
├── .env.example
└── README.md
```

## Prerequisites

- Python 3.10+ and Node.js 18+
- PostgreSQL 14+ for the full database deployment (optional for quick demo)

## Installation and environment setup

1. Extract the ZIP and open `competitive-exam-platform` in VS Code.
2. In `backend`, copy `.env.example` to `.env`; set a long `SECRET_KEY`, PostgreSQL URL, and safe admin password. Never use the sample values in a deployed app.
3. For the easiest first run, set `DATABASE_URL=sqlite:///./competitive_exam.db`. It creates a local database automatically.
4. For PostgreSQL create a database, for example `CREATE DATABASE competitive_exam_db;`, then set:
   `DATABASE_URL=postgresql+psycopg://postgres:YOUR_PASSWORD@localhost:5432/competitive_exam_db`
   The application auto-creates tables. `database/schema.sql` is included for inspection/manual initialization.
5. Backend setup:
   ```bash
   cd backend
   python -m venv .venv
   # Windows: .venv\Scripts\activate
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8000
   ```
6. Frontend setup in another terminal:
   ```bash
   cd frontend
   npm install
   # Copy .env.example to .env; VITE_API_URL=http://localhost:8000/api
   npm run dev
   ```
7. Open the URL printed by Vite, normally `http://localhost:5173`.

## Admin and sample users

On initial startup, an admin is created from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env`. Login with those values and open **Admin** in the sidebar. There is deliberately no pre-created ordinary user; register through the UI, complete the profile, choose RBI Grade B, add subject percentages, and visit Recommendations. This demonstrates the full intended student flow without bundled user credentials.

## Recommendation algorithm

For every candidate exam, the API:

1. checks profile age and whether a degree has been stored against saved baseline rules;
2. vectorizes the target and candidate syllabus using TF-IDF (terms common across both are weighted less);
3. calculates cosine similarity, converting it to a percentage;
4. finds shared syllabus terms, averages saved preparation scores for them, and identifies candidate-only terms;
5. ranks the result using eligibility, 45% syllabus similarity, 20% preparation overlap and a small open-application timeline signal.

The resulting reasons are constructed from those actual stored values. It does not claim live eligibility or current dates. Always verify the latest official notification.

## REST API

Key endpoint groups: `/api/auth`, `/api/users/me`, `/api/exams`, `/api/eligibility/{id}`, `/api/similarity/{a}/{b}`, `/api/preparation`, `/api/recommendations`, `/api/applications`, `/api/notifications`, and `/api/admin/exams`. Interactive API documentation is available at `http://localhost:8000/docs`.

## Testing

Run the frontend production check with `npm run build`. Start the API and visit `/api/health`; it should return `{"status":"ok"}`. Then register a user, fill profile and preparation, compare two exams, create a tracked application and test recommendations. Admin CRUD can be tested using the admin account configured in `.env`.

## Future enhancements

- Add a scheduled official-notification ingestion/review workflow rather than presenting external data as live.
- Enable Sentence Transformer embeddings behind a configurable model service.
- Add richer stored eligibility rules, correction/admit/result date tables, email notifications, tests, audit logging and role management.
