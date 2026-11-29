import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, BriefcaseBusiness, CalendarDays, CheckCircle2, ClipboardList, Download, Eye, EyeOff, FileText, LockKeyhole, LogOut, ShieldCheck, X } from "lucide-react";
import { ApiError, createAdminApi, resolveAdminApiBaseUrl, type Application, type Challenge, type Grievance, type Page, type Session } from "./admin-api";
import { addDays, todayIST } from "./data";
import { collectPages } from "./export-data";
import { exportApplications, exportGrievances, exportReport } from "./export-files";
import "./admin.css";

const api = createAdminApi(resolveAdminApiBaseUrl(import.meta.env.VITE_API_BASE_URL, import.meta.env.VITE_ADMIN_API_BASE_URL), import.meta.env.DEV);
const statuses = ["received", "under_review", "in_progress", "resolved", "closed", "rejected"];
const label = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, c => c.toUpperCase());
const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Something went wrong. Please try again.";
const displayDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Invalid date" : new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(date);
};

function Logo({ light = false }: { light?: boolean }) {
  return <div className={`brand ${light ? "brand-light" : ""}`}><div className="brand-mark">ओम</div><div><strong>OM RAJE</strong><small>MANAGEMENT PORTAL</small></div></div>;
}

function Login({ onChallenge, notice }: { onChallenge: (challenge: Challenge) => void; notice: string }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [register, setRegister] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!username.trim() || !password) { setError("Enter your username and password."); return; }
    setBusy(true); setError("");
    try { const challenge = await api.authenticate(username.trim(), password); setPassword(""); onChallenge(challenge); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }
  return <div className="auth-page"><div className="auth-story"><Logo light /><div className="auth-story-content"><div className="eyebrow light-eyebrow"><span /> YOUR COMMUNITY, YOUR PRIORITY</div><h1>Better service.<br /><em>Stronger communities.</em></h1><p>A simpler way to review citizen requests and employment applications, all in one place.</p><div className="auth-quote"><span>“</span><div>Good decisions begin with<br />listening to people.<small>THE OM RAJE TEAM</small></div></div></div><div className="auth-story-bottom"><span>BUILT FOR PUBLIC SERVICE</span><span>© {new Date().getFullYear()} OM RAJE</span></div></div>
    <main className="auth-main"><div className="auth-mobile-brand"><Logo /></div><div className="auth-card">
      {register ? <><button className="back-link" onClick={() => setRegister(false)}><ArrowLeft size={16} /> Back to sign in</button><div className="auth-icon"><ShieldCheck size={21} /></div><div className="eyebrow orange">FIRST-TIME SETUP</div><h2>Set up an account.</h2><p className="auth-intro">The first administrator must be provisioned privately by the backend operator. Public self-registration is not available.</p><div className="registration-steps"><strong>To get started</strong><ol><li>Ask your backend operator to provision the first administrator using the backend's private provisioning procedure.</li><li>Provide your username and email directly to that operator through a trusted channel. Choose a password of at least 12 characters.</li><li>Return here and sign in. A verification code will be sent to your registered email.</li></ol><p>Never enter a bootstrap secret or share your password in this page.</p></div><button className="primary full" onClick={() => setRegister(false)}>Back to sign in <ArrowRight size={17} /></button></> :
      <><div className="auth-icon"><LockKeyhole size={21} /></div><div className="eyebrow orange">PRIVATE ADMINISTRATION PORTAL</div><h2>Welcome back.</h2><p className="auth-intro">Sign in to manage citizen requests and applications.</p><div className="admin-auth-notice"><ShieldCheck size={17} /><span>You'll receive a verification code at your registered email after entering your credentials.</span></div><form onSubmit={submit}><label htmlFor="admin-username">Username</label><input id="admin-username" autoComplete="username" value={username} maxLength={100} onChange={event => setUsername(event.target.value)} placeholder="Enter your username" /><label htmlFor="admin-password">Password</label><div className="password-input"><input id="admin-password" type={show ? "text" : "password"} autoComplete="current-password" maxLength={200} value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter your password" /><button type="button" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>{notice && <p className="inline-help admin-notice">{notice}</p>}{error && <p className="error" role="alert">{error}</p>}<button className="primary full admin-submit" disabled={busy}>{busy ? "Checking credentials…" : "Continue"} <ArrowRight size={17} /></button></form><div className="register-prompt">First time here? <button className="text-button" onClick={() => setRegister(true)}>First-time registration</button></div><div className="auth-foot"><ShieldCheck size={16} /> Access is restricted to authorised administrators.</div></>}
    </div><div className="auth-bottom">OM RAJE <span>•</span> MANAGEMENT PORTAL</div></main></div>;
}

function Verify({ challenge, onBack, onSuccess }: { challenge: Challenge; onBack: () => void; onSuccess: (session: Session) => void }) {
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [remaining, setRemaining] = useState(challenge.expiresInSeconds);
  const deadline = useRef(Date.now() + challenge.expiresInSeconds * 1000);
  useEffect(() => { const timer = window.setInterval(() => setRemaining(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000))), 1000); return () => clearInterval(timer); }, []);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!/^\d{6}$/.test(otp)) { setError("Enter the six-digit code from your email."); return; }
    setBusy(true); setError("");
    try { onSuccess(await api.verify(challenge.challengeId, otp)); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }
  return <div className="verify-page"><div className="verify-top"><Logo /><span>PRIVATE ADMINISTRATION PORTAL</span></div><main className="verify-card"><button className="back-link" onClick={onBack}><ArrowLeft size={16} /> Back to sign in</button><div className="auth-icon"><ShieldCheck size={22} /></div><div className="eyebrow orange">ONE MORE STEP</div><h1>Verify your identity.</h1><p>Enter the six-digit code sent to your registered email address.</p><form onSubmit={submit}><label className="otp-label" htmlFor="verification-code">Verification code</label><input id="verification-code" className="admin-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={event => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" autoFocus />{error && <p className="error" role="alert">{error}</p>}<p className="otp-timer">{remaining ? `Code expires in ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}` : "This code has expired. Return to sign in to request another."}</p><button className="primary full" disabled={busy || remaining === 0}>{busy ? "Verifying…" : "Verify & continue"} <ArrowRight size={17} /></button></form><p className="resend">Need a new code? Return to sign in and enter your credentials again. The backend may require a short wait before sending another code.</p></main><div className="verify-footer"><ShieldCheck size={15} /> Verification is handled by the admin service.</div></div>;
}

type Kind = "grievances" | "applications";
type Data = { kind: "grievances"; page: Page<Grievance> } | { kind: "applications"; page: Page<Application> };
type DateRange = { from: string; to: string };

function Records({ kind, session, onExpired }: { kind: Kind; session: Session; onExpired: () => void }) {
  const today = todayIST();
  const [from, setFrom] = useState(addDays(today, -1));
  const [to, setTo] = useState(today);
  const [requested, setRequested] = useState<DateRange | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Grievance | null>(null);
  const [newStatus, setNewStatus] = useState("");
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [exporting, setExporting] = useState<"excel" | "pdf" | null>(null);
  const abort = useRef<AbortController | null>(null);
  const exportAbort = useRef<AbortController | null>(null);
  useEffect(() => () => { abort.current?.abort(); exportAbort.current?.abort(); }, []);

  async function load(range: DateRange, page: number) {
    abort.current?.abort();
    const controller = new AbortController(); abort.current = controller;
    setLoading(true); setError(""); setData(null);
    try {
      if (kind === "grievances") {
        const result = await api.grievances(session.accessToken, range.from, range.to, page, controller.signal);
        if (!controller.signal.aborted) setData({ kind, page: result });
      } else {
        const result = await api.applications(session.accessToken, range.from, range.to, page, controller.signal);
        if (!controller.signal.aborted) setData({ kind, page: result });
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof ApiError && err.status === 401) { onExpired(); return; }
      setError(errorMessage(err));
    } finally { if (!controller.signal.aborted) setLoading(false); }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!from || !to || from > to) { setError("Choose a valid date range: the start date must not be after the end date."); return; }
    const range = { from, to }; setRequested(range); setMessage(""); void load(range, 0);
  }
  async function exportRecords(format: "excel" | "pdf") {
    if (!from || !to || from > to) { setError("Choose a valid date range: the start date must not be after the end date."); return; }
    const controller = new AbortController();
    exportAbort.current = controller;
    setExporting(format); setError(""); setMessage("");
    try {
      if (kind === "grievances") {
        const items = await collectPages(page => api.grievances(session.accessToken, from, to, page, controller.signal, 100), item => item.grievanceId);
        if (format === "pdf") await exportReport(items, from, to, controller.signal);
        else await exportGrievances(items, controller.signal);
      } else {
        const items = await collectPages(page => api.applications(session.accessToken, from, to, page, controller.signal, 100), item => item.applicationId);
        await exportApplications(items, controller.signal);
      }
      if (!controller.signal.aborted) setMessage("Your download is ready.");
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof ApiError && err.status === 401) { onExpired(); return; }
      setError(errorMessage(err));
    } finally { if (!controller.signal.aborted) setExporting(null); }
  }
  async function saveStatus() {
    if (!selected || !requested || newStatus === selected.status) return;
    if (!window.confirm(`Change this grievance to ${label(newStatus)}?`)) return;
    setSaving(true); setError("");
    try {
      await api.modifyStatus(session.accessToken, selected.grievanceId, newStatus.toUpperCase(), remarks.trim());
      setSelected(null); setMessage("Grievance status updated successfully.");
      await load(requested, data?.page.page ?? 0);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { onExpired(); return; }
      setError(errorMessage(err));
    } finally { setSaving(false); }
  }
  const grievances = kind === "grievances";
  return <><div className="page-header"><div><div className="eyebrow orange">WORKSPACE / {grievances ? "GRIEVANCES" : "CANDIDATES"}</div><h1>{grievances ? "Citizen grievances" : "Candidate applications"}</h1><p>{grievances ? "View and follow up on requests received from citizens." : "Review employment applications submitted through the website."}</p></div></div>
    <section className="panel admin-filter-panel"><div className="admin-filter-title"><span className="admin-filter-icon"><CalendarDays size={18} /></span><div><h2>Choose a date range</h2><p>Submission dates are inclusive and use India Standard Time.</p></div></div><form className="admin-filter-form" onSubmit={submit}><label>From date<input type="date" value={from} max={to || undefined} disabled={!!exporting} onChange={event => setFrom(event.target.value)} /></label><label>To date<input type="date" value={to} min={from || undefined} disabled={!!exporting} onChange={event => setTo(event.target.value)} /></label><button className="primary" disabled={loading || !!exporting}>{loading ? "Loading…" : grievances ? "Get grievances" : "Get applications"} <ArrowRight size={16} /></button></form><div className="admin-export-actions"><button className="secondary" disabled={loading || saving || !!exporting} onClick={() => void exportRecords("excel")}><Download size={16} /> {exporting === "excel" ? "Preparing Excel…" : "Export Excel"}</button>{grievances && <button className="secondary" disabled={loading || saving || !!exporting} onClick={() => void exportRecords("pdf")}><FileText size={16} /> {exporting === "pdf" ? "Preparing report…" : "Generate report"}</button>}<span>Exports include all records for the selected dates.</span></div></section>
    {error && <div className="admin-error" role="alert">{error}</div>}{message && <div className="admin-success" role="status"><CheckCircle2 size={16} /> {message}</div>}
    <section className="panel admin-results"><div className="card-header"><div><h2>{grievances ? "Grievances" : "Applications"}</h2><p>{data && requested ? `${data.page.totalElements.toLocaleString("en-IN")} records · ${requested.from} to ${requested.to}` : "Select dates and use the button above to load records."}</p></div></div>
      {loading ? <div className="admin-empty" role="status">Loading records…</div> : !data ? <div className="admin-empty"><ClipboardList size={23} /><strong>Ready when you are</strong><span>Choose your dates and retrieve records from the backend.</span></div> : data.page.items.length === 0 ? <div className="admin-empty"><strong>No records found</strong><span>Try another date range.</span></div> : <div className="table-scroll"><table><thead>{data.kind === "grievances" ? <tr><th>GRIEVANCE ID</th><th>CITIZEN</th><th>CONTACT</th><th>CATEGORY</th><th>SUBMITTED (IST)</th><th>STATUS</th><th>ACTION</th></tr> : <tr><th>APPLICATION ID</th><th>CANDIDATE</th><th>CONTACT</th><th>TOWN</th><th>ROLE</th><th>RESUME</th><th>SUBMITTED (IST)</th><th>STATUS</th></tr>}</thead><tbody>{data.kind === "grievances" ? data.page.items.map(item => <tr key={item.grievanceId}><td className="admin-id">{item.grievanceId}</td><td><strong>{item.citizenName}</strong></td><td>{item.mobileNumber || "—"}<small className="table-sub">{item.email || "—"}</small></td><td>{label(item.category)}</td><td>{displayDate(item.submittedAt)}</td><td><span className={`status status-${item.status.replaceAll("_", "-")}`}><i />{label(item.status)}</span></td><td><button className="text-button" onClick={() => { setSelected(item); setNewStatus(item.status); setRemarks(""); setError(""); }}>View details</button></td></tr>) : data.page.items.map(item => <tr key={item.applicationId}><td className="admin-id">{item.applicationId}</td><td><strong>{item.candidateName}</strong></td><td>{item.mobileNumber || "—"}<small className="table-sub">{item.email || "—"}</small></td><td>{item.preferredLocation}</td><td>{label(item.role)}</td><td>{item.resumeFilename || "Not available"}</td><td>{displayDate(item.submittedAt)}</td><td><span className={`status status-${item.status.replaceAll("_", "-")}`}><i />{label(item.status)}</span></td></tr>)}</tbody></table></div>}
      {data && requested && <div className="table-footer"><span>{data.page.totalElements.toLocaleString("en-IN")} total records</span><div><button disabled={loading || data.page.page === 0} onClick={() => void load(requested, data.page.page - 1)}>‹</button><span>Page {data.page.totalPages ? data.page.page + 1 : 0} of {data.page.totalPages}</span><button disabled={loading || data.page.page + 1 >= data.page.totalPages} onClick={() => void load(requested, data.page.page + 1)}>›</button></div></div>}
    </section>
    <div className="insight-note"><ShieldCheck size={17} /><span>Only database-backed submissions are shown. Older email-only submissions are not included. Resume filenames may be unavailable even when a file was emailed.</span></div>
    {selected && <div className="drawer-overlay" onClick={() => !saving && setSelected(null)}><aside className="detail-drawer" role="dialog" aria-modal="true" aria-label="Grievance details" onClick={event => event.stopPropagation()}><div className="drawer-head"><div><div className="eyebrow orange">CITIZEN REQUEST</div><h2>Grievance details</h2></div><button className="icon-button" aria-label="Close details" disabled={saving} onClick={() => setSelected(null)}><X size={20} /></button></div><div className="drawer-body"><div className="detail-identity"><div><h3>{selected.citizenName}</h3><span>{selected.grievanceId}</span></div><span className="status">{label(selected.status)}</span></div><h4>CONTACT INFORMATION</h4><div className="detail-grid"><div><span>Phone</span><strong>{selected.mobileNumber || "Not available"}</strong></div><div><span>Email</span><strong>{selected.email || "Not available"}</strong></div><div><span>Submitted</span><strong>{displayDate(selected.submittedAt)} IST</strong></div><div><span>Category</span><strong>{label(selected.category)}</strong></div></div><h4>MESSAGE</h4><div className="message-box"><p>{selected.description}</p></div><h4>FOLLOW UP</h4><label className="field-label" htmlFor="grievance-status">Update status</label><select className="drawer-select" id="grievance-status" value={newStatus} onChange={event => setNewStatus(event.target.value)}>{statuses.map(status => <option value={status} key={status}>{label(status)}</option>)}</select><label className="field-label" htmlFor="grievance-remarks">Remarks (optional)</label><textarea id="grievance-remarks" maxLength={2000} value={remarks} onChange={event => setRemarks(event.target.value)} placeholder="Add a note about this status change" />{error && <p className="error" role="alert">{error}</p>}<button className="primary" disabled={saving || newStatus === selected.status} onClick={() => void saveStatus()}>{saving ? "Updating…" : "Update status"}</button></div></aside></div>}
  </>;
}

export default function AdminApp() {
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [tab, setTab] = useState<Kind>("grievances");
  const [notice, setNotice] = useState("");
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const deadline = useRef(0);
  function clearSession(reason: string) { setSession(null); setChallenge(null); setTab("grievances"); setNotice(reason); }
  function success(result: Session) { deadline.current = Date.now() + result.expiresInSeconds * 1000; setChallenge(null); setNotice(""); setSession(result); setTab("grievances"); }
  useEffect(() => {
    if (!session) return;
    const timer = window.setInterval(() => { if (Date.now() >= deadline.current) clearSession("Your session has expired. Please sign in again."); }, 1000);
    return () => clearInterval(timer);
  }, [session]);
  async function logout() {
    if (!session) return;
    setLoggingOut(true); setLogoutError("");
    try { await api.logout(session.accessToken); clearSession("You have signed out."); }
    catch (error) {
      if (error instanceof ApiError && error.status === 401) clearSession("Your session has expired. Please sign in again.");
      else setLogoutError(`Could not sign out securely: ${errorMessage(error)} Try again.`);
    } finally { setLoggingOut(false); }
  }
  if (!session) return challenge ? <Verify challenge={challenge} onBack={() => setChallenge(null)} onSuccess={success} /> : <Login notice={notice} onChallenge={setChallenge} />;
  return <div className="admin-shell"><aside className="admin-sidebar"><Logo light /><div className="workspace-label">WORKSPACE</div><nav aria-label="Dashboard sections"><button className={tab === "grievances" ? "nav-link active" : "nav-link"} onClick={() => setTab("grievances")}><ClipboardList size={19} /> Grievances</button><button className={tab === "applications" ? "nav-link active" : "nav-link"} onClick={() => setTab("applications")}><BriefcaseBusiness size={19} /> Candidates</button></nav><div className="admin-side-bottom"><span className="avatar">{session.user.username.slice(0, 1).toUpperCase()}</span><div><strong>{session.user.username}</strong><small>{label(session.user.role)}</small></div></div></aside><div className="admin-main"><header className="admin-header"><span>PRIVATE ADMINISTRATION PORTAL</span><button className="secondary" disabled={loggingOut} onClick={() => void logout()}><LogOut size={15} /> {loggingOut ? "Signing out…" : "Sign out"}</button></header>{logoutError && <div className="admin-error" role="alert">{logoutError}</div>}<main className="page-content"><Records key={tab} kind={tab} session={session} onExpired={() => clearSession("Your session has expired or was revoked. Please sign in again.")} /></main><footer className="app-footer"><span>© {new Date().getFullYear()} Om Raje · Management Portal</span><span>Private workspace</span></footer></div></div>;
}
