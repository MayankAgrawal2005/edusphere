import time
from fastapi.testclient import TestClient
from app.main import app
from app.config import settings

client = TestClient(app)
HEADERS = {"X-Internal-Token": settings.internal_service_token}


def test_health_and_ready():
    assert client.get("/health").status_code == 200
    assert client.get("/ready").status_code == 200


def test_internal_token_required():
    res = client.post("/v1/grading/mcq", json={})
    assert res.status_code == 401


def test_mcq_grading_deterministic_with_negative_marking():
    payload = {
        "assessment_version_id": "v1",
        "passing_percentage": "60",
        "negative_marking_enabled": True,
        "questions": [
            {
                "question_id": "q1",
                "correct_option_ids": ["o2"],
                "marks": "5",
                "negative_marks": "1",
                "allow_multiple": False,
            },
            {
                "question_id": "q2",
                "correct_option_ids": ["o1", "o3"],
                "marks": "5",
                "negative_marks": "1",
                "allow_multiple": True,
            },
            {
                "question_id": "q3",
                "correct_option_ids": ["o4"],
                "marks": "5",
                "negative_marks": "1",
                "allow_multiple": False,
            },
        ],
        "answers": [
            {"question_id": "q1", "selected_option_ids": ["o2"]},  # +5
            {"question_id": "q2", "selected_option_ids": ["o1"]},  # -1 (incorrect multi)
            # q3 unanswered -> 0
        ],
    }
    res = client.post("/v1/grading/mcq", json=payload, headers=HEADERS)
    assert res.status_code == 200
    data = res.json()
    assert data["earned_marks"] == "4.00"
    assert data["total_marks"] == "15.00"
    assert data["percentage"] == "26.67"
    assert data["passed"] is False
    assert data["correct_count"] == 1
    assert data["incorrect_count"] == 1
    assert data["unanswered_count"] == 1


def test_rubric_grading_and_invalid_score_rejection():
    valid_payload = {
        "assignment_id": "a1",
        "passing_percentage": "50",
        "criteria": [
            {"criterion_id": "c1", "title": "Code Quality", "max_marks": "20", "weight": "1", "entered_score": "18"},
            {"criterion_id": "c2", "title": "Tests", "max_marks": "10", "weight": "1", "entered_score": "8"},
        ],
    }
    res = client.post("/v1/grading/rubric", json=valid_payload, headers=HEADERS)
    assert res.status_code == 200
    assert res.json()["total_marks"] == "26.00"
    assert res.json()["percentage"] == "86.67"
    assert res.json()["passed"] is True

    invalid_payload = {
        "assignment_id": "a1",
        "passing_percentage": "50",
        "criteria": [
            {"criterion_id": "c1", "title": "Code Quality", "max_marks": "20", "weight": "1", "entered_score": "25"},
        ],
    }
    bad_res = client.post("/v1/grading/rubric", json=invalid_payload, headers=HEADERS)
    assert bad_res.status_code == 400
    assert bad_res.json()["detail"]["code"] == "INVALID_RUBRIC_SCORE"


def test_csv_validation_sanitization_and_duplicates():
    csv_text = (
        "prompt,option_a,option_b,option_c,option_d,correct_options,marks,explanation\n"
        "=cmd('calc'),one,two,three,four,A,5,Sanitized\n"
        "What is 2+2?,3,4,5,6,B,5,Basic math\n"
        "What is 2+2?,3,4,5,6,B,5,Duplicate\n"
    )
    res = client.post("/v1/content/csv/validate", json={"csv_content": csv_text}, headers=HEADERS)
    assert res.status_code == 200
    data = res.json()
    assert data["valid"] is False
    assert data["valid_rows"] == 2
    assert data["preview"][0]["prompt"].startswith("'=cmd")
    assert any("Duplicate" in e["message"] for e in data["errors"])


def test_at_risk_analytics_deterministic():
    res = client.post(
        "/v1/analytics/at-risk",
        json={
            "course_id": "c1",
            "inactivity_days_threshold": 7,
            "max_failed_attempts_threshold": 2,
            "learners": [
                {
                    "user_id": "u1",
                    "full_name": "Priya",
                    "email": "priya@edusphere.test",
                    "last_accessed_at": "2026-01-01T00:00:00Z",
                    "failed_attempts": 2,
                    "overdue_assignments": 1,
                    "progress_percentage": 15,
                    "status": "ACTIVE",
                }
            ],
        },
        headers=HEADERS,
    )
    assert res.status_code == 200
    data = res.json()
    assert data["flagged_count"] == 1
    assert len(data["at_risk_learners"][0]["reasons"]) >= 3


def test_mcq_grading_benchmark():
    questions = [
        {"question_id": f"q{i}", "correct_option_ids": ["o1"], "marks": "2", "negative_marks": "0"}
        for i in range(100)
    ]
    answers = [{"question_id": f"q{i}", "selected_option_ids": ["o1"]} for i in range(100)]
    start = time.perf_counter()
    res = client.post(
        "/v1/grading/mcq",
        json={
            "assessment_version_id": "bench",
            "passing_percentage": "60",
            "questions": questions,
            "answers": answers,
        },
        headers=HEADERS,
    )
    elapsed_ms = (time.perf_counter() - start) * 1000
    assert res.status_code == 200
    assert elapsed_ms < 500
