'use client';

import {
  AlertTriangle,
  ArrowDown,
  CheckCircle2,
  Download,
  FileCheck2,
  FileSpreadsheet,
  GraduationCap,
  LoaderCircle,
  Plus,
  RefreshCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { FileDropzone } from '../components/FileDropzone';
import { SearchOption, SearchSelect } from '../components/SearchSelect';
import { StatusBadge, WarningBox } from '../components/StatusBadge';
import { generateWorkbook } from '../lib/template';
import type { GenerateResult, ReferenceData, ScheduleData, SubjectMapping, TemplateData, TeacherMapping } from '../lib/types';
import { normalizeName, normalizeText } from '../lib/normalize';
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

type BusyKey = 'schedule' | 'reference' | 'template' | 'generate' | null;

function StatCard({ label, value, hint, icon: Icon }: { label: string; value: number | string; hint: string; icon: typeof Users }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-[0.1em] text-slate-500">{label}</p><Icon className="text-blue-600" size={18} /></div>
      <p className="mt-3 text-3xl font-bold tracking-tight text-slate-950">{value}</p>
      <p className="mt-1 text-xs leading-5 text-slate-500">{hint}</p>
    </div>
  );
}

function SectionHeading({ step, title, description, done }: { step: string; title: string; description: string; done?: boolean }) {
  return (
    <div className="flex items-start gap-4">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-bold ${done ? 'bg-emerald-600 text-white' : 'bg-blue-100 text-blue-800'}`}>{done ? <CheckCircle2 size={20} /> : step}</span>
      <div><h2 className="text-xl font-bold tracking-tight text-slate-950">{title}</h2><p className="mt-1 text-sm leading-6 text-slate-500">{description}</p></div>
    </div>
  );
}

export default function Home() {
  const [schedule, setSchedule] = useState<ScheduleData | null>(null);
  const [reference, setReference] = useState<ReferenceData | null>(null);
  const [template, setTemplate] = useState<TemplateData | null>(null);
  const [teacherMapping, setTeacherMapping] = useState<TeacherMapping>({});
  const [subjectMapping, setSubjectMapping] = useState<SubjectMapping>({});
  const [specialTokens, setSpecialTokens] = useState(DEFAULT_SPECIAL_TOKENS);
  const [newToken, setNewToken] = useState('');
  const [teacherQuery, setTeacherQuery] = useState('');
  const [teacherStatus, setTeacherStatus] = useState<'all' | 'unresolved'>('all');
  const [activeLevel, setActiveLevel] = useState('7');
  const [busy, setBusy] = useState<BusyKey>(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [downloadUrl, setDownloadUrl] = useState('');

  const usedTeachers = useMemo(() => {
    if (!schedule) return [];
    const used = new Set(schedule.usedCodes.map(normalizeText));
    return schedule.teachers.filter((teacher) => teacher.codes.some((code) => used.has(normalizeText(code))));
  }, [schedule]);

  const requirements = useMemo(() => schedule ? buildSubjectRequirements(schedule) : [], [schedule]);
  const unresolvedTeachers = usedTeachers.filter((teacher) => !teacherMapping[teacher.key]).length;
  const unresolvedSubjects = requirements.filter((item) => !subjectMapping[item.key]).length;
  const rombelWarnings = schedule ? compareRombels(schedule, reference, template) : [];
  const ready = Boolean(schedule && reference && template && !unresolvedTeachers && !unresolvedSubjects && !rombelWarnings.length);

  useEffect(() => () => { if (downloadUrl) URL.revokeObjectURL(downloadUrl); }, [downloadUrl]);

  async function loadSchedule(file: File) {
    setBusy('schedule'); setError(''); setResult(null);
    try {
      const parsed = await parseSchedule(file);
      setSchedule(parsed); setTemplate(null);
      if (reference) {
        setTeacherMapping(buildTeacherSuggestions(parsed, reference));
        const nextRequirements = buildSubjectRequirements(parsed);
        setSubjectMapping(buildSubjectSuggestions(nextRequirements, reference));
      } else { setTeacherMapping({}); setSubjectMapping({}); }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'File jadwal tidak dapat dibaca.'); }
    finally { setBusy(null); }
  }

  async function loadReference(file: File) {
    if (!schedule) return;
    setBusy('reference'); setError(''); setResult(null);
    try {
      const parsed = await parseReference(file);
      setReference(parsed);
      setTeacherMapping(buildTeacherSuggestions(schedule, parsed));
      setSubjectMapping(buildSubjectSuggestions(requirements, parsed));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'File referensi tidak dapat dibaca.'); }
    finally { setBusy(null); }
  }

  async function loadTemplate(file: File) {
    if (!schedule || !reference) return;
    setBusy('template'); setError(''); setResult(null);
    try { setTemplate(await parseTemplate(file)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Template tidak dapat dibaca.'); }
    finally { setBusy(null); }
  }

  async function createDownload() {
    if (!schedule || !reference || !template || !ready) return;
    setBusy('generate'); setError(''); setResult(null);
    try {
      const generated = await generateWorkbook(schedule, reference, template, teacherMapping, subjectMapping, specialTokens);
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
      const url = URL.createObjectURL(generated.blob);
      setDownloadUrl(url); setResult(generated);
      const link = document.createElement('a'); link.href = url; link.download = generated.fileName; document.body.appendChild(link); link.click(); link.remove();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'File hasil gagal dibuat.'); }
    finally { setBusy(null); }
  }

  const ptkOptions: SearchOption[] = useMemo(() => reference?.ptk.map((row) => ({ value: row.id, primary: row.name, secondary: `ID PTK ${row.id}`, searchText: `${row.name} ${row.id}` })) ?? [], [reference]);
  const filteredTeachers = usedTeachers.filter((teacher) => {
    const matchesQuery = !teacherQuery || `${teacher.name} ${teacher.codes.join(' ')} ${teacher.subjects.join(' ')}`.toLowerCase().includes(teacherQuery.toLowerCase());
    return matchesQuery && (teacherStatus === 'all' || !teacherMapping[teacher.key]);
  });

  function resetAll() {
    setSchedule(null); setReference(null); setTemplate(null); setTeacherMapping({}); setSubjectMapping({}); setResult(null); setError('');
    if (downloadUrl) URL.revokeObjectURL(downloadUrl); setDownloadUrl('');
  }

  function addToken() {
    const value = newToken.trim();
    if (value && !specialTokens.some((item) => normalizeText(item) === normalizeText(value))) setSpecialTokens([...specialTokens, value]);
    setNewToken('');
  }

  return (
    <main className="min-h-screen bg-[#f4f7fb] text-slate-950">
      <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-3.5 sm:px-8">
          <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#0b5cab] text-white shadow-sm"><FileSpreadsheet size={21} /></span><div><p className="font-semibold tracking-tight">EMIS Jadwal Konverter</p><p className="text-xs text-slate-500">Konversi jadwal lokal & aman</p></div></div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 md:flex"><ShieldCheck size={14} />Data tidak dikirim ke server</span>
            {(schedule || reference || template) && <button type="button" onClick={resetAll} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"><RefreshCcw size={14} />Mulai ulang</button>}
          </div>
        </div>
      </header>

      <section className="border-b border-slate-200 bg-[linear-gradient(135deg,#eaf4ff_0%,#f7fbff_48%,#edf9f5_100%)]">
        <div className="mx-auto grid max-w-[1440px] gap-8 px-5 py-10 sm:px-8 lg:grid-cols-[1fr_auto] lg:items-end lg:py-14">
          <div><span className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] text-blue-800 shadow-sm"><Sparkles size={14} />Alur 3 workbook</span><h1 className="mt-4 max-w-4xl text-3xl font-bold leading-tight tracking-[-0.035em] sm:text-5xl">Dari jadwal guru ke template EMIS, dengan pemeriksaan di setiap tahap.</h1><p className="mt-4 max-w-3xl text-sm leading-7 text-slate-600 sm:text-base">Sistem membaca kode guru, mencocokkan ID PTK, memilih ID Mapel berdasarkan tingkat dan maksimal jam, lalu mengisi template asli.</p></div>
          <div className="grid grid-cols-4 gap-2 text-center text-xs font-semibold">
            {[['1', Boolean(schedule)], ['2', Boolean(reference)], ['3', Boolean(template)], ['✓', Boolean(result)]].map(([label, done], index) => <div key={index} className={`grid h-10 w-10 place-items-center rounded-full border ${done ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white text-slate-500'}`}>{label}</div>)}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1440px] space-y-7 px-5 py-8 sm:px-8 sm:py-10">
        {error && <div className="flex items-start justify-between gap-4 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900"><span className="flex gap-3"><AlertTriangle className="mt-0.5 shrink-0" size={18} />{error}</span><button onClick={() => setError('')} type="button" className="font-semibold">Tutup</button></div>}

        <section className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <SectionHeading step="1" title="Masukkan jadwal guru" description="Ambil sheet jadwal dan kodeguru, lalu periksa jumlah kelas, guru, dan mapel." done={Boolean(schedule)} />
          <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(320px,.75fr)_1.25fr]">
            <FileDropzone id="schedule-file" title="Jadwal KBM Ganjil" description="Pilih atau tarik file Jadwal KBM .xlsx" fileName={schedule?.fileName} busy={busy === 'schedule'} onFile={loadSchedule} />
            {schedule ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><StatCard label="Guru" value={schedule.teachers.length} hint={`${usedTeachers.length} digunakan`} icon={Users} /><StatCard label="Kelas" value={schedule.classes.length} hint="Rombel terdeteksi" icon={GraduationCap} /><StatCard label="Mapel" value={schedule.subjects.length} hint="Nama dari kodeguru" icon={FileSpreadsheet} /><StatCard label="Kode" value={schedule.usedCodes.length} hint="Dipakai di jadwal" icon={FileCheck2} /></div> : <div className="grid place-items-center rounded-2xl bg-slate-50 px-6 py-8 text-center text-sm text-slate-400">Ringkasan data muncul setelah file jadwal dibaca.</div>}
          </div>
          {schedule?.warnings.map((warning) => <div className="mt-4" key={warning}><WarningBox>{warning}</WarningBox></div>)}
        </section>

        <div className="grid place-items-center text-slate-300"><ArrowDown size={22} /></div>

        <section className={`rounded-[24px] border bg-white p-5 shadow-sm sm:p-7 ${!schedule ? 'border-slate-200 opacity-60' : 'border-slate-200'}`}>
          <SectionHeading step="2" title="Hubungkan dengan referensi EMIS" description="Nama guru dan mapel jadwal dicocokkan dengan ID resmi pada data referensi." done={Boolean(reference && !unresolvedTeachers && !unresolvedSubjects)} />
          <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(320px,.75fr)_1.25fr]">
            <FileDropzone id="reference-file" title="Referensi data jadwal" description="Pilih referensi_data_jadwal.xlsx" fileName={reference?.fileName} busy={busy === 'reference'} disabled={!schedule} onFile={loadReference} />
            {reference ? <div className="grid grid-cols-3 gap-3"><StatCard label="PTK" value={reference.ptk.length} hint="ID dan nama" icon={Users} /><StatCard label="Rombel" value={reference.rombels.length} hint="Data acuan" icon={GraduationCap} /><StatCard label="Referensi Mapel" value={reference.subjects.length} hint="Semua tingkat" icon={FileSpreadsheet} /></div> : <div className="grid place-items-center rounded-2xl bg-slate-50 px-6 py-8 text-center text-sm text-slate-400">Unggah jadwal terlebih dahulu, kemudian data referensi.</div>}
          </div>

          {reference && schedule && (
            <div className="mt-7 space-y-7">
              {rombelWarnings.length ? rombelWarnings.map((warning) => <WarningBox key={warning}>{warning}</WarningBox>) : <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"><CheckCircle2 size={18} />Seluruh {schedule.classes.length} rombel cocok antara jadwal dan referensi.</div>}

              <div className="overflow-hidden rounded-2xl border border-slate-200">
                <div className="flex flex-col gap-4 border-b border-slate-200 bg-slate-50 px-5 py-4 lg:flex-row lg:items-center lg:justify-between"><div><h3 className="font-bold">Pencocokan guru</h3><p className="mt-1 text-xs text-slate-500">Hanya guru yang digunakan pada jadwal yang wajib diselesaikan.</p></div><div className="flex flex-wrap gap-2"><input value={teacherQuery} onChange={(event) => setTeacherQuery(event.target.value)} placeholder="Cari kode atau nama guru..." className="h-10 min-w-60 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none" /><button type="button" onClick={() => setTeacherStatus(teacherStatus === 'all' ? 'unresolved' : 'all')} className={`h-10 rounded-lg border px-3 text-xs font-semibold ${teacherStatus === 'unresolved' ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-slate-200 bg-white text-slate-600'}`}>{teacherStatus === 'unresolved' ? 'Hanya belum cocok' : `Belum cocok: ${unresolvedTeachers}`}</button></div></div>
                <div className="max-h-[620px] overflow-auto">
                  <table className="w-full min-w-[900px] border-collapse text-left">
                    <thead className="sticky top-0 z-10 bg-white text-xs uppercase tracking-[0.08em] text-slate-500 shadow-[0_1px_0_#e2e8f0]"><tr><th className="px-5 py-3">Kode</th><th className="px-5 py-3">Data Jadwal</th><th className="px-5 py-3">Mapel</th><th className="w-[42%] px-5 py-3">Data Referensi EMIS</th><th className="px-5 py-3">Status</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">{filteredTeachers.map((teacher) => <tr key={teacher.key} className="align-top hover:bg-slate-50"><td className="px-5 py-4 font-mono text-xs font-semibold text-blue-700">{teacher.codes.join(', ')}</td><td className="px-5 py-4 text-sm font-medium">{teacher.name}</td><td className="px-5 py-4 text-xs leading-5 text-slate-500">{teacher.subjects.join(', ')}</td><td className="px-5 py-3"><SearchSelect value={teacherMapping[teacher.key]} options={ptkOptions} placeholder="Pilih atau cari guru EMIS" onChange={(value) => setTeacherMapping((current) => ({ ...current, [teacher.key]: value }))} /></td><td className="px-5 py-4"><StatusBadge resolved={Boolean(teacherMapping[teacher.key])} /></td></tr>)}</tbody>
                  </table>
                  {!filteredTeachers.length && <p className="py-10 text-center text-sm text-slate-500">Tidak ada guru pada filter ini.</p>}
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200">
                <div className="flex flex-col gap-4 border-b border-slate-200 bg-slate-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="font-bold">Pemilihan mapel per tingkat</h3><p className="mt-1 text-xs text-slate-500">Pilih baris referensi berdasarkan Nama Mapel, Maksimal Jam, dan ID Mapel.</p></div><div className="flex gap-2">{['7', '8', '9'].map((level) => { const total = requirements.filter((item) => item.level === level).length; const open = requirements.filter((item) => item.level === level && !subjectMapping[item.key]).length; return <button key={level} type="button" onClick={() => setActiveLevel(level)} className={`rounded-lg px-3 py-2 text-xs font-bold ${activeLevel === level ? 'bg-blue-700 text-white' : 'border border-slate-200 bg-white text-slate-600'}`}>Kelas {level}<span className="ml-2 opacity-75">{total - open}/{total}</span></button>; })}</div></div>
                <div className="max-h-[650px] overflow-auto">
                  <table className="w-full min-w-[980px] border-collapse text-left"><thead className="sticky top-0 z-10 bg-white text-xs uppercase tracking-[0.08em] text-slate-500 shadow-[0_1px_0_#e2e8f0]"><tr><th className="px-5 py-3">Tingkat</th><th className="px-5 py-3">Mapel Jadwal</th><th className="w-[56%] px-5 py-3">Referensi: Nama Mapel & Maksimal Jam</th><th className="px-5 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{requirements.filter((item) => item.level === activeLevel).map((item) => { const options: SearchOption[] = subjectCandidates(reference, item).map(({ row }) => ({ value: row.id, primary: row.name, secondary: `Maksimal ${row.maxHours || '-'} jam · ${row.curriculum || '-'} · ${row.competence || '-'}`, meta: `ID ${row.id} · Kode kompetensi ${row.competenceCode || '-'}`, searchText: `${row.name} ${row.maxHours} ${row.id} ${row.curriculum} ${row.competence}` })); return <tr key={item.key} className="align-top hover:bg-slate-50"><td className="px-5 py-4"><span className="grid h-8 w-8 place-items-center rounded-lg bg-blue-100 text-sm font-bold text-blue-800">{item.level}</span></td><td className="px-5 py-4 text-sm font-semibold">{item.subject}</td><td className="px-5 py-3"><SearchSelect value={subjectMapping[item.key]} options={options} placeholder="Cari nama mapel, jam maksimal, atau ID" onChange={(value) => setSubjectMapping((current) => ({ ...current, [item.key]: value }))} /></td><td className="px-5 py-4"><StatusBadge resolved={Boolean(subjectMapping[item.key])} /></td></tr>; })}</tbody></table>
                </div>
              </div>
            </div>
          )}
        </section>

        <div className="grid place-items-center text-slate-300"><ArrowDown size={22} /></div>

        <section className={`rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm sm:p-7 ${!reference ? 'opacity-60' : ''}`}>
          <SectionHeading step="3" title="Masukkan template dan buat hasil" description="Periksa INFO MODEL, pertahankan slot template, lalu isi ID PTK dan ID Mapel." done={Boolean(result)} />
          <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(320px,.75fr)_1.25fr]">
            <FileDropzone id="template-file" title="Template jadwal terbaru" description="Pilih template_jadwal Update Terbaru.xlsx" fileName={template?.fileName} busy={busy === 'template'} disabled={!schedule || !reference} onFile={loadTemplate} />
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4"><div className="flex items-center justify-between"><div><h3 className="text-sm font-bold">Slot yang diabaikan</h3><p className="mt-1 text-xs leading-5 text-slate-500">Semua sel template yang sudah terisi tetap dilewati. Daftar ini menangani penanda khusus dari file jadwal.</p></div></div><div className="mt-3 flex flex-wrap gap-2">{specialTokens.map((token) => <span key={token} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium">{token}<button type="button" onClick={() => setSpecialTokens(specialTokens.filter((item) => item !== token))} aria-label={`Hapus ${token}`} className="text-slate-400 hover:text-red-600"><Trash2 size={12} /></button></span>)}</div><div className="mt-3 flex gap-2"><input value={newToken} onChange={(event) => setNewToken(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addToken(); } }} placeholder="Tambah penanda khusus..." className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none" /><button onClick={addToken} type="button" className="grid h-10 w-10 place-items-center rounded-lg bg-slate-900 text-white"><Plus size={17} /></button></div></div>
          </div>

          {template && (
            <div className="mt-6 space-y-4">
              {rombelWarnings.length ? rombelWarnings.map((warning) => <WarningBox key={warning}>{warning}</WarningBox>) : <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"><CheckCircle2 size={18} />INFO MODEL berisi {template.rombels.length} rombel dan seluruhnya cocok dengan jadwal.</div>}
              <div className="grid gap-3 sm:grid-cols-3"><div className={`rounded-xl border px-4 py-3 ${unresolvedTeachers ? 'border-amber-200 bg-amber-50' : 'border-emerald-200 bg-emerald-50'}`}><p className="text-xs font-semibold text-slate-500">Guru belum dipilih</p><p className="mt-1 text-2xl font-bold">{unresolvedTeachers}</p></div><div className={`rounded-xl border px-4 py-3 ${unresolvedSubjects ? 'border-amber-200 bg-amber-50' : 'border-emerald-200 bg-emerald-50'}`}><p className="text-xs font-semibold text-slate-500">Mapel belum dipilih</p><p className="mt-1 text-2xl font-bold">{unresolvedSubjects}</p></div><div className={`rounded-xl border px-4 py-3 ${rombelWarnings.length ? 'border-red-200 bg-red-50' : 'border-emerald-200 bg-emerald-50'}`}><p className="text-xs font-semibold text-slate-500">Masalah rombel</p><p className="mt-1 text-2xl font-bold">{rombelWarnings.length}</p></div></div>
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3 rounded-2xl bg-slate-950 p-5 text-white sm:flex-row sm:items-center sm:justify-between"><div><h3 className="font-bold">{ready ? 'Semua data siap diproses' : 'Lengkapi data sebelum membuat file'}</h3><p className="mt-1 text-xs leading-5 text-slate-300">Output mempertahankan INFO MODEL, LEGEND, format, warna, dan urutan sheet dari template.</p></div><button type="button" disabled={!ready || busy === 'generate'} onClick={createDownload} className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-500 px-5 text-sm font-bold text-white shadow-lg shadow-blue-950/30 transition hover:bg-blue-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400">{busy === 'generate' ? <LoaderCircle className="animate-spin" size={18} /> : <Download size={18} />}Buat & Download XLSX</button></div>

          {result && <div className="mt-5 flex flex-col gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:flex-row sm:items-center sm:justify-between"><div className="flex gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-600 text-white"><CheckCircle2 size={22} /></span><div><h3 className="font-bold text-emerald-950">File berhasil dibuat</h3><p className="mt-1 text-xs leading-5 text-emerald-800">{result.filled} slot terisi · {result.skippedTemplate} slot template dipertahankan · {result.skippedSpecial} penanda khusus dilewati.</p></div></div>{downloadUrl && <a href={downloadUrl} download={result.fileName} className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-sm font-bold text-emerald-800"><Download size={16} />Download lagi</a>}</div>}
        </section>
      </div>

      <footer className="border-t border-slate-200 bg-white"><div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-5 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8"><p>EMIS Jadwal Konverter · pemrosesan sepenuhnya di browser</p><p>File sumber tidak disimpan atau dikirim ke server.</p></div></footer>
    </main>
  );
}
