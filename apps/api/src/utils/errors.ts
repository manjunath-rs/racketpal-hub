export type ErrorCode =
  | 'BAD_REQUEST'
  | 'CONFLICT'
  | 'ACCOUNT_EXISTS'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'SESSION_LOCKED'
  | 'WAITLIST_FULL'
  | 'COURT_SLOTS_IN_USE'
  | 'PAYMENT_ALREADY_PENDING'
  | 'INVALID_CURRENT_PASSWORD'
  | 'INVALID_FILE_TYPE'
  | 'FILE_TOO_LARGE'
  | 'VALIDATION_ERROR'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR'

export class AppError extends Error {
  public readonly statusCode: number
  public readonly code: ErrorCode
  public readonly details: unknown

  constructor(statusCode: number, code: ErrorCode, message: string, details: unknown = null) {
    super(message)
    this.name = 'AppError'
    this.statusCode = statusCode
    this.code = code
    this.details = details
  }
}
