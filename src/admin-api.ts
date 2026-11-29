export interface AdminUser { id: string; username: string; email: string; role: string }
export interface Challenge { challengeId: string; expiresInSeconds: number }
export interface Session { accessToken: string; tokenType: string; expiresInSeconds: number; user: AdminUser }
export interface Grievance { grievanceId: string; citizenName: string; mobileNumber: string | null; email: string | null; category: string; description: string; status: string; submittedAt: string; updatedAt: string }
export interface Application { applicationId: string; candidateName: string; mobileNumber: string; email: string | null; role: string; preferredLocation: string; resumeFilename: string | null; submittedAt: string; status: string }
export interface Page<T> { items: T[]; page: number; size: number; totalElements: number; totalPages: number }

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export function resolveAdminApiBaseUrl(apiBaseUrl?: string, legacyApiBaseUrl?: string): string {
  return apiBaseUrl?.trim() || legacyApiBaseUrl?.trim() || "https://omraje-email-backend.onrender.com";
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isText(value: unknown): value is string { return typeof value === "string"; }
function isOptionalText(value: unknown): value is string | null { return value === null || isText(value); }
function validPage<T>(value: unknown, itemGuard: (item: unknown) => item is T): value is Page<T> {
  return isObject(value) && Array.isArray(value.items) && value.items.every(itemGuard) &&
    Number.isInteger(value.page) && Number.isInteger(value.size) && Number.isInteger(value.totalElements) &&
    Number.isInteger(value.totalPages) && Number(value.page) >= 0 && Number(value.size) > 0 &&
    Number(value.totalElements) >= 0 && Number(value.totalPages) >= 0;
}
function isGrievance(v: unknown): v is Grievance {
  return isObject(v) && isText(v.grievanceId) && isText(v.citizenName) && isOptionalText(v.mobileNumber) &&
    isOptionalText(v.email) && isText(v.category) && isText(v.description) && isText(v.status) &&
    isText(v.submittedAt) && isText(v.updatedAt);
}
function isApplication(v: unknown): v is Application {
  return isObject(v) && isText(v.applicationId) && isText(v.candidateName) && isText(v.mobileNumber) &&
    isOptionalText(v.email) && isText(v.role) && isText(v.preferredLocation) && isOptionalText(v.resumeFilename) &&
    isText(v.submittedAt) && isText(v.status);
}
function isChallenge(v: unknown): v is Challenge {
  return isObject(v) && isText(v.challengeId) && typeof v.expiresInSeconds === "number" && v.expiresInSeconds > 0;
}
function isSession(v: unknown): v is Session {
  return isObject(v) && isText(v.accessToken) && v.accessToken.length > 0 && v.tokenType === "Bearer" &&
    typeof v.expiresInSeconds === "number" && v.expiresInSeconds > 0 && isObject(v.user) &&
    isText(v.user.id) && isText(v.user.username) && isText(v.user.email) && isText(v.user.role);
}

export function createAdminApi(base: string, dev: boolean, fetcher: typeof fetch = fetch) {
  function baseUrl(): URL {
    let url: URL;
    try { url = new URL(base); } catch { throw new Error("Set VITE_API_BASE_URL to the admin backend URL."); }
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.username || url.password || url.search || url.hash || url.pathname !== "/" ||
        (url.protocol !== "https:" && !(dev && local && url.protocol === "http:"))) {
      throw new Error("The admin backend must be an HTTPS origin (HTTP is allowed only for local development).");
    }
    if (!dev && window.location.protocol !== "https:") throw new Error("The dashboard must be served over HTTPS.");
    return url;
  }
  async function request<T>(path: string, init: RequestInit, guard: (data: unknown) => data is T): Promise<T> {
    const url = new URL(path, baseUrl());
    let response: Response;
    try { response = await fetcher(url, { ...init, credentials: "omit", cache: "no-store", redirect: "error" }); }
    catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      throw new ApiError("Unable to reach the admin service. Check the backend URL and CORS configuration.", 0);
    }
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const message = isObject(body) && isText(body.message) ? body.message : `Request failed (${response.status}).`;
      throw new ApiError(message, response.status);
    }
    if (!isObject(body) || body.success !== true || !guard(body.data)) throw new ApiError("The admin service returned an unexpected response.", response.status);
    return body.data;
  }
  const post = (body: object): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const auth = (token: string, signal?: AbortSignal): RequestInit => ({ headers: { Authorization: `Bearer ${token}` }, signal });
  return {
    authenticate: (username: string, password: string) => request("/admin/authenticate", post({ username, password }), isChallenge),
    verify: (challengeId: string, otp: string) => request("/admin/verify-otp", post({ challengeId, otp }), isSession),
    logout: (token: string) => request("/admin/logout", { ...auth(token), method: "POST" }, (v): v is { revoked: boolean } => isObject(v) && v.revoked === true),
    grievances: (token: string, fromDate: string, toDate: string, page: number, signal?: AbortSignal, size = 20) =>
      request(`/admin/getGrievances?${new URLSearchParams({ fromDate, toDate, page: String(page), size: String(size) })}`, auth(token, signal), (v): v is Page<Grievance> => validPage(v, isGrievance)),
    applications: (token: string, fromDate: string, toDate: string, page: number, signal?: AbortSignal, size = 20) =>
      request(`/admin/getApplications?${new URLSearchParams({ fromDate, toDate, page: String(page), size: String(size) })}`, auth(token, signal), (v): v is Page<Application> => validPage(v, isApplication)),
    modifyStatus: (token: string, grievanceId: string, status: string, remarks: string) =>
      request("/admin/modifyStatus", { method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ grievanceIds: [grievanceId], status, remarks }) }, (v): v is { updatedCount: number } => isObject(v) && v.updatedCount === 1),
  };
}
