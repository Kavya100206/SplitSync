import type { ReactNode } from 'react';

type Tone = 'emerald' | 'stone' | 'positive' | 'negative';

type Props = {
  label: string;
  value: ReactNode;
  helper?: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
};

const iconChip: Record<Tone, string> = {
  emerald: 'bg-emerald-100 text-emerald-700',
  stone: 'bg-stone-100 text-stone-600',
  positive: 'bg-emerald-100 text-emerald-700',
  negative: 'bg-orange-100 text-orange-700',
};

const valueColor: Record<Tone, string> = {
  emerald: 'text-stone-900',
  stone: 'text-stone-900',
  positive: 'text-emerald-700',
  negative: 'text-orange-700',
};

export function StatCard({ label, value, helper, icon, tone = 'stone' }: Props) {
  return (
    <div className="bg-white rounded-2xl ring-1 ring-stone-200/70 shadow-sm shadow-stone-200/40 p-5 hover:shadow transition-shadow">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-stone-500">{label}</span>
        {icon && (
          <span className={`w-9 h-9 rounded-full flex items-center justify-center ${iconChip[tone]}`}>
            {icon}
          </span>
        )}
      </div>
      <p className={`mt-4 text-4xl font-bold tabular-nums tracking-tight ${valueColor[tone]}`}>
        {value}
      </p>
      {helper && <p className="mt-1.5 text-sm text-stone-500">{helper}</p>}
    </div>
  );
}
