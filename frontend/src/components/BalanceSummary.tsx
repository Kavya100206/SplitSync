import { formatAmount, formatCurrency } from '../lib/currency';
import { Button } from './ui/Button';
import { Avatar } from './layout/Avatar';
import type { Balances, GroupMember } from '../types';

type Props = {
  balances: Balances;
  members: GroupMember[];
  currentUserId: string;
  onSettleUp: () => void;
};

export function BalanceSummary({ balances, members, currentUserId, onSettleUp }: Props) {
  const nameOf = (userId: string) =>
    members.find((m) => m.userId === userId)?.user.name ?? 'Unknown';

  const myNet = balances.net.find((n) => n.userId === currentUserId)?.balance ?? 0;
  const myDebts = balances.pairwise.filter((p) => p.from === currentUserId);
  const myCredits = balances.pairwise.filter((p) => p.to === currentUserId);
  const hasAnyDebt = balances.pairwise.length > 0;

  return (
    <div className="space-y-5">
      <SummaryHero net={myNet} />

      {(myDebts.length > 0 || myCredits.length > 0) && (
        <ul className="space-y-1">
          {myCredits.map((p) => (
            <li key={`c-${p.from}`} className="flex items-center justify-between py-1">
              <span className="text-sm text-stone-700 truncate">
                <span className="font-semibold text-stone-900">{nameOf(p.from)}</span> owes you
              </span>
              <span className="text-sm font-bold tabular-nums text-emerald-700 ml-2">
                {formatCurrency(p.amount)}
              </span>
            </li>
          ))}
          {myDebts.map((p) => (
            <li key={`d-${p.to}`} className="flex items-center justify-between py-1">
              <span className="text-sm text-stone-700 truncate">
                You owe <span className="font-semibold text-stone-900">{nameOf(p.to)}</span>
              </span>
              <span className="text-sm font-bold tabular-nums text-orange-700 ml-2">
                {formatCurrency(p.amount)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {hasAnyDebt && (
        <Button onClick={onSettleUp} className="w-full" size="lg">
          Settle up
        </Button>
      )}

      <div className="pt-4 border-t border-stone-100">
        <h4 className="text-xs font-semibold text-stone-500 mb-3">Everyone</h4>
        <ul className="space-y-2.5">
          {balances.net.map((n) => {
            const isSelf = n.userId === currentUserId;
            return (
              <li key={n.userId} className="flex items-center gap-2.5">
                <Avatar name={nameOf(n.userId)} size="sm" />
                <span className="flex-1 text-sm text-stone-700 truncate">
                  {nameOf(n.userId)}
                  {isSelf && <span className="ml-1 text-xs text-stone-400">(you)</span>}
                </span>
                <span
                  className={`text-xs font-bold tabular-nums ${
                    n.balance === 0
                      ? 'text-stone-400'
                      : n.balance > 0
                        ? 'text-emerald-700'
                        : 'text-orange-700'
                  }`}
                >
                  {n.balance === 0
                    ? 'settled'
                    : n.balance > 0
                      ? `+${formatAmount(n.balance)}`
                      : `-${formatAmount(-n.balance)}`}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function SummaryHero({ net }: { net: number }) {
  if (net === 0) {
    return (
      <div className="rounded-2xl bg-stone-100 px-5 py-5 text-center">
        <p className="text-sm font-medium text-stone-600">Your balance</p>
        <p className="mt-1 text-2xl font-bold text-stone-700 tracking-tight">All settled up</p>
      </div>
    );
  }
  if (net > 0) {
    return (
      <div className="rounded-2xl bg-emerald-50 ring-1 ring-emerald-100 px-5 py-5 text-center">
        <p className="text-sm font-medium text-emerald-700">You are owed</p>
        <p className="mt-1 text-3xl font-bold text-emerald-700 tabular-nums tracking-tight">
          {formatCurrency(net)}
        </p>
      </div>
    );
  }
  return (
    <div className="rounded-2xl bg-orange-50 ring-1 ring-orange-100 px-5 py-5 text-center">
      <p className="text-sm font-medium text-orange-700">You owe</p>
      <p className="mt-1 text-3xl font-bold text-orange-700 tabular-nums tracking-tight">
        {formatCurrency(-net)}
      </p>
    </div>
  );
}
