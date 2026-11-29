import assert from "node:assert/strict";
import { test } from "node:test";
import { createAnalyticsMiddleware, fetchAnalytics, validRange } from "./analytics.mjs";

const row = (name, numbers) => ({
  dimensionValues: name === null ? [] : [{ value: name }],
  metricValues: numbers.map(String).map((value) => ({ value })),
});

function fakeClient() {
  const calls = [];
  return {
    calls,
    async runReport(query) {
      calls.push(query);
      const dimension = query.dimensions[0]?.name;
      const rows = dimension === "date" ? [row("20261120", [6]), row("20261121", [7])] :
        dimension === "pagePath" ? [row("/", [30, 12]), row("/about", [10, 4])] :
        dimension === "city" ? [row("Pune", [9])] :
        dimension === "sessionDefaultChannelGroup" ? [row("Organic Search", [8])] :
        dimension === "deviceCategory" ? [row("mobile", [11])] :
        [row(null, [10, 5, 15, 8, 120, 40])];
      return [{ rows, rowCount: rows.length, metadata: { timeZone: "Asia/Kolkata" } }];
    },
  };
}

async function request(middleware, { url = "/api/local-analytics?start=2026-11-20&end=2026-11-21", headers = {}, remoteAddress = "127.0.0.1" } = {}) {
  const req = {
    url, method: "GET", socket: { remoteAddress },
    headers: { host: "127.0.0.1:5175", "x-omraje-local-request": "analytics", "sec-fetch-site": "same-origin", ...headers },
  };
  const response = { statusCode: 0, headers: {}, setHeader(name, value) { this.headers[name] = value; }, end(body) { this.body = JSON.parse(body); } };
  await middleware(req, response, () => { response.next = true; });
  return response;
}

test("validates calendar dates, ordering, future dates and the 366-day limit", () => {
  const now = new Date("2026-11-26T12:00:00Z");
  assert.equal(validRange("2026-11-20", "2026-11-26", now), true);
  assert.equal(validRange("2026-02-30", "2026-03-01", now), false);
  assert.equal(validRange("2026-11-27", "2026-11-26", now), false);
  assert.equal(validRange("2026-11-26", "2026-11-27", now), false);
  assert.equal(validRange("2025-11-25", "2026-11-26", now), false);
});

test("uses period totals, property timezone and website host filter without summing daily users", async () => {
  const client = fakeClient();
  const result = await fetchAnalytics(client, "565416121", "2026-11-20", "2026-11-21");
  assert.equal(result.current.visitors, 10);
  assert.deepEqual(result.daily.map((day) => day.visitors), [6, 7]);
  assert.equal(result.pages[0].views, 30);
  assert.equal(result.timeZone, "Asia/Kolkata");
  assert.equal(client.calls.length, 7);
  for (const call of client.calls) {
    assert.equal(call.property, "properties/565416121");
    assert.deepEqual(call.dimensionFilter.filter.inListFilter.values, ["omraje.in", "www.omraje.in"]);
  }
  assert.deepEqual(client.calls[1].dateRanges, [{ startDate: "2026-11-18", endDate: "2026-11-19" }]);
});

test("rejects cross-origin requests, returns configuration errors, and caches successful responses", async () => {
  const client = fakeClient();
  const middleware = createAnalyticsMiddleware({ propertyId: "565416121", clientFactory: () => client });
  const blocked = await request(middleware, { headers: { origin: "https://example.com", "sec-fetch-site": "cross-site" } });
  assert.equal(blocked.statusCode, 403);
  assert.equal(client.calls.length, 0);
  const badHost = await request(middleware, { headers: { host: "attacker.example:5175" } });
  assert.equal(badHost.statusCode, 403);
  const missingId = await request(createAnalyticsMiddleware({ propertyId: "", clientFactory: () => client }));
  assert.equal(missingId.statusCode, 503);
  const first = await request(middleware);
  const second = await request(middleware);
  assert.equal(first.statusCode, 200);
  assert.equal(first.body.cached, false);
  assert.equal(second.body.cached, true);
  assert.equal(client.calls.length, 7);
});

test("does not turn GA4 failures or malformed metrics into zero activity", async () => {
  const failing = createAnalyticsMiddleware({ propertyId: "565416121", clientFactory: () => ({ runReport: async () => { throw Object.assign(new Error("secret"), { code: 7 }); } }) });
  const result = await request(failing);
  assert.equal(result.statusCode, 503);
  assert.match(result.body.error, /denied access/);
  assert.equal(JSON.stringify(result.body).includes("secret"), false);
  const client = fakeClient();
  client.runReport = async () => [{ rows: [row(null, ["invalid", 5, 15, 8, 120, 40])], metadata: { timeZone: "Asia/Kolkata" } }];
  await assert.rejects(() => fetchAnalytics(client, "565416121", "2026-11-20", "2026-11-21"), /Invalid analytics response/);
});

test("checks credentials before starting reports and coalesces simultaneous requests", async () => {
  let reports = 0;
  const missing = { auth: { getClient: async () => { throw new Error("Missing credentials"); } }, runReport: async () => { reports++; } };
  await assert.rejects(() => fetchAnalytics(missing, "565416121", "2026-11-20", "2026-11-21"), /Missing credentials/);
  assert.equal(reports, 0);
  const client = fakeClient();
  const middleware = createAnalyticsMiddleware({ propertyId: "565416121", clientFactory: () => client });
  const responses = await Promise.all([request(middleware), request(middleware)]);
  assert.deepEqual(responses.map((response) => response.statusCode), [200, 200]);
  assert.equal(client.calls.length, 7);
});
