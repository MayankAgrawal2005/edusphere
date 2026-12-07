from decimal import Decimal
from typing import List, Optional
from pydantic import BaseModel, Field


class McqQuestionKey(BaseModel):
    question_id: str
    correct_option_ids: List[str]
    marks: Decimal = Field(gt=0)
    negative_marks: Decimal = Field(default=Decimal("0"), ge=0)
    allow_multiple: bool = False


class McqSubmittedAnswer(BaseModel):
    question_id: str
    selected_option_ids: List[str] = Field(default_factory=list)


class McqGradingRequest(BaseModel):
    assessment_version_id: str
    passing_percentage: Decimal = Field(ge=0, le=100)
    negative_marking_enabled: bool = False
    questions: List[McqQuestionKey]
    answers: List[McqSubmittedAnswer]


class QuestionBreakdown(BaseModel):
    question_id: str
    status: str  # CORRECT, INCORRECT, UNANSWERED
    earned_marks: str
    max_marks: str
    selected_option_ids: List[str]
    correct_option_ids: List[str]


class McqGradingResponse(BaseModel):
    assessment_version_id: str
    earned_marks: str
    total_marks: str
    percentage: str
    passed: bool
    correct_count: int
    incorrect_count: int
    unanswered_count: int
    breakdown: List[QuestionBreakdown]


class RubricCriterionInput(BaseModel):
    criterion_id: str
    title: str
    max_marks: Decimal = Field(gt=0)
    weight: Decimal = Field(default=Decimal("1"), gt=0)
    entered_score: Decimal = Field(ge=0)


class RubricGradingRequest(BaseModel):
    assignment_id: str
    passing_percentage: Decimal = Field(ge=0, le=100)
    criteria: List[RubricCriterionInput]


class RubricGradingResponse(BaseModel):
    assignment_id: str
    total_marks: str
    max_marks: str
    percentage: str
    passed: bool
    criteria_breakdown: List[dict]


class CsvValidateRequest(BaseModel):
    csv_content: str
    max_rows: int = 200


class AssignmentMetadataRequest(BaseModel):
    filename: str
    declared_mime_type: str
    size_bytes: int = Field(ge=0)
    max_size_bytes: int = 10 * 1024 * 1024


class CertificatePrepareRequest(BaseModel):
    certificate_number: str
    learner_name: str
    course_title: str
    issued_at_iso: str
    verification_url: str
    instructor_name: Optional[str] = None


class CourseCompletionAnalyticsRequest(BaseModel):
    course_id: str
    enrollments: List[dict]
    assessment_results: List[dict] = Field(default_factory=list)
    assignment_submissions: List[dict] = Field(default_factory=list)


class LearnerProgressAnalyticsRequest(BaseModel):
    user_id: str
    enrollments: List[dict]
    activities: List[dict] = Field(default_factory=list)


class CohortPerformanceRequest(BaseModel):
    course_id: str
    topics: List[dict] = Field(default_factory=list)
    enrollments: List[dict] = Field(default_factory=list)


class AtRiskRequest(BaseModel):
    course_id: str
    learners: List[dict]
    inactivity_days_threshold: int = 7
    max_failed_attempts_threshold: int = 2
