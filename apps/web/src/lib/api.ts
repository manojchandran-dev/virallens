import type { ApiErrorBody } from "@virallens/contracts";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// Never leave the UI waiting forever on an unreachable or sleeping API. Answers and uploads legitimately take longer.
const timeoutFor = (path: string, init: RequestInit): number =>
  init.method === "POST" && (path.endsWith("/messages") || init.body instanceof FormData) ? 130_000 : 30_000;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isForm = init.body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      credentials: "same-origin",
      signal: AbortSignal.timeout(timeoutFor(path, init)),
      ...init,
      headers: { ...(init.body && !isForm ? { "content-type": "application/json" } : {}), ...init.headers },
    });
  } catch (e) {
    const timedOut = e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new ApiError(
      0,
      timedOut ? "TIMEOUT" : "NETWORK",
      timedOut ? "The server is taking too long to respond. It may be waking up, so please try again in a minute." : "Can't reach the server. Check your connection and try again.",
    );
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let json: unknown;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    // Non-JSON body: typically the proxy answering 500/502 because the API is down.
    throw new ApiError(res.status, "SERVER_UNAVAILABLE", "Can't reach the server right now. Please try again in a moment.");
  }
  if (!res.ok) {
    const err = (json as ApiErrorBody | undefined)?.error;
    throw new ApiError(res.status, err?.code ?? "UNKNOWN", err?.message ?? "Request failed", err?.requestId);
  }
  return json as T;
}

const body = (data: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(data) });

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, data?: unknown) => request<T>(path, data === undefined ? { method: "POST" } : body(data)),
  postForm: <T>(path: string, form: FormData) => request<T>(path, { method: "POST", body: form }),
  delete: <T = void>(path: string) => request<T>(path, { method: "DELETE" }),
};

export const fileUrl = (documentId: string, version?: number, page?: number): string =>
  `/api/v1/documents/${documentId}/file${version ? `?version=${version}` : ""}${page ? `#page=${page}` : ""}`;

export const errorMessage = (e: unknown): string => (e instanceof Error ? e.message : "Something went wrong");
