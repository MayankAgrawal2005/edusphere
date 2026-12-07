# EduSphere — Role-Wise Manual Testing Checklist

Demo password (when `ENABLE_DEMO_SEED=true` and `DEMO_PASSWORD=12345678`): `12345678`.

## 1. Learner (`rohan@edusphere.test` / `priya@edusphere.test`)
| Step | Page | Action | Expected Result | DB State to Verify |
|---|---|---|---|---|
| 1.1 | `/register` | Register a new account with mismatched passwords | Inline field error below Confirm Password; form data preserved | No `User` row created |
| 1.2 | `/login` | Sign in as `priya@edusphere.test` | Redirects to `/learner` with enrolled courses | `RefreshSession` created |
| 1.3 | `/courses` | Search "Python", filter Free | Shows *Introduction to Python* | Reads published `Course` rows |
| 1.4 | `/learn/<course1Id>` | Open lesson, click **Mark as Complete** | Toast "Your lesson progress has been saved."; progress % updates | `LessonProgress.isCompleted = true` |
| 1.5 | `/learn/<course3Id>` | Try accessing Lesson 2 directly before Lesson 1 | Shows **Lesson Locked** banner (`LESSON_LOCKED`) | No `LessonProgress` for Lesson 2 |
| 1.6 | `/learner/certificates` | Sign in as `rohan@edusphere.test`, click **Download PDF** | Downloads `EDU-2026-PY101-0001.pdf` with QR code | `Certificate` row exists |
| 1.7 | `/verify/EDU-2026-PY101-0001` | Open public verification URL | Shows Verified EduSphere Certificate | Matches `Certificate` record |

## 2. Course Author (`neha@edusphere.test`)
| Step | Page | Action | Expected Result | DB State to Verify |
|---|---|---|---|---|
| 2.1 | `/author` | Create a new draft course | Toast "Course draft created successfully." | `Course.status = DRAFT` |
| 2.2 | `/author` | Validate question CSV with duplicate row | Shows row-level error without importing | No `Question` rows created |

## 3. Assessor (`amit@edusphere.test`)
| Step | Page | Action | Expected Result | DB State to Verify |
|---|---|---|---|---|
| 3.1 | `/assessor` | Enter score exceeding criterion max marks and click Save | Error toast `INVALID_RUBRIC_SCORE` with max vs entered | No `AssignmentGrade` updated |
| 3.2 | `/assessor` | Enter valid rubric scores and click **Publish Grade** | Python rubric service computes total & percentage; learner notified | `AssignmentGrade.isPublished = true` |

## 4. Instructor (`rahul@edusphere.test`)
| Step | Page | Action | Expected Result | DB State to Verify |
|---|---|---|---|---|
| 4.1 | `/instructor` | Select *Introduction to Python* | Displays cohort BarChart and at-risk learners with reasons | Queries `Enrollment` & `AssessmentAttempt` |

## 5. Administrator (`admin@edusphere.test`)
| Step | Page | Action | Expected Result | DB State to Verify |
|---|---|---|---|---|
| 5.1 | `/admin` | Approve *Data Analytics with Python* (`IN_REVIEW`) | Toast "Your course has been published..." | `Course.status = PUBLISHED`, `CourseChangeHistory` added |
| 5.2 | `/admin` | Deactivate a test learner account | Account marked inactive; active sessions revoked | `User.isActive = false`, `RefreshSession.revokedAt` set |
