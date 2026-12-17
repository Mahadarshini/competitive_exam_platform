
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
    official_application_url VARCHAR(400)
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
    is_admin BOOLEAN DEFAULT FALSE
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
-- eligibility, syllabus_topics, important_dates,
-- recommendations, notifications.
