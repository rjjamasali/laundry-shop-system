export const API_BASE: string =
  import.meta.env.VITE_API_BASE_URL ||
  "https://laundry-shop-system-production.up.railway.app/api";

export type QueryParams = Record<string, string | number | boolean | undefined | null>;

const TOKEN_KEY = "laundry.token";

export const tokenStore = {
  get(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  },
  set(token: string) {
    localStorage.setItem(TOKEN_KEY, token);
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
  },
};

export class ApiError extends Error {
  status: number;
  fieldErrors: Record<string, string>;

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

interface ApiOptions {
  method?: string;
  body?: unknown;
  query?: QueryParams;
}

function buildUrl(path: string, query?: QueryParams): string {
  const base = API_BASE.endsWith("/") ? API_BASE.slice(0, -1) : API_BASE;
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${base}${cleanPath}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

function authHeaders(): Record<string, string> {
  const token = tokenStore.get();
  return token ? { Authorization: `Token ${token}` } : {};
}

function extractFieldErrors(body: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  const errors = (body as { errors?: unknown } | null)?.errors;
  if (typeof errors === "object" && errors !== null && !Array.isArray(errors)) {
    for (const [key, value] of Object.entries(errors as Record<string, unknown>)) {
      if (typeof value === "string") {
        out[key] = value;
      } else if (Array.isArray(value)) {
        const messages = value.filter((v): v is string => typeof v === "string");
        if (messages.length > 0) out[key] = messages.join(" ");
      }
    }
  }
  return out;
}

function extractMessage(body: unknown, status: number): string {
  const fieldErrors = extractFieldErrors(body);
  const message = (body as { message?: unknown } | null)?.message;
  if (typeof message === "string" && message) {
    if (Object.keys(fieldErrors).length > 0 && message.toLowerCase().startsWith("validation")) {
      return Object.values(fieldErrors)[0];
    }
    return message;
  }
  const errors = (body as { errors?: unknown; detail?: unknown } | null);
  if (typeof errors?.detail === "string") return errors.detail;
  if (Array.isArray(errors?.errors) && typeof errors.errors[0] === "string") {
    return errors.errors[0];
  }
  const firstField = Object.values(fieldErrors)[0];
  if (firstField) return firstField;
  if (status === 401) return "Your session has expired. Please sign in again.";
  if (status === 403) return "You do not have permission to perform this action.";
  if (status === 404) return "The requested item was not found.";
  if (status === 503) return "Service temporarily unavailable. Please try again in a moment.";
  return `Request failed (HTTP ${status}).`;
}

export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = { ...authHeaders(), "ngrok-skip-browser-warning": "true" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Make sure the backend is running.");
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const body = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(
      response.status,
      extractMessage(body, response.status),
      extractFieldErrors(body)
    );
  }

  return body as T;
}

export async function apiDownload(
  path: string,
  query?: QueryParams
): Promise<{ blob: Blob; filename: string }> {
  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), { headers: authHeaders() });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Make sure the backend is running.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(response.status, extractMessage(body, response.status));
  }
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const match = disposition.match(/filename="?([^";]+)"?/);
  return {
    blob: await response.blob(),
    filename: match?.[1] ?? "export.csv",
  };
}
