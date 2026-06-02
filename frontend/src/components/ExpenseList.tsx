import { Link } from 'react-router-dom';
import { formatCurrency } from '../lib/currency';
import { Avatar } from './layout/Avatar';
import { ChevronRightIcon } from './ui/Icons';
import type { ExpenseDetail } from '../types';

type Props = {
  expenses: ExpenseDetail[];
  groupId: string;
  currentUserId: string;
};

export function ExpenseList({ expenses, groupId, currentUserId }: Props) {
  return (
    <ul className="divide-y divide-stone-100">
      {expenses.map((e) => {
        const myShare = e.splits.find((s) => s.userId === currentUserId)?.amountOwed ?? 0;
        const paidByMe = e.paidById === currentUserId;
        const lentByMe = paidByMe ? e.amount - myShare : 0;

        let badgeLabel: string;
        let badgeClass: string;
        if (paidByMe && lentByMe > 0) {
          badgeLabel = `you lent ${formatCurrency(lentByMe)}`;
          badgeClass = 'text-emerald-700 bg-emerald-50';
        } else if (!paidByMe && myShare > 0) {
          badgeLabel = `you owe ${formatCurrency(myShare)}`;
          badgeClass = 'text-orange-700 bg-orange-50';
        } else {
          badgeLabel = paidByMe ? 'paid for yourself' : 'not involved';
          badgeClass = 'text-stone-500 bg-stone-50';
        }

        return (
          <li key={e.id}>
            <Link
              to={`/groups/${groupId}/expenses/${e.id}`}
              className="flex items-center gap-4 py-4 px-2 -mx-2 rounded-xl hover:bg-stone-50 group"
            >
              <Avatar name={e.paidBy.name} size="md" />
              <div className="flex-1 min-w-0">
                <p className="text-[15px] font-semibold text-stone-900 truncate tracking-tight">
                  {e.description}
                </p>
                <p className="text-xs text-stone-500 mt-0.5">
                  {paidByMe ? 'You' : e.paidBy.name} paid{' '}
                  <span className="text-stone-700 font-semibold tabular-nums">
                    {formatCurrency(e.amount)}
                  </span>
                </p>
              </div>
              <div className="text-right shrink-0">
                <span
                  className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full tabular-nums ${badgeClass}`}
                >
                  {badgeLabel}
                </span>
              </div>
              <ChevronRightIcon
                size={14}
                className="text-stone-300 group-hover:text-stone-500 transition-colors"
              />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
