import type { Application, Grievance, Page } from "./admin-api";

export async function collectPages<T>(
  fetchPage: (page: number) => Promise<Page<T>>,
  getId: (item: T) => string,
): Promise<T[]> {
  const first = await fetchPage(0);
  const results: T[] = [];
  const ids = new Set<string>();
  const totalPages = Math.ceil(first.totalElements / first.size);
  if (first.page !== 0 || first.totalPages !== totalPages) throw new Error("The server returned inconsistent pagination. Please try again.");
  for (let page = 0; page < Math.max(1, totalPages); page++) {
    const result = page === 0 ? first : await fetchPage(page);
    const expectedCount = Math.min(first.size, first.totalElements - page * first.size);
    if (result.page !== page || result.size !== first.size || result.totalElements !== first.totalElements ||
        result.totalPages !== totalPages || result.items.length !== expectedCount) {
      throw new Error("Records changed while the export was being prepared. Please try again.");
    }
    for (const item of result.items) {
      const id = getId(item);
      if (ids.has(id)) throw new Error("Records changed while the export was being prepared. Please try again.");
      ids.add(id);
      results.push(item);
    }
  }
  return results;
}

export function displayDateIST(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error("A record contains an invalid timestamp. The export was not created.");
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(date);
}

export function exportFilename(prefix: string, extension: "xlsx" | "pdf", now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value;
  return `${prefix}_${part("year")}-${part("month")}-${part("day")}_${part("hour")}-${part("minute")}-${part("second")}_IST.${extension}`;
}

export function grievanceRows(items: Grievance[]): string[][] {
  return [
    ["Grievance ID", "Citizen name", "Mobile number", "Email", "Category", "Description", "Status", "Submitted (IST)", "Updated (IST)"],
    ...items.map(item => [item.grievanceId, item.citizenName, item.mobileNumber ?? "", item.email ?? "",
      item.category, item.description, item.status, displayDateIST(item.submittedAt), displayDateIST(item.updatedAt)]),
  ];
}

export function applicationRows(items: Application[]): string[][] {
  return [
    ["Application ID", "Candidate name", "Mobile number", "Email", "Role", "Preferred location", "Resume filename", "Submitted (IST)", "Status"],
    ...items.map(item => [item.applicationId, item.candidateName, item.mobileNumber, item.email ?? "",
      item.role, item.preferredLocation, item.resumeFilename ?? "", displayDateIST(item.submittedAt), item.status]),
  ];
}
