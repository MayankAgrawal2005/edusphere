import { ErrorCodes, ErrorCode } from '@edusphere/shared';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode | string;
  public readonly suggestion?: string;
  public readonly details?: Record<string, unknown>;
  public readonly fieldErrors?: Record<string, string[]>;

  constructor(params: {
    statusCode: number;
    code: ErrorCode | string;
    message: string;
    suggestion?: string;
    details?: Record<string, unknown>;
    fieldErrors?: Record<string, string[]>;
  }) {
    super(params.message);
    this.name = 'AppError';
    this.statusCode = params.statusCode;
    this.code = params.code;
    this.suggestion = params.suggestion;
    this.details = params.details;
    this.fieldErrors = params.fieldErrors;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export const Errors = {
  invalidCredentials: () =>
    new AppError({
      statusCode: 401,
      code: ErrorCodes.INVALID_CREDENTIALS,
      message: 'The email or password you entered is incorrect. Please check your credentials and try again.',
      suggestion: 'Verify your email and password, or use Forgot Password to reset your credentials.',
    }),

  sessionExpired: () =>
    new AppError({
      statusCode: 401,
      code: ErrorCodes.SESSION_EXPIRED,
      message: 'Your session has expired. Please sign in again to continue.',
      suggestion: 'Sign in again to resume your work.',
    }),

  accountInactive: () =>
    new AppError({
      statusCode: 403,
      code: ErrorCodes.ACCOUNT_INACTIVE,
      message: 'Your account is currently inactive. Please contact the administrator for assistance.',
      suggestion: 'Reach out to your platform administrator to reactivate your account.',
    }),

  accessDenied: (message = 'You do not have permission to access this resource.') =>
    new AppError({
      statusCode: 403,
      code: ErrorCodes.ACCESS_DENIED,
      message,
      suggestion: 'Return to your dashboard or sign in with an authorized account.',
    }),

  notFound: (resource = 'The requested resource') =>
    new AppError({
      statusCode: 404,
      code: ErrorCodes.NOT_FOUND,
      message: `${resource} could not be found.`,
    }),

  alreadyEnrolled: (courseTitle: string) =>
    new AppError({
      statusCode: 409,
      code: ErrorCodes.ALREADY_ENROLLED,
      message: `You are already enrolled in ${courseTitle}. Go to My Learning to continue.`,
      suggestion: 'Open My Learning from your dashboard to resume this course.',
    }),

  prerequisiteNotMet: (prereqTitle: string, targetTitle: string) =>
    new AppError({
      statusCode: 400,
      code: ErrorCodes.PREREQUISITE_NOT_MET,
      message: `Complete ${prereqTitle} before enrolling in ${targetTitle}.`,
      details: { prerequisiteCourse: prereqTitle },
    }),

  lessonLocked: (previousLessonTitle?: string) =>
    new AppError({
      statusCode: 403,
      code: ErrorCodes.LESSON_LOCKED,
      message: previousLessonTitle
        ? `Complete "${previousLessonTitle}" to unlock this lesson.`
        : 'Complete the previous required lesson to unlock this lesson.',
      suggestion: 'Finish the earlier mandatory lessons in order.',
    }),

  attemptLimitReached: (used: number, max: number) =>
    new AppError({
      statusCode: 400,
      code: ErrorCodes.ASSESSMENT_ATTEMPT_LIMIT_REACHED,
      message: `You have used all ${max} available attempts for this assessment.`,
      suggestion: 'Contact your instructor if you need another attempt.',
      details: { attemptsUsed: used, maximumAttempts: max },
    }),

  activeAttemptExists: (attemptId: string) =>
    new AppError({
      statusCode: 409,
      code: ErrorCodes.ACTIVE_ATTEMPT_EXISTS,
      message: 'You already have an assessment in progress. Resume your existing attempt to continue.',
      details: { attemptId },
    }),

  assessmentNotAvailable: (opensAt?: string) =>
    new AppError({
      statusCode: 400,
      code: ErrorCodes.ASSESSMENT_NOT_AVAILABLE,
      message: opensAt
        ? `This assessment is not available yet. You can start it from ${opensAt}.`
        : 'This assessment is not available yet.',
    }),

  assessmentDeadlinePassed: (deadlineStr?: string) =>
    new AppError({
      statusCode: 400,
      code: ErrorCodes.ASSESSMENT_DEADLINE_PASSED,
      message: deadlineStr
        ? `The submission deadline for this assessment (${deadlineStr}) has passed. New attempts are no longer accepted.`
        : 'The submission deadline for this assessment has passed. New attempts are no longer accepted.',
    }),

  duplicateSubmission: () =>
    new AppError({
      statusCode: 409,
      code: ErrorCodes.DUPLICATE_SUBMISSION,
      message: 'Your submission has already been received. You can view its status from your dashboard.',
    }),

  assignmentDeadlinePassed: (deadlineStr: string) =>
    new AppError({
      statusCode: 400,
      code: ErrorCodes.ASSIGNMENT_DEADLINE_PASSED,
      message: `Your assignment submission deadline was ${deadlineStr}. Contact your instructor to request an extension.`,
      details: { deadline: deadlineStr },
    }),

  invalidRubricScore: (criterionTitle: string, maxMarks: number, entered: number) =>
    new AppError({
      statusCode: 400,
      code: ErrorCodes.INVALID_RUBRIC_SCORE,
      message: `The maximum allowed score for ${criterionTitle} is ${maxMarks} marks. You entered ${entered} marks.`,
      details: { criterionTitle, maxMarks, entered },
    }),

  gradeAlreadyPublished: () =>
    new AppError({
      statusCode: 409,
      code: ErrorCodes.GRADE_ALREADY_PUBLISHED,
      message: 'This grade has already been published. Use the re-evaluation workflow to make changes.',
    }),

  certificateNotEligible: (pendingSummary: string) =>
    new AppError({
      statusCode: 400,
      code: ErrorCodes.CERTIFICATE_NOT_ELIGIBLE,
      message: pendingSummary || 'Complete all mandatory lessons, assessments and assignments before receiving your certificate.',
      suggestion: 'Review your course progress and complete any remaining mandatory items.',
    }),

  paymentVerificationFailed: () =>
    new AppError({
      statusCode: 400,
      code: ErrorCodes.PAYMENT_VERIFICATION_FAILED,
      message: 'Your payment could not be completed. Please try again or select another available payment method.',
      suggestion: 'If an amount was debited, check Payment History before retrying.',
    }),

  paymentPending: () =>
    new AppError({
      statusCode: 202,
      code: ErrorCodes.PAYMENT_PENDING,
      message: 'We are verifying your payment. Please check your payment status before attempting another payment.',
    }),

  unsupportedFileType: (allowed: string[]) =>
    new AppError({
      statusCode: 400,
      code: ErrorCodes.UNSUPPORTED_FILE_TYPE,
      message: `This file format is not supported. Please upload one of the accepted file types: ${allowed.join(', ')}.`,
      details: { allowedTypes: allowed },
    }),

  fileSizeExceeded: (sizeMb: string, maxMb: number) =>
    new AppError({
      statusCode: 400,
      code: ErrorCodes.FILE_SIZE_EXCEEDED,
      message: `Your selected file is ${sizeMb} MB. The maximum allowed size is ${maxMb} MB.`,
      suggestion: 'Please choose a smaller file and try again.',
    }),

  storageUnavailable: () =>
    new AppError({
      statusCode: 503,
      code: ErrorCodes.STORAGE_UNAVAILABLE,
      message: 'File storage is temporarily unavailable. Your file could not be uploaded right now.',
      suggestion: 'Please try again in a few moments.',
    }),

  gradingServiceUnavailable: () =>
    new AppError({
      statusCode: 503,
      code: ErrorCodes.GRADING_SERVICE_UNAVAILABLE,
      message: 'Your submission has been saved successfully. Your result will be available once grading is completed.',
    }),

  databaseUnavailable: () =>
    new AppError({
      statusCode: 503,
      code: ErrorCodes.DATABASE_UNAVAILABLE,
      message: 'We are temporarily unable to access your learning data. Please try again shortly.',
    }),
};
