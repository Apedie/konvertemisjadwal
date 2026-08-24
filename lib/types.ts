export type CellValue = string | number | boolean | Date | null | undefined;

export type ScheduleSlot = {
  day: string;
  period: number;
  classCode: string;
  value: string;
};

export type TeacherCodeRow = {
  code: string;
  name: string;
  subject: string;
};

export type ScheduleTeacher = {
  key: string;
  name: string;
  codes: string[];
  subjects: string[];
};

export type ScheduleData = {
  fileName: string;
  classes: string[];
  slots: ScheduleSlot[];
  codeRows: TeacherCodeRow[];
  teachers: ScheduleTeacher[];
  subjects: string[];
  usedCodes: string[];
  warnings: string[];
};

export type PtkRow = {
  id: string;
  name: string;
};

export type RombelRow = {
  name: string;
  level: string;
  shortName: string;
  curriculum: string;
  competenceCode: string;
  competence: string;
  scheduleModel: string;
  holiday: string;
};

export type SubjectRow = {
  id: string;
  name: string;
  abbreviation: string;
  level: string;
  maxHours: string;
  curriculum: string;
  competenceCode: string;
  competence: string;
};

export type ReferenceData = {
  fileName: string;
  ptk: PtkRow[];
  rombels: RombelRow[];
  subjects: SubjectRow[];
  warnings: string[];
};

export type TemplateDayRow = {
  excelRow: number;
  level: string;
  classCode: string;
  period: number;
  ptkId: string;
  subjectId: string;
};

export type TemplateData = {
  file: File;
  fileName: string;
  days: Record<string, TemplateDayRow[]>;
  rombels: string[];
  warnings: string[];
};

export type TeacherMapping = Record<string, string>;
export type SubjectMapping = Record<string, string>;

export type SubjectRequirement = {
  key: string;
  subject: string;
  level: string;
};

export type GenerateResult = {
  blob: Blob;
  fileName: string;
  filled: number;
  skippedTemplate: number;
  skippedSpecial: number;
  emptySchedule: number;
};
