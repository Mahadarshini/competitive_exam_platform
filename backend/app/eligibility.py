"""Rule-based eligibility checks for competitive exams.

Each exam carries a rules dict (see backend/seed/exams.json, key
"eligibility") taken from its latest official notification. evaluate()
checks a student profile against those rules and returns one of:

    eligible      every rule passes
    conditional   passes only if something still to happen does
                  (final-year result, ex-servicemen relaxation...)
    incomplete    the profile is missing details a rule needs
    not_eligible  at least one rule fails

Results are screening estimates: the official notification decides.
"""

from copy import deepcopy
from dataclasses import dataclass, field
from datetime import date
from typing import Optional

LEVELS = {
    "10th pass": 1,
    "12th pass": 2,
    "Diploma": 2.5,
    "Bachelor degree": 3,
    "Master degree": 4,
    "Professional degree": 4,
}

CATEGORIES = ["GEN", "EWS", "OBC", "SC", "ST"]

CATEGORY_LABELS = {
    "GEN": "General",
    "EWS": "EWS",
    "OBC": "OBC (non-creamy layer)",
    "SC": "SC",
    "ST": "ST",
}

CLASS12_STREAMS = [
    "Science (PCM)",
    "Science (PCB)",
    "Science (PCMB)",
    "Commerce",
    "Arts/Humanities",
    "Other",
]

# PCMB covers both PCM and PCB requirements.
STREAM_COVERS = {
    "Science (PCMB)": {"Science (PCM)", "Science (PCB)", "Science (PCMB)"},
}

STATUS_ORDER = ["eligible", "conditional", "incomplete", "not_eligible"]

STATUS_LABELS = {
    "eligible": "Eligible",
    "conditional": "Eligible if conditions are met",
    "incomplete": "Profile incomplete",
    "not_eligible": "Not eligible",
}


@dataclass
class Profile:
    date_of_birth: Optional[date] = None
    age: Optional[int] = None  # legacy profiles without a date of birth
    category: Optional[str] = None
    pwbd: bool = False
    ex_serviceman: bool = False
    gender: Optional[str] = None
    marital_status: Optional[str] = None
    nationality: Optional[str] = None
    qualification: Optional[str] = None
    qualification_status: Optional[str] = None  # Completed / Final year
    degree: Optional[str] = None
    specialization: Optional[str] = None
    percentage: Optional[float] = None
    class12_stream: Optional[str] = None
    attempts: dict = field(default_factory=dict)  # group -> attempts used


def check(rule, status, message):
    return {"rule": rule, "status": status, "message": message}


def merge(base, variant):
    """Variant rules override the exam-level rules key by key."""
    merged = deepcopy(base)
    merged.pop("variants", None)

    for key, value in variant.items():
        if key == "name":
            continue
        if isinstance(value, dict) and isinstance(merged.get(key), dict):
            merged[key] = {**merged[key], **value}
        else:
            merged[key] = value

    return merged


def months_between(born, on):
    months = (on.year - born.year) * 12 + (on.month - born.month)
    if on.day < born.day:
        months -= 1
    return months


def fmt_years(value):
    return f"{value:g}"


def fmt_date(value):
    return value.strftime("%d %b %Y")


def cutoff_date(rules, cutoff_year, today):
    """The 'age as on' date: the rule's month-day in the cycle's year.

    cutoff_year is the year of the exam's next known cycle, or None when
    no cycle is announced; then the next occurrence of the month-day
    from today is used.
    """
    age_rules = rules.get("age") or {}
    text = age_rules.get("cutoff")

    if not text:
        return None

    month, day = (int(part) for part in text.split("-"))
    # Defence entries (CDS, NDA, AFCAT) count age on a date in the year
    # after the exam, when the course starts.
    offset = int(age_rules.get("cutoff_year_offset") or 0)

    if cutoff_year:
        return date(cutoff_year + offset, month, day)

    candidate = date(today.year, month, day)
    if candidate < today:
        candidate = date(today.year + 1, month, day)
    return date(candidate.year + offset, month, day)


def relaxation_years(age_rules, profile):
    relax = age_rules.get("relaxation") or {}
    category = profile.category or "GEN"

    if profile.pwbd:
        value = relax.get(f"PwBD_{category}")
        if value is not None:
            return value, f"PwBD ({CATEGORY_LABELS[category]})"

    value = relax.get(category) if category != "GEN" else None
    if value:
        return value, CATEGORY_LABELS[category]

    return 0, None


def check_age(rules, profile, cutoff_year, today):
    age_rules = rules.get("age") or {}
    low, high = age_rules.get("min"), age_rules.get("max")

    if low is None and high is None:
        return []

    known = cutoff_date(rules, cutoff_year, today)
    on = known or today

    relax, relax_label = relaxation_years(age_rules, profile)
    # Notifications almost always mean "younger than max on the cut-off
    # date" (born not earlier than ...), so that is the default.
    inclusive = bool(age_rules.get("max_inclusive"))

    if low is not None and high is not None:
        window = f"{fmt_years(low)} to {fmt_years(high)}"
    elif high is not None:
        window = f"up to {fmt_years(high)}"
    else:
        window = f"{fmt_years(low)} or older"

    if high is not None and relax:
        window += (
            f"; {relax_label} relaxation of {fmt_years(relax)} years raises "
            f"the limit to {fmt_years(high + relax)}"
        )
    if high is not None and not inclusive:
        window += f" (you must be younger than {fmt_years(high + relax)})"

    if not profile.date_of_birth:
        if profile.age is None:
            return [check("Age", "unknown", "Add your date of birth to check the age limit.")]
        age_ok = (low is None or profile.age >= low) and (
            high is None or profile.age <= high + relax
        )
        return [
            check(
                "Age",
                "conditional" if age_ok else "fail",
                f"Your saved age is {profile.age}; allowed {window}. "
                "Add your date of birth for an exact check on the cut-off date.",
            )
        ]

    months = months_between(profile.date_of_birth, on)
    years, rem = divmod(months, 12)
    span = f"{years} years {rem} months"

    if not known:
        phrase = f"You are {span} today (the cut-off date is not known)"
    elif on > today:
        phrase = f"You will be {span} on {fmt_date(on)}, the cut-off date"
    elif on < today:
        phrase = f"You were {span} on {fmt_date(on)}, the cut-off date"
    else:
        phrase = f"You are {span} today, the cut-off date"

    if low is not None and months < round(low * 12):
        return [check("Age", "fail", f"{phrase}; minimum is {fmt_years(low)}.")]

    if high is not None:
        limit = (high + relax + (1 if inclusive else 0)) * 12
        if months >= round(limit):
            if profile.ex_serviceman:
                note = (age_rules.get("relaxation") or {}).get("ExS_note")
                return [
                    check(
                        "Age",
                        "conditional",
                        f"{phrase}, above {window}. Ex-servicemen "
                        "get extra relaxation based on service"
                        + (f": {note}" if note else "; check the notification."),
                    )
                ]
            return [check("Age", "fail", f"{phrase}; allowed {window}.")]

    return [check("Age", "pass", f"{phrase}; allowed {window}.")]


def stream_matches(profile_stream, required):
    covered = STREAM_COVERS.get(profile_stream, {profile_stream})
    return bool(covered & set(required))


def check_qualification(rules, profile):
    q = rules.get("qualification") or {}
    required = q.get("min_level")
    out = []

    if required:
        if not profile.qualification:
            return [check("Qualification", "unknown", "Add your highest qualification.")]

        have = LEVELS.get(profile.qualification, 0)
        need = LEVELS.get(required, 0)
        final_year = profile.qualification_status == "Final year"

        if have < need:
            out.append(check("Qualification", "fail", f"Needs at least {required}; you have {profile.qualification}."))
            return out

        if final_year and have == need:
            allowed = q.get("final_year_allowed")
            note = q.get("final_year_note")
            if allowed is False:
                out.append(check("Qualification", "fail", f"Final-year students are not eligible; {required} must be completed."))
                return out
            out.append(
                check(
                    "Qualification",
                    "conditional",
                    f"Final-year students may apply"
                    + (f": {note}" if note else "")
                    if allowed
                    else "You are in your final year; check whether final-year students may apply.",
                )
            )
        else:
            out.append(check("Qualification", "pass", f"Needs {required}; you have {profile.qualification}."))

    graduate = LEVELS.get(profile.qualification or "", 0) >= 3

    if q.get("degrees") and graduate:
        if not profile.degree:
            out.append(check("Degree", "unknown", "Add your degree."))
        elif profile.degree not in q["degrees"]:
            out.append(check("Degree", "fail", f"Needs one of: {', '.join(q['degrees'])}; you have {profile.degree}."))
        else:
            out.append(check("Degree", "pass", f"{profile.degree} is accepted."))

    if q.get("specializations"):
        if not profile.specialization:
            out.append(check("Specialization", "unknown", "Add your specialization."))
        elif profile.specialization not in q["specializations"]:
            out.append(
                check(
                    "Specialization",
                    "fail",
                    f"Needs {', '.join(q['specializations'])}; you have {profile.specialization}.",
                )
            )
        else:
            out.append(check("Specialization", "pass", f"{profile.specialization} is accepted."))

    if q.get("class12_stream"):
        if not profile.class12_stream:
            out.append(check("Class 12 stream", "unknown", "Add your Class 12 stream."))
        elif not stream_matches(profile.class12_stream, q["class12_stream"]):
            out.append(
                check(
                    "Class 12 stream",
                    "fail",
                    f"Needs {' or '.join(q['class12_stream'])} in Class 12.",
                )
            )
        else:
            out.append(check("Class 12 stream", "pass", f"{profile.class12_stream} is accepted."))

    marks = q.get("min_percentage")
    if marks:
        key = "PwBD" if profile.pwbd and "PwBD" in marks else (profile.category or "GEN")
        need = marks.get(key, marks.get("GEN"))
        if need is not None:
            if profile.percentage is None:
                out.append(check("Marks", "unknown", f"Needs {fmt_years(need)}% in the qualifying exam; add your percentage."))
            elif profile.percentage < need:
                status = "conditional" if profile.qualification_status == "Final year" else "fail"
                out.append(
                    check(
                        "Marks",
                        status,
                        f"Needs {fmt_years(need)}%; you have {fmt_years(profile.percentage)}%"
                        + (" so far." if status == "conditional" else "."),
                    )
                )
            else:
                out.append(check("Marks", "pass", f"Needs {fmt_years(need)}%; you have {fmt_years(profile.percentage)}%."))

    return out


def check_attempts(rules, profile):
    attempts = rules.get("attempts")
    if not attempts:
        return []

    category = profile.category or "GEN"
    key = f"PwBD_{category}" if profile.pwbd and f"PwBD_{category}" in attempts else category
    limit = attempts.get(key, attempts.get("GEN"))
    group = attempts.get("group", "")
    used = profile.attempts.get(group)

    if limit is None:
        return [check("Attempts", "pass", "No attempt limit for your category (within the age limit).")]

    if used is None:
        return [
            check(
                "Attempts",
                "pass",
                f"Limit is {limit} attempts. Assuming none used; record your attempts on your profile.",
            )
        ]

    if used >= limit:
        return [check("Attempts", "fail", f"You have used {used} of {limit} attempts.")]

    return [check("Attempts", "pass", f"You have used {used} of {limit} attempts.")]


def check_personal(rules, profile):
    out = []
    genders = rules.get("genders")

    if genders:
        if not profile.gender:
            out.append(check("Gender", "unknown", "Add your gender."))
        elif profile.gender not in genders:
            out.append(check("Gender", "fail", f"Open to: {', '.join(genders)}."))
        else:
            out.append(check("Gender", "pass", f"Open to: {', '.join(genders)}."))

    if rules.get("marital_status") == "Unmarried":
        if not profile.marital_status:
            out.append(check("Marital status", "unknown", "Add your marital status."))
        elif profile.marital_status != "Unmarried":
            out.append(check("Marital status", "fail", "Only unmarried candidates may apply."))
        else:
            out.append(check("Marital status", "pass", "Unmarried candidates may apply."))

    if profile.nationality and profile.nationality != "Indian":
        out.append(
            check(
                "Nationality",
                "conditional",
                "Indian citizenship is normally required; some exams also "
                "admit subjects of Nepal or Bhutan. Check the notification.",
            )
        )

    return out


def overall(checks):
    statuses = {item["status"] for item in checks}
    if "fail" in statuses:
        return "not_eligible"
    if "unknown" in statuses:
        return "incomplete"
    if "conditional" in statuses:
        return "conditional"
    return "eligible"


def evaluate_one(rules, profile, cutoff_year, today):
    checks = (
        check_age(rules, profile, cutoff_year, today)
        + check_qualification(rules, profile)
        + check_attempts(rules, profile)
        + check_personal(rules, profile)
    )
    return overall(checks), checks


def evaluate(rules, profile, cutoff_year=None, today=None):
    today = today or date.today()
    variants = rules.get("variants") or []

    if not variants:
        status, checks = evaluate_one(rules, profile, cutoff_year, today)
        return {"status": status, "checks": checks, "variants": []}

    results = []
    for variant in variants:
        status, checks = evaluate_one(merge(rules, variant), profile, cutoff_year, today)
        results.append({"name": variant["name"], "status": status, "checks": checks})

    # Best variant: best status, then the fewest failing or missing checks.
    best = min(
        results,
        key=lambda r: (
            STATUS_ORDER.index(r["status"]),
            sum(c["status"] in ("fail", "unknown") for c in r["checks"]),
        ),
    )

    return {
        "status": best["status"],
        "checks": best["checks"],
        "best_variant": best["name"],
        "variants": [
            {
                "name": r["name"],
                "status": r["status"],
                "problems": [
                    c["message"] for c in r["checks"] if c["status"] in ("fail", "unknown")
                ],
            }
            for r in results
        ],
    }


def summary(result):
    """One line for lists: the first blocking or conditional message."""
    for wanted in ("fail", "unknown", "conditional"):
        for item in result["checks"]:
            if item["status"] == wanted:
                return item["message"]
    eligible = [v["name"] for v in result["variants"] if v["status"] == "eligible"]
    if eligible:
        return "Eligible for: " + ", ".join(eligible)
    return "All checked rules pass."


def describe(rules):
    """Human-readable lines for an exam page."""
    lines = []
    age = rules.get("age") or {}

    if age.get("min") is not None or age.get("max") is not None:
        if age.get("min") is not None and age.get("max") is not None:
            text = f"Age {fmt_years(age['min'])} to {fmt_years(age['max'])}"
        elif age.get("max") is not None:
            text = f"Maximum age {fmt_years(age['max'])}"
        else:
            text = f"Minimum age {fmt_years(age['min'])}"
        text += " on the cut-off date"
        relax = age.get("relaxation") or {}
        parts = [
            f"{CATEGORY_LABELS[c]} +{fmt_years(relax[c])}"
            for c in ("OBC", "SC", "ST", "EWS")
            if relax.get(c)
        ]
        if relax.get("PwBD_GEN"):
            parts.append(f"PwBD +{fmt_years(relax['PwBD_GEN'])} (more for reserved categories)")
        if parts:
            text += ". Relaxation: " + ", ".join(parts)
        lines.append(text + ".")
        if age.get("cutoff_note"):
            lines.append(
                "Age in the latest notification: "
                + age["cutoff_note"].strip().rstrip(".")
                + "."
            )

    q = rules.get("qualification") or {}
    if q.get("min_level"):
        text = f"Minimum qualification: {q['min_level']}"
        if q.get("degrees"):
            text += f" ({', '.join(q['degrees'])})"
        if q.get("specializations"):
            text += f" in {', '.join(q['specializations'])}"
        if q.get("class12_stream"):
            text += f"; Class 12 with {' or '.join(q['class12_stream'])}"
        marks = q.get("min_percentage")
        if marks and marks.get("GEN") is not None:
            text += f"; at least {fmt_years(marks['GEN'])}% (General)"
        if q.get("final_year_allowed"):
            text += ". Final-year students may apply"
        lines.append(text + ".")

    attempts = rules.get("attempts")
    if attempts:
        gen = attempts.get("GEN")
        lines.append(
            f"Attempt limit: {gen} for General"
            + ("; relaxed or unlimited for reserved categories." if gen else ".")
        )

    if rules.get("genders"):
        lines.append("Open to: " + ", ".join(rules["genders"]) + ".")
    if rules.get("marital_status"):
        lines.append(f"Marital status: {rules['marital_status']}.")
    for item in rules.get("other_requirements") or []:
        lines.append(item + ("" if item.endswith(".") else "."))

    return lines


SAMPLE_PROFILES = [
    Profile(),
    Profile(
        date_of_birth=date(2000, 1, 1),
        category="OBC",
        pwbd=True,
        ex_serviceman=True,
        gender="Female",
        marital_status="Unmarried",
        nationality="Other",
        qualification="Bachelor degree",
        qualification_status="Final year",
        degree="BSc",
        specialization="Science",
        percentage=55,
        class12_stream="Science (PCMB)",
        attempts={},
    ),
]


def validate_rules(rules):
    """Return an error message if the engine cannot run these rules."""
    if not isinstance(rules, dict):
        return "Eligibility rules must be a JSON object."

    level = (rules.get("qualification") or {}).get("min_level")
    if level and level not in LEVELS:
        return f"qualification.min_level must be one of: {', '.join(LEVELS)}."

    for variant in rules.get("variants") or []:
        if not isinstance(variant, dict) or not variant.get("name"):
            return "Every variant needs a name."

    try:
        for profile in SAMPLE_PROFILES:
            evaluate(rules, profile, None, date(2026, 12, 17))
    except Exception as error:  # noqa: BLE001 - report any rule shape error
        return f"Eligibility rules could not be evaluated: {error}"

    return None
