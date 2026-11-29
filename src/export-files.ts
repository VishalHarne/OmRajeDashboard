import type { Application, Grievance } from "./admin-api";
import { applicationRows, exportFilename, grievanceRows } from "./export-data";

function download(blob: Blob, filename: string, signal: AbortSignal) {
  if (signal.aborted) return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function spreadsheet(rows: string[][], name: "grievances" | "candidates", signal: AbortSignal): Promise<void> {
  if (rows.some(row => row.some(cell => cell.length > 32767))) throw new Error("A record exceeds Excel's cell length limit. The export was not created.");
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  const sheet = rows.map((row, index) => row.map(value => index === 0 ? { value, fontWeight: "bold" as const } : { value, type: String }));
  const blob = await writeExcelFile(sheet, { sheet: name === "grievances" ? "Grievances" : "Candidates", stickyRowsCount: 1 }).toBlob();
  download(blob, exportFilename(name, "xlsx"), signal);
}

export async function exportGrievances(items: Grievance[], signal: AbortSignal): Promise<void> {
  await spreadsheet(grievanceRows(items), "grievances", signal);
}

export async function exportApplications(items: Application[], signal: AbortSignal): Promise<void> {
  await spreadsheet(applicationRows(items), "candidates", signal);
}

export async function exportReport(items: Grievance[], from: string, to: string, signal: AbortSignal): Promise<void> {
  const { makeGrievancePdf } = await import("./report");
  const blob = await makeGrievancePdf(items, from, to, signal);
  download(blob, exportFilename("grievances_report", "pdf"), signal);
}
