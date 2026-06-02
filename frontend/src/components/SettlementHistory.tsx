import { ArrowRightLeftIcon } from './ui/Icons';
import { formatCurrency } from '../lib/currency';
import type { Settlement } from '../types';

type Props = {
  settlements: Settlement[];
  currentUserId: string;
};

export function SettlementHistory({ settlements, currentUserId }: Props) {
  return (
    <ul className="divide-y divide-stone-100">
      {settlements.map((s) => {
        const isOutbound = s.fromUserId === currentUserId;
        const fromLabel = isOutbound ? 'You' : s.fromUser.name;
        const toLabel = s.toUserId === currentUserId ? 'you' : s.toUser.name;
        return (
          <li key={s.id} className="flex items-center gap-3 py-3.5">
            <span
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                isOutbound
                  ? 'bg-orange-50 text-orange-600'
                  : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <ArrowRightLeftIcon size={15} />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-stone-800">
                <span className="font-semibold">{fromLabel}</span> paid{' '}
                <span className="font-semibold">{toLabel}</span>
              </p>
              <p className="text-xs text-stone-500 mt-0.5">
                {new Date(s.createdAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </p>
            </div>
            <span
              className={`text-base font-bold tabular-nums shrink-0 ${
                isOutbound ? 'text-orange-700' : 'text-emerald-700'
              }`}
            >
              {formatCurrency(s.amount)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
