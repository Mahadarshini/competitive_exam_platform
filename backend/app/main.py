
"""FastAPI API for the Competitive Exam Platform."""

import json
import os
from datetime import date, datetime, timedelta
from typing import Optional

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import (
    Boolean,
    Date,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    create_engine,
    select,
)
from sqlalchemy.orm import (
    DeclarativeBase,
    Mapped,
    Session,
    mapped_column,
    sessionmaker,
)
from passlib.context import CryptContext
from jose import JWTError, jwt
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


# --------------------------------------------------
# CONFIGURATION
# --------------------------------------------------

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

SEED_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "seed")
)


# --------------------------------------------------
# VERIFICATION METADATA
# --------------------------------------------------

VERIFIED_FILE = os.path.join(
    SEED_DIR,
    "verified_official_exams.json",
)

VERIFIED_RECORDS = {}

if os.path.isfile(VERIFIED_FILE):
    with open(VERIFIED_FILE, encoding="utf-8") as file:
        verified_data = json.load(file)

    if isinstance(verified_data, list):
        VERIFIED_RECORDS = {
            item["name"]: item
            for item in verified_data
            if isinstance(item, dict) and item.get("name")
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
    qualification: str = ""
    degree: str = ""
    specialization: str = ""
    graduation_year: Optional[int] = None
    state: str = ""
    target_exam_id: Optional[int] = None


class PrepItem(BaseModel):
    subject: str
    percentage: float = Field(ge=0, le=100)


class AppInput(BaseModel):
    exam_id: int
    status: str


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
    syllabus: str
    official_notification_url: str = ""
    official_application_url: str = ""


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

def exam_dict(exam):
    data = {
        column.name: getattr(exam, column.name)
        for column in exam.__table__.columns
    }

    for key, value in data.items():
        if isinstance(value, (date, datetime)):
            data[key] = value.isoformat()

    verified = VERIFIED_RECORDS.get(exam.name, {})

    data["information_status"] = (
        verified.get("source_status")
        or verified.get("data_status")
        or (
            "Official source link provided; current recruitment "
            "details have not been verified."
        )
    )

    data["last_verified"] = verified.get("verified_on")

    # These ages may be schema defaults, not verified official limits.
    if (
        not verified
        or not verified.get("source_status")
    ):
        data["age_limits_note"] = (
            "Age values may be database defaults. "
            "Confirm the official age limit in the notification."
        )
    else:
        data["age_limits_note"] = (
            "Confirm post-specific age limits and relaxations "
            "in the official notification."
        )

    return data


def overlap(a, b):
    topics_a = {
        item.strip().lower()
        for item in a.split(",")
        if item.strip()
    }
    topics_b = {
        item.strip().lower()
        for item in b.split(",")
        if item.strip()
    }

    return sorted(topics_a & topics_b), sorted(topics_b - topics_a)


def eligibility(user, exam):
    issues = []

    if user.age and not (
        exam.min_age <= user.age <= exam.max_age
    ):
        issues.append(
            f"Age must be {exam.min_age}-{exam.max_age}; "
            "verify the official notification."
        )

    levels = {
        "10th pass": 1,
        "12th pass": 2,
        "diploma": 2,
        "bachelor degree": 3,
        "master degree": 4,
        "professional degree": 4,
    }

    required = 3
    qualification = exam.qualification.lower()

    if "10th" in qualification:
        required = 1
    elif "12th" in qualification:
        required = 2

    if not user.qualification:
        issues.append("Select qualification in profile.")
    elif levels.get(user.qualification.lower(), 0) < required:
        issues.append(
            f"Qualification must meet: {exam.qualification}"
        )

    if required >= 3 and not user.degree:
        issues.append("Select degree in profile.")

    return not issues, issues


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
# SAFE JSON SEEDING
# --------------------------------------------------

@app.on_event("startup")
def setup():
    Base.metadata.create_all(engine)
    session = SessionLocal()

    marker = os.path.join(
        SEED_DIR,
        ".accuracy_seed_v2",
    )

    allowed_fields = {
        "name",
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
        "syllabus",
        "official_notification_url",
        "official_application_url",
    }

    try:
        # Clean older demonstration dates once.
        if not os.path.exists(marker):
            session.query(Exam).filter(
                Exam.description.like("Sample/%")
            ).update(
                {
                    Exam.application_start: None,
                    Exam.application_end: None,
                    Exam.exam_date: None,
                    Exam.vacancies:
                        "TBA - verify the latest official notification",
                },
                synchronize_session=False,
            )

        filenames = [
            "exams.json",
            "central_government_exams.json",
            "verified_official_exams.json",
        ]

        # Deduplicate records across files.
        # The last file containing a name takes priority.
        records_by_name = {}

        for filename in filenames:
            path = os.path.join(SEED_DIR, filename)

            if not os.path.isfile(path):
                print(f"Seed file not found; skipping: {filename}")
                continue

            with open(path, encoding="utf-8") as file:
                records = json.load(file)

            if not isinstance(records, list):
                print(
                    f"Skipping {filename}: expected a JSON array."
                )
                continue

            for raw_item in records:
                if not isinstance(raw_item, dict):
                    continue

                name = raw_item.get("name")

                if not isinstance(name, str) or not name.strip():
                    print(
                        f"Skipping unnamed record in {filename}"
                    )
                    continue

                records_by_name[name.strip()] = dict(raw_item)

        existing_names = set(
            session.scalars(select(Exam.name)).all()
        )

        for name, raw_item in records_by_name.items():
            source_status = raw_item.get("source_status")
            data_status = raw_item.get("data_status")

            item = {
                key: value
                for key, value in raw_item.items()
                if key in allowed_fields
            }
            item["name"] = name

            # Parse dates and keep unknown dates as None.
            for field in (
                "application_start",
                "application_end",
                "exam_date",
            ):
                value = item.get(field)

                if isinstance(value, str) and value.strip():
                    item[field] = date.fromisoformat(value)
                elif not value:
                    item[field] = None

            # CRITICAL FIX:
            # Never insert or update NOT NULL age columns with None.
            # On new records, omitting the fields lets SQLAlchemy
            # apply the model defaults. On existing records, leaving
            # them out preserves their current values.
            for field in ("min_age", "max_age"):
                if item.get(field) is None:
                    item.pop(field, None)

            required = {
                "name",
                "organization",
                "description",
                "syllabus",
            }

            missing = required - item.keys()

            if missing:
                print(
                    f"Skipping {name}: missing fields "
                    f"{sorted(missing)}"
                )
                continue

            if name in existing_names:
                # Update existing records only when status metadata
                # indicates that the record is intended to be updated.
                if source_status or data_status:
                    existing = session.scalar(
                        select(Exam).where(Exam.name == name)
                    )

                    if existing:
                        for key, value in item.items():
                            # Never overwrite existing ages with None.
                            if (
                                key in ("min_age", "max_age")
                                and value is None
                            ):
                                continue

                            setattr(existing, key, value)

                continue

            # Duplicate names have already been removed.
            session.add(Exam(**item))
            existing_names.add(name)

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
                            "ChangeThisAdminPassword123!",
                        )
                    ),
                    is_admin=True,
                )
            )

        session.commit()

        if not os.path.exists(marker):
            with open(marker, "w", encoding="utf-8") as file:
                file.write("accuracy data upgrade applied")

        print(
            "ExamCompass database setup completed. "
            f"Checked {len(records_by_name)} unique seed records."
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

@app.get("/api/users/me")
def me(u=Depends(current)):
    return {
        "id": u.id,
        "email": u.email,
        "name": u.name,
        "age": u.age,
        "qualification": u.qualification,
        "degree": u.degree,
        "specialization": u.specialization,
        "graduation_year": u.graduation_year,
        "state": u.state,
        "target_exam_id": u.target_exam_id,
        "is_admin": u.is_admin,
    }


@app.put("/api/users/me")
def update_me(
    x: Profile,
    u=Depends(current),
    s: Session = Depends(db),
):
    for key, value in x.model_dump().items():
        setattr(u, key, value)

    s.commit()
    return me(u)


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

    ok, issues = eligibility(u, exam)

    return {
        "exam": exam.name,
        "potentially_eligible": ok,
        "issues": issues,
        "disclaimer": (
            "Eligibility is an estimate. Verify the latest "
            "official notification, age relaxations and post rules."
        ),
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

    vectorizer = TfidfVectorizer(stop_words="english")
    vectors = vectorizer.fit_transform(
        [exam_a.syllabus, exam_b.syllabus]
    )

    score = float(
        cosine_similarity(
            vectors[0:1],
            vectors[1:2],
        )[0][0]
    ) * 100

    common, additional = overlap(
        exam_a.syllabus,
        exam_b.syllabus,
    )

    return {
        "tfidf_similarity": round(score, 1),
        "semantic_similarity": None,
        "semantic_note": (
            "Optional: install sentence-transformers "
            "to enable semantic embeddings."
        ),
        "common_subjects": common,
        "additional_topics": additional,
    }


# --------------------------------------------------
# PREPARATION TRACKING
# --------------------------------------------------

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
    s.query(Preparation).filter_by(
        user_id=u.id
    ).delete()

    for item in xs:
        s.add(
            Preparation(
                user_id=u.id,
                **item.model_dump(),
            )
        )

    s.commit()
    return get_prep(u, s)


# --------------------------------------------------
# EXAM RECOMMENDATIONS
# --------------------------------------------------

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

    preps = {
        item.subject.lower(): item.percentage
        for item in s.scalars(
            select(Preparation).where(
                Preparation.user_id == u.id
            )
        ).all()
    }

    output = []

    for exam in s.scalars(select(Exam)).all():
        if target and exam.id == target.id:
            continue

        eligible, issues = eligibility(u, exam)

        similarity_score = 0.0
        common = []
        additional = []

        if target:
            vectorizer = TfidfVectorizer(
                stop_words="english"
            )

            vectors = vectorizer.fit_transform(
                [target.syllabus, exam.syllabus]
            )

            similarity_score = (
                float(
                    cosine_similarity(
                        vectors[0:1],
                        vectors[1:2],
                    )[0][0]
                )
                * 100
            )

            common, additional = overlap(
                target.syllabus,
                exam.syllabus,
            )

        relevant = [
            preps.get(topic.lower(), 0)
            for topic in common
        ]

        preparation_score = (
            round(sum(relevant) / len(relevant), 1)
            if relevant
            else 0
        )

        timeline_score = (
            10
            if exam.application_end
            and exam.application_end >= date.today()
            else 0
        )

        score = round(
            (35 if eligible else 0)
            + similarity_score * 0.45
            + preparation_score * 0.2
            + timeline_score,
            1,
        )

        output.append(
            {
                "exam": exam_dict(exam),
                "score": score,
                "potentially_eligible": eligible,
                "similarity": round(
                    similarity_score, 1
                ),
                "preparation_overlap": preparation_score,
                "why": [
                    (
                        f"{', '.join(common[:4]) or 'Core topics'} "
                        "overlap with your target"
                    ),
                    (
                        f"{', '.join(additional[:3]) or 'No major'} "
                        "topics need additional preparation"
                    ),
                    (
                        "Potentially eligible based on stored profile"
                        if eligible
                        else "; ".join(issues)
                    ),
                ],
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

@app.get("/api/notifications")
def notices(
    u=Depends(current),
    s: Session = Depends(db),
):
    output = []

    for exam in s.scalars(select(Exam)).all():
        if exam.application_end:
            days_left = (
                exam.application_end - date.today()
            ).days

            if 0 <= days_left <= 30:
                output.append(
                    {
                        "title": exam.name,
                        "message": (
                            f"Application closes in {days_left} days. "
                            "Confirm the deadline using the official link."
                        ),
                        "kind": "deadline",
                    }
                )

    return output or [
        {
            "title": "Welcome",
            "message": "No upcoming application deadlines are recorded.",
            "kind": "info",
        }
    ]


# --------------------------------------------------
# ADMIN EXAM MANAGEMENT
# --------------------------------------------------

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

    exam = Exam(**x.model_dump())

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

    for key, value in x.model_dump().items():
        setattr(exam, key, value)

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

    s.delete(exam)
    s.commit()

    return {"ok": True}
