import * as XLSX from 'xlsx';
import {
  ReferenceData,
  ScheduleData,
  ScheduleTeacher,
  SubjectRequirement,
  TemplateData,
  TemplateDayRow,
  TeacherMapping,
  SubjectMapping,
} from './types';
import {
  asText,
  canonicalSubjectQuery,
  normalizeName,
  normalizeText,
  similarity,
  subjectKey,
  unique,
} from './normalize';

const DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
export const DEFAULT_SPECIAL_TOKENS = ['Upacara', 'Istirahat', 'Religi', 'Pembiasaan', 'Pembiasaan Diri'];

type Rows = unknown[][];

async function readWorkbook(file: File): Promise<XLSX.WorkBook> {
  const bytes = await file.arrayBuffer();
  return XLSX.read(bytes, { type: 'array', raw: true, cellDates: false });
}

function rowsFromSheet(workbook: XLSX.WorkBook, sheetName: string): Rows {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) throw new Error(`Sheet “${sheetName}” tidak ditemukan.`);
  return XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: null }) as Rows;
}

function findSheet(workbook: XLSX.WorkBook, aliases: string[]): string {
  const normalizedAliases = aliases.map(normalizeText);
  const name = workbook.SheetNames.find((sheetName) => normalizedAliases.includes(normalizeText(sheetName)));
  if (!name) throw new Error(`Sheet ${aliases.join(' / ')} tidak ditemukan.`);
  return name;
}

function findHeader(rows: Rows, required: string[]): number {
  const targets = required.map(normalizeText);
  const rowIndex = rows.findIndex((row) => {
    const cells = row.map(normalizeText);
    return targets.every((target) => cells.some((cell) => cell.includes(target)));
  });
  if (rowIndex < 0) throw new Error(`Header ${required.join(', ')} tidak ditemukan.`);
  return rowIndex;
}

function columnIndex(header: unknown[], aliases: string[]): number {
  const cells = header.map(normalizeText);
  for (const alias of aliases.map(normalizeText)) {
    const exact = cells.indexOf(alias);
    if (exact >= 0) return exact;
  }
  for (const alias of aliases.map(normalizeText)) {
    const partial = cells.findIndex((cell) => cell.includes(alias));
    if (partial >= 0) return partial;
  }
  return -1;
}

export async function parseSchedule(file: File): Promise<ScheduleData> {
  const workbook = await readWorkbook(file);
  const scheduleSheet = findSheet(workbook, ['jadwal']);
  const codeSheet = findSheet(workbook, ['kodeguru', 'kode guru']);
  const scheduleRows = rowsFromSheet(workbook, scheduleSheet);
  const codeRowsRaw = rowsFromSheet(workbook, codeSheet);
  if (scheduleRows.length < 2) throw new Error('Sheet jadwal tidak berisi data.');

  const scheduleHeader = scheduleRows[0].map(asText);
  if (normalizeText(scheduleHeader[0]) !== 'hari' || !normalizeText(scheduleHeader[1]).includes('jam')) {
    throw new Error('Kolom awal sheet jadwal harus berisi Hari dan Jam ke.');
  }
  const classes = scheduleHeader.slice(2).filter(Boolean);
  const slots = scheduleRows.slice(1).flatMap((row) => classes.map((classCode, classIndex) => ({
    day: asText(row[0]),
    period: Number(row[1]),
    classCode,
    value: asText(row[classIndex + 2]),
  }))).filter((slot) => slot.day && Number.isFinite(slot.period));

  const codeHeaderRow = findHeader(codeRowsRaw, ['kode', 'nama', 'mapel']);
  const codeHeader = codeRowsRaw[codeHeaderRow];
  const codeColumn = columnIndex(codeHeader, ['kode + mapel', 'kode guru', 'kode']);
  const nameColumn = columnIndex(codeHeader, ['nama guru', 'nama']);
  const subjectColumn = columnIndex(codeHeader, ['mata pelajaran', 'mapel']);
  const codeRows = codeRowsRaw.slice(codeHeaderRow + 1)
    .filter((row) => asText(row[codeColumn]))
    .map((row) => ({ code: asText(row[codeColumn]), name: asText(row[nameColumn]), subject: asText(row[subjectColumn]) }));

  const normalSpecial = new Set(DEFAULT_SPECIAL_TOKENS.map(normalizeText));
  const usedCodes = unique(slots.map((slot) => slot.value).filter((value) => value && !normalSpecial.has(normalizeText(value))));
  const unknownCodes = usedCodes.filter((code) => !codeRows.some((row) => normalizeText(row.code) === normalizeText(code)));

  const teacherMap = new Map<string, ScheduleTeacher>();
  codeRows.forEach((row) => {
    const key = normalizeName(row.name);
    if (!teacherMap.has(key)) teacherMap.set(key, { key, name: row.name, codes: [], subjects: [] });
    const teacher = teacherMap.get(key)!;
    teacher.codes = unique([...teacher.codes, row.code]);
    teacher.subjects = unique([...teacher.subjects, row.subject]);
  });

  return {
    fileName: file.name,
    classes,
    slots,
    codeRows,
    teachers: [...teacherMap.values()].sort((a, b) => a.name.localeCompare(b.name, 'id')),
    subjects: unique(codeRows.map((row) => row.subject).filter(Boolean)).sort((a, b) => a.localeCompare(b, 'id')),
    usedCodes,
    warnings: unknownCodes.length ? [`${unknownCodes.length} kode jadwal tidak ditemukan di sheet kodeguru: ${unknownCodes.join(', ')}`] : [],
  };
}

export async function parseReference(file: File): Promise<ReferenceData> {
  const workbook = await readWorkbook(file);
  const ptkRows = rowsFromSheet(workbook, findSheet(workbook, ['Daftar PTK']));
  const rombelRows = rowsFromSheet(workbook, findSheet(workbook, ['Daftar Rombel']));
  const subjectRows = rowsFromSheet(workbook, findSheet(workbook, ['Daftar Mata Pelajaran']));

  const ptkHeaderRow = findHeader(ptkRows, ['id', 'nama']);
  const ptkHeader = ptkRows[ptkHeaderRow];
  const ptkId = columnIndex(ptkHeader, ['id ptk', 'id']);
  const ptkName = columnIndex(ptkHeader, ['nama ptk', 'nama']);
  const ptk = ptkRows.slice(ptkHeaderRow + 1).filter((row) => asText(row[ptkId])).map((row) => ({ id: asText(row[ptkId]), name: asText(row[ptkName]) }));

  const rombelHeaderRow = findHeader(rombelRows, ['nama rombel', 'tingkat', 'singkatan']);
  const rombelHeader = rombelRows[rombelHeaderRow];
  const rombelColumns = {
    name: columnIndex(rombelHeader, ['nama rombel']),
    level: columnIndex(rombelHeader, ['tingkat/kelas', 'tingkat', 'kelas']),
    shortName: columnIndex(rombelHeader, ['singkatan']),
    curriculum: columnIndex(rombelHeader, ['kurikulum']),
    competenceCode: columnIndex(rombelHeader, ['kode kompetensi']),
    competence: columnIndex(rombelHeader, ['kompetensi']),
    scheduleModel: columnIndex(rombelHeader, ['model jadwal']),
    holiday: columnIndex(rombelHeader, ['hari libur']),
  };
  const rombels = rombelRows.slice(rombelHeaderRow + 1).filter((row) => asText(row[rombelColumns.shortName])).map((row) => ({
    name: asText(row[rombelColumns.name]), level: asText(row[rombelColumns.level]), shortName: asText(row[rombelColumns.shortName]),
    curriculum: asText(row[rombelColumns.curriculum]), competenceCode: asText(row[rombelColumns.competenceCode]),
    competence: asText(row[rombelColumns.competence]), scheduleModel: asText(row[rombelColumns.scheduleModel]), holiday: asText(row[rombelColumns.holiday]),
  }));

  const subjectHeaderRow = findHeader(subjectRows, ['id mapel', 'nama mata pelajaran', 'tingkat']);
  const subjectHeader = subjectRows[subjectHeaderRow];
  const subjectColumns = {
    id: columnIndex(subjectHeader, ['id mapel']), name: columnIndex(subjectHeader, ['nama mata pelajaran', 'mapel']),
    abbreviation: columnIndex(subjectHeader, ['singkatan']), level: columnIndex(subjectHeader, ['tingkat']),
    maxHours: columnIndex(subjectHeader, ['maksimal jam']), curriculum: columnIndex(subjectHeader, ['kurikulum']),
    competenceCode: columnIndex(subjectHeader, ['kode kompetensi']), competence: columnIndex(subjectHeader, ['kompetensi']),
  };
  const subjects = subjectRows.slice(subjectHeaderRow + 1).filter((row) => asText(row[subjectColumns.id])).map((row) => ({
    id: asText(row[subjectColumns.id]), name: asText(row[subjectColumns.name]), abbreviation: asText(row[subjectColumns.abbreviation]),
    level: asText(row[subjectColumns.level]), maxHours: asText(row[subjectColumns.maxHours]), curriculum: asText(row[subjectColumns.curriculum]),
    competenceCode: asText(row[subjectColumns.competenceCode]), competence: asText(row[subjectColumns.competence]),
  }));

  const duplicateIds = ptk.filter((row, index) => ptk.findIndex((candidate) => candidate.id === row.id) !== index);
  return { fileName: file.name, ptk, rombels, subjects, warnings: duplicateIds.length ? ['Terdapat ID PTK ganda pada data referensi.'] : [] };
}

export async function parseTemplate(file: File): Promise<TemplateData> {
  const workbook = await readWorkbook(file);
  const missingDays = DAYS.filter((day) => !workbook.SheetNames.includes(day));
  if (missingDays.length) throw new Error(`Sheet hari tidak lengkap: ${missingDays.join(', ')}.`);
  const infoSheet = findSheet(workbook, ['INFO MODEL']);
  findSheet(workbook, ['LEGEND']);
  const infoRows = rowsFromSheet(workbook, infoSheet);
  const infoHeaderRow = findHeader(infoRows, ['rombel', 'kurikulum']);
  const infoRombelColumn = columnIndex(infoRows[infoHeaderRow], ['rombel']);
  const rombels = infoRows.slice(infoHeaderRow + 1).map((row) => asText(row[infoRombelColumn])).filter((value) => /^\d+$/.test(value));

  const days: Record<string, TemplateDayRow[]> = {};
  DAYS.forEach((day) => {
    const rows = rowsFromSheet(workbook, day);
    const headerRow = findHeader(rows, ['kelas', 'rombel', 'jam ke', 'id ptk', 'id mapel']);
    const header = rows[headerRow];
    const columns = {
      level: columnIndex(header, ['kelas']), classCode: columnIndex(header, ['rombel']), period: columnIndex(header, ['jam ke']),
      ptkId: columnIndex(header, ['id ptk']), subjectId: columnIndex(header, ['id mapel']),
    };
    days[day] = rows.slice(headerRow + 1).map((row, index) => ({
      excelRow: headerRow + index + 2,
      level: asText(row[columns.level]), classCode: asText(row[columns.classCode]), period: Number(row[columns.period]),
      ptkId: asText(row[columns.ptkId]), subjectId: asText(row[columns.subjectId]),
    })).filter((row) => row.classCode && Number.isFinite(row.period));
  });
  return { file, fileName: file.name, days, rombels, warnings: [] };
}

export function buildTeacherSuggestions(schedule: ScheduleData, reference: ReferenceData): TeacherMapping {
  const mapping: TeacherMapping = {};
  schedule.teachers.forEach((teacher) => {
    const ranked = reference.ptk.map((ptk) => ({ ptk, score: similarity(teacher.name, ptk.name, 'name') })).sort((a, b) => b.score - a.score);
    const best = ranked[0];
    const second = ranked[1];
    const duplicateBest = reference.ptk.filter((ptk) => normalizeName(ptk.name) === normalizeName(best?.ptk.name)).length > 1;
    if (best && !duplicateBest && (best.score === 1 || (best.score >= 0.86 && best.score - (second?.score ?? 0) >= 0.08))) mapping[teacher.key] = best.ptk.id;
  });
  return mapping;
}

export function buildSubjectRequirements(schedule: ScheduleData): SubjectRequirement[] {
  const codeMap = new Map(schedule.codeRows.map((row) => [normalizeText(row.code), row]));
  const requirements = new Map<string, SubjectRequirement>();
  schedule.slots.forEach((slot) => {
    const code = codeMap.get(normalizeText(slot.value));
    if (!code) return;
    const level = slot.classCode.charAt(0);
    const key = subjectKey(code.subject, level);
    if (!requirements.has(key)) requirements.set(key, { key, subject: code.subject, level });
  });
  return [...requirements.values()].sort((a, b) => Number(a.level) - Number(b.level) || a.subject.localeCompare(b.subject, 'id'));
}

export function buildSubjectSuggestions(requirements: SubjectRequirement[], reference: ReferenceData): SubjectMapping {
  const mapping: SubjectMapping = {};
  requirements.forEach((requirement) => {
    const query = canonicalSubjectQuery(requirement.subject);
    const exact = reference.subjects.filter((row) => row.level === requirement.level && normalizeText(row.name) === normalizeText(query));
    if (exact.length === 1) mapping[requirement.key] = exact[0].id;
  });
  return mapping;
}

export function compareRombels(schedule: ScheduleData, reference?: ReferenceData | null, template?: TemplateData | null): string[] {
  const base = new Set(schedule.classes);
  const messages: string[] = [];
  if (reference) {
    const ref = new Set(reference.rombels.map((row) => row.shortName));
    const missing = [...base].filter((code) => !ref.has(code));
    const extra = [...ref].filter((code) => !base.has(code));
    if (missing.length) messages.push(`Rombel jadwal tidak ada di referensi: ${missing.join(', ')}.`);
    if (extra.length) messages.push(`Rombel referensi tidak ada di jadwal: ${extra.join(', ')}.`);
  }
  if (template) {
    const tpl = new Set(template.rombels);
    const missing = [...base].filter((code) => !tpl.has(code));
    const extra = [...tpl].filter((code) => !base.has(code));
    if (missing.length) messages.push(`Rombel jadwal tidak ada di INFO MODEL: ${missing.join(', ')}.`);
    if (extra.length) messages.push(`Rombel INFO MODEL tidak ada di jadwal: ${extra.join(', ')}.`);
  }
  return messages;
}

export function subjectCandidates(reference: ReferenceData, requirement: SubjectRequirement) {
  const query = canonicalSubjectQuery(requirement.subject);
  return reference.subjects.filter((row) => row.level === requirement.level).map((row) => ({ row, score: similarity(query, row.name) }))
    .sort((a, b) => b.score - a.score || a.row.name.localeCompare(b.row.name, 'id'));
}

export { DAYS };
