import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";
import writeExcelFile from "write-excel-file/universal";
import { unzipSync, strFromU8 } from "fflate";

const source = await readFile(new URL("../src/export-data.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
const { collectPages, grievanceRows, applicationRows, exportFilename } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

test("collects every page and rejects changing or duplicate results", async () => {
  const pages = [
    { items: [{ id: "1" }, { id: "2" }], page: 0, size: 2, totalElements: 3, totalPages: 2 },
    { items: [{ id: "3" }], page: 1, size: 2, totalElements: 3, totalPages: 2 },
  ];
  assert.deepEqual((await collectPages(page => Promise.resolve(pages[page]), item => item.id)).map(item => item.id), ["1", "2", "3"]);
  const changed = [pages[0], { ...pages[1], totalElements: 4 }];
  await assert.rejects(() => collectPages(page => Promise.resolve(changed[page]), item => item.id), /changed/);
  const duplicate = [pages[0], { ...pages[1], items: [{ id: "1" }] }];
  await assert.rejects(() => collectPages(page => Promise.resolve(duplicate[page]), item => item.id), /changed/);
  assert.deepEqual(await collectPages(() => Promise.resolve({ items: [], page: 0, size: 100, totalElements: 0, totalPages: 0 }), item => item.id), []);
});

test("exports full record fields, IST timestamps and formula-like text as text", async () => {
  const grievance = { grievanceId: "g1", citizenName: "नाव", mobileNumber: "+910000000000", email: null, category: "other", description: "=1+1", status: "received", submittedAt: "2026-11-29T04:30:00Z", updatedAt: "2026-11-29T04:30:00Z" };
  const rows = grievanceRows([grievance]);
  assert.equal(rows[1][5], "=1+1");
  assert.match(rows[1][7], /10:00/);
  assert.equal(applicationRows([{ applicationId: "a1", candidateName: "Test", mobileNumber: "123", email: null, role: "job_seeker", preferredLocation: "Pune", resumeFilename: null, submittedAt: grievance.submittedAt, status: "submitted" }])[1][6], "");
  const blob = await writeExcelFile(rows).toBlob();
  const entries = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const xml = Object.entries(entries).filter(([name]) => name.endsWith(".xml")).map(([, data]) => strFromU8(data)).join("\n");
  assert.match(xml, /=1\+1/);
  assert.doesNotMatch(xml, /<f[ >]/);
  assert.equal(exportFilename("grievances", "xlsx", new Date("2026-11-29T18:45:00Z")), "grievances_2026-11-30_00-15-00_IST.xlsx");
});
