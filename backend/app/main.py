
"""FastAPI API for the Competitive Exam Platform."""

import json
import os
from datetime import date, datetime, timedelta
from typing import Literal, Optional

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    create_engine,
    inspect,
    select,
    text,
)
from sqlalchemy.orm import (
    DeclarativeBase,
    Mapped,
    Session,
    mapped_column,
    relationship,
    sessionmaker,
)
from dotenv import load_dotenv
from passlib.context import CryptContext
from jose import JWTError, jwt
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app import eligibility as elig


# --------------------------------------------------
# CONFIGURATION
# --------------------------------------------------

BACKEND_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..")
)

# Settings come from backend/.env. Real environment variables win.
load_dotenv(os.path.join(BACKEND_DIR, ".env"))

DEFAULT_SECRET_KEYS = {
    "development-only-change-me",
    "replace_with_a_long_random_secret",
}
DEFAULT_ADMIN_PASSWORD = "ChangeThisAdminPassword123!"

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "sqlite:///./competitive_exam.db",
)
SECRET_KEY = os.getenv(
    "SECRET_KEY",
    "development-only-change-me",
)
ALGORITHM = "HS256"

pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False}
    if DATABASE_URL.startswith("sqlite")
    else {},
)

SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
)

oauth = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

SEED_DIR = os.path.join(BACKEND_DIR, "seed")


SEED_FILE = os.path.join(SEED_DIR, "exams.json")

# Legacy preparation subject names mapped to the shared subject names.
SUBJECT_ALIASES = {
    "finance": "Finance and Management",
    "english language": "English",
    "general intelligence and reasoning": "Reasoning",
    "mathematics": "Quantitative Aptitude",
}


# --------------------------------------------------
# DATABASE MODELS
# --------------------------------------------------

class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    name: Mapped[str] = mapped_column(String(120))
    age: Mapped[Optional[int]] = mapped_column(
        Integer, nullable=True
    )
    qualification: Mapped[str] = mapped_column(
        String(120), default=""
    )
    degree: Mapped[str] = mapped_column(
        String(120), default=""
    )
    specialization: Mapped[str] = mapped_column(
        String(120), default=""
    )
    graduation_year: Mapped[Optional[int]] = mapped_column(
        Integer, nullable=True
    )
    state: Mapped[str] = mapped_column(
        String(80), default=""
    )
    target_exam_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("exams.id"), nullable=True
    )
    is_admin: Mapped[bool] = mapped_column(
        Boolean, default=False
    )

    # Eligibility details (added in step 2; ensure_columns adds them).
    date_of_birth: Mapped[Optional[date]] = mapped_column(
        Date, nullable=True
    )
    category: Mapped[Optional[str]] = mapped_column(
        String(10), nullable=True
    )
    pwbd: Mapped[Optional[bool]] = mapped_column(
        Boolean, nullable=True
    )
    ex_serviceman: Mapped[Optional[bool]] = mapped_column(
        Boolean, nullable=True
    )
    gender: Mapped[Optional[str]] = mapped_column(
        String(20), nullable=True
    )
    marital_status: Mapped[Optional[str]] = mapped_column(
        String(20), nullable=True
    )
    nationality: Mapped[Optional[str]] = mapped_column(
        String(40), nullable=True
    )
    qualification_status: Mapped[Optional[str]] = mapped_column(
        String(20), nullable=True
    )
    percentage: Mapped[Optional[float]] = mapped_column(
        Float, nullable=True
    )
    class12_stream: Mapped[Optional[str]] = mapped_column(
        String(40), nullable=True
    )


class UserAttempt(Base):
    """Attempts a user has used, per attempt group (e.g. UPSC CSE/IFS)."""

    __tablename__ = "user_attempts"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"), index=True
    )
    group: Mapped[str] = mapped_column(String(80))
    used: Mapped[int] = mapped_column(Integer, default=0)


class Organization(Base):
    __tablename__ = "organizations"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(
        String(120), unique=True
    )
    website: Mapped[str] = mapped_column(
        String(255), default=""
    )


class Exam(Base):
    __tablename__ = "exams"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(
        String(150), unique=True
    )
    organization: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(Text)

    vacancies: Mapped[str] = mapped_column(
        String(80),
        default="See official notification",
    )
    qualification: Mapped[str] = mapped_column(
        String(180),
        default="Bachelor degree",
    )

    # Unknown age limits use defaults in this existing schema.
    # The seeder must omit these fields when JSON values are null.
    min_age: Mapped[int] = mapped_column(
        Integer, default=21
    )
    max_age: Mapped[int] = mapped_column(
        Integer, default=30
    )

    requirements: Mapped[str] = mapped_column(
        Text, default=""
    )

    application_start: Mapped[Optional[date]] = mapped_column(
        Date, nullable=True
    )
    application_end: Mapped[Optional[date]] = mapped_column(
        Date, nullable=True
    )
    exam_date: Mapped[Optional[date]] = mapped_column(
        Date, nullable=True
    )

    salary: Mapped[str] = mapped_column(
        String(150), default="As per notification"
    )
    selection_process: Mapped[str] = mapped_column(
        Text, default="Prelims, Mains, Interview"
    )
    syllabus: Mapped[str] = mapped_column(Text)

    official_notification_url: Mapped[str] = mapped_column(
        String(400), default=""
    )
    official_application_url: Mapped[str] = mapped_column(
        String(400), default=""
    )

    # Where the dates come from. Added after the first release, so
    # ensure_columns() adds them to existing databases.
    cycle: Mapped[Optional[str]] = mapped_column(
        String(120), nullable=True
    )
    date_status: Mapped[Optional[str]] = mapped_column(
        String(80), nullable=True
    )
    date_source_url: Mapped[Optional[str]] = mapped_column(
        String(400), nullable=True
    )
    date_notes: Mapped[Optional[str]] = mapped_column(
        Text, nullable=True
    )
    verified_on: Mapped[Optional[date]] = mapped_column(
        Date, nullable=True
    )

    # Structured rules from the official notification; see eligibility.py.
    eligibility_rules: Mapped[Optional[dict]] = mapped_column(
        JSON, nullable=True
    )

    subjects: Mapped[list["ExamSubject"]] = relationship(
        order_by="ExamSubject.position",
        cascade="all, delete-orphan",
        lazy="selectin",
    )


class ExamSubject(Base):
    """One syllabus subject of an exam, with its topics.

    Subject names are shared across exams, which is what links a student's
    preparation in one exam to every other exam that tests the subject.
    """

    __tablename__ = "exam_subjects"

    id: Mapped[int] = mapped_column(primary_key=True)
    exam_id: Mapped[int] = mapped_column(
        ForeignKey("exams.id"), index=True
    )
    position: Mapped[int] = mapped_column(Integer, default=0)
    subject: Mapped[str] = mapped_column(String(100))
    topics: Mapped[list] = mapped_column(JSON, default=list)


class AppMeta(Base):
    __tablename__ = "app_meta"

    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    value: Mapped[str] = mapped_column(String(255))


class Preparation(Base):
    __tablename__ = "user_preparation"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    subject: Mapped[str] = mapped_column(String(100))
    percentage: Mapped[float] = mapped_column(Float)


class Application(Base):
    __tablename__ = "applications"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    exam_id: Mapped[int] = mapped_column(ForeignKey("exams.id"))
    status: Mapped[str] = mapped_column(
        String(40), default="Interested"
    )


# --------------------------------------------------
# REQUEST SCHEMAS
# --------------------------------------------------

class Register(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    name: str = Field(min_length=2)


class Login(BaseModel):
    email: EmailStr
    password: str


class Profile(BaseModel):
    name: str
    age: Optional[int] = None
    date_of_birth: Optional[date] = None
    category: Optional[Literal["GEN", "EWS", "OBC", "SC", "ST"]] = None
    pwbd: bool = False
    ex_serviceman: bool = False
    gender: Optional[Literal["Male", "Female", "Transgender"]] = None
    marital_status: Optional[Literal["Unmarried", "Married", "Other"]] = None
    nationality: Optional[Literal["Indian", "Other"]] = None
    qualification: str = ""
    qualification_status: Optional[Literal["Completed", "Final year"]] = None
    degree: str = ""
    specialization: str = ""
    percentage: Optional[float] = Field(default=None, ge=0, le=100)
    class12_stream: Optional[str] = None
    graduation_year: Optional[int] = None
    state: str = ""
    target_exam_id: Optional[int] = None


class AttemptIn(BaseModel):
    group: str
    used: int = Field(ge=0, le=50)


class PrepItem(BaseModel):
    subject: str
    percentage: float = Field(ge=0, le=100)


class AppInput(BaseModel):
    exam_id: int
    status: str


class SubjectIn(BaseModel):
    subject: str = Field(min_length=1, max_length=100)
    topics: list[str] = []


class ExamIn(BaseModel):
    name: str
    organization: str
    description: str
    vacancies: str = "See official notification"
    qualification: str = "Bachelor degree"
    min_age: int = 21
    max_age: int = 30
    requirements: str = ""
    application_start: Optional[date] = None
    application_end: Optional[date] = None
    exam_date: Optional[date] = None
    salary: str = "As per notification"
    selection_process: str = "Prelims, Mains, Interview"
    # Free-text syllabus, used only when no subjects are given.
    syllabus: str = ""
    subjects: Optional[list[SubjectIn]] = None
    official_notification_url: str = ""
    official_application_url: str = ""
    cycle: Optional[str] = None
    date_status: Optional[str] = None
    date_source_url: Optional[str] = None
    date_notes: Optional[str] = None
    verified_on: Optional[date] = None
    eligibility_rules: Optional[dict] = None


# --------------------------------------------------
# DATABASE AND AUTH HELPERS
# --------------------------------------------------

def db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def token(user):
    expires = datetime.utcnow() + timedelta(
        minutes=int(
            os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440")
        )
    )

    return jwt.encode(
        {"sub": str(user.id), "exp": expires},
        SECRET_KEY,
        algorithm=ALGORITHM,
    )


def current(
    t: str = Depends(oauth),
    s: Session = Depends(db),
):
    try:
        user_id = int(
            jwt.decode(
                t,
                SECRET_KEY,
                algorithms=[ALGORITHM],
            )["sub"]
        )
    except (JWTError, KeyError, ValueError):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token",
        )

    user = s.get(User, user_id)

    if not user:
        raise HTTPException(
            status_code=401,
            detail="User not found",
        )

    return user


def admin(u=Depends(current)):
    if not u.is_admin:
        raise HTTPException(
            status_code=403,
            detail="Admin access required",
        )
    return u


# --------------------------------------------------
# EXAM HELPERS
# --------------------------------------------------

def subject_list(exam):
    return [
        {"subject": item.subject, "topics": list(item.topics or [])}
        for item in exam.subjects
    ]


def exam_dict(exam):
    data = {
        column.name: getattr(exam, column.name)
        for column in exam.__table__.columns
    }

    for key, value in data.items():
        if isinstance(value, (date, datetime)):
            data[key] = value.isoformat()

    data["subjects"] = subject_list(exam)

    status = exam.date_status or "not announced"

    if status == "not announced":
        data["information_status"] = (
            "Dates for the next cycle have not been announced. "
            "Check the official website."
        )
    else:
        data["information_status"] = (
            f"Dates from {status}"
            + (f" ({exam.cycle})" if exam.cycle else "")
            + ". Confirm in the official notification."
        )

    data["last_verified"] = data.get("verified_on")

    data["age_limits_note"] = (
        "Confirm post-specific age limits and relaxations "
        "in the official notification."
    )

    data["eligibility_summary"] = elig.describe(exam_rules(exam))

    return data


def syllabus_text(subjects):
    """Flatten subjects and topics into text, for display and TF-IDF."""
    return "; ".join(
        f"{item['subject']}: {', '.join(item['topics'])}"
        if item["topics"]
        else item["subject"]
        for item in subjects
    )


def set_subjects(exam, subjects):
    """Replace an exam's subjects and rebuild its syllabus text."""
    exam.subjects = [
        ExamSubject(
            position=index,
            subject=item["subject"].strip(),
            topics=[
                topic.strip()
                for topic in item.get("topics", [])
                if topic.strip()
            ],
        )
        for index, item in enumerate(subjects)
        if item["subject"].strip()
    ]

    exam.syllabus = (
        syllabus_text(subject_list(exam))
        or "No written syllabus: selection method is notification-specific."
    )


def exam_text(exam):
    return syllabus_text(subject_list(exam)) or exam.syllabus or ""


def tfidf_similarities(exams, target):
    """Cosine similarity (0-100) of every exam's syllabus to the target's.

    The vectorizer is fitted on the whole exam catalogue, so a topic that
    appears in almost every exam (for example English) carries less weight
    than a distinctive one (for example Agriculture and Rural Development).
    """
    texts = [exam_text(exam) for exam in exams]

    if not any(texts) or target not in exams:
        return {exam.id: 0.0 for exam in exams}

    vectorizer = TfidfVectorizer(
        stop_words="english",
        ngram_range=(1, 2),
        sublinear_tf=True,
    )
    matrix = vectorizer.fit_transform(texts)
    row = exams.index(target)
    scores = cosine_similarity(matrix[row:row + 1], matrix)[0]

    return {
        exam.id: round(float(score) * 100, 1)
        for exam, score in zip(exams, scores)
    }


def compare_subjects(base, other):
    """Subject- and topic-level overlap of exam `other` against `base`."""
    base_topics = {
        item["subject"]: set(item["topics"])
        for item in subject_list(base)
    }

    common = []
    additional = []

    for item in subject_list(other):
        known = base_topics.get(item["subject"])

        if known is None:
            additional.append(item)
            continue

        common.append(
            {
                "subject": item["subject"],
                "shared_topics": [
                    t for t in item["topics"] if t in known
                ],
                "new_topics": [
                    t for t in item["topics"] if t not in known
                ],
            }
        )

    return common, additional


def known_subjects(s):
    return set(s.scalars(select(ExamSubject.subject).distinct()).all())


def normalise_subject(name, known):
    name = name.strip()

    if name in known:
        return name

    lowered = name.lower()

    for subject in known:
        if subject.lower() == lowered:
            return subject

    return SUBJECT_ALIASES.get(lowered)


def exam_rules(exam):
    """The exam's eligibility rules, or a basic fallback built from the
    age and qualification columns for exams without researched rules."""
    if exam.eligibility_rules:
        return exam.eligibility_rules

    text = (exam.qualification or "").lower()
    if "10th" in text or "matric" in text:
        level = "10th pass"
    elif "12th" in text:
        level = "12th pass"
    else:
        level = "Bachelor degree"

    return {
        "age": {
            "min": exam.min_age,
            "max": exam.max_age,
            "max_inclusive": True,
        },
        "qualification": {"min_level": level},
    }


def cutoff_year(exam):
    """Year of the exam's next known cycle, for the age cut-off date."""
    for value in (exam.exam_date, exam.application_end):
        if value:
            return value.year
    return None


def attempts_of(s, user):
    return {
        item.group: item.used
        for item in s.scalars(
            select(UserAttempt).where(UserAttempt.user_id == user.id)
        ).all()
    }


def user_profile(user, attempts):
    return elig.Profile(
        date_of_birth=user.date_of_birth,
        age=user.age,
        category=user.category,
        pwbd=bool(user.pwbd),
        ex_serviceman=bool(user.ex_serviceman),
        gender=user.gender,
        marital_status=user.marital_status,
        nationality=user.nationality,
        qualification=user.qualification or None,
        qualification_status=user.qualification_status,
        degree=user.degree or None,
        specialization=user.specialization or None,
        percentage=user.percentage,
        class12_stream=user.class12_stream,
        attempts=attempts,
    )


def eligibility_result(exam, profile):
    result = elig.evaluate(exam_rules(exam), profile, cutoff_year(exam))
    result["label"] = elig.STATUS_LABELS[result["status"]]
    result["summary"] = elig.summary(result)
    return result


# --------------------------------------------------
# FASTAPI APPLICATION
# --------------------------------------------------

app = FastAPI(title="Competitive Exam Platform API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173",
        ).split(",")
        if origin.strip()
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------
# SEEDING
# --------------------------------------------------

SEED_FIELDS = {
    "organization",
    "description",
    "vacancies",
    "qualification",
    "min_age",
    "max_age",
    "requirements",
    "application_start",
    "application_end",
    "exam_date",
    "salary",
    "selection_process",
    "official_notification_url",
    "official_application_url",
    "cycle",
    "date_status",
    "date_source_url",
    "date_notes",
    "verified_on",
}

DATE_FIELDS = (
    "application_start",
    "application_end",
    "exam_date",
    "verified_on",
)


def ensure_columns():
    """Add columns introduced after the first release.

    create_all() creates missing tables but never alters existing ones.
    This covers the new nullable columns until real migrations exist.
    """
    inspector = inspect(engine)

    with engine.begin() as connection:
        for model in (Exam, User):
            table = model.__tablename__
            existing = {
                column["name"]
                for column in inspector.get_columns(table)
            }

            for column in model.__table__.columns:
                if column.name in existing:
                    continue

                kind = column.type.compile(dialect=engine.dialect)
                connection.execute(
                    text(
                        f'ALTER TABLE {table} ADD COLUMN '
                        f'"{column.name}" {kind}'
                    )
                )


def seed_values(record):
    values = {
        key: value
        for key, value in record.items()
        if key in SEED_FIELDS
    }

    for field in DATE_FIELDS:
        value = values.get(field)
        values[field] = date.fromisoformat(value) if value else None

    rules = record.get("eligibility")
    if rules:
        values["eligibility_rules"] = rules
        # Keep the display columns in step with the rules.
        age = rules.get("age") or {}
        if age.get("min") is not None:
            values["min_age"] = int(age["min"])
        if age.get("max") is not None:
            values["max_age"] = int(age["max"])

    # Unknown age limits: leave the column default (new rows) or the
    # stored value (existing rows) rather than writing NULL.
    for field in ("min_age", "max_age"):
        if values.get(field) is None:
            values.pop(field, None)

    return values


def merge_duplicate(s, old_name, new_name):
    """Fold an older duplicate exam record into its canonical record."""
    old = s.scalar(select(Exam).where(Exam.name == old_name))
    new = s.scalar(select(Exam).where(Exam.name == new_name))

    if not old or not new:
        return

    for application in s.scalars(
        select(Application).where(Application.exam_id == old.id)
    ).all():
        clash = s.scalar(
            select(Application).where(
                Application.user_id == application.user_id,
                Application.exam_id == new.id,
            )
        )

        if clash:
            s.delete(application)
        else:
            application.exam_id = new.id

    s.query(User).filter(User.target_exam_id == old.id).update(
        {User.target_exam_id: new.id},
        synchronize_session=False,
    )

    s.delete(old)


@app.on_event("startup")
def setup():
    if SECRET_KEY in DEFAULT_SECRET_KEYS:
        print(
            "WARNING: SECRET_KEY is a sample value. Set a long random "
            "SECRET_KEY in backend/.env before anyone else uses the app."
        )

    if os.getenv("ADMIN_PASSWORD", DEFAULT_ADMIN_PASSWORD) == (
        DEFAULT_ADMIN_PASSWORD
    ):
        print(
            "WARNING: ADMIN_PASSWORD is the sample value. Set your own "
            "ADMIN_PASSWORD in backend/.env."
        )

    Base.metadata.create_all(engine)
    ensure_columns()

    with open(SEED_FILE, encoding="utf-8") as file:
        seed = json.load(file)

    session = SessionLocal()

    try:
        meta = session.get(AppMeta, "seed_revision")
        stored_revision = int(meta.value) if meta else 0
        revision = int(seed.get("revision", 0))

        # Existing exams are only overwritten when the seed file's revision
        # goes up, so admin edits survive restarts.
        update_existing = revision > stored_revision

        for record in seed["exams"]:
            name = record["name"].strip()
            exam = session.scalar(select(Exam).where(Exam.name == name))

            if exam and not update_existing:
                continue

            if not exam:
                exam = Exam(name=name, syllabus="")
                session.add(exam)

            for key, value in seed_values(record).items():
                setattr(exam, key, value)

            set_subjects(exam, record.get("subjects", []))

        session.flush()

        if update_existing:
            for old_name, new_name in seed.get("aliases", {}).items():
                merge_duplicate(session, old_name, new_name)

            if meta:
                meta.value = str(revision)
            else:
                session.add(
                    AppMeta(key="seed_revision", value=str(revision))
                )

        # Create the admin account if necessary.
        admin_email = os.getenv(
            "ADMIN_EMAIL",
            "admin@example.com",
        )

        existing_admin = session.scalar(
            select(User.id).where(User.email == admin_email)
        )

        if not existing_admin:
            session.add(
                User(
                    email=admin_email,
                    name="Platform Admin",
                    password_hash=pwd.hash(
                        os.getenv(
                            "ADMIN_PASSWORD",
                            DEFAULT_ADMIN_PASSWORD,
                        )
                    ),
                    is_admin=True,
                )
            )

        session.commit()

        print(
            "ExamCompass database setup completed: "
            f"{len(seed['exams'])} seed exams, revision {revision}"
            + (" applied." if update_existing else " already applied.")
        )

    except Exception:
        session.rollback()
        raise

    finally:
        session.close()


# --------------------------------------------------
# HEALTH
# --------------------------------------------------

@app.get("/api/health")
def health():
    return {"status": "ok"}


# --------------------------------------------------
# AUTHENTICATION
# --------------------------------------------------

@app.post("/api/auth/register")
def register(x: Register, s: Session = Depends(db)):
    if s.scalar(select(User).where(User.email == x.email)):
        raise HTTPException(
            status_code=400,
            detail="Email already registered",
        )

    user = User(
        email=x.email,
        name=x.name,
        password_hash=pwd.hash(x.password),
    )

    s.add(user)
    s.commit()
    s.refresh(user)

    return {
        "access_token": token(user),
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "name": user.name,
            "email": user.email,
            "is_admin": user.is_admin,
        },
    }


@app.post("/api/auth/login")
def login(x: Login, s: Session = Depends(db)):
    user = s.scalar(
        select(User).where(User.email == x.email)
    )

    if not user or not pwd.verify(
        x.password,
        user.password_hash,
    ):
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password",
        )

    return {
        "access_token": token(user),
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "name": user.name,
            "email": user.email,
            "is_admin": user.is_admin,
        },
    }


# --------------------------------------------------
# USER PROFILE
# --------------------------------------------------

PROFILE_FIELDS = [
    "name",
    "age",
    "date_of_birth",
    "category",
    "pwbd",
    "ex_serviceman",
    "gender",
    "marital_status",
    "nationality",
    "qualification",
    "qualification_status",
    "degree",
    "specialization",
    "percentage",
    "class12_stream",
    "graduation_year",
    "state",
    "target_exam_id",
]


def age_today(born):
    if not born:
        return None
    return elig.months_between(born, date.today()) // 12


@app.get("/api/users/me")
def me(u=Depends(current)):
    data = {"id": u.id, "email": u.email, "is_admin": u.is_admin}

    for key in PROFILE_FIELDS:
        value = getattr(u, key)
        data[key] = value.isoformat() if isinstance(value, date) else value

    data["pwbd"] = bool(u.pwbd)
    data["ex_serviceman"] = bool(u.ex_serviceman)

    if u.date_of_birth:
        data["age"] = age_today(u.date_of_birth)

    return data


@app.put("/api/users/me")
def update_me(
    x: Profile,
    u=Depends(current),
    s: Session = Depends(db),
):
    values = x.model_dump()

    if values["class12_stream"] and (
        values["class12_stream"] not in elig.CLASS12_STREAMS
    ):
        raise HTTPException(
            status_code=422,
            detail="Unknown Class 12 stream.",
        )

    if values["date_of_birth"]:
        if values["date_of_birth"] >= date.today():
            raise HTTPException(
                status_code=422,
                detail="Date of birth must be in the past.",
            )
        values["age"] = age_today(values["date_of_birth"])

    for key, value in values.items():
        setattr(u, key, value)

    s.commit()
    return me(u)


# --------------------------------------------------
# ATTEMPTS
# --------------------------------------------------

@app.get("/api/attempts")
def get_attempts(
    u=Depends(current),
    s: Session = Depends(db),
):
    """Attempt-limited exam groups, with the attempts the user used."""
    used = attempts_of(s, u)
    groups = {}

    for exam in s.scalars(select(Exam)).all():
        rules = exam_rules(exam).get("attempts")
        if not rules:
            continue
        group = rules.get("group") or exam.name
        groups.setdefault(group, []).append(exam.name)

    return [
        {"group": group, "exams": exams, "used": used.get(group)}
        for group, exams in sorted(groups.items())
    ]


@app.put("/api/attempts")
def set_attempts(
    xs: list[AttemptIn],
    u=Depends(current),
    s: Session = Depends(db),
):
    s.query(UserAttempt).filter_by(user_id=u.id).delete()

    for item in xs:
        s.add(UserAttempt(user_id=u.id, group=item.group, used=item.used))

    s.commit()
    return get_attempts(u, s)


# --------------------------------------------------
# EXAM LIST AND DETAILS
# --------------------------------------------------

@app.get("/api/exams")
def exams(q: str = "", s: Session = Depends(db)):
    query = (
        select(Exam).where(Exam.name.ilike(f"%{q}%"))
        if q
        else select(Exam)
    )

    return [
        exam_dict(exam)
        for exam in s.scalars(query).all()
    ]


@app.get("/api/exams/{eid}")
def get_exam(eid: int, s: Session = Depends(db)):
    exam = s.get(Exam, eid)

    if not exam:
        raise HTTPException(
            status_code=404,
            detail="Exam not found",
        )

    return exam_dict(exam)


# --------------------------------------------------
# ELIGIBILITY
# --------------------------------------------------

ELIGIBILITY_DISCLAIMER = (
    "Eligibility is a screening estimate from the latest notification we "
    "have. Verify the official notification, relaxations and post rules."
)


@app.get("/api/eligibility")
def eligibility_overview(
    u=Depends(current),
    s: Session = Depends(db),
):
    """Eligibility status of every exam for the current user."""
    profile = user_profile(u, attempts_of(s, u))
    output = []

    for exam in s.scalars(select(Exam)).all():
        result = eligibility_result(exam, profile)
        output.append(
            {
                "exam_id": exam.id,
                "exam": exam.name,
                "organization": exam.organization,
                "status": result["status"],
                "label": result["label"],
                "summary": result["summary"],
                "eligible_variants": [
                    v["name"]
                    for v in result["variants"]
                    if v["status"] in ("eligible", "conditional")
                ],
            }
        )

    order = elig.STATUS_ORDER
    output.sort(key=lambda item: (order.index(item["status"]), item["exam"]))
    return output


@app.get("/api/eligibility/{eid}")
def check(
    eid: int,
    u=Depends(current),
    s: Session = Depends(db),
):
    exam = s.get(Exam, eid)

    if not exam:
        raise HTTPException(
            status_code=404,
            detail="Exam not found",
        )

    result = eligibility_result(exam, user_profile(u, attempts_of(s, u)))
    rules = exam_rules(exam)

    return {
        "exam": exam.name,
        "exam_id": exam.id,
        **result,
        "potentially_eligible": result["status"] in ("eligible", "conditional"),
        "rules": elig.describe(rules),
        "source": rules.get("source_notification"),
        "source_url": rules.get("source_url"),
        "source_type": rules.get("source_type"),
        "disclaimer": ELIGIBILITY_DISCLAIMER,
    }


# --------------------------------------------------
# SYLLABUS SIMILARITY
# --------------------------------------------------

@app.get("/api/similarity/{a}/{b}")
def similarity(
    a: int,
    b: int,
    s: Session = Depends(db),
):
    exam_a = s.get(Exam, a)
    exam_b = s.get(Exam, b)

    if not exam_a or not exam_b:
        raise HTTPException(
            status_code=404,
            detail="Exam not found",
        )

    exams = list(s.scalars(select(Exam)).all())
    score = tfidf_similarities(exams, exam_a)[exam_b.id]
    common, additional = compare_subjects(exam_a, exam_b)
    b_subjects = len(exam_b.subjects)

    return {
        "tfidf_similarity": score,
        "subject_overlap": (
            round(len(common) / b_subjects * 100, 1)
            if b_subjects
            else 0
        ),
        "semantic_similarity": None,
        "semantic_note": (
            "Optional: install sentence-transformers "
            "to enable semantic embeddings."
        ),
        "common_subjects": [item["subject"] for item in common],
        "subject_comparison": common,
        "additional_subjects": additional,
    }


# --------------------------------------------------
# SUBJECTS AND PREPARATION TRACKING
# --------------------------------------------------

@app.get("/api/subjects")
def subjects(s: Session = Depends(db)):
    """Every syllabus subject, with how many exams include it."""
    counts = {}

    for item in s.scalars(select(ExamSubject)).all():
        counts[item.subject] = counts.get(item.subject, 0) + 1

    return [
        {"subject": name, "exam_count": counts[name]}
        for name in sorted(counts, key=lambda n: (-counts[n], n))
    ]


@app.get("/api/preparation")
def get_prep(
    u=Depends(current),
    s: Session = Depends(db),
):
    items = s.scalars(
        select(Preparation).where(
            Preparation.user_id == u.id
        )
    ).all()

    return [
        {
            "subject": item.subject,
            "percentage": item.percentage,
        }
        for item in items
    ]


@app.put("/api/preparation")
def set_prep(
    xs: list[PrepItem],
    u=Depends(current),
    s: Session = Depends(db),
):
    known = known_subjects(s)
    rows = {}
    unknown = []

    for item in xs:
        subject = normalise_subject(item.subject, known)

        if not subject:
            unknown.append(item.subject)
            continue

        rows[subject] = item.percentage

    if unknown:
        raise HTTPException(
            status_code=400,
            detail=(
                "Unknown subject(s): " + ", ".join(unknown)
                + ". Choose subjects from the exam syllabi."
            ),
        )

    s.query(Preparation).filter_by(
        user_id=u.id
    ).delete()

    for subject, percentage in rows.items():
        s.add(
            Preparation(
                user_id=u.id,
                subject=subject,
                percentage=percentage,
            )
        )

    s.commit()
    return get_prep(u, s)


# --------------------------------------------------
# EXAM RECOMMENDATIONS
# --------------------------------------------------

GAP_BELOW = 50
STRONG_FROM = 70

ELIGIBILITY_POINTS = {
    "eligible": 35,
    "conditional": 25,
    "incomplete": 15,
    "not_eligible": 0,
}


def preparation_map(s, user):
    known = known_subjects(s)
    preps = {}

    for item in s.scalars(
        select(Preparation).where(Preparation.user_id == user.id)
    ).all():
        subject = normalise_subject(item.subject, known) or item.subject
        preps[subject] = item.percentage

    return preps


def readiness(exam, preps):
    """Average recorded preparation across an exam's subjects (0-100)."""
    names = [item.subject for item in exam.subjects]

    if not names:
        return 0.0, [], []

    scores = {name: preps.get(name, 0) for name in names}
    gaps = sorted(
        (
            {"subject": name, "percentage": value}
            for name, value in scores.items()
            if value < GAP_BELOW
        ),
        key=lambda item: item["percentage"],
    )
    strong = sorted(
        (
            {"subject": name, "percentage": value}
            for name, value in scores.items()
            if value >= STRONG_FROM
        ),
        key=lambda item: -item["percentage"],
    )

    return round(sum(scores.values()) / len(names), 1), gaps, strong


def timeline(exam, today):
    start, end = exam.application_start, exam.application_end

    if end and end >= today and start and start <= today:
        return 10, f"Applications are open until {end.isoformat()}"

    # Some sources (e.g. the UPSC calendar) give only the last date.
    if end and end >= today and not start:
        return 10, f"Last date to apply: {end.isoformat()}"

    if start and start > today:
        return 10 if end else 5, (
            f"Applications expected to open on {start.isoformat()}"
        )

    return 0, None


def short_list(items, limit=4):
    head = ", ".join(items[:limit])
    more = len(items) - limit
    return head + (f" and {more} more" if more > 0 else "")


@app.get("/api/recommendations")
def recommendations(
    u=Depends(current),
    s: Session = Depends(db),
):
    target = (
        s.get(Exam, u.target_exam_id)
        if u.target_exam_id
        else None
    )

    exams = list(s.scalars(select(Exam)).all())
    preps = preparation_map(s, u)
    profile = user_profile(u, attempts_of(s, u))
    similarities = (
        tfidf_similarities(exams, target) if target else {}
    )
    today = date.today()
    output = []

    for exam in exams:
        if target and exam.id == target.id:
            continue

        result = eligibility_result(exam, profile)
        status = result["status"]
        similarity_score = similarities.get(exam.id, 0.0)
        prep_score, gaps, strong = readiness(exam, preps)
        timeline_score, timeline_note = timeline(exam, today)

        common, additional = (
            compare_subjects(target, exam) if target else ([], [])
        )
        common_names = [item["subject"] for item in common]

        score = round(
            ELIGIBILITY_POINTS[status]
            + similarity_score * 0.45
            + prep_score * 0.2
            + timeline_score,
            1,
        )

        why = []

        if not exam.subjects:
            why.append("No written syllabus: selection is merit-based")
        elif target:
            why.append(
                f"Shares {len(common)} of {len(exam.subjects)} subjects "
                f"with {target.name}"
                + (f" ({short_list(common_names)})" if common_names else "")
                + f"; syllabus similarity {similarity_score}%"
            )

        if exam.subjects and preps:
            line = (
                "Your recorded preparation covers about "
                f"{prep_score}% of this syllabus"
            )
            if strong:
                line += (
                    f"; strongest in {strong[0]['subject']} "
                    f"({strong[0]['percentage']:g}%)"
                )
            why.append(line)

        if gaps:
            why.append(
                "Needs more preparation: "
                + short_list(
                    [
                        f"{g['subject']} ({g['percentage']:g}%)"
                        for g in gaps
                    ],
                    3,
                )
            )

        why.append(
            "Eligible based on your profile"
            + (f" ({result['best_variant']})" if result.get("best_variant") else "")
            if status == "eligible"
            else f"{result['label']}: {result['summary']}"
        )

        if timeline_note:
            why.append(timeline_note)

        output.append(
            {
                "exam": exam_dict(exam),
                "score": score,
                "potentially_eligible": status in ("eligible", "conditional"),
                "eligibility_status": status,
                "eligibility_label": result["label"],
                "similarity": similarity_score,
                "preparation_overlap": prep_score,
                "common_subjects": common_names,
                "new_subjects": [
                    item["subject"] for item in additional
                ],
                "gap_subjects": gaps,
                "strong_subjects": strong,
                "why": why,
                "disclaimer": (
                    "Recommendation scores are estimates. "
                    "Verify eligibility and dates using the "
                    "latest official notification."
                ),
            }
        )

    return sorted(
        output,
        key=lambda item: item["score"],
        reverse=True,
    )


# --------------------------------------------------
# APPLICATION TRACKING
# --------------------------------------------------

@app.get("/api/applications")
def apps(
    u=Depends(current),
    s: Session = Depends(db),
):
    applications = s.scalars(
        select(Application).where(
            Application.user_id == u.id
        )
    ).all()

    return [
        {
            "id": application.id,
            "exam": exam_dict(
                s.get(Exam, application.exam_id)
            ),
            "status": application.status,
        }
        for application in applications
    ]


@app.post("/api/applications")
def add_app(
    x: AppInput,
    u=Depends(current),
    s: Session = Depends(db),
):
    if not s.get(Exam, x.exam_id):
        raise HTTPException(
            status_code=404,
            detail="Exam not found",
        )

    application = s.scalar(
        select(Application).where(
            Application.user_id == u.id,
            Application.exam_id == x.exam_id,
        )
    )

    if not application:
        application = Application(
            user_id=u.id,
            exam_id=x.exam_id,
        )

    application.status = x.status

    s.add(application)
    s.commit()

    return {"ok": True}


# --------------------------------------------------
# NOTIFICATIONS
# --------------------------------------------------

NOTICE_DAYS = 30


def in_days(days):
    if days == 0:
        return "today"
    return f"in {days} day" + ("" if days == 1 else "s")


@app.get("/api/notifications")
def notices(
    u=Depends(current),
    s: Session = Depends(db),
):
    today = date.today()
    tracked = set(
        s.scalars(
            select(Application.exam_id).where(
                Application.user_id == u.id
            )
        ).all()
    )
    output = []

    for exam in s.scalars(select(Exam)).all():
        start, end = exam.application_start, exam.application_end

        if end and 0 <= (end - today).days <= NOTICE_DAYS and (
            not start or start <= today
        ):
            output.append(
                {
                    "title": exam.name,
                    "message": (
                        f"Last date to apply is {in_days((end - today).days)} "
                        f"({end.isoformat()}). Confirm the deadline "
                        "using the official link."
                    ),
                    "kind": "deadline",
                    "days": (end - today).days,
                    "exam_id": exam.id,
                }
            )
        elif start and 0 < (start - today).days <= NOTICE_DAYS:
            output.append(
                {
                    "title": exam.name,
                    "message": (
                        "Applications expected to open "
                        f"{in_days((start - today).days)} "
                        f"({start.isoformat()})."
                    ),
                    "kind": "opening",
                    "days": (start - today).days,
                    "exam_id": exam.id,
                }
            )

        if (
            exam.id in tracked
            and exam.exam_date
            and 0 <= (exam.exam_date - today).days <= NOTICE_DAYS
        ):
            output.append(
                {
                    "title": exam.name,
                    "message": (
                        "Your tracked exam is "
                        f"{in_days((exam.exam_date - today).days)} "
                        f"({exam.exam_date.isoformat()})."
                    ),
                    "kind": "exam",
                    "days": (exam.exam_date - today).days,
                    "exam_id": exam.id,
                }
            )

    output.sort(key=lambda item: item["days"])

    return output or [
        {
            "title": "Welcome",
            "message": (
                "No application deadlines or openings in the next "
                f"{NOTICE_DAYS} days."
            ),
            "kind": "info",
        }
    ]


# --------------------------------------------------
# ADMIN EXAM MANAGEMENT
# --------------------------------------------------

def apply_exam_input(exam, x):
    if x.eligibility_rules is not None:
        error = elig.validate_rules(x.eligibility_rules)
        if error:
            raise HTTPException(status_code=422, detail=error)

    data = x.model_dump(exclude={"subjects"})

    for key, value in data.items():
        setattr(exam, key, value)

    if x.subjects is not None:
        set_subjects(exam, [item.model_dump() for item in x.subjects])
    elif not exam.syllabus:
        raise HTTPException(
            status_code=422,
            detail="Give the syllabus as subjects or as text.",
        )


@app.post("/api/admin/exams")
def create_exam(
    x: ExamIn,
    s: Session = Depends(db),
    _=Depends(admin),
):
    existing = s.scalar(
        select(Exam).where(Exam.name == x.name)
    )

    if existing:
        raise HTTPException(
            status_code=409,
            detail="An exam with this name already exists.",
        )

    exam = Exam()
    apply_exam_input(exam, x)

    s.add(exam)
    s.commit()
    s.refresh(exam)

    return exam_dict(exam)


@app.put("/api/admin/exams/{eid}")
def edit_exam(
    eid: int,
    x: ExamIn,
    s: Session = Depends(db),
    _=Depends(admin),
):
    exam = s.get(Exam, eid)

    if not exam:
        raise HTTPException(
            status_code=404,
            detail="Exam not found",
        )

    duplicate = s.scalar(
        select(Exam).where(
            Exam.name == x.name,
            Exam.id != eid,
        )
    )

    if duplicate:
        raise HTTPException(
            status_code=409,
            detail="Another exam already uses this name.",
        )

    apply_exam_input(exam, x)
    s.commit()

    return exam_dict(exam)


@app.delete("/api/admin/exams/{eid}")
def delete_exam(
    eid: int,
    s: Session = Depends(db),
    _=Depends(admin),
):
    exam = s.get(Exam, eid)

    if not exam:
        raise HTTPException(
            status_code=404,
            detail="Exam not found",
        )

    # Remove what points at the exam, so tracked applications and
    # profiles never reference a deleted exam.
    s.query(Application).filter(Application.exam_id == eid).delete(
        synchronize_session=False
    )
    s.query(User).filter(User.target_exam_id == eid).update(
        {User.target_exam_id: None},
        synchronize_session=False,
    )

    s.delete(exam)
    s.commit()

    return {"ok": True}
