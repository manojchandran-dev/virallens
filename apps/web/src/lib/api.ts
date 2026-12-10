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

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isForm = init.body instanceof FormData;
  const res = await fetch(`/api/v1${path}`, {
    credentials: "same-origin",
    ...init,
    headers: { ...(init.body && !isForm ? { "content-type": "application/json" } : {}), ...init.headers },
  });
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
