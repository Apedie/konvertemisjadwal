import { AlertCircle, CheckCircle2, Clock3 } from 'lucide-react';

export function StatusBadge({ resolved }: { resolved: boolean }) {
  return resolved ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800"><CheckCircle2 size={13} />Cocok</span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800"><Clock3 size={13} />Perlu dipilih</span>
  );
}

export function WarningBox({ children }: { children: React.ReactNode }) {
  return <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900"><AlertCircle className="mt-0.5 shrink-0" size={18} />{children}</div>;
}
