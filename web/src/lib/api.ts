import { reportClientError } from "./clientTelemetry";

const USER_KEY = "motivefx_user_id";
const AUTH_USER_KEY = "motivefx_auth_user_id";
const ACCESS_KEY = "motivefx_access_token";
const REFRESH_KEY = "motivefx_refresh_token";

export interface AuthUser {
  userId: string;
  email: string;
  displayName?: string | null;
  totpEnabled?: boolean;
}

function anonymousUserId(): string {
  let id = localStorage.getItem(USER_KEY);
  if (!id) {
    id = "u_" + Math.random().toString(36).slice(2, 10);
    localStorage.setItem(USER_KEY, id);
  }
  return id;
}

export function getUserId(): string {
  return localStorage.getItem(AUTH_USER_KEY) || anonymousUserId();
}

export function getAnonymousUserId(): string {
  return anonymousUserId();
}

export function getAccessToken(): string | null {
  return localStorage.getItem(ACCESS_KEY);
}

export function hasAuthSession(): boolean {
  if (getAccessToken()) return true;
  /* Site embed uses httpOnly cookie auth; AUTH_USER_KEY is synced from /api/auth/me. */
  if (import.meta.env.BASE_URL === "/terminal/") {
    try {
      return Boolean(localStorage.getItem(AUTH_USER_KEY));
    } catch {
      return false;
    }
  }
  return false;
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY);
}

export function setSession(
  accessToken: string,
  refreshToken: string,
  user: AuthUser
): void {
  localStorage.setItem(ACCESS_KEY, accessToken);
  localStorage.setItem(REFRESH_KEY, refreshToken);
  localStorage.setItem(AUTH_USER_KEY, user.userId);
}

/** Keep local user id aligned with the JWT profile (fixes stale anonymous ids). */
export function syncAuthUserId(user: AuthUser): void {
  localStorage.setItem(AUTH_USER_KEY, user.userId);
}

export function clearSession(): void {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
}

function buildHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-User-Id": getUserId(),
    ...extra,
  };
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function refreshAccessToken(signal: AbortSignal): Promise<boolean> {
  const refresh = getRefreshToken();
  const access = getAccessToken();
  if (!refresh) return false;
  const res = await fetch("/api/terminal-auth/refresh", {
    method: "POST", signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refresh }),
  });
  // Only an explicit credential rejection is a signed-out result. A temporary
  // provider, network or malformed-response failure must retain the session.
  if (res.status === 401 || res.status === 403) return false;
  if (!res.ok) throw new Error("Session refresh is temporarily unavailable.");
  const data: unknown = await res.json();
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Session refresh returned an invalid response.");
  const tokens = data as Record<string, unknown>;
  if (typeof tokens.accessToken !== "string" || !tokens.accessToken.trim() || typeof tokens.refreshToken !== "string" || !tokens.refreshToken.trim()) {
    throw new Error("Session refresh returned an invalid response.");
  }
  if (signal.aborted) { const error = new Error("Request timed out"); error.name = "AbortError"; throw error; }
  // Logout, another sign-in, or another completed refresh wins over this stale response.
  if (getRefreshToken() !== refresh || getAccessToken() !== access) throw new Error("Session changed during refresh. Please retry.");
  localStorage.setItem(ACCESS_KEY, tokens.accessToken);
  localStorage.setItem(REFRESH_KEY, tokens.refreshToken);
  return true;
}

function requestOperation(input: string): string {
  const path = input.split("?")[0]!.split("#")[0]!;
  if (path === "/api/intel/replay") return "history";
  if (path.startsWith("/api/home/")) return "home";
  if (path.startsWith("/api/intel/")) return "research";
  if (path.startsWith("/api/advisor/")) return "advisor";
  if (/^\/api\/(stocks|crypto|penny|betting|predictions)\//.test(path)) return "market";
  if (path.startsWith("/api/terminal-auth/")) return "auth";
  return "other";
}

async function fetchWithAuth(input: string, init: RequestInit, retry = true): Promise<Response> {
  const ctrl = new AbortController();
  let phase = "initial";
  const context = () => ({ operation: requestOperation(input), method: init.method ?? "GET", phase });
  // Cold Vercel + DB can exceed 12s on first hit after reload — give it room.
  const timer = setTimeout(() => ctrl.abort(), 25_000);
  try {
    const res = await fetch(input, { ...init, signal: ctrl.signal });
    if (res.status === 401 && retry && getRefreshToken()) {
      const originalRefresh = getRefreshToken();
      const originalAccess = getAccessToken();
      phase = "refresh";
      const ok = await refreshAccessToken(ctrl.signal);
      if (ok) {
        phase = "retry";
        const headers = { ...(init.headers as Record<string, string>), ...buildHeaders() };
        // Await the retry inside this catch/deadline, including on older WebViews.
        return await fetch(input, { ...init, headers, signal: ctrl.signal });
      }
      if (getRefreshToken() === originalRefresh && getAccessToken() === originalAccess) clearSession();
    }
    return res;
  } catch (e) {
    if (e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError")) {
      reportClientError({
        surface: "terminal.network",
        errorName: "NETWORK_TIMEOUT",
        requestContext: context(),
        message: "Terminal request timed out",
      });
      throw new Error("Still loading — try again in a moment.");
    }
    reportClientError({
      surface: "terminal.network",
      errorName: e instanceof Error ? e.name : "FetchError",
      message: phase === "refresh" ? "Terminal session refresh did not complete" : "Terminal request failed before a response was received",
      requestContext: context(),
      stack: e instanceof Error ? e.stack : undefined,
    });
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function parseApiError(res: Response): Promise<string> {
  const body: unknown = await res.json().catch(() => null);
  const err = body && typeof body === "object" && !Array.isArray(body)
    ? body as Record<string, unknown> : {};
  const detail = err.detail;
  const nested = detail && typeof detail === "object" && !Array.isArray(detail)
    ? (detail as Record<string, unknown>).message : undefined;
  const message = typeof nested === "string" && nested.trim() ? nested
    : typeof detail === "string" && detail.trim() ? detail
    : typeof err.error === "string" && err.error.trim() ? err.error : null;
  if (message) {
    if (/connection pool|pris\.ly|P2024|timed out/i.test(message)) {
      return "Still loading — try again in a moment.";
    }
    return message;
  }
  if (res.status >= 500) return "Still loading — try again in a moment.";
  return `Request failed: ${res.status}`;
}

function siteEmbedApiPath(path: string): string {
  return `/api${path}`;
}

function usesSiteCookieAuth(_path: string): boolean {
  return import.meta.env.BASE_URL === "/terminal/";
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const url = siteEmbedApiPath(path);
  const res = await fetchWithAuth(url, {
    method: "POST",
    headers: usesSiteCookieAuth(path) ? { "Content-Type": "application/json" } : buildHeaders(),
    body: JSON.stringify(body),
    credentials: "same-origin",
  });
  if (!res.ok) {
    if (res.status >= 500) {
      reportClientError({
        surface: "terminal.api",
        errorName: `HTTP_${res.status}`,
        message: `API request returned HTTP ${res.status}`,
      });
    }
    throw new Error(await parseApiError(res));
  }
  return res.json() as Promise<T>;
}

export async function apiPut<T>(path: string, body: unknown): Promise<T> {
  const url = siteEmbedApiPath(path);
  const res = await fetchWithAuth(url, {
    method: "PUT",
    headers: usesSiteCookieAuth(path) ? { "Content-Type": "application/json" } : buildHeaders(),
    body: JSON.stringify(body),
    credentials: "same-origin",
  });
  if (!res.ok) {
    if (res.status >= 500) {
      reportClientError({
        surface: "terminal.api",
        errorName: `HTTP_${res.status}`,
        message: `API request returned HTTP ${res.status}`,
      });
    }
    throw new Error(await parseApiError(res));
  }
  return res.json() as Promise<T>;
}

export async function apiGet<T>(path: string): Promise<T> {
  const sep = path.includes("?") ? "&" : "?";
  const withUser = path.includes("user_id=") ? path : `${path}${sep}user_id=${encodeURIComponent(getUserId())}`;
  const url = siteEmbedApiPath(withUser);
  const res = await fetchWithAuth(url, {
    headers: usesSiteCookieAuth(path)
      ? { "Content-Type": "application/json" }
      : buildHeaders({ "Content-Type": "application/json" }),
    credentials: "same-origin",
  });
  if (!res.ok) {
    if (res.status >= 500) {
      reportClientError({
        surface: "terminal.api",
        errorName: `HTTP_${res.status}`,
        message: `API request returned HTTP ${res.status}`,
      });
    }
    throw new Error(await parseApiError(res));
  }
  return res.json() as Promise<T>;
}

export async function apiDelete<T>(path: string): Promise<T> {
  const res = await fetchWithAuth(siteEmbedApiPath(path), {
    method: "DELETE",
    headers: usesSiteCookieAuth(path) ? { "Content-Type": "application/json" } : buildHeaders(),
    credentials: "same-origin",
  });
  if (!res.ok) {
    if (res.status >= 500) {
      reportClientError({
        surface: "terminal.api",
        errorName: `HTTP_${res.status}`,
        message: `API request returned HTTP ${res.status}`,
      });
    }
    throw new Error(await parseApiError(res));
  }
  return res.json();
}

export async function authPublicPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`/api/terminal-auth${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail ?? `Request failed: ${res.status}`);
  }
  return res.json();
}

export async function authPost<T>(path: string, body: unknown = {}): Promise<T> {
  const res = await fetchWithAuth(`/api/terminal-auth${path}`, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail ?? `Request failed: ${res.status}`);
  }
  return res.json();
}

export async function authGet<T>(path: string): Promise<T> {
  const token = getAccessToken();
  if (!token) throw new Error("Not authenticated");
  const res = await fetchWithAuth(`/api/terminal-auth${path}`, {
    headers: buildHeaders(),
  });
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json();
}
