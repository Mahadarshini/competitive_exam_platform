# AI-Powered Competitive Exam Opportunity and Preparation Recommendation System

A full-stack B.Tech final-year project that helps aspirants discover examinations that may suit their stored eligibility, selected target exam, current preparation, syllabus overlap and timelines. **Exam dates are taken from official calendars and notifications where available; each exam shows its date source and when it was checked. Always confirm in the official notification.**

## Features

- JWT registration, login, logout, hashed passwords, and administrator access.
- Editable student profile: date of birth, category, PwBD/ex-servicemen status, gender, marital status, qualification and its status, degree, specialization, marks, Class 12 stream, attempts used and target exam.
- 27 central government exams (UPSC, SSC, IBPS, SBI, RBI, NABARD, SEBI, Railways, defence and others), each with a subject- and topic-wise syllabus.
- Exam explorer/detail pages, official-site links, date sources, deadline/opening notices and application statuses.
- Rule-based eligibility engine using each exam's latest official notification: exact age on the cut-off date, category/PwBD relaxations, qualification level, degree, stream and marks, final-year rules, attempt limits, gender and marital rules, and post- or academy-specific variants.
- TF-IDF + cosine syllabus comparison with subject- and topic-level overlap and preparation gaps.
- Preparation tracker built on a shared subject vocabulary, so progress in one exam's subjects counts towards every other exam that tests them.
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
│   ├── seed/exams.json       # exams, syllabi (subjects + topics) and dated cycles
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

## Exam data

`backend/seed/exams.json` holds every exam with its syllabus (subjects and topics) and its next-cycle dates, each with a date source (`official notification`, `official tentative calendar`, `news report of official calendar` or `not announced`), source URL and check date. On startup the API inserts missing exams. Existing exams are overwritten from the file only when its `revision` number is higher than the one already applied, so admin edits survive restarts. After editing the file, increase `revision`.

## Eligibility rules

Each exam in `backend/seed/exams.json` has an `eligibility` object taken from its latest official notification (source and URL included). The engine in `backend/app/eligibility.py` returns **Eligible**, **Eligible if conditions are met** (for example final-year students), **Profile incomplete** or **Not eligible**, with the result of every check. Age is calculated in completed months on the notification's cut-off date for the exam's next cycle; for CDS, NDA and AFCAT that date falls in the year after the exam. Exams with different rules per post or academy (CDS, NDA, AFCAT, SSC JE, IBPS SO…) are checked per variant. Admins can edit the rules as JSON; invalid rules are rejected.

Run the engine's tests with `pip install -r requirements-dev.txt` and `pytest` in `backend`.

## Recommendation algorithm

Every exam's syllabus is stored as subjects, each with topics. Subject names are shared across exams (for example *Indian Polity* is the same subject in UPSC CSE, SSC CGL and CAPF), so a student rates their preparation once per subject.

For every candidate exam, the API:

1. checks eligibility with the rules engine (35 points if eligible, 25 if eligible on conditions, 15 if the profile is incomplete);
2. fits a TF-IDF model (unigrams and bigrams) on the syllabi of the whole exam catalogue, so topics found in nearly every exam weigh less than distinctive ones;
3. calculates the cosine similarity between the target exam and the candidate, as a percentage;
4. compares subjects and topics with the target: shared subjects, shared topics within them, and subjects or topics only in the candidate;
5. computes preparation readiness: the average of the student's saved preparation over the candidate's subjects, with gaps (below 50%) and strengths (70% and above);
6. ranks the result using the eligibility points, 45% syllabus similarity, 20% preparation readiness and a timeline signal for open or upcoming applications.

The resulting reasons are constructed from those actual stored values. It does not claim live eligibility or current dates. Always verify the latest official notification.

## REST API

Key endpoint groups: `/api/auth`, `/api/users/me`, `/api/exams`, `/api/eligibility`, `/api/eligibility/{id}`, `/api/attempts`, `/api/similarity/{a}/{b}`, `/api/subjects`, `/api/preparation`, `/api/recommendations`, `/api/applications`, `/api/notifications`, and `/api/admin/exams`. Interactive API documentation is available at `http://localhost:8000/docs`.

## Testing

Run the frontend production check with `npm run build`. Start the API and visit `/api/health`; it should return `{"status":"ok"}`. Then register a user, fill profile and preparation, compare two exams, create a tracked application and test recommendations. Admin CRUD can be tested using the admin account configured in `.env`.

## Future enhancements

- Add a scheduled official-notification ingestion/review workflow rather than presenting external data as live.
- Enable Sentence Transformer embeddings behind a configurable model service.
- Add richer stored eligibility rules, correction/admit/result date tables, email notifications, tests, audit logging and role management.
