from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from .schemas import (
    AtRiskRequest,
    CohortPerformanceRequest,
    CourseCompletionAnalyticsRequest,
    LearnerProgressAnalyticsRequest,
)


def _round2(val: float) -> float:
    return float(Decimal(str(val)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def compute_course_completion(payload: CourseCompletionAnalyticsRequest) -> dict:
    total = len(payload.enrollments)
    completed = sum(1 for e in payload.enrollments if e.get("status") == "COMPLETED")
    active = sum(1 for e in payload.enrollments if e.get("status") == "ACTIVE")
    avg_progress = (
        sum(float(e.get("progress_percentage", 0)) for e in payload.enrollments) / total
        if total > 0
        else 0.0
    )

    scores = [float(r.get("percentage", 0)) for r in payload.assessment_results]
    passed_count = sum(1 for r in payload.assessment_results if r.get("passed") is True)
    avg_score = sum(scores) / len(scores) if scores else 0.0
    pass_rate = (passed_count / len(scores)) * 100 if scores else 0.0

    submitted_count = len(payload.assignment_submissions)
    submission_rate = (submitted_count / total) * 100 if total > 0 else 0.0

    return {
        "course_id": payload.course_id,
        "enrollment_count": total,
        "active_learners": active,
        "completed_learners": completed,
        "completion_rate": _round2((completed / total) * 100 if total > 0 else 0.0),
        "average_progress": _round2(avg_progress),
        "average_assessment_score": _round2(avg_score),
        "pass_rate": _round2(pass_rate),
        "assignment_submission_rate": _round2(min(submission_rate, 100.0)),
    }


def compute_learner_progress(payload: LearnerProgressAnalyticsRequest) -> dict:
    total_courses = len(payload.enrollments)
    completed_courses = sum(1 for e in payload.enrollments if e.get("status") == "COMPLETED")
    avg_progress = (
        sum(float(e.get("progress_percentage", 0)) for e in payload.enrollments) / total_courses
        if total_courses > 0
        else 0.0
    )
    return {
        "user_id": payload.user_id,
        "enrolled_courses": total_courses,
        "completed_courses": completed_courses,
        "average_progress": _round2(avg_progress),
        "recent_activity_count": len(payload.activities),
    }


def compute_cohort_performance(payload: CohortPerformanceRequest) -> dict:
    buckets = {"0-25%": 0, "26-50%": 0, "51-75%": 0, "76-100%": 0}
    for e in payload.enrollments:
        p = float(e.get("progress_percentage", 0))
        if p <= 25:
            buckets["0-25%"] += 1
        elif p <= 50:
            buckets["26-50%"] += 1
        elif p <= 75:
            buckets["51-75%"] += 1
        else:
            buckets["76-100%"] += 1

    return {
        "course_id": payload.course_id,
        "total_learners": len(payload.enrollments),
        "progress_distribution": [
            {"range": k, "count": v} for k, v in buckets.items()
        ],
        "topic_summary": payload.topics,
    }


def compute_at_risk_learners(payload: AtRiskRequest) -> dict:
    now = datetime.now(timezone.utc)
    flagged = []

    for learner in payload.learners:
        reasons = []
        last_active_iso = learner.get("last_accessed_at")
        if last_active_iso:
            try:
                last_dt = datetime.fromisoformat(last_active_iso.replace("Z", "+00:00"))
                days_inactive = (now - last_dt).days
                if days_inactive >= payload.inactivity_days_threshold:
                    reasons.append(
                        f"No learning activity recorded for {days_inactive} days (threshold: {payload.inactivity_days_threshold} days)."
                    )
            except ValueError:
                pass
        else:
            reasons.append("No learning activity recorded since enrollment.")

        failed_attempts = int(learner.get("failed_attempts", 0))
        if failed_attempts >= payload.max_failed_attempts_threshold:
            reasons.append(
                f"Recorded {failed_attempts} failed assessment attempts (threshold: {payload.max_failed_attempts_threshold})."
            )

        overdue_assignments = int(learner.get("overdue_assignments", 0))
        if overdue_assignments > 0:
            reasons.append(f"Has {overdue_assignments} overdue mandatory assignment(s).")

        progress = float(learner.get("progress_percentage", 0))
        if progress < 25.0 and learner.get("status") == "ACTIVE" and reasons:
            reasons.append(f"Overall course progress is low ({_round2(progress)}%).")

        if reasons:
            flagged.append(
                {
                    "user_id": learner.get("user_id"),
                    "full_name": learner.get("full_name"),
                    "email": learner.get("email"),
                    "progress_percentage": _round2(progress),
                    "reasons": reasons,
                }
            )

    return {
        "course_id": payload.course_id,
        "flagged_count": len(flagged),
        "at_risk_learners": flagged,
    }
