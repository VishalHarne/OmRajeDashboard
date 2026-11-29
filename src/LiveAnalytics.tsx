import { useEffect, useState, type ReactNode } from "react";
import { Activity, CalendarDays, Check, ChevronDown, CircleHelp, Globe2, RefreshCw, Sparkles, Users } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { addDays, formatDate, formatNumber, today } from "./data";

type Range = { start: string; end: string };
type Summary = { visitors: number; newVisitors: number; visits: number; engagedVisits: number; engagementSeconds: number; pageViews: number };
type AnalyticsData = {
  start: string; end: string; timeZone: string; fetchedAt: string; cached: boolean; limited: boolean; pagesTruncated: boolean;
  current: Summary; previous: Summary;
  daily: { date: string; visitors: number }[];
  pages: { path: string; views: number; visitors: number }[];
  cities: { name: string; visitors: number }[];
  sources: { name: string; visits: number }[];
  devices: { name: string; visits: number }[];
};
type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: AnalyticsData };
const change = (current: number, previous: number) => previous > 0 ? Math.round((current - previous) / previous * 100) : null;
const percent = (part: number, total: number) => total ? Math.round(part / total * 100) : 0;
const time = (seconds: number) => `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;

function isAnalytics(value: unknown): value is AnalyticsData {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return typeof record.start === "string" && typeof record.end === "string" && typeof record.timeZone === "string" &&
    typeof record.fetchedAt === "string" && !!record.current && !!record.previous &&
    Array.isArray(record.daily) && Array.isArray(record.pages) && Array.isArray(record.cities) &&
    Array.isArray(record.sources) && Array.isArray(record.devices);
}

function useAnalytics(range: Range) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    const query = new URLSearchParams({ start: range.start, end: range.end });
    fetch(`/api/local-analytics?${query}`, { headers: { "X-Omraje-Local-Request": "analytics" }, signal: controller.signal, cache: "no-store" })
      .then(async response => {
        const body: unknown = await response.json();
        if (!response.ok) {
          const message = body && typeof body === "object" && "error" in body && typeof body.error === "string" ? body.error : "Unable to load analytics.";
          throw new Error(message);
        }
        if (!isAnalytics(body) || body.start !== range.start || body.end !== range.end) throw new Error("The analytics service returned an unexpected response.");
        setState({ status: "ready", data: body });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ status: "error", message: error instanceof Error ? error.message : "Unable to load analytics." });
      });
    return () => controller.abort();
  }, [range.start, range.end, retry]);
  return { state, reload: () => setRetry(value => value + 1) };
}

function DateRange({ range, setRange }: { range: Range; setRange: (range: Range) => void }) {
  const [choice, setChoice] = useState("7");
  function choose(value: string) {
    setChoice(value);
    if (value !== "custom") setRange({ start: addDays(today, -(Number(value) - 1)), end: today });
  }
  return <div className="date-filter"><CalendarDays size={16} /><select aria-label="Analytics date range" value={choice} onChange={event => choose(event.target.value)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="180">Last 6 months</option><option value="custom">Custom range</option></select><ChevronDown size={14} />{choice === "custom" && <div className="custom-dates"><label>From <input aria-label="Analytics from date" type="date" min={addDays(range.end, -365)} max={range.end} value={range.start} onChange={event => { if (event.target.value && event.target.value >= addDays(range.end, -365) && event.target.value <= range.end) setRange({ ...range, start: event.target.value }); }} /></label><label>To <input aria-label="Analytics to date" type="date" min={range.start} max={today < addDays(range.start, 365) ? today : addDays(range.start, 365)} value={range.end} onChange={event => { if (event.target.value && event.target.value >= range.start && event.target.value <= today && event.target.value <= addDays(range.start, 365)) setRange({ ...range, end: event.target.value }); }} /></label></div>}</div>;
}

function Metric({ label, value, hint, icon: Icon, comparison }: { label: string; value: string | number; hint: string; icon: typeof Users; comparison?: number | null }) {
  return <div className="metric-card"><div className="metric-top"><span className="metric-icon"><Icon size={18} /></span><span className="metric-help" title={hint} aria-label={hint}><CircleHelp size={15} /></span></div><div className="metric-value">{typeof value === "number" ? formatNumber(value) : value}</div><div className="metric-label">{label}</div><div className="metric-comparison">{comparison == null ? "For selected period" : `${comparison >= 0 ? "+" : ""}${comparison}% vs previous period`}</div></div>;
}
function Panel({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <section className="panel"><div className="card-header"><div><h2>{title}</h2><p>{subtitle}</p></div></div>{children}</section>;
}
function Distribution({ items, metric }: { items: { name: string; value: number }[]; metric: string }) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  return items.length ? <div className="source-list">{items.map(item => <div key={item.name}><span>{item.name === "(not set)" ? "Unknown" : item.name}</span><strong>{formatNumber(item.value)} {metric}{total ? ` · ${percent(item.value, total)}%` : ""}</strong></div>)}</div> : <p className="panel-caption">No data reported for this period.</p>;
}

export default function LiveAnalytics({ overview }: { overview: boolean }) {
  const [range, setRange] = useState<Range>({ start: addDays(today, -6), end: today });
  const [selected, setSelected] = useState<string | null>(null);
  const [sort, setSort] = useState<"views" | "visitors">("views");
  const { state, reload } = useAnalytics(range);
  const data = state.status === "ready" ? state.data : null;
  const selectedPage = data?.pages.find(page => page.path === selected);
  const refreshed = data ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(data.fetchedAt)) : "";
  return <>
    <div className="page-header"><div><div className="eyebrow orange">{overview ? "YOUR WORKSPACE / OVERVIEW" : "INSIGHTS / WEBSITE ANALYTICS"}</div><h1>{overview ? "Website overview" : "Website analytics"}</h1><p>Real Google Analytics data for omraje.in and www.omraje.in.</p></div><DateRange range={range} setRange={setRange} /></div>
    <div className="range-note"><span className="live-dot" /> {formatDate(range.start)} – {formatDate(range.end)} <span>·</span> {data ? `GA4 timezone: ${data.timeZone}` : "GA4 property timezone"} {data && <> <span>·</span> Updated {refreshed} IST {data.cached && "(cached)"}</>}</div>
    <div className="insight-note local-note"><ShieldMessage /> <span><strong>Local access only.</strong> Analytics is real when connected; login and citizen records remain a demo. Anyone with access to this computer may be able to access local analytics.</span></div>
    {state.status === "loading" && <section className="panel analytics-state" role="status"><Activity size={21} /><h2>Loading website analytics…</h2><p>Connecting to Google Analytics for the selected period.</p></section>}
    {state.status === "error" && <section className="panel analytics-state" role="alert"><CircleHelp size={21} /><h2>Analytics unavailable</h2><p>{state.message}</p><p>See the dashboard README for Google access and local setup. No demo figures are shown as real data.</p><button className="secondary" onClick={reload}><RefreshCw size={15} /> Try again</button></section>}
    {data && <>
      {data.timeZone !== "Asia/Kolkata" && <div className="analytics-warning">This property reports in {data.timeZone}, not Asia/Kolkata. Dates follow the GA4 property timezone.</div>}
      {data.limited && <div className="analytics-warning">Google reports that some results may be sampled, thresholded, or grouped into “other”. Figures can be incomplete.</div>}
      <div className="section-title"><div><h2>Website reach</h2><p>Counts for the entire selected period, not the sum of daily visitors.</p></div><button className="secondary" onClick={reload}><RefreshCw size={14} /> Refresh</button></div>
      <div className="metrics-grid six"><Metric label="Website visitors" value={data.current.visitors} icon={Users} hint="GA4 total users in the selected period." comparison={data.limited ? null : change(data.current.visitors, data.previous.visitors)} /><Metric label="New visitors" value={data.current.newVisitors} icon={Sparkles} hint="GA4 new users in the selected period." /><Metric label="Website visits" value={data.current.visits} icon={Globe2} hint="GA4 sessions in the selected period." comparison={data.limited ? null : change(data.current.visits, data.previous.visits)} /><Metric label="Engaged visits" value={data.current.engagedVisits} icon={Check} hint="GA4 engaged sessions." /><Metric label="Avg. engagement / visitor" value={data.current.visitors ? time(data.current.engagementSeconds / data.current.visitors) : "—"} icon={Activity} hint="GA4 engagement duration divided by total users." /><Metric label="Page views" value={data.current.pageViews} icon={Globe2} hint="GA4 screen and page views." /></div>
      <div className="dashboard-grid"><Panel title="Website visitors" subtitle="Daily GA4 total users; people can appear on multiple days."><div className="chart-area">{data.daily.length ? <ResponsiveContainer width="100%" height="100%"><AreaChart data={data.daily} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}><defs><linearGradient id="real-visitor-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#2781a3" stopOpacity={.2} /><stop offset="100%" stopColor="#2781a3" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#edf1f3" strokeDasharray="3 4" /><XAxis dataKey="date" tickFormatter={date => formatDate(date).replace(/ \d{4}$/, "")} tickLine={false} axisLine={false} minTickGap={35} tick={{ fontSize: 11, fill: "#91a0aa" }} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#91a0aa" }} /><Tooltip labelFormatter={value => formatDate(String(value))} formatter={value => [formatNumber(Number(value)), "Visitors"]} /><Area type="monotone" dataKey="visitors" stroke="#23839f" strokeWidth={2.5} fill="url(#real-visitor-fill)" /></AreaChart></ResponsiveContainer> : <p className="panel-caption">No daily visitors reported for this period.</p>}</div></Panel>
        <Panel title="Most visited pages" subtitle="Select a page to see its reported details.">{data.pages.length ? <div className="page-bars">{data.pages.slice(0, 6).map(page => <button key={page.path} className={`page-bar ${selected === page.path ? "selected" : ""}`} onClick={() => setSelected(page.path)}><div><span>{page.path}</span><strong>{formatNumber(page.views)}</strong></div><span className="bar-track"><span style={{ width: `${percent(page.views, data.pages[0].views)}%` }} /></span></button>)}</div> : <p className="panel-caption">No page views reported for this period.</p>}{selectedPage && <div className="panel-foot"><span>{selectedPage.path}</span><span>{formatNumber(selectedPage.visitors)} visitors · {formatNumber(selectedPage.views)} views</span></div>}</Panel></div>
      <div className="dashboard-grid"><Panel title="Page popularity" subtitle={data.pagesTruncated ? "Top 50 pages; more pages exist in GA4." : "Page paths reported by GA4."}><div className="analytics-sort"><label>Sort by <select aria-label="Sort pages by" value={sort} onChange={event => setSort(event.target.value as "views" | "visitors")}><option value="views">Page views</option><option value="visitors">Visitors</option></select></label></div><div className="mini-table"><div className="mini-head"><span>PAGE</span><span>VISITORS</span><span>VIEWS</span><span>SHARE</span></div>{[...data.pages].sort((a, b) => b[sort] - a[sort]).map(page => <button key={page.path} className={selected === page.path ? "selected" : ""} onClick={() => setSelected(page.path)}><span>{page.path}</span><span>{formatNumber(page.visitors)}</span><strong>{formatNumber(page.views)}</strong><span>{percent(page.views, data.current.pageViews)}%</span></button>)}</div>{!data.pages.length && <p className="panel-caption">No pages reported for this period.</p>}</Panel>
        <Panel title="Where visitors come from" subtitle="Top reported cities; locations are approximate.">{data.cities.length ? <div className="source-list">{data.cities.map(city => <div key={city.name}><span>{city.name === "(not set)" ? "Unknown" : city.name}</span><strong>{formatNumber(city.visitors)} visitors</strong></div>)}</div> : <p className="panel-caption">No city data reported for this period.</p>}<p className="panel-caption">City-level visitor estimates are not citizen-submitted addresses. A visitor may appear in multiple cities.</p></Panel></div>
      <div className="dashboard-grid"><Panel title="Traffic sources" subtitle="GA4 session channel groups; shares are of the channels shown."><Distribution items={data.sources.map(item => ({ name: item.name, value: item.visits }))} metric="visits" /></Panel><Panel title="Devices" subtitle="GA4 sessions by device; shares are of the devices shown."><Distribution items={data.devices.map(item => ({ name: item.name, value: item.visits }))} metric="visits" /></Panel></div>
      <div className="insight-note"><CircleHelp size={17} /><span>Form completions, resume uploads and social clicks require verified event tracking. They are not inferred from page views. Grievances and candidates remain demo records.</span></div>
    </>}
  </>;
}

function ShieldMessage() { return <CircleHelp size={17} />; }
