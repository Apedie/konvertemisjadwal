const academicPatterns = [
  /\bprof\.?/gi,
  /\bdrs?\.?/gi,
  /\bdra\.?/gi,
  /\bir\.?/gi,
  /\bhj?\.?\s+/gi,
  /\bm\.?\s*pd\.?\s*i?\.?/gi,
  /\bm\.?\s*ag\.?/gi,
  /\bm\.?\s*si\.?/gi,
  /\bm\.?\s*hum\.?/gi,
  /\bm\.?\s*kom\.?/gi,
  /\bs\.?\s*pd\.?\s*i?\.?/gi,
  /\bs\.?\s*ag\.?/gi,
  /\bs\.?\s*i\.?\s*p\.?/gi,
  /\bs\.?\s*h\.?/gi,
  /\bs\.?\s*si\.?/gi,
  /\bs\.?\s*kom\.?/gi,
  /\bs\.?\s*sos\.?\s*i?\.?/gi,
  /\bs\.?\s*psi\.?/gi,
];

export function asText(value: unknown): string {
  return value === null || value === undefined ? '' : String(value).trim();
}

export function normalizeText(value: unknown): string {
  return asText(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function normalizeName(value: unknown): string {
  let result = asText(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  academicPatterns.forEach((pattern) => { result = result.replace(pattern, ' '); });
  return normalizeText(result);
}

export function levenshtein(left: string, right: string): number {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    let diagonal = previous[0];
    previous[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const old = previous[j];
      previous[j] = Math.min(
        previous[j] + 1,
        previous[j - 1] + 1,
        diagonal + (left[i - 1] === right[j - 1] ? 0 : 1),
      );
      diagonal = old;
    }
  }
  return previous[right.length];
}

export function similarity(left: string, right: string, mode: 'name' | 'text' = 'text'): number {
  const a = mode === 'name' ? normalizeName(left) : normalizeText(left);
  const b = mode === 'name' ? normalizeName(right) : normalizeText(right);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const edit = 1 - levenshtein(a, b) / Math.max(a.length, b.length);
  const aTokens = new Set(a.split(' '));
  const bTokens = new Set(b.split(' '));
  const overlap = [...aTokens].filter((token) => bTokens.has(token)).length;
  const dice = (2 * overlap) / (aTokens.size + bTokens.size);
  const prefix = a.startsWith(b) || b.startsWith(a)
    ? Math.min(a.length, b.length) / Math.max(a.length, b.length)
    : 0;
  return Math.max(edit, dice, prefix);
}

export function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}

export function subjectKey(subject: string, level: string): string {
  return `${normalizeText(subject)}|${level}`;
}

export function canonicalSubjectQuery(subject: string): string {
  const key = normalizeText(subject);
  const aliases: Record<string, string> = {
    'akidah akhlak': 'Akidah Akhlaq',
    'al qur an hadits': "Alqur'an Hadis",
    fikih: 'Fiqih',
    ipa: 'Ilmu Pengetahuan Alam',
    ips: 'Ilmu Pengetahuan Sosial',
    'mulok hiwar': 'Hiwar',
    'mulok kerajinan': 'Prakarya Kerajinan',
    'mulok tahfidz': "Tahfidz Alqur'an",
    ski: 'Sejarah Kebudayaan Islam',
    'seni dan prakarya': 'Seni, Budaya, dan Prakarya',
  };
  return aliases[key] ?? subject;
}
