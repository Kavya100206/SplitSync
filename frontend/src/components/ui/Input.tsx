import type { InputHTMLAttributes, ReactNode } from 'react';

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
};

const inputBase =
  'w-full h-10 rounded-lg ring-1 ring-stone-200 bg-white px-3.5 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-shadow disabled:bg-stone-50 disabled:text-stone-500';

export function Input({ label, hint, error, className = '', ...rest }: Props) {
  return (
    <label className="block">
      {label && (
        <span className="block text-sm font-medium text-stone-700 mb-1.5">{label}</span>
      )}
      <input
        {...rest}
        className={`${inputBase} ${error ? 'ring-rose-400 focus:ring-rose-400' : ''} ${className}`}
      />
      {error && <span className="mt-1.5 block text-xs text-rose-600">{error}</span>}
      {hint && !error && <span className="mt-1.5 block text-xs text-stone-500">{hint}</span>}
    </label>
  );
}

export const inputClass = inputBase;
