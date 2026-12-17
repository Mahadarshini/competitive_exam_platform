from datetime import date
from app.eligibility import Profile, evaluate, months_between

CSE = {
    "age": {"cutoff": "08-01", "min": 21, "max": 32, "max_inclusive": False,
            "relaxation": {"OBC": 3, "SC": 5, "ST": 5, "PwBD_GEN": 10, "PwBD_OBC": 13}},
    "qualification": {"min_level": "Bachelor degree", "final_year_allowed": True,
                      "final_year_note": "proof needed before Mains"},
    "attempts": {"group": "UPSC CSE/IFS", "GEN": 6, "EWS": 6, "OBC": 9, "SC": None, "ST": None},
}
T = date(2026, 12, 17)

def grad(**kw):
    base = dict(qualification="Bachelor degree", qualification_status="Completed", degree="BTech",
                category="GEN", gender="Male", marital_status="Unmarried", nationality="Indian")
    base.update(kw)
    return Profile(**base)

def st(rules, p, year=2027):
    return evaluate(rules, p, year, T)["status"]

def test_months():
    assert months_between(date(2000, 8, 2), date(2027, 8, 1)) == 323
    assert months_between(date(2000, 8, 1), date(2027, 8, 1)) == 324

def test_upsc_not_attained_32():
    # turns 32 on 1 Aug 2027 -> not eligible (GEN); born a day later -> eligible
    assert st(CSE, grad(date_of_birth=date(1995, 8, 1))) == "not_eligible"
    assert st(CSE, grad(date_of_birth=date(1995, 8, 2))) == "eligible"

def test_obc_relaxation():
    assert st(CSE, grad(date_of_birth=date(1993, 8, 2), category="OBC")) == "eligible"
    assert st(CSE, grad(date_of_birth=date(1993, 8, 2), category="GEN")) == "not_eligible"

def test_pwbd_cumulative():
    assert st(CSE, grad(date_of_birth=date(1983, 8, 2), category="OBC", pwbd=True)) == "eligible"

def test_too_young():
    assert st(CSE, grad(date_of_birth=date(2006, 8, 2))) == "not_eligible"

def test_final_year_conditional():
    assert st(CSE, grad(date_of_birth=date(2004, 1, 1), qualification_status="Final year")) == "conditional"

def test_master_final_year_counts_bachelor():
    p = grad(date_of_birth=date(2001, 1, 1), qualification="Master degree", qualification_status="Final year")
    assert st(CSE, p) == "eligible"

def test_attempts():
    assert st(CSE, grad(date_of_birth=date(2000, 1, 1), attempts={"UPSC CSE/IFS": 6})) == "not_eligible"
    assert st(CSE, grad(date_of_birth=date(2000, 1, 1), category="OBC", attempts={"UPSC CSE/IFS": 6})) == "eligible"
    assert st(CSE, grad(date_of_birth=date(2000, 1, 1), category="SC", attempts={"UPSC CSE/IFS": 20})) == "eligible"

def test_missing_dob_incomplete_and_legacy_age():
    assert st(CSE, grad()) == "incomplete"
    assert st(CSE, grad(age=25)) == "conditional"

def test_ssc_inclusive_max():
    rules = {"age": {"cutoff": "08-01", "min": 18, "max": 32, "max_inclusive": True}}
    assert st(rules, grad(date_of_birth=date(1994, 8, 2))) == "eligible"   # 32y 11m
    assert st(rules, grad(date_of_birth=date(1994, 8, 1))) == "not_eligible"  # 33

DEF = {
    "age": {"cutoff": "01-01", "min": 19, "max": 25, "max_inclusive": False},
    "qualification": {"min_level": "Bachelor degree"},
    "marital_status": "Unmarried",
    "variants": [
        {"name": "INA", "qualification": {"degrees": ["BE", "BTech"]}, "genders": ["Male"]},
        {"name": "AFA", "qualification": {"class12_stream": ["Science (PCM)"]}},
    ],
}

def test_variants_and_streams():
    r = evaluate(DEF, grad(date_of_birth=date(2004, 6, 1), degree="BA", class12_stream="Science (PCMB)"), 2027, T)
    assert r["status"] == "eligible" and r["best_variant"] == "AFA"
    assert [v["status"] for v in r["variants"]] == ["not_eligible", "eligible"]
    assert st(DEF, grad(date_of_birth=date(2004, 6, 1), marital_status="Married", class12_stream="Science (PCM)")) == "not_eligible"

def test_marks():
    rules = {"qualification": {"min_level": "Bachelor degree", "min_percentage": {"GEN": 60, "SC": 55}}}
    assert st(rules, grad(percentage=58)) == "not_eligible"
    assert st(rules, grad(percentage=58, category="SC")) == "eligible"
    assert st(rules, grad(percentage=58, qualification_status="Final year")) == "conditional"
    assert st(rules, grad()) == "incomplete"

def test_next_cutoff_when_no_cycle():
    rules = {"age": {"cutoff": "08-01", "min": 18, "max": 27, "max_inclusive": True}}
    # no announced cycle -> next 1 Aug after 17 Dec 2026 is 1 Aug 2027
    assert evaluate(rules, grad(date_of_birth=date(1999, 8, 2)), None, T)["status"] == "eligible"
    assert evaluate(rules, grad(date_of_birth=date(1999, 8, 1)), None, T)["status"] == "not_eligible"

def test_validate_rules():
    from app.eligibility import validate_rules
    assert validate_rules(CSE) is None
    assert validate_rules(DEF) is None
    assert "min_level" in validate_rules({"qualification": {"min_level": "PhD"}})
    assert validate_rules({"age": {"min": "abc", "max": 30}}) is not None
    assert validate_rules([]) is not None

def test_default_is_younger_than_max():
    rules = {"age": {"cutoff": "08-01", "min": 18, "max": 27}}
    assert st(rules, grad(date_of_birth=date(2000, 8, 2))) == "eligible"      # 26y 11m on 1 Aug 2027
    assert st(rules, grad(date_of_birth=date(2000, 8, 1))) == "not_eligible"  # turns 27

def test_cutoff_year_offset():
    # CDS-style: exam in 2027, age counted on 1 Jan 2028
    rules = {"age": {"cutoff": "01-01", "cutoff_year_offset": 1, "min": 19, "max": 24}}
    assert st(rules, grad(date_of_birth=date(2008, 12, 31)), 2027) == "eligible"     # 19y 0m on 1 Jan 2028
    assert st(rules, grad(date_of_birth=date(2009, 1, 2)), 2027) == "not_eligible"   # still 18
