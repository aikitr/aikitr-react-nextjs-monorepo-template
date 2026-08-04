/** Transport-level errors. Providers translate these into `ServiceError`s. */

export type HttpErrorKind =
  | 'network'
  | 'timeout'
  | 'aborted'
  | 'client' // 4xx
  | 'server' // 5xx
  | 'parse'

export interface HttpErrorInit {
  kind: HttpErrorKind
  message: string
  status?: number
  url?: string
  method?: string
  /** Parsed response body, when the server returned one. */
  body?: unknown
  requestId?: string
  cause?: unknown
}

export class HttpError extends Error {
  override readonly name = 'HttpError'
  readonly kind: HttpErrorKind
  readonly status: number | undefined
  readonly url: string | undefined
  readonly method: string | undefined
  readonly body: unknown
  readonly requestId: string | undefined

  constructor(init: HttpErrorInit) {
    super(init.message, init.cause === undefined ? undefined : { cause: init.cause })
    this.kind = init.kind
    this.status = init.status
    this.url = init.url
    this.method = init.method
    this.body = init.body
    this.requestId = init.requestId
  }

  get isRetryable(): boolean {
    if (this.kind === 'network' || this.kind === 'timeout') return true
    if (this.kind === 'server') return true
    // 408 Request Timeout and 429 Too Many Requests are worth another shot.
    return this.status === 408 || this.status === 429
  }

  get isUnauthorized(): boolean {
    return this.status === 401
  }

  get isForbidden(): boolean {
    return this.status === 403
  }

  get isNotFound(): boolean {
    return this.status === 404
  }
}

export function isHttpError(error: unknown): error is HttpError {
  return error instanceof HttpError
}
