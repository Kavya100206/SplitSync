import type { ReactNode } from 'react';

type Props = {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
};

export function EmptyState({ icon, title, description, action }: Props) {
  return (
    <div className="text-center py-14 px-6">
      {icon && (
        <div className="mx-auto mb-4 w-14 h-14 rounded-2xl bg-emerald-50 ring-1 ring-emerald-100 flex items-center justify-center text-emerald-600">
          {icon}
        </div>
      )}
      <h3 className="text-base font-semibold text-stone-900 tracking-tight">{title}</h3>
      {description && (
        <p className="mt-2 text-sm text-stone-500 max-w-sm mx-auto leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
