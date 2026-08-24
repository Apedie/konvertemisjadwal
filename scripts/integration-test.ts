import assert from 'node:assert/strict';
import { File } from 'node:buffer';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { generateWorkbook } from '../lib/template';
import { normalizeName, normalizeText, similarity } from '../lib/normalize';
import {
  buildSubjectRequirements,
  buildSubjectSuggestions,
  buildTeacherSuggestions,
  compareRombels,
  DEFAULT_SPECIAL_TOKENS,
  parseReference,
  parseSchedule,
  parseTemplate,
  subjectCandidates,
} from '../lib/workbook';

(globalThis as unknown as { DOMParser: typeof DOMParser }).DOMParser = DOMParser;
(globalThis as unknown as { XMLSerializer: typeof XMLSerializer }).XMLSerializer = XMLSerializer;

const sourceDir = path.resolve(process.cwd(), '..');
const outputDir = path.join(process.cwd(), 'outputs', '01a03289-7653-79c0-a340-74ab803dd884');

async function localFile(name: string) {
  const bytes = await fs.readFile(path.join(sourceDir, name));
  return new File([bytes], name, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) as unknown as globalThis.File;
}

async function main() {
const schedule = await parseSchedule(await localFile('Jadwal KBM Ganjil v.EMISGTK.xlsx'));
const reference = await parseReference(await localFile('referensi_data_jadwal.xlsx'));
const templateFile = await localFile('template_jadwal Update Terbaru.xlsx');
const template = await parseTemplate(templateFile);

assert.equal(schedule.classes.length, 34);
assert.equal(schedule.teachers.length, 74);
assert.equal(schedule.subjects.length, 18);
assert.equal(reference.ptk.length, 78);
assert.equal(reference.rombels.length, 34);
assert.equal(reference.subjects.length, 309);
assert.equal(template.rombels.length, 34);
assert.deepEqual(compareRombels(schedule, reference, template), []);

const usedCodes = new Set(schedule.usedCodes.map(normalizeText));
const usedTeachers = schedule.teachers.filter((teacher) => teacher.codes.some((code) => usedCodes.has(normalizeText(code))));
const teacherMapping = buildTeacherSuggestions(schedule, reference);
for (const teacher of usedTeachers) {
  if (teacherMapping[teacher.key]) continue;
  const best = reference.ptk.map((ptk) => ({ ptk, score: similarity(teacher.name, ptk.name, 'name') })).sort((a, b) => b.score - a.score)[0];
  assert.ok(best, `Tidak ada kandidat PTK untuk ${teacher.name}`);
  teacherMapping[normalizeName(teacher.name)] = best.ptk.id;
}

const requirements = buildSubjectRequirements(schedule);
const subjectMapping = buildSubjectSuggestions(requirements, reference);
for (const requirement of requirements) {
  if (subjectMapping[requirement.key]) continue;
  if (normalizeText(requirement.subject) === 'bahasa inggris' && requirement.level === '8') {
    subjectMapping[requirement.key] = '3d0ed730647c4a1b8d1c07';
    continue;
  }
  const candidates = subjectCandidates(reference, requirement);
  const preferred = candidates.find(({ row, score }) => score === candidates[0]?.score && row.curriculum === 'MERDEKA' && row.competenceCode === '1011') ?? candidates[0];
  assert.ok(preferred, `Tidak ada kandidat mapel ${requirement.subject} tingkat ${requirement.level}`);
  subjectMapping[requirement.key] = preferred.row.id;
}

const english8 = requirements.find((item) => normalizeText(item.subject) === 'bahasa inggris' && item.level === '8');
assert.ok(english8);
assert.equal(subjectMapping[english8.key], '3d0ed730647c4a1b8d1c07');

const result = await generateWorkbook(schedule, reference, template, teacherMapping, subjectMapping, DEFAULT_SPECIAL_TOKENS);
assert.ok(result.filled > 1000, `Slot terisi terlalu sedikit: ${result.filled}`);
assert.ok(result.skippedTemplate > 500, `Slot template yang dilewati terlalu sedikit: ${result.skippedTemplate}`);

await fs.mkdir(outputDir, { recursive: true });
const outputPath = path.join(outputDir, 'hasil-uji-integrasi.xlsx');
const outputBytes = Buffer.from(await result.blob.arrayBuffer());
await fs.writeFile(outputPath, outputBytes);

const outputWorkbook = XLSX.read(outputBytes, { type: 'buffer' });
assert.deepEqual(outputWorkbook.SheetNames, ['INFO MODEL', 'LEGEND', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat']);
const monday = XLSX.utils.sheet_to_json(outputWorkbook.Sheets.Senin, { header: 1, raw: true, defval: null }) as unknown[][];
const filledRows = monday.slice(1).filter((row) => String(row[3] ?? '') && String(row[4] ?? '') && !String(row[4]).startsWith('[TEMPLATE:'));
assert.ok(filledRows.length > 250);

const sourceZip = await JSZip.loadAsync(await templateFile.arrayBuffer());
const outputZip = await JSZip.loadAsync(outputBytes);
for (const unchangedPath of ['xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']) {
  assert.equal(await outputZip.file(unchangedPath)?.async('string'), await sourceZip.file(unchangedPath)?.async('string'), `${unchangedPath} berubah`);
}

console.log(JSON.stringify({ outputPath, filled: result.filled, skippedTemplate: result.skippedTemplate, skippedSpecial: result.skippedSpecial, emptySchedule: result.emptySchedule, requirements: requirements.length, autoTeacherMappings: Object.keys(buildTeacherSuggestions(schedule, reference)).length }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
