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

class ApiResponseError extends Error {
  readonly status:number;
  constructor(message:string,status:number){super(message);this.status=status;}
}
function requestTimeout(){const error=new Error("Request timed out");error.name="AbortError";return error;}
/** Also settle if an older fetch/body implementation ignores transport abort. */
function awaitRequest<T>(work:Promise<T>,signal:AbortSignal):Promise<T>{
  return new Promise((resolve,reject)=>{
    const abort=()=>{signal.removeEventListener("abort",abort);reject(requestTimeout());};
    work.then(value=>{signal.removeEventListener("abort",abort);resolve(value);},error=>{signal.removeEventListener("abort",abort);reject(error);});
    if(signal.aborted)abort();else signal.addEventListener("abort",abort,{once:true});
  });
}
async function fetchWithAuth<T>(input:string,init:RequestInit,consume:(response:Response)=>Promise<T>,retry=true):Promise<T>{
  const ctrl=new AbortController(),deadline=Date.now()+25_000;
  let phase="initial";
  const context=()=>({operation:requestOperation(input),method:init.method??"GET",phase});
  const timer=setTimeout(()=>ctrl.abort(),25_000);
  try{
    let res=await awaitRequest(fetch(input,{...init,signal:ctrl.signal}),ctrl.signal);
    if(res.status===401&&retry&&getRefreshToken()){
      const originalRefresh=getRefreshToken(),originalAccess=getAccessToken();
      phase="refresh";
      const ok=await awaitRequest(refreshAccessToken(ctrl.signal),ctrl.signal);
      if(ok){
        phase="retry";
        const headers={...(init.headers as Record<string,string>),...buildHeaders()};
        res=await awaitRequest(fetch(input,{...init,headers,signal:ctrl.signal}),ctrl.signal);
      }else if(getRefreshToken()===originalRefresh&&getAccessToken()===originalAccess)clearSession();
    }
    phase="body";
    const value=await awaitRequest(consume(res),ctrl.signal);
    if(Date.now()>=deadline){ctrl.abort();throw requestTimeout();}
    return value;
  }catch(e){
    if(Date.now()>=deadline)ctrl.abort();
    if(ctrl.signal.aborted||(e instanceof Error&&(e.name==="AbortError"||e.name==="TimeoutError"))){
      reportClientError({surface:"terminal.network",errorName:"NETWORK_TIMEOUT",requestContext:context(),message:"Terminal request timed out"});
      throw new Error("Still loading \u2014 try again in a moment.");
    }
    if(e instanceof ApiResponseError){
      if(e.status>=500)reportClientError({surface:"terminal.api",errorName:`HTTP_${e.status}`,requestContext:context(),message:`API request returned HTTP ${e.status}`});
      throw e;
    }
    reportClientError({surface:"terminal.network",errorName:phase==="body"?"INVALID_RESPONSE":e instanceof Error?e.name:"FetchError",
      message:phase==="body"?"Terminal response could not be read":phase==="refresh"?"Terminal session refresh did not complete":"Terminal request failed before a response was received",
      requestContext:context(),stack:phase==="body"?new Error("Unreadable terminal response").stack:e instanceof Error?e.stack:undefined});
    if(phase==="body")throw new Error("The service returned an unreadable response. Please retry.");
    throw e;
  }finally{clearTimeout(timer);}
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

async function requestJson<T>(input:string,init:RequestInit):Promise<T>{
  return fetchWithAuth(input,init,async response=>{
    if(!response.ok)throw new ApiResponseError(await parseApiError(response),response.status);
    return response.json() as Promise<T>;
  });
}
export async function apiPost<T>(path:string,body:unknown):Promise<T>{
  return requestJson<T>(siteEmbedApiPath(path),{method:"POST",headers:usesSiteCookieAuth(path)?{"Content-Type":"application/json"}:buildHeaders(),body:JSON.stringify(body),credentials:"same-origin"});
}
export async function apiPut<T>(path:string,body:unknown):Promise<T>{
  return requestJson<T>(siteEmbedApiPath(path),{method:"PUT",headers:usesSiteCookieAuth(path)?{"Content-Type":"application/json"}:buildHeaders(),body:JSON.stringify(body),credentials:"same-origin"});
}
export async function apiGet<T>(path:string):Promise<T>{
  const sep=path.includes("?")?"&":"?";
  const withUser=path.includes("user_id=")?path:`${path}${sep}user_id=${encodeURIComponent(getUserId())}`;
  return requestJson<T>(siteEmbedApiPath(withUser),{headers:usesSiteCookieAuth(path)?{"Content-Type":"application/json"}:buildHeaders({"Content-Type":"application/json"}),credentials:"same-origin"});
}
export async function apiDelete<T>(path:string):Promise<T>{
  return requestJson<T>(siteEmbedApiPath(path),{method:"DELETE",headers:usesSiteCookieAuth(path)?{"Content-Type":"application/json"}:buildHeaders(),credentials:"same-origin"});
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

export async function authPost<T>(path:string,body:unknown={}):Promise<T>{
  return requestJson<T>(`/api/terminal-auth${path}`,{method:"POST",headers:buildHeaders(),body:JSON.stringify(body)});
}
export async function authGet<T>(path:string):Promise<T>{
  if(!getAccessToken())throw new Error("Not authenticated");
  return requestJson<T>(`/api/terminal-auth${path}`,{headers:buildHeaders()});
}
