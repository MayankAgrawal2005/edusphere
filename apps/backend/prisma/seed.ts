import { PrismaClient, RoleCode, CourseStatus, DifficultyLevel, LessonType, EnrollmentStatus, AttemptStatus, SubmissionStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const prisma = new PrismaClient();

async function main() {
  console.log('Starting EduSphere idempotent database seed...');

  // 1. Seed Roles
  const roleDefs: Array<{ code: RoleCode; name: string; description: string }> = [
    { code: 'LEARNER', name: 'Learner', description: 'Enrolls in courses, completes lessons, assessments, and assignments' },
    { code: 'INSTRUCTOR', name: 'Instructor', description: 'Manages assigned courses, monitors learners, and grades work' },
    { code: 'COURSE_AUTHOR', name: 'Course Author', description: 'Creates and maintains course curriculum, assessments, and assignments' },
    { code: 'ASSESSOR', name: 'Assessor', description: 'Evaluates assignment submissions and re-evaluation requests' },
    { code: 'ADMIN', name: 'Administrator', description: 'Platform governance, user management, and course publishing' },
  ];

  const roles: Record<string, string> = {};
  for (const r of roleDefs) {
    const role = await prisma.role.upsert({
      where: { code: r.code },
      update: { name: r.name, description: r.description },
      create: r,
    });
    roles[r.code] = role.id;
  }

  // 2. Seed Demo Users (requires ENABLE_DEMO_SEED=true)
  const enableDemoSeed = process.env.ENABLE_DEMO_SEED === 'true';
  if (!enableDemoSeed) {
    console.log('ENABLE_DEMO_SEED is not "true". Roles seeded; skipping demo accounts and sample data.');
    return;
  }

  const demoPassword = process.env.DEMO_PASSWORD || '12345678';
  const passwordHash = await bcrypt.hash(demoPassword, 10);

  const demoUsers: Array<{ email: string; fullName: string; role: RoleCode; headline: string }> = [
    { email: 'admin@edusphere.test', fullName: 'Admin', role: 'ADMIN', headline: 'Platform Administrator' },
    { email: 'rahul@edusphere.test', fullName: 'Rahul', role: 'INSTRUCTOR', headline: 'Senior Python & Web Instructor' },
    { email: 'neha@edusphere.test', fullName: 'Neha', role: 'COURSE_AUTHOR', headline: 'Lead Curriculum Architect' },
    { email: 'amit@edusphere.test', fullName: 'Amit', role: 'ASSESSOR', headline: 'Lead Technical Assessor' },
    { email: 'rohan@edusphere.test', fullName: 'Rohan', role: 'LEARNER', headline: 'Software Engineering Learner' },
    { email: 'priya@edusphere.test', fullName: 'Priya', role: 'LEARNER', headline: 'Data & Backend Learner' },
  ];

  const users: Record<string, string> = {};
  for (const u of demoUsers) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { fullName: u.fullName, isActive: true, isEmailVerified: true },
      create: {
        email: u.email,
        fullName: u.fullName,
        passwordHash,
        isActive: true,
        isEmailVerified: true,
        profile: {
          create: {
            headline: u.headline,
            timezone: 'Asia/Kolkata',
          },
        },
        notificationPreference: {
          create: {},
        },
      },
    });
    users[u.email] = user.id;

    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: roles[u.role] } },
      update: {},
      create: { userId: user.id, roleId: roles[u.role], assignedBy: users['admin@edusphere.test'] ?? user.id },
    });
  }

  // 3. Seed Categories
  const categoryDefs = [
    { name: 'Programming', slug: 'programming', description: 'Foundational and advanced programming languages', iconName: 'Code2' },
    { name: 'Web Development', slug: 'web-development', description: 'Modern frontend and full-stack web engineering', iconName: 'Globe' },
    { name: 'Databases', slug: 'databases', description: 'Relational databases, SQL, and data modeling', iconName: 'Database' },
    { name: 'Data Analytics', slug: 'data-analytics', description: 'Data analysis, visualization, and Python workflows', iconName: 'BarChart3' },
  ];

  const categories: Record<string, string> = {};
  for (const c of categoryDefs) {
    const cat = await prisma.category.upsert({
      where: { slug: c.slug },
      update: { name: c.name, description: c.description, iconName: c.iconName },
      create: c,
    });
    categories[c.slug] = cat.id;
  }

  const authorId = users['neha@edusphere.test'];
  const instructorId = users['rahul@edusphere.test'];
  const assessorId = users['amit@edusphere.test'];
  const rohanId = users['rohan@edusphere.test'];
  const priyaId = users['priya@edusphere.test'];
  const adminId = users['admin@edusphere.test'];

  const now = new Date();
  const in14Days = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const in21Days = new Date(now.getTime() + 21 * 24 * 60 * 60 * 1000);

  // 4. Course 1: Introduction to Python (Free, Published, Certificate Enabled)
  const course1 = await prisma.course.upsert({
    where: { slug: 'introduction-to-python' },
    update: {},
    create: {
      title: 'Introduction to Python',
      slug: 'introduction-to-python',
      shortDescription: 'Master Python syntax, control flow, functions, and data structures from scratch.',
      detailedDescription:
        'A structured beginner-friendly course covering Python fundamentals, variables, loops, functions, and practical problem-solving with hands-on exercises and graded assessments.',
      categoryId: categories['programming'],
      authorId,
      difficulty: DifficultyLevel.BEGINNER,
      durationMinutes: 240,
      isFree: true,
      pricePaise: 0,
      learningOutcomes: [
        'Write clean Python programs using variables, conditionals, and loops',
        'Design reusable functions and work with lists and dictionaries',
        'Solve practical scripting problems with confidence',
      ],
      requirements: ['No prior programming experience required', 'A computer with Python 3 installed'],
      status: CourseStatus.PUBLISHED,
      certificateEnabled: true,
      publishedAt: now,
      certificateRequirement: {
        create: {
          requireAllMandatoryLessons: true,
          requireAllMandatoryAssess: true,
          requireAllMandatoryAssigns: true,
          minProgressPercentage: 100,
        },
      },
    },
  });

  // Assign staff to Course 1
  for (const [uid, role] of [
    [instructorId, 'INSTRUCTOR'],
    [assessorId, 'ASSESSOR'],
  ] as const) {
    await prisma.courseStaffAssignment.upsert({
      where: { courseId_userId_roleCode: { courseId: course1.id, userId: uid, roleCode: role } },
      update: {},
      create: { courseId: course1.id, userId: uid, roleCode: role, assignedBy: adminId },
    });
  }

  // Topics & Lessons for Course 1 (only create if none exist)
  const existingTopics1 = await prisma.courseTopic.findMany({ where: { courseId: course1.id }, include: { lessons: true } });
  let c1Lessons: string[] = [];
  if (existingTopics1.length === 0) {
    const t1 = await prisma.courseTopic.create({
      data: {
        courseId: course1.id,
        title: 'Getting Started with Python',
        description: 'Environment setup, variables, and basic types',
        orderIndex: 1,
        lessons: {
          create: [
            {
              title: 'Welcome & Python Setup',
              slug: 'welcome-python-setup',
              type: LessonType.VIDEO,
              videoProvider: 'youtube',
              videoUrl: 'https://www.youtube.com/watch?v=_uQrJ0TkZlc',
              contentMarkdown: '# Welcome to Python\n\nIn this lesson, you will set up Python 3 and run your first script.',
              durationSeconds: 420,
              orderIndex: 1,
              isMandatory: true,
              isFreePreview: true,
            },
            {
              title: 'Variables, Numbers, and Strings',
              slug: 'variables-numbers-strings',
              type: LessonType.TEXT,
              contentMarkdown:
                '# Variables & Data Types\n\nPython uses dynamic typing. Common built-in types include `int`, `float`, `str`, and `bool`.\n\n```python\nname = "EduSphere"\nyear = 2026\nprint(f"Welcome to {name} ({year})")\n```',
              durationSeconds: 360,
              orderIndex: 2,
              isMandatory: true,
            },
          ],
        },
      },
      include: { lessons: true },
    });

    const t2 = await prisma.courseTopic.create({
      data: {
        courseId: course1.id,
        title: 'Control Flow & Functions',
        description: 'Conditionals, loops, and reusable functions',
        orderIndex: 2,
        lessons: {
          create: [
            {
              title: 'Conditionals and Loops',
              slug: 'conditionals-and-loops',
              type: LessonType.TEXT,
              contentMarkdown:
                '# Control Flow\n\nUse `if`, `elif`, `else` for branching and `for`/`while` loops for iteration.',
              durationSeconds: 480,
              orderIndex: 1,
              isMandatory: true,
            },
            {
              title: 'Writing Reusable Functions',
              slug: 'writing-reusable-functions',
              type: LessonType.VIDEO,
              videoProvider: 'youtube',
              videoUrl: 'https://www.youtube.com/watch?v=9Os0o3wzS_I',
              contentMarkdown: '# Functions in Python\n\nDefine functions with `def` and return values cleanly.',
              durationSeconds: 540,
              orderIndex: 2,
              isMandatory: true,
            },
          ],
        },
      },
      include: { lessons: true },
    });

    c1Lessons = [...t1.lessons, ...t2.lessons].map((l) => l.id);
  } else {
    c1Lessons = existingTopics1.flatMap((t) => t.lessons.map((l) => l.id));
  }

  // Course 1 Assessment
  let c1Assessment = await prisma.assessment.findFirst({ where: { courseId: course1.id } });
  let c1VersionId = '';
  let c1QuestionIds: Array<{ id: string; correctOptionId: string }> = [];
  if (!c1Assessment) {
    c1Assessment = await prisma.assessment.create({
      data: {
        courseId: course1.id,
        title: 'Python Fundamentals Quiz',
        description: 'Evaluate your understanding of Python variables, control flow, and functions.',
        instructions: 'Answer all 3 multiple-choice questions within 15 minutes. Passing score is 60%.',
        timeLimitMinutes: 15,
        maxAttempts: 3,
        passingPercentage: 60,
        isMandatory: true,
        isPublished: true,
        availableFrom: now,
        deadlineAt: in21Days,
        versions: {
          create: {
            versionNumber: 1,
            totalMarks: 15,
            passingPercentage: 60,
            timeLimitMinutes: 15,
            isFrozen: true,
          },
        },
      },
    });
    const v1 = await prisma.assessmentVersion.findFirstOrThrow({ where: { assessmentId: c1Assessment.id } });
    c1VersionId = v1.id;

    const q1 = await prisma.question.create({
      data: {
        assessmentVersionId: v1.id,
        prompt: 'Which keyword is used to define a function in Python?',
        explanation: 'Python uses the `def` keyword to declare functions.',
        marks: 5,
        orderIndex: 1,
        options: {
          create: [
            { label: 'func', isCorrect: false, orderIndex: 1 },
            { label: 'def', isCorrect: true, orderIndex: 2 },
            { label: 'function', isCorrect: false, orderIndex: 3 },
            { label: 'define', isCorrect: false, orderIndex: 4 },
          ],
        },
      },
      include: { options: true },
    });

    const q2 = await prisma.question.create({
      data: {
        assessmentVersionId: v1.id,
        prompt: 'What is the output type of `3 / 2` in Python 3?',
        explanation: 'Single-slash division `/` always returns a float in Python 3.',
        marks: 5,
        orderIndex: 2,
        options: {
          create: [
            { label: 'int', isCorrect: false, orderIndex: 1 },
            { label: 'float', isCorrect: true, orderIndex: 2 },
            { label: 'str', isCorrect: false, orderIndex: 3 },
            { label: 'decimal', isCorrect: false, orderIndex: 4 },
          ],
        },
      },
      include: { options: true },
    });

    const q3 = await prisma.question.create({
      data: {
        assessmentVersionId: v1.id,
        prompt: 'Which data structure stores key-value pairs in Python?',
        explanation: 'A `dict` (dictionary) maps unique keys to values.',
        marks: 5,
        orderIndex: 3,
        options: {
          create: [
            { label: 'list', isCorrect: false, orderIndex: 1 },
            { label: 'tuple', isCorrect: false, orderIndex: 2 },
            { label: 'dict', isCorrect: true, orderIndex: 3 },
            { label: 'set', isCorrect: false, orderIndex: 4 },
          ],
        },
      },
      include: { options: true },
    });

    c1QuestionIds = [q1, q2, q3].map((q) => ({
      id: q.id,
      correctOptionId: q.options.find((o) => o.isCorrect)!.id,
    }));
  }

  // Course 1 Assignment
  let c1Assignment = await prisma.assignment.findFirst({ where: { courseId: course1.id } });
  let c1CriteriaIds: string[] = [];
  if (!c1Assignment) {
    c1Assignment = await prisma.assignment.create({
      data: {
        courseId: course1.id,
        title: 'Build a CLI Expense Tracker in Python',
        description: 'Write a Python script that records expenses and computes category totals.',
        instructions: 'Submit your Python approach summary and attach your script or report.',
        maxMarks: 20,
        passingPercentage: 50,
        isMandatory: true,
        isPublished: true,
        deadlineAt: in14Days,
        rubric: {
          create: {
            title: 'Python CLI Project Rubric',
            criteria: {
              create: [
                { title: 'Correctness & Logic', description: 'Calculations and edge cases work accurately', maxMarks: 10, weight: 1, orderIndex: 1 },
                { title: 'Code Structure & Readability', description: 'Clean functions, naming, and comments', maxMarks: 10, weight: 1, orderIndex: 2 },
              ],
            },
          },
        },
      },
    });
    const rub = await prisma.rubric.findUnique({ where: { assignmentId: c1Assignment.id }, include: { criteria: true } });
    c1CriteriaIds = rub?.criteria.map((c) => c.id) ?? [];
  }

  // 5. Course 2: Web Development Fundamentals (Paid: Rs. 499 = 49900 paise)
  const course2 = await prisma.course.upsert({
    where: { slug: 'web-development-fundamentals' },
    update: {},
    create: {
      title: 'Web Development Fundamentals',
      slug: 'web-development-fundamentals',
      shortDescription: 'Build responsive, accessible web applications with HTML5, CSS3, and modern JavaScript.',
      detailedDescription:
        'Learn semantic HTML, modern CSS Flexbox & Grid, DOM manipulation, and asynchronous JavaScript fetch workflows.',
      categoryId: categories['web-development'],
      authorId,
      difficulty: DifficultyLevel.BEGINNER,
      durationMinutes: 300,
      isFree: false,
      pricePaise: 49900,
      learningOutcomes: [
        'Build accessible semantic HTML5 layouts',
        'Style responsive pages using CSS Grid and Flexbox',
        'Fetch and render live API data with modern JavaScript',
      ],
      requirements: ['Basic computer literacy'],
      status: CourseStatus.PUBLISHED,
      certificateEnabled: true,
      publishedAt: now,
      certificateRequirement: { create: {} },
    },
  });

  await prisma.courseStaffAssignment.upsert({
    where: { courseId_userId_roleCode: { courseId: course2.id, userId: instructorId, roleCode: 'INSTRUCTOR' } },
    update: {},
    create: { courseId: course2.id, userId: instructorId, roleCode: 'INSTRUCTOR', assignedBy: adminId },
  });

  const existingTopics2 = await prisma.courseTopic.findMany({ where: { courseId: course2.id } });
  if (existingTopics2.length === 0) {
    await prisma.courseTopic.create({
      data: {
        courseId: course2.id,
        title: 'Semantic HTML & Modern CSS',
        orderIndex: 1,
        lessons: {
          create: [
            {
              title: 'HTML5 Document Structure',
              slug: 'html5-document-structure',
              type: LessonType.TEXT,
              contentMarkdown: '# Semantic HTML5\n\nUse `<header>`, `<main>`, `<article>`, and `<footer>` for accessibility.',
              durationSeconds: 360,
              orderIndex: 1,
              isFreePreview: true,
            },
            {
              title: 'Responsive Layouts with Flexbox & Grid',
              slug: 'flexbox-and-grid',
              type: LessonType.VIDEO,
              videoProvider: 'youtube',
              videoUrl: 'https://www.youtube.com/watch?v=JJSoEo8JSnc',
              durationSeconds: 480,
              orderIndex: 2,
            },
          ],
        },
      },
    });
    await prisma.courseTopic.create({
      data: {
        courseId: course2.id,
        title: 'JavaScript Essentials',
        orderIndex: 2,
        lessons: {
          create: [
            {
              title: 'DOM Events & State',
              slug: 'dom-events-state',
              type: LessonType.TEXT,
              contentMarkdown: '# DOM Events\n\nAttach event listeners cleanly and update UI state predictably.',
              durationSeconds: 420,
              orderIndex: 1,
            },
            {
              title: 'Async/Await & Fetch API',
              slug: 'async-await-fetch',
              type: LessonType.TEXT,
              contentMarkdown: '# Fetch API\n\nHandle loading, success, and error states when calling REST APIs.',
              durationSeconds: 450,
              orderIndex: 2,
            },
          ],
        },
      },
    });
    await prisma.assignment.create({
      data: {
        courseId: course2.id,
        title: 'Responsive Portfolio Landing Page',
        description: 'Design a responsive landing page using semantic HTML and CSS Grid.',
        instructions: 'Provide a summary of your layout structure and accessibility checks.',
        maxMarks: 25,
        deadlineAt: in21Days,
      },
    });
  }

  // 6. Course 3: SQL and Database Essentials (Free, Sequential Unlocking)
  const course3 = await prisma.course.upsert({
    where: { slug: 'sql-and-database-essentials' },
    update: {},
    create: {
      title: 'SQL and Database Essentials',
      slug: 'sql-and-database-essentials',
      shortDescription: 'Design normalized relational schemas and write fast PostgreSQL queries.',
      detailedDescription:
        'Master relational modeling, primary/foreign keys, JOINs, aggregations, indexes, and transactional integrity in PostgreSQL.',
      categoryId: categories['databases'],
      authorId,
      difficulty: DifficultyLevel.INTERMEDIATE,
      durationMinutes: 210,
      isFree: true,
      pricePaise: 0,
      learningOutcomes: [
        'Write complex SELECT, JOIN, and GROUP BY queries',
        'Normalize schemas and enforce foreign key integrity',
        'Understand database transactions and indexing',
      ],
      requirements: ['Basic familiarity with tables or spreadsheets'],
      status: CourseStatus.PUBLISHED,
      certificateEnabled: true,
      publishedAt: now,
      certificateRequirement: { create: {} },
    },
  });

  await prisma.courseStaffAssignment.upsert({
    where: { courseId_userId_roleCode: { courseId: course3.id, userId: instructorId, roleCode: 'INSTRUCTOR' } },
    update: {},
    create: { courseId: course3.id, userId: instructorId, roleCode: 'INSTRUCTOR', assignedBy: adminId },
  });

  const existingTopics3 = await prisma.courseTopic.findMany({ where: { courseId: course3.id } });
  if (existingTopics3.length === 0) {
    await prisma.courseTopic.create({
      data: {
        courseId: course3.id,
        title: 'Relational Modeling & Queries',
        orderIndex: 1,
        lessons: {
          create: [
            {
              title: 'Tables, Keys, and Normalization',
              slug: 'tables-keys-normalization',
              type: LessonType.TEXT,
              contentMarkdown: '# Relational Modeling\n\nPrimary keys uniquely identify rows; foreign keys enforce referential integrity.',
              durationSeconds: 360,
              orderIndex: 1,
              isSequential: true,
            },
            {
              title: 'SELECT, WHERE, and JOINs',
              slug: 'select-where-joins',
              type: LessonType.TEXT,
              contentMarkdown: '# SQL Joins\n\nCombine normalized tables using `INNER JOIN` and `LEFT JOIN`.',
              durationSeconds: 420,
              orderIndex: 2,
              isSequential: true,
            },
          ],
        },
      },
    });
    await prisma.courseTopic.create({
      data: {
        courseId: course3.id,
        title: 'Aggregations & Transactions',
        orderIndex: 2,
        lessons: {
          create: [
            {
              title: 'GROUP BY and Window Functions',
              slug: 'group-by-windows',
              type: LessonType.TEXT,
              contentMarkdown: '# Aggregations\n\nSummarize rows with `COUNT`, `SUM`, and `AVG`.',
              durationSeconds: 420,
              orderIndex: 1,
              isSequential: true,
            },
          ],
        },
      },
    });
  }

  // 7. Course 4: Data Analytics with Python (IN_REVIEW — demonstrates publishing workflow)
  await prisma.course.upsert({
    where: { slug: 'data-analytics-with-python' },
    update: {},
    create: {
      title: 'Data Analytics with Python',
      slug: 'data-analytics-with-python',
      shortDescription: 'Analyze real-world datasets using Python, pandas, and clear statistical summaries.',
      detailedDescription:
        'Explore data cleaning, exploratory data analysis, and cohort metrics using Python.',
      categoryId: categories['data-analytics'],
      authorId,
      difficulty: DifficultyLevel.INTERMEDIATE,
      durationMinutes: 270,
      isFree: true,
      pricePaise: 0,
      learningOutcomes: ['Clean messy CSV datasets', 'Compute cohort and summary metrics'],
      requirements: ['Completion of Introduction to Python'],
      status: CourseStatus.IN_REVIEW,
      certificateEnabled: true,
      topics: {
        create: [
          {
            title: 'Exploratory Data Analysis',
            orderIndex: 1,
            lessons: {
              create: [
                {
                  title: 'Loading and Inspecting Datasets',
                  slug: 'loading-inspecting-datasets',
                  type: LessonType.TEXT,
                  contentMarkdown: '# Inspecting Data\n\nCheck missing values, data types, and summary statistics.',
                  durationSeconds: 360,
                  orderIndex: 1,
                },
              ],
            },
          },
        ],
      },
    },
  });

  // 8. Seed Rohan's Completed Enrollment + Certificate in Course 1
  const rohanEnrollment = await prisma.enrollment.upsert({
    where: { userId_courseId: { userId: rohanId, courseId: course1.id } },
    update: {},
    create: {
      userId: rohanId,
      courseId: course1.id,
      status: EnrollmentStatus.COMPLETED,
      progressPercentage: 100,
      completedAt: now,
      lastAccessedAt: now,
      lastLessonId: c1Lessons[c1Lessons.length - 1] ?? null,
    },
  });

  for (const lessonId of c1Lessons) {
    await prisma.lessonProgress.upsert({
      where: { enrollmentId_lessonId: { enrollmentId: rohanEnrollment.id, lessonId } },
      update: { isCompleted: true, completedAt: now },
      create: { enrollmentId: rohanEnrollment.id, lessonId, isCompleted: true, completedAt: now, timeSpentSec: 360 },
    });
  }

  if (c1VersionId && c1QuestionIds.length === 3) {
    const existingAttempt = await prisma.assessmentAttempt.findFirst({
      where: { enrollmentId: rohanEnrollment.id, assessmentVersionId: c1VersionId },
    });
    if (!existingAttempt) {
      await prisma.assessmentAttempt.create({
        data: {
          enrollmentId: rohanEnrollment.id,
          userId: rohanId,
          assessmentVersionId: c1VersionId,
          attemptNumber: 1,
          status: AttemptStatus.GRADED,
          startedAt: now,
          expiresAt: in14Days,
          submittedAt: now,
          answers: {
            create: c1QuestionIds.map((q) => ({
              questionId: q.id,
              selectedOptionIds: [q.correctOptionId],
            })),
          },
          result: {
            create: {
              earnedMarks: 15,
              totalMarks: 15,
              percentage: 100,
              passed: true,
              breakdownJson: { correctCount: 3, totalQuestions: 3 },
              isPublished: true,
            },
          },
        },
      });
    }
  }

  if (c1Assignment && c1CriteriaIds.length === 2) {
    const existingSub = await prisma.assignmentSubmission.findFirst({
      where: { assignmentId: c1Assignment.id, enrollmentId: rohanEnrollment.id },
    });
    if (!existingSub) {
      await prisma.assignmentSubmission.create({
        data: {
          assignmentId: c1Assignment.id,
          enrollmentId: rohanEnrollment.id,
          userId: rohanId,
          submissionNumber: 1,
          textContent: 'Implemented the Python CLI expense tracker using dictionaries and CSV export.',
          status: SubmissionStatus.GRADED,
          grade: {
            create: {
              graderId: assessorId,
              totalMarks: 18,
              maxMarks: 20,
              percentage: 90,
              passed: true,
              isPublished: true,
              publishedAt: now,
              rubricScores: {
                create: [
                  { criterionId: c1CriteriaIds[0], score: 9, comment: 'Accurate calculations' },
                  { criterionId: c1CriteriaIds[1], score: 9, comment: 'Clean modular functions' },
                ],
              },
            },
          },
          feedbacks: {
            create: {
              authorId: assessorId,
              comment: 'Great work! Clean structure and handles invalid inputs gracefully.',
            },
          },
        },
      });
    }
  }

  await prisma.courseCompletion.upsert({
    where: { enrollmentId: rohanEnrollment.id },
    update: {},
    create: {
      enrollmentId: rohanEnrollment.id,
      completedAt: now,
      policySnapshot: { lessonsCompleted: true, assessmentPassed: true, assignmentPassed: true },
    },
  });

  await prisma.certificate.upsert({
    where: { enrollmentId: rohanEnrollment.id },
    update: {},
    create: {
      certificateNumber: 'EDU-2026-PY101-0001',
      enrollmentId: rohanEnrollment.id,
      userId: rohanId,
      courseId: course1.id,
      policyVersion: 1,
      issuedAt: now,
    },
  });

  // 9. Seed Priya's Active Enrollment in Course 1 & Course 3 (for progress + pending grading demo)
  const priyaEnrollment1 = await prisma.enrollment.upsert({
    where: { userId_courseId: { userId: priyaId, courseId: course1.id } },
    update: {},
    create: {
      userId: priyaId,
      courseId: course1.id,
      status: EnrollmentStatus.ACTIVE,
      progressPercentage: 50,
      lastAccessedAt: now,
      lastLessonId: c1Lessons[1] ?? null,
    },
  });

  if (c1Lessons.length >= 2) {
    for (const lessonId of c1Lessons.slice(0, 2)) {
      await prisma.lessonProgress.upsert({
        where: { enrollmentId_lessonId: { enrollmentId: priyaEnrollment1.id, lessonId } },
        update: {},
        create: { enrollmentId: priyaEnrollment1.id, lessonId, isCompleted: true, completedAt: now, timeSpentSec: 300 },
      });
    }
  }

  if (c1Assignment) {
    const existingPriyaSub = await prisma.assignmentSubmission.findFirst({
      where: { assignmentId: c1Assignment.id, enrollmentId: priyaEnrollment1.id },
    });
    if (!existingPriyaSub) {
      await prisma.assignmentSubmission.create({
        data: {
          assignmentId: c1Assignment.id,
          enrollmentId: priyaEnrollment1.id,
          userId: priyaId,
          submissionNumber: 1,
          textContent: 'Submitted initial expense tracker script with category filtering.',
          status: SubmissionStatus.SUBMITTED,
        },
      });
    }
  }

  await prisma.enrollment.upsert({
    where: { userId_courseId: { userId: priyaId, courseId: course3.id } },
    update: {},
    create: {
      userId: priyaId,
      courseId: course3.id,
      status: EnrollmentStatus.ACTIVE,
      progressPercentage: 0,
      lastAccessedAt: now,
    },
  });

  // 10. Seed Calendar Deadlines & Notifications
  await prisma.calendarEvent.upsert({
    where: { uid: 'seed-c1-assignment-deadline@edusphere.test' },
    update: {},
    create: {
      courseId: course1.id,
      title: 'Python CLI Expense Tracker — Submission Deadline',
      description: 'Submit your practical Python assignment before the deadline.',
      eventType: 'ASSIGNMENT_DEADLINE',
      startsAt: in14Days,
      endsAt: new Date(in14Days.getTime() + 3600 * 1000),
      uid: 'seed-c1-assignment-deadline@edusphere.test',
    },
  });

  const existingNotif = await prisma.notification.findFirst({ where: { userId: priyaId } });
  if (!existingNotif) {
    await prisma.notification.create({
      data: {
        userId: priyaId,
        title: 'Welcome to Introduction to Python',
        message: 'You are enrolled in Introduction to Python. Continue from your next lesson.',
        type: 'INFO',
        linkUrl: `/learn/${course1.id}`,
      },
    });
  }

  console.log('EduSphere database seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
