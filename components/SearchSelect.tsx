'use client';

import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

export type SearchOption = {
  value: string;
  primary: string;
  secondary?: string;
  meta?: string;
  searchText?: string;
};

type Props = {
  value?: string;
  options: SearchOption[];
  placeholder: string;
  onChange: (value: string) => void;
};

export function SearchSelect({ value = '', options, placeholder, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selected = options.find((option) => option.value === value);
  const filtered = useMemo(() => {
    const normalized = query.toLowerCase().trim();
    if (!normalized) return options.slice(0, 80);
    return options.filter((option) => `${option.primary} ${option.secondary ?? ''} ${option.meta ?? ''} ${option.searchText ?? ''}`.toLowerCase().includes(normalized)).slice(0, 80);
  }, [options, query]);

  return (
    <div className="relative min-w-0">
      <div className={`flex min-h-11 items-center rounded-xl border bg-white transition ${open ? 'border-blue-500 ring-4 ring-blue-100' : value ? 'border-emerald-300' : 'border-amber-300'}`}>
        <Search className="ml-3 shrink-0 text-slate-400" size={16} aria-hidden="true" />
        <input
          aria-label={placeholder}
          value={open ? query : selected?.primary ?? ''}
          placeholder={placeholder}
          onFocus={() => { if (blurTimer.current) clearTimeout(blurTimer.current); setOpen(true); setQuery(''); }}
          onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 160); }}
          onChange={(event) => { setQuery(event.target.value); setOpen(true); }}
          className="min-w-0 flex-1 bg-transparent px-2 py-2.5 text-sm outline-none placeholder:text-slate-400"
        />
        {value ? (
          <button type="button" className="mr-1 grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700" onMouseDown={(event) => event.preventDefault()} onClick={() => onChange('')} aria-label="Hapus pilihan"><X size={15} /></button>
        ) : <ChevronDown className="mr-3 shrink-0 text-slate-400" size={16} aria-hidden="true" />}
      </div>
      {selected && !open && (selected.secondary || selected.meta) && (
        <p className="mt-1.5 truncate text-xs text-slate-500">{selected.secondary}{selected.secondary && selected.meta ? ' · ' : ''}{selected.meta}</p>
      )}
      {open && (
        <div className="absolute z-30 mt-2 max-h-72 w-full min-w-[300px] overflow-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_16px_45px_rgba(15,23,42,0.18)]">
          {filtered.length ? filtered.map((option) => (
            <button
              key={option.value}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => { onChange(option.value); setOpen(false); setQuery(''); }}
              className="flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-blue-50"
            >
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-900">{option.primary}</span>{option.secondary && <span className="mt-0.5 block truncate text-xs text-slate-500">{option.secondary}</span>}{option.meta && <span className="mt-0.5 block truncate font-mono text-[10px] text-slate-400">{option.meta}</span>}</span>
              {option.value === value && <Check className="mt-0.5 shrink-0 text-emerald-600" size={17} />}
            </button>
          )) : <p className="px-3 py-5 text-center text-sm text-slate-500">Tidak ada data yang cocok.</p>}
        </div>
      )}
    </div>
  );
}
