from decimal import Decimal, ROUND_HALF_UP
from fastapi import HTTPException, status
from .schemas import (
    McqGradingRequest,
    McqGradingResponse,
    QuestionBreakdown,
    RubricGradingRequest,
    RubricGradingResponse,
)

TWO_DP = Decimal("0.01")


def q2(value: Decimal) -> Decimal:
    return value.quantize(TWO_DP, rounding=ROUND_HALF_UP)


def grade_mcq(payload: McqGradingRequest) -> McqGradingResponse:
    answer_map = {a.question_id: set(a.selected_option_ids) for a in payload.answers}
    total_marks = Decimal("0")
    earned_marks = Decimal("0")
    correct_count = 0
    incorrect_count = 0
    unanswered_count = 0
    breakdown = []

    for q in payload.questions:
        total_marks += q.marks
        selected = answer_map.get(q.question_id, set())
        correct_set = set(q.correct_option_ids)

        if not selected:
            unanswered_count += 1
            q_earned = Decimal("0")
            q_status = "UNANSWERED"
        elif selected == correct_set:
            correct_count += 1
            q_earned = q.marks
            q_status = "CORRECT"
        else:
            incorrect_count += 1
            q_earned = -q.negative_marks if payload.negative_marking_enabled else Decimal("0")
            q_status = "INCORRECT"

        earned_marks += q_earned
        breakdown.append(
            QuestionBreakdown(
                question_id=q.question_id,
                status=q_status,
                earned_marks=str(q2(q_earned)),
                max_marks=str(q2(q.marks)),
                selected_option_ids=sorted(selected),
                correct_option_ids=sorted(correct_set),
            )
        )

    if earned_marks < Decimal("0"):
        earned_marks = Decimal("0")

    percentage = (
        q2((earned_marks / total_marks) * Decimal("100"))
        if total_marks > Decimal("0")
        else Decimal("0.00")
    )
    passed = percentage >= payload.passing_percentage

    return McqGradingResponse(
        assessment_version_id=payload.assessment_version_id,
        earned_marks=str(q2(earned_marks)),
        total_marks=str(q2(total_marks)),
        percentage=str(percentage),
        passed=passed,
        correct_count=correct_count,
        incorrect_count=incorrect_count,
        unanswered_count=unanswered_count,
        breakdown=breakdown,
    )


def grade_rubric(payload: RubricGradingRequest) -> RubricGradingResponse:
    if not payload.criteria:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "VALIDATION_FAILED",
                "message": "At least one rubric criterion is required for grading.",
            },
        )

    total_weighted_score = Decimal("0")
    total_weighted_max = Decimal("0")
    criteria_breakdown = []

    for c in payload.criteria:
        if c.entered_score > c.max_marks:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "code": "INVALID_RUBRIC_SCORE",
                    "message": f"The maximum allowed score for {c.title} is {c.max_marks} marks. You entered {c.entered_score} marks.",
                    "details": {
                        "criterionId": c.criterion_id,
                        "criterionTitle": c.title,
                        "maxMarks": str(c.max_marks),
                        "entered": str(c.entered_score),
                    },
                },
            )
        weighted_score = c.entered_score * c.weight
        weighted_max = c.max_marks * c.weight
        total_weighted_score += weighted_score
        total_weighted_max += weighted_max
        criteria_breakdown.append(
            {
                "criterion_id": c.criterion_id,
                "title": c.title,
                "entered_score": str(q2(c.entered_score)),
                "max_marks": str(q2(c.max_marks)),
                "weight": str(q2(c.weight)),
                "weighted_score": str(q2(weighted_score)),
            }
        )

    percentage = (
        q2((total_weighted_score / total_weighted_max) * Decimal("100"))
        if total_weighted_max > Decimal("0")
        else Decimal("0.00")
    )
    passed = percentage >= payload.passing_percentage

    return RubricGradingResponse(
        assignment_id=payload.assignment_id,
        total_marks=str(q2(total_weighted_score)),
        max_marks=str(q2(total_weighted_max)),
        percentage=str(percentage),
        passed=passed,
        criteria_breakdown=criteria_breakdown,
    )
