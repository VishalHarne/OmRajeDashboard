const hostFilter = {
  filter: {
    fieldName: "hostName",
    inListFilter: { values: ["omraje.in", "www.omraje.in"], caseSensitive: false },
  },
};
const metrics = ["totalUsers", "newUsers", "sessions", "engagedSessions", "userEngagementDuration", "screenPageViews"];
const DAY = 86_400_000;

export function validRange(start, end, now = new Date()) {
  const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
  if (!validDate(start) || !validDate(end)) return false;
  const todayIST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return start >= "2005-01-01" && start <= end && end <= todayIST && (Date.parse(end) - Date.parse(start)) / DAY < 366;
}

function previousRange(start, end) {
  const count = (Date.parse(end) - Date.parse(start)) / DAY + 1;
  const date = (delta) => new Date(Date.parse(`${start}T00:00:00Z`) + delta * DAY).toISOString().slice(0, 10);
  return { startDate: date(-count), endDate: date(-1) };
}

function number(value) {
  const result = Number(value);
  if (value === undefined || value === null || value === "" || !Number.isFinite(result) || result < 0) throw new Error("Invalid analytics response");
  return result;
}

function values(row, count) {
  if (!row?.metricValues || row.metricValues.length !== count) throw new Error("Invalid analytics response");
  return row.metricValues.map((value) => number(value.value));
}

function dimension(row) {
  const name = row?.dimensionValues?.[0]?.value;
  if (typeof name !== "string") throw new Error("Invalid analytics response");
  return name;
}

function aggregate(report) {
  const row = report.rows?.[0];
  if (!row) {
    if (Number(report.rowCount ?? 0) !== 0) throw new Error("Invalid analytics response");
    return { visitors: 0, newVisitors: 0, visits: 0, engagedVisits: 0, engagementSeconds: 0, pageViews: 0 };
  }
  const [visitors, newVisitors, visits, engagedVisits, engagementSeconds, pageViews] = values(row, metrics.length);
  return { visitors, newVisitors, visits, engagedVisits, engagementSeconds, pageViews };
}

function list(report, count) {
  return (report.rows ?? []).map((row) => ({ name: dimension(row), values: values(row, count) }));
}

export async function fetchAnalytics(client, propertyId, start, end) {
  if (typeof client.auth?.getClient === "function") await client.auth.getClient();
  const property = `properties/${propertyId}`;
  const dateRanges = [{ startDate: start, endDate: end }];
  const request = (dimensions, requestedMetrics, ranges = dateRanges, limit = 100) => ({
    property, dateRanges: ranges,
    dimensions: dimensions.map((name) => ({ name })),
    metrics: requestedMetrics.map((name) => ({ name })),
    dimensionFilter: hostFilter,
    limit,
  });
  const requests = [
    request([], metrics),
    request([], metrics, [previousRange(start, end)]),
    request(["date"], ["totalUsers"], dateRanges, 366),
    { ...request(["pagePath"], ["screenPageViews", "totalUsers"], dateRanges, 50), orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }] },
    { ...request(["city"], ["totalUsers"], dateRanges, 10), orderBys: [{ metric: { metricName: "totalUsers" }, desc: true }] },
    { ...request(["sessionDefaultChannelGroup"], ["sessions"], dateRanges, 50), orderBys: [{ metric: { metricName: "sessions" }, desc: true }] },
    { ...request(["deviceCategory"], ["sessions"], dateRanges, 20), orderBys: [{ metric: { metricName: "sessions" }, desc: true }] },
  ];
  const reports = await Promise.all(requests.map(async (query) => {
    const [report] = await client.runReport(query);
    if (!report || typeof report !== "object") throw new Error("Invalid analytics response");
    return report;
  }));
  const timeZone = reports[0].metadata?.timeZone;
  if (!timeZone) throw new Error("Analytics timezone unavailable");
  if (reports.some((report) => report.metadata?.timeZone && report.metadata.timeZone !== timeZone)) throw new Error("Inconsistent analytics timezones");
  const limited = reports.some((report) => report.metadata?.subjectToThresholding || report.metadata?.dataLossFromOtherRow || report.metadata?.samplingMetadatas?.length);
  const pageRows = list(reports[3], 2);
  return {
    start, end, timeZone, fetchedAt: new Date().toISOString(),
    limited: !!limited,
    pagesTruncated: Number(reports[3].rowCount ?? 0) > pageRows.length,
    current: aggregate(reports[0]), previous: aggregate(reports[1]),
    daily: list(reports[2], 1).map(({ name, values: v }) => {
      if (!/^\d{8}$/.test(name)) throw new Error("Invalid analytics date");
      return { date: `${name.slice(0, 4)}-${name.slice(4, 6)}-${name.slice(6)}`, visitors: v[0] };
    }).sort((a, b) => a.date.localeCompare(b.date)),
    pages: pageRows.map(({ name, values: v }) => ({ path: name, views: v[0], visitors: v[1] })),
    cities: list(reports[4], 1).map(({ name, values: v }) => ({ name, visitors: v[0] })),
    sources: list(reports[5], 1).map(({ name, values: v }) => ({ name, visits: v[0] })),
    devices: list(reports[6], 1).map(({ name, values: v }) => ({ name, visits: v[0] })),
  };
}

export function createAnalyticsMiddleware({ propertyId, clientFactory }) {
  let client;
  const cache = new Map();
  const inFlight = new Map();
  return async (req, res, next) => {
    const url = new URL(req.url, "http://127.0.0.1:5175");
    if (url.pathname !== "/api/local-analytics") return next();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const respond = (status, body) => { res.statusCode = status; res.end(JSON.stringify(body)); };
    if (req.method !== "GET") return respond(405, { error: "Only GET is supported." });
    if (req.socket.remoteAddress !== "127.0.0.1" || req.headers.host !== "127.0.0.1:5175" ||
        req.headers["x-omraje-local-request"] !== "analytics" ||
        req.headers["sec-fetch-site"] !== "same-origin" ||
        (req.headers.origin && req.headers.origin !== "http://127.0.0.1:5175")) {
      return respond(403, { error: "Analytics is available only from the local dashboard." });
    }
    if (!/^\d+$/.test(propertyId ?? "")) return respond(503, { error: "Set a numeric GA4_PROPERTY_ID in .env.local and restart the dashboard." });
    const start = url.searchParams.get("start") ?? "", end = url.searchParams.get("end") ?? "";
    if (!validRange(start, end)) return respond(400, { error: "Choose a valid date range of up to 366 days, ending no later than today." });
    const key = `${start}:${end}`;
    const cached = cache.get(key);
    if (cached && Date.now() - cached.time < 300_000) return respond(200, { ...cached.data, cached: true });
    try {
      client ??= clientFactory();
      if (!inFlight.has(key)) inFlight.set(key, fetchAnalytics(client, propertyId, start, end));
      const data = await inFlight.get(key);
      if (cache.size >= 50) cache.delete(cache.keys().next().value);
      cache.set(key, { time: Date.now(), data });
      return respond(200, { ...data, cached: false });
    } catch (error) {
      const code = error?.code;
      console.error("Local GA4 request failed:", typeof code === "number" ? `code ${code}` : "configuration or connection error");
      if (code === 7 || code === 16) return respond(503, { error: "Google Analytics denied access. Check the property permissions, Analytics Data API and local credentials." });
      if (code === 8) return respond(503, { error: "Google Analytics quota was exceeded. Try again later." });
      return respond(503, { error: "Google Analytics is unavailable. Check local credentials and configuration, then retry." });
    } finally {
      inFlight.delete(key);
    }
  };
}
