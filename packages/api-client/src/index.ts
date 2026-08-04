/**
 * @aikitr/api-client — the only place in the monorepo allowed to speak HTTP.
 *
 * Business code never imports this. Provider packages do.
 */
export { createHttpClient, buildUrl, type HttpClient } from './http-client'
export { fetchAdapter } from './adapters/fetch-adapter'
export { HttpError, isHttpError, type HttpErrorKind } from './errors'
export type {
  AuthHooks,
  ErrorInterceptor,
  HttpAdapter,
  HttpClientConfig,
  HttpMethod,
  HttpRequest,
  HttpResponse,
  RequestInterceptor,
  RequestOptions,
  ResponseInterceptor,
  RetryPolicy,
} from './types'
