import { type AppError, describeError } from './appError'

/** Explicit success/failure for service boundaries. Expected failures are values; callers branch on `ok`. */
export type Result<T, E extends AppError = AppError> = { ok: true; value: T } | { ok: false; error: E }

export const ok = <T>(value: T): { ok: true; value: T } => ({ ok: true, value })

export const err = <E extends AppError = AppError>(error: E): { ok: false; error: E } => ({ ok: false, error })

/** Maps a Result onto the `{ data, error }` pair that components render (`error` in ApiError shape). */
export const resultToState = <T, E extends AppError>(result: Result<T, E>) =>
  result.ok ? { data: result.value, error: null } : { data: null, error: describeError(result.error) }

/**
 * Returns the value or throws. Intended for tests: the thrown Error keeps the AppError as its `cause`,
 * so the original failure chain stays visible in test output.
 */
export const unwrap = <T, E extends AppError>(result: Result<T, E>): T => {
  if (result.ok) return result.value
  // `lib` is ES2020, so set `cause` explicitly instead of using the ES2022 constructor option.
  throw Object.assign(new Error(result.error.message), { cause: result.error })
}
