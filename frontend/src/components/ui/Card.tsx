import type { HTMLAttributes, ReactNode } from 'react';

type Tone = 'default' | 'positive' | 'negative' | 'soft';

type Props = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  tone?: Tone;
};

const paddings = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
};

const tones: Record<Tone, string> = {
  default: 'bg-white ring-1 ring-stone-200/70 shadow-sm shadow-stone-200/40',
  positive: 'bg-emerald-50 ring-1 ring-emerald-200/70',
  negative: 'bg-orange-50 ring-1 ring-orange-200/70',
  soft: 'bg-stone-50 ring-1 ring-stone-200/70',
};

export function Card({
  children,
  padding = 'md',
  tone = 'default',
  className = '',
  ...rest
}: Props) {
  return (
    <div {...rest} className={`rounded-2xl ${tones[tone]} ${paddings[padding]} ${className}`}>
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  description,
  action,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between mb-4">
      <div>
        <h3 className="text-base font-semibold text-stone-900 tracking-tight">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-stone-500">{description}</p>}
      </div>
      {action}
    </div>
  );
}
