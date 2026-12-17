
-- PostgreSQL reference schema.
-- The FastAPI application creates equivalent tables automatically.

CREATE TABLE organizations (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) UNIQUE NOT NULL,
    website VARCHAR(255) DEFAULT ''
);

CREATE TABLE exams (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) UNIQUE NOT NULL,
    organization VARCHAR(120) NOT NULL,
    description TEXT NOT NULL,
    vacancies VARCHAR(80),
    qualification VARCHAR(180),
    min_age INT,
    max_age INT,
    requirements TEXT,
    application_start DATE,
    application_end DATE,
    exam_date DATE,
    salary VARCHAR(150),
    selection_process TEXT,
    syllabus TEXT NOT NULL,
    official_notification_url VARCHAR(400),
    official_application_url VARCHAR(400),
    cycle VARCHAR(120),
    date_status VARCHAR(80),
    date_source_url VARCHAR(400),
    date_notes TEXT,
    verified_on DATE,
    eligibility_rules JSON  -- structured rules from the official notification
);

-- One row per syllabus subject. Subject names are shared across exams so a
-- student's preparation in a subject counts towards every exam testing it.
CREATE TABLE exam_subjects (
    id SERIAL PRIMARY KEY,
    exam_id INT NOT NULL REFERENCES exams(id),
    position INT DEFAULT 0,
    subject VARCHAR(100) NOT NULL,
    topics JSON NOT NULL
);
CREATE INDEX ix_exam_subjects_exam_id ON exam_subjects (exam_id);

-- Holds the applied seed-file revision.
CREATE TABLE app_meta (
    key VARCHAR(80) PRIMARY KEY,
    value VARCHAR(255) NOT NULL
);

CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(120) NOT NULL,
    age INT,
    qualification VARCHAR(120),
    degree VARCHAR(120),
    specialization VARCHAR(120),
    graduation_year INT,
    state VARCHAR(80),
    target_exam_id INT REFERENCES exams(id),
    is_admin BOOLEAN DEFAULT FALSE,
    date_of_birth DATE,
    category VARCHAR(10),          -- GEN, EWS, OBC, SC, ST
    pwbd BOOLEAN,
    ex_serviceman BOOLEAN,
    gender VARCHAR(20),
    marital_status VARCHAR(20),
    nationality VARCHAR(40),
    qualification_status VARCHAR(20),  -- Completed / Final year
    percentage FLOAT,
    class12_stream VARCHAR(40)
);

-- Attempts used per attempt-limited exam group (e.g. UPSC CSE, SBI PO).
CREATE TABLE user_attempts (
    id SERIAL PRIMARY KEY,
    user_id INT REFERENCES users(id) ON DELETE CASCADE,
    "group" VARCHAR(80) NOT NULL,
    used INT NOT NULL DEFAULT 0
);

CREATE TABLE user_preparation (
    id SERIAL PRIMARY KEY,
    user_id INT REFERENCES users(id) ON DELETE CASCADE,
    subject VARCHAR(100) NOT NULL,
    percentage FLOAT NOT NULL
);

CREATE TABLE applications (
    id SERIAL PRIMARY KEY,
    user_id INT REFERENCES users(id) ON DELETE CASCADE,
    exam_id INT REFERENCES exams(id),
    status VARCHAR(40) NOT NULL
);

-- Logical modules represented by exam fields/API:
-- eligibility, exam_subjects (syllabus topics), important_dates,
-- recommendations, notifications.
