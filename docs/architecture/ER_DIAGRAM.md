# EduSphere Entity-Relationship Diagram

```mermaid
erDiagram
  User ||--o{ UserRole : has
  Role ||--o{ UserRole : assigned
  User ||--o{ RefreshSession : owns
  Category ||--o{ Course : categorizes
  User ||--o{ Course : authors
  Course ||--o{ CourseTopic : contains
  CourseTopic ||--o{ Lesson : contains
  Course ||--o{ Enrollment : enrolls
  User ||--o{ Enrollment : joins
  Enrollment ||--o{ LessonProgress : tracks
  Course ||--o{ Assessment : has
  Assessment ||--o{ AssessmentVersion : versions
  AssessmentVersion ||--o{ Question : contains
  Question ||--o{ QuestionOption : has
  Enrollment ||--o{ AssessmentAttempt : takes
  AssessmentAttempt ||--o| AssessmentResult : produces
  Course ||--o{ Assignment : has
  Assignment ||--o| Rubric : uses
  Rubric ||--o{ RubricCriterion : defines
  Enrollment ||--o{ AssignmentSubmission : submits
  AssignmentSubmission ||--o| AssignmentGrade : receives
  Enrollment ||--o| Certificate : earns
  User ||--o{ PaymentOrder : initiates
  PaymentOrder ||--o{ Payment : records
```
