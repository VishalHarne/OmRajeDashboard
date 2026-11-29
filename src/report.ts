import pdfMake from "pdfmake/build/pdfmake";
import pdfFonts from "pdfmake/build/vfs_fonts";
import type { Content, ContentText, TDocumentDefinitions } from "pdfmake/interfaces";
import fontUrl from "@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff?url";
import type { Grievance } from "./admin-api";
import { displayDateIST } from "./export-data";

const label = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, c => c.toUpperCase());
const text = (value: string): ContentText => ({
  text: value.split(/([\u0900-\u097f\u1cd0-\u1cff\u200c\u200d]+)/u).filter(Boolean).map(part =>
    /[\u0900-\u097f\u1cd0-\u1cff]/u.test(part) ? { text: part, font: "Devanagari" } : { text: part }),
});

export function grievanceReport(items: Grievance[], from: string, to: string): TDocumentDefinitions {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  const topics = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const received = items.filter(item => item.status.toLowerCase() === "received").length;
  const topicRows: Content[][] = [
    [{ text: "Topic", bold: true, color: "#ffffff" }, { text: "Submissions", bold: true, color: "#ffffff" }, { text: "Share", bold: true, color: "#ffffff" }],
    ...topics.map(([category, count]) => [text(label(category)), String(count), `${(count * 100 / items.length).toFixed(1)}%`]),
  ];
  const records: Content[] = items.map((item, index) => ({
    stack: [
      {
        unbreakable: true,
        stack: [
          { columns: [{ text: `GRIEVANCE ${String(index + 1).padStart(2, "0")}`, width: 110, fontSize: 9, color: "#516575" }, { ...text(item.citizenName), bold: true, fontSize: 12 }], fillColor: "#eaf1f5", margin: [8, 8, 8, 8] },
          {
            table: {
              widths: [55, "*", 55, "*"],
              body: [
                ["Topic", text(label(item.category)), "Status", text(label(item.status))],
                ["Contact", text(item.mobileNumber || "Not available"), "Submitted", `${displayDateIST(item.submittedAt)} IST`],
                ["Email", text(item.email || "Not available"), "Grievance ID", text(item.grievanceId)],
              ],
            },
            layout: { fillColor: () => "#f6f8fa", hLineColor: () => "#d8e1e8", vLineColor: () => "#d8e1e8", paddingLeft: () => 6, paddingRight: () => 6, paddingTop: () => 5, paddingBottom: () => 5 },
            fontSize: 9,
            margin: [0, 5, 0, 8],
          },
        ],
      },
      { text: "Citizen message", bold: true, fontSize: 11, margin: [0, 0, 0, 3] },
      { ...text(item.description), lineHeight: 1.25, margin: [0, 0, 0, 15] },
    ],
  }));
  return {
    pageSize: "A4",
    pageMargins: [52, 50, 52, 44],
    defaultStyle: { font: "Roboto", fontSize: 10, color: "#173b57" },
    footer: (currentPage: number) => ({
      columns: [{ text: `OM RAJE • GRIEVANCE REGISTER • ${from} TO ${to}`, fontSize: 8, color: "#526979" }, { text: `Page ${currentPage}`, alignment: "right", fontSize: 8, color: "#526979" }],
      margin: [52, 12, 52, 0],
    }),
    content: [
      { text: "OM RAJE / CITIZEN SUPPORT", fontSize: 9, color: "#526979", margin: [0, 8, 0, 14] },
      { text: "Grievance Report", fontSize: 28, bold: true, margin: [0, 0, 0, 4] },
      { text: `Citizen submissions received from ${from} to ${to} (IST)`, color: "#526979", margin: [0, 0, 0, 24] },
      {
        columns: [
          { stack: [{ text: String(items.length), bold: true, fontSize: 22 }, { text: "TOTAL GRIEVANCES", fontSize: 8, margin: [0, 8, 0, 0] }], fillColor: "#f2f6f9", margin: [10, 10, 10, 10] },
          { stack: [{ text: String(received), bold: true, fontSize: 22 }, { text: "RECEIVED", fontSize: 8, margin: [0, 8, 0, 0] }], fillColor: "#f2f6f9", margin: [10, 10, 10, 10] },
          { stack: [{ text: String(topics.length), bold: true, fontSize: 22 }, { text: "TOPIC CATEGORIES", fontSize: 8, margin: [0, 8, 0, 0] }], fillColor: "#f2f6f9", margin: [10, 10, 10, 10] },
        ],
        columnGap: 12,
        margin: [0, 0, 0, 24],
      },
      { text: "Grievances by topic", bold: true, fontSize: 17, margin: [0, 0, 0, 10] },
      ...(topics.length ? [{
        table: { headerRows: 1, widths: ["*", 90, 70], body: topicRows },
        layout: { fillColor: (row: number) => row === 0 ? "#173b57" : row % 2 === 0 ? "#f5f8fa" : "#ffffff", hLineColor: () => "#d8e1e8", vLineColor: () => "#d8e1e8", paddingLeft: () => 7, paddingRight: () => 7, paddingTop: () => 6, paddingBottom: () => 6 },
      } satisfies Content] : [{ text: "No grievances were found for this date range." } satisfies Content]),
      { text: "Record note: Original citizen messages are reproduced without interpretation. Only database-backed submissions are included.", margin: [0, 16, 0, 0], lineHeight: 1.3 },
      ...(items.length ? [
        { text: "Individual grievance submissions", pageBreak: "before", bold: true, fontSize: 17, margin: [0, 0, 0, 8] } satisfies Content,
        { text: "Each entry includes contact information, submission time, recorded status and the full original message.", color: "#526979", margin: [0, 0, 0, 15] } satisfies Content,
        ...records,
      ] : []),
    ],
  };
}

export async function makeGrievancePdf(items: Grievance[], from: string, to: string, signal: AbortSignal): Promise<Blob> {
  const response = await fetch(fontUrl, { signal });
  if (!response.ok) throw new Error("Unable to load the report font.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const vfs = { ...pdfFonts, "NotoDevanagari.woff": btoa(binary) };
  const fonts = {
    Roboto: { normal: "Roboto-Regular.ttf", bold: "Roboto-Medium.ttf", italics: "Roboto-Italic.ttf", bolditalics: "Roboto-MediumItalic.ttf" },
    Devanagari: { normal: "NotoDevanagari.woff", bold: "NotoDevanagari.woff", italics: "NotoDevanagari.woff", bolditalics: "NotoDevanagari.woff" },
  };
  return new Promise(resolve => pdfMake.createPdf(grievanceReport(items, from, to), undefined, fonts, vfs).getBlob(resolve));
}
