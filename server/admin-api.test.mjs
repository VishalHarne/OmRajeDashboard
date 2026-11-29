import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/admin-api.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
const { createAdminApi, resolveAdminApiBaseUrl, ApiError } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
const envelope = data => ({ success: true, message: "ok", data });

test("uses the website API setting while supporting the previous dashboard setting", () => {
  assert.equal(resolveAdminApiBaseUrl(" https://api.example.test ", "https://legacy.example.test"), "https://api.example.test");
  assert.equal(resolveAdminApiBaseUrl(" ", "https://legacy.example.test"), "https://legacy.example.test");
  assert.equal(resolveAdminApiBaseUrl(), "https://omraje-email-backend.onrender.com");
});

test("performs password and OTP stages without sending credentials to the data endpoint", async () => {
  const calls = [];
  const api = createAdminApi("http://127.0.0.1:8081", true, async (url, init) => {
    calls.push({ url: String(url), ...init });
    if (url.pathname === "/admin/authenticate") return json(envelope({ challengeId: "challenge", expiresInSeconds: 300 }));
    return json(envelope({ accessToken: "token", tokenType: "Bearer", expiresInSeconds: 1800, user: { id: "1", username: "admin", email: "a***@example.test", role: "ADMIN" } }));
  });
  const challenge = await api.authenticate("admin", "test-password");
  const session = await api.verify(challenge.challengeId, "123456");
  assert.equal(session.accessToken, "token");
  assert.deepEqual(JSON.parse(calls[0].body), { username: "admin", password: "test-password" });
  assert.deepEqual(JSON.parse(calls[1].body), { challengeId: "challenge", otp: "123456" });
  assert.equal(calls[0].credentials, "omit");
});

test("sends bearer token and inclusive ISO dates to the correct paginated APIs", async () => {
  const calls = [];
  const api = createAdminApi("http://127.0.0.1:8081", true, async (url, init) => {
    calls.push({ url, init });
    return json(envelope({ items: [], page: 1, size: 20, totalElements: 30, totalPages: 2 }));
  });
  await api.grievances("token", "2026-11-28", "2026-11-29", 1);
  await api.applications("token", "2026-11-28", "2026-11-29", 1);
  assert.equal(calls[0].url.pathname, "/admin/getGrievances");
  assert.equal(calls[1].url.pathname, "/admin/getApplications");
  assert.equal(calls[0].url.searchParams.get("fromDate"), "2026-11-28");
  assert.equal(calls[0].url.searchParams.get("toDate"), "2026-11-29");
  assert.equal(calls[0].url.searchParams.get("page"), "1");
  assert.equal(calls[0].init.headers.Authorization, "Bearer token");
  assert.equal(calls[1].init.cache, "no-store");
});

test("rejects malformed responses and surfaces server errors", async () => {
  const malformed = createAdminApi("http://localhost:8081", true, async () => json(envelope({ items: [{}], page: 0, size: 20, totalElements: 1, totalPages: 1 })));
  await assert.rejects(() => malformed.grievances("token", "2026-11-28", "2026-11-29", 0), /unexpected response/);
  const failing = createAdminApi("http://localhost:8081", true, async () => json({ success: false, message: "Invalid or expired verification code" }, 401));
  await assert.rejects(() => failing.verify("challenge", "123456"), error => error instanceof ApiError && error.status === 401 && /expired/.test(error.message));
});

test("blocks unsafe backend origins and sends status update without changing API shape", async () => {
  let called = false;
  const unsafe = createAdminApi("http://example.test", true, async () => { called = true; return json({}); });
  await assert.rejects(() => unsafe.authenticate("admin", "password"), /HTTPS/);
  assert.equal(called, false);
  const api = createAdminApi("http://localhost:8081", true, async (url, init) => {
    assert.equal(url.pathname, "/admin/modifyStatus");
    assert.equal(init.method, "PATCH");
    assert.equal(init.headers.Authorization, "Bearer token");
    assert.deepEqual(JSON.parse(init.body), { grievanceIds: ["id"], status: "IN_PROGRESS", remarks: "Follow up" });
    return json(envelope({ updatedCount: 1 }));
  });
  await api.modifyStatus("token", "id", "IN_PROGRESS", "Follow up");
});
