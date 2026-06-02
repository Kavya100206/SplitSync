import type { SelectHTMLAttributes, ReactNode } from 'react';

type Props = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
};

export function Select({ label, hint, error, className = '', children, ...rest }: Props) {
  return (
    <label className="block">
      {label && <span className="block text-sm font-medium text-stone-700 mb-1.5">{label}</span>}
      <select
        {...rest}
        className={`w-full h-10 rounded-lg ring-1 ring-stone-200 bg-white px-3 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-shadow ${error ? 'ring-rose-400 focus:ring-rose-400' : ''} ${className}`}
      >
        {children}
      </select>
      {error && <span className="mt-1.5 block text-xs text-rose-600">{error}</span>}
      {hint && !error && <span className="mt-1.5 block text-xs text-stone-500">{hint}</span>}
    </label>
  );
}
