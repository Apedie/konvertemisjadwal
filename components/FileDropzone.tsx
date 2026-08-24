'use client';

import { CheckCircle2, FileSpreadsheet, LoaderCircle, UploadCloud } from 'lucide-react';
import { useRef, useState } from 'react';

type Props = {
  id: string;
  title: string;
  description: string;
  fileName?: string;
  busy?: boolean;
  disabled?: boolean;
  onFile: (file: File) => void;
};

export function FileDropzone({ id, title, description, fileName, busy = false, disabled = false, onFile }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function accept(files: FileList | null) {
    const file = files?.[0];
    if (file && /\.xlsx$/i.test(file.name)) onFile(file);
  }

  return (
    <div
      className={`relative rounded-2xl border-2 border-dashed p-5 transition ${disabled ? 'border-slate-200 bg-slate-50 opacity-60' : dragging ? 'border-blue-500 bg-blue-50' : fileName ? 'border-emerald-300 bg-emerald-50/60' : 'border-slate-250 bg-white hover:border-blue-300 hover:bg-blue-50/30'}`}
      onDragEnter={(event) => { event.preventDefault(); if (!disabled) setDragging(true); }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => { event.preventDefault(); setDragging(false); if (!disabled) accept(event.dataTransfer.files); }}
    >
      <input ref={inputRef} id={id} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" disabled={disabled || busy} onChange={(event) => accept(event.target.files)} />
      <button type="button" disabled={disabled || busy} onClick={() => inputRef.current?.click()} className="flex w-full items-center gap-4 text-left disabled:cursor-not-allowed">
        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${fileName ? 'bg-emerald-600 text-white' : 'bg-blue-100 text-blue-700'}`}>
          {busy ? <LoaderCircle className="animate-spin" size={22} /> : fileName ? <CheckCircle2 size={22} /> : <UploadCloud size={22} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900">{title}</span>
          <span className="mt-1 block truncate text-xs leading-5 text-slate-500">{fileName ?? description}</span>
        </span>
        <FileSpreadsheet className="hidden text-slate-300 sm:block" size={21} aria-hidden="true" />
      </button>
    </div>
  );
}
