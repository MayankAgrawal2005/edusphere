from fastapi import Depends, FastAPI
from .analytics import (
    compute_at_risk_learners,
    compute_cohort_performance,
    compute_course_completion,
    compute_learner_progress,
)
from .content_utils import (
    prepare_certificate_payload,
    validate_assignment_metadata,
    validate_question_csv,
)
from .grading import grade_mcq, grade_rubric
from .schemas import (
    AssignmentMetadataRequest,
    AtRiskRequest,
    CertificatePrepareRequest,
    CohortPerformanceRequest,
    CourseCompletionAnalyticsRequest,
    CsvValidateRequest,
    LearnerProgressAnalyticsRequest,
    McqGradingRequest,
    RubricGradingRequest,
)
from .security import verify_internal_token

app = FastAPI(
    title="EduSphere Python Grading & Analytics Service",
    version="1.0.0",
    docs_url="/docs",
)


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "edusphere-python"}


@app.get("/ready")
def ready() -> dict:
    return {"status": "ready", "service": "edusphere-python"}


@app.post("/v1/grading/mcq", dependencies=[Depends(verify_internal_token)])
def api_grade_mcq(payload: McqGradingRequest):
    return grade_mcq(payload)


@app.post("/v1/grading/rubric", dependencies=[Depends(verify_internal_token)])
def api_grade_rubric(payload: RubricGradingRequest):
    return grade_rubric(payload)


@app.post("/v1/content/csv/validate", dependencies=[Depends(verify_internal_token)])
def api_validate_csv(payload: CsvValidateRequest):
    return validate_question_csv(payload)


@app.post("/v1/content/assignment-metadata", dependencies=[Depends(verify_internal_token)])
def api_assignment_metadata(payload: AssignmentMetadataRequest):
    return validate_assignment_metadata(payload)


@app.post("/v1/certificates/prepare", dependencies=[Depends(verify_internal_token)])
def api_prepare_certificate(payload: CertificatePrepareRequest):
    return prepare_certificate_payload(payload)


@app.post("/v1/analytics/course-completion", dependencies=[Depends(verify_internal_token)])
def api_course_completion(payload: CourseCompletionAnalyticsRequest):
    return compute_course_completion(payload)


@app.post("/v1/analytics/learner-progress", dependencies=[Depends(verify_internal_token)])
def api_learner_progress(payload: LearnerProgressAnalyticsRequest):
    return compute_learner_progress(payload)


@app.post("/v1/analytics/cohort-performance", dependencies=[Depends(verify_internal_token)])
def api_cohort_performance(payload: CohortPerformanceRequest):
    return compute_cohort_performance(payload)


@app.post("/v1/analytics/at-risk", dependencies=[Depends(verify_internal_token)])
def api_at_risk(payload: AtRiskRequest):
    return compute_at_risk_learners(payload)
