-- Safe additive performance indexes for EduSphere
CREATE INDEX IF NOT EXISTS "CourseStaffAssignment_courseId_roleCode_idx"
  ON "CourseStaffAssignment"("courseId", "roleCode");

CREATE INDEX IF NOT EXISTS "AssessmentAttempt_userId_assessmentVersionId_idx"
  ON "AssessmentAttempt"("userId", "assessmentVersionId");

CREATE INDEX IF NOT EXISTS "AssignmentSubmission_assignmentId_status_idx"
  ON "AssignmentSubmission"("assignmentId", "status");
