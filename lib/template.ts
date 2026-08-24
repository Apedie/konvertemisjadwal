import JSZip from 'jszip';
import { normalizeName, normalizeText, subjectKey } from './normalize';
import { DAYS } from './workbook';
import type { GenerateResult, ReferenceData, ScheduleData, SubjectMapping, TeacherMapping, TemplateData } from './types';

const MAIN_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE_REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';

function parseXml(xml: string): XMLDocument {
  const document = new DOMParser().parseFromString(xml, 'application/xml');
  if (document.getElementsByTagName('parsererror').length) throw new Error('Struktur XML workbook tidak dapat dibaca.');
  return document;
}

function serializeXml(document: XMLDocument): string {
  return new XMLSerializer().serializeToString(document);
}

function columnNumber(reference: string): number {
  const letters = reference.replace(/\d+/g, '').toUpperCase();
  return [...letters].reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0);
}

function setInlineString(document: XMLDocument, rowNumber: number, column: string, value: string) {
  const sheetData = document.getElementsByTagNameNS(MAIN_NS, 'sheetData')[0];
  if (!sheetData) throw new Error('sheetData tidak ditemukan di template.');
  let row = Array.from(document.getElementsByTagNameNS(MAIN_NS, 'row')).find((element) => element.getAttribute('r') === String(rowNumber));
  if (!row) {
    row = document.createElementNS(MAIN_NS, 'row');
    row.setAttribute('r', String(rowNumber));
    sheetData.appendChild(row);
  }
  const reference = `${column}${rowNumber}`;
  let cell = Array.from(row.getElementsByTagNameNS(MAIN_NS, 'c')).find((element) => element.getAttribute('r') === reference);
  if (!cell) {
    cell = document.createElementNS(MAIN_NS, 'c');
    cell.setAttribute('r', reference);
    const targetColumn = columnNumber(reference);
    const nextCell = Array.from(row.getElementsByTagNameNS(MAIN_NS, 'c')).find((element) => columnNumber(element.getAttribute('r') ?? '') > targetColumn);
    row.insertBefore(cell, nextCell ?? null);
  }
  while (cell.firstChild) cell.removeChild(cell.firstChild);
  cell.setAttribute('t', 'inlineStr');
  const inline = document.createElementNS(MAIN_NS, 'is');
  const text = document.createElementNS(MAIN_NS, 't');
  text.textContent = value;
  inline.appendChild(text);
  cell.appendChild(inline);
}

async function resolveSheetPaths(zip: JSZip): Promise<Record<string, string>> {
  const workbookXml = await zip.file('xl/workbook.xml')?.async('string');
  const relsXml = await zip.file('xl/_rels/workbook.xml.rels')?.async('string');
  if (!workbookXml || !relsXml) throw new Error('Relasi sheet pada template tidak lengkap.');
  const workbook = parseXml(workbookXml);
  const rels = parseXml(relsXml);
  const relationships = new Map(Array.from(rels.getElementsByTagNameNS(PACKAGE_REL_NS, 'Relationship')).map((rel) => [rel.getAttribute('Id') ?? '', rel.getAttribute('Target') ?? '']));
  const result: Record<string, string> = {};
  Array.from(workbook.getElementsByTagNameNS(MAIN_NS, 'sheet')).forEach((sheet) => {
    const name = sheet.getAttribute('name') ?? '';
    const relId = sheet.getAttributeNS(REL_NS, 'id') ?? sheet.getAttribute('r:id') ?? '';
    const target = relationships.get(relId);
    if (!target) return;
    const clean = target.replace(/^\//, '').replace(/^xl\//, '');
    result[name] = `xl/${clean}`;
  });
  return result;
}

export async function generateWorkbook(
  schedule: ScheduleData,
  reference: ReferenceData,
  template: TemplateData,
  teacherMapping: TeacherMapping,
  subjectMapping: SubjectMapping,
  specialTokens: string[],
): Promise<GenerateResult> {
  const zip = await JSZip.loadAsync(await template.file.arrayBuffer());
  const paths = await resolveSheetPaths(zip);
  const codeMap = new Map(schedule.codeRows.map((row) => [normalizeText(row.code), row]));
  const ptkMap = new Map(reference.ptk.map((row) => [row.id, row]));
  const subjectMap = new Map(reference.subjects.map((row) => [row.id, row]));
  const scheduleSlotMap = new Map(schedule.slots.map((slot) => [`${normalizeText(slot.day)}|${slot.classCode}|${slot.period}`, slot]));
  const normalizedSpecial = new Set(specialTokens.map(normalizeText));
  let filled = 0;
  let skippedTemplate = 0;
  let skippedSpecial = 0;
  let emptySchedule = 0;

  for (const day of DAYS) {
    const path = paths[day];
    if (!path) throw new Error(`Lokasi XML sheet ${day} tidak ditemukan.`);
    const xml = await zip.file(path)?.async('string');
    if (!xml) throw new Error(`Isi sheet ${day} tidak dapat dibaca.`);
    const document = parseXml(xml);
    for (const templateRow of template.days[day]) {
      if (templateRow.subjectId || templateRow.ptkId) {
        skippedTemplate += 1;
        continue;
      }
      const slot = scheduleSlotMap.get(`${normalizeText(day)}|${templateRow.classCode}|${templateRow.period}`);
      if (!slot?.value) {
        emptySchedule += 1;
        continue;
      }
      if (normalizedSpecial.has(normalizeText(slot.value))) {
        skippedSpecial += 1;
        continue;
      }
      const code = codeMap.get(normalizeText(slot.value));
      if (!code) throw new Error(`Kode ${slot.value} tidak ditemukan di kodeguru.`);
      const ptkId = teacherMapping[normalizeName(code.name)];
      const mapelId = subjectMapping[subjectKey(code.subject, templateRow.level)];
      if (!ptkId || !ptkMap.has(ptkId)) throw new Error(`Guru ${code.name} belum terhubung ke ID PTK.`);
      if (!mapelId || !subjectMap.has(mapelId)) throw new Error(`Mapel ${code.subject} tingkat ${templateRow.level} belum dipilih.`);
      setInlineString(document, templateRow.excelRow, 'D', ptkId);
      setInlineString(document, templateRow.excelRow, 'E', mapelId);
      filled += 1;
    }
    zip.file(path, serializeXml(document));
  }

  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  const base = template.fileName.replace(/\.xlsx$/i, '');
  return { blob, fileName: `${base} - Terisi.xlsx`, filled, skippedTemplate, skippedSpecial, emptySchedule };
}
