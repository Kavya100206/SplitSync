import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import * as groupsApi from '../api/groups';
import * as expensesApi from '../api/expenses';
import * as settlementsApi from '../api/settlements';
import { extractApiError } from '../api/client';
import { PageHeader } from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import { StatCard } from '../components/ui/StatCard';
import { EmptyState } from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';
import {
  UsersIcon,
  ReceiptIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  PlusIcon,
  ChevronRightIcon,
  ArrowRightLeftIcon,
} from '../components/ui/Icons';
import { formatCurrency } from '../lib/currency';
import { Avatar } from '../components/layout/Avatar';
import type {
  Balances,
  ExpenseDetail,
  GroupSummary,
  Settlement,
} from '../types';

type ActivityItem =
  | { kind: 'expense'; at: string; groupId: string; groupName: string; expense: ExpenseDetail }
  | { kind: 'settlement'; at: string; groupId: string; groupName: string; settlement: Settlement };

export function DashboardPage() {
  const { user } = useAuth();
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [perGroup, setPerGroup] = useState<
    {
      group: GroupSummary;
      expenses: ExpenseDetail[];
      settlements: Settlement[];
      balances: Balances;
    }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    groupsApi
      .listGroups()
      .then(async (gs) => {
        if (cancelled) return;
        setGroups(gs);
        const details = await Promise.all(
          gs.map(async (g) => {
            const [expenses, settlements, balances] = await Promise.all([
              expensesApi.listExpenses(g.id),
              settlementsApi.listSettlements(g.id),
              settlementsApi.getBalances(g.id),
            ]);
            return { group: g, expenses, settlements, balances };
          }),
        );
        if (!cancelled) setPerGroup(details);
      })
      .catch((err) => {
        if (!cancelled) setError(extractApiError(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = useMemo(() => {
    let totalExpenses = 0;
    let youOwe = 0;
    let youAreOwed = 0;
    for (const row of perGroup) {
      totalExpenses += row.expenses.length;
      const my = row.balances.net.find((n) => n.userId === user?.id)?.balance ?? 0;
      if (my > 0) youAreOwed += my;
      else if (my < 0) youOwe += -my;
    }
    return { totalGroups: groups.length, totalExpenses, youOwe, youAreOwed };
  }, [perGroup, groups.length, user?.id]);

  const activity = useMemo<ActivityItem[]>(() => {
    const items: ActivityItem[] = [];
    for (const row of perGroup) {
      for (const e of row.expenses) {
        items.push({
          kind: 'expense',
          at: e.createdAt,
          groupId: row.group.id,
          groupName: row.group.name,
          expense: e,
        });
      }
      for (const s of row.settlements) {
        items.push({
          kind: 'settlement',
          at: s.createdAt,
          groupId: row.group.id,
          groupName: row.group.name,
          settlement: s,
        });
      }
    }
    items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    return items.slice(0, 8);
  }, [perGroup]);

  const recentGroups = useMemo(() => groups.slice(0, 4), [groups]);

  return (
    <div className="max-w-6xl mx-auto">
      <PageHeader
        title={`Welcome back${user ? `, ${user.name.split(' ')[0]}` : ''}`}
        description="Here's what's happening across your groups."
        actions={
          <Link to="/groups">
            <Button leading={<PlusIcon size={14} />}>New group</Button>
          </Link>
        }
      />

      {error && (
        <div className="rounded-lg bg-rose-50 ring-1 ring-rose-200 px-3 py-2 text-sm text-rose-700 mb-4">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard
          tone="emerald"
          label="Total groups"
          value={loading ? '—' : stats.totalGroups}
          icon={<UsersIcon size={16} />}
          helper={stats.totalGroups === 1 ? 'You are in 1 group' : `You are in ${stats.totalGroups} groups`}
        />
        <StatCard
          tone="stone"
          label="Total expenses"
          value={loading ? '—' : stats.totalExpenses}
          icon={<ReceiptIcon size={16} />}
          helper="Across all groups"
        />
        <StatCard
          tone="negative"
          label="You owe"
          value={loading ? '—' : formatCurrency(stats.youOwe)}
          icon={<TrendingDownIcon size={16} />}
          helper={stats.youOwe === 0 ? 'Nothing outstanding' : 'Outstanding payments'}
        />
        <StatCard
          tone="positive"
          label="You are owed"
          value={loading ? '—' : formatCurrency(stats.youAreOwed)}
          icon={<TrendingUpIcon size={16} />}
          helper={stats.youAreOwed === 0 ? 'No one owes you' : 'Pending from others'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <Card padding="none">
            <div className="px-5 py-4 flex items-center justify-between border-b border-stone-100">
              <div>
                <h2 className="text-base font-semibold text-stone-900 tracking-tight">Recent activity</h2>
                <p className="text-xs text-stone-500 mt-0.5">Expenses and settlements from your groups</p>
              </div>
              <Link to="/settlements" className="text-xs font-semibold text-emerald-700 hover:text-emerald-800">
                View all →
              </Link>
            </div>
            <div className="p-2">
              {loading && <div className="p-6 text-sm text-stone-400">Loading…</div>}
              {!loading && activity.length === 0 && (
                <EmptyState
                  icon={<ReceiptIcon size={22} />}
                  title="No activity yet"
                  description="Add an expense or record a settlement to see it here."
                />
              )}
              {!loading && activity.length > 0 && (
                <ul className="divide-y divide-stone-100">
                  {activity.map((item, idx) => (
                    <ActivityRow key={idx} item={item} currentUserId={user?.id ?? ''} />
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>

        <div>
          <Card padding="none">
            <div className="px-5 py-4 flex items-center justify-between border-b border-stone-100">
              <h2 className="text-base font-semibold text-stone-900 tracking-tight">Recent groups</h2>
              <Link to="/groups" className="text-xs font-semibold text-emerald-700 hover:text-emerald-800">
                View all →
              </Link>
            </div>
            <div className="p-2">
              {loading && <div className="p-6 text-sm text-stone-400">Loading…</div>}
              {!loading && recentGroups.length === 0 && (
                <EmptyState
                  icon={<UsersIcon size={22} />}
                  title="No groups yet"
                  description="Create a group to start tracking shared expenses."
                  action={
                    <Link to="/groups">
                      <Button size="sm">Create a group</Button>
                    </Link>
                  }
                />
              )}
              {!loading && recentGroups.length > 0 && (
                <ul className="divide-y divide-stone-100">
                  {recentGroups.map((g) => (
                    <li key={g.id}>
                      <Link
                        to={`/groups/${g.id}`}
                        className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-stone-50 group"
                      >
                        <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center text-xs font-bold">
                          {g.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-stone-900 truncate tracking-tight">
                            {g.name}
                          </p>
                          <p className="text-xs text-stone-500">
                            {g.memberCount} {g.memberCount === 1 ? 'member' : 'members'}
                          </p>
                        </div>
                        <ChevronRightIcon
                          size={14}
                          className="text-stone-300 group-hover:text-stone-500 transition-colors"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function ActivityRow({ item, currentUserId }: { item: ActivityItem; currentUserId: string }) {
  if (item.kind === 'expense') {
    const e = item.expense;
    const myShare = e.splits.find((s) => s.userId === currentUserId)?.amountOwed ?? 0;
    const paidByMe = e.paidById === currentUserId;
    const detail = paidByMe
      ? `You paid · share ${formatCurrency(myShare)}`
      : myShare > 0
        ? `${e.paidBy.name} paid · you owe ${formatCurrency(myShare)}`
        : `${e.paidBy.name} paid`;
    return (
      <li>
        <Link
          to={`/groups/${item.groupId}/expenses/${e.id}`}
          className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-stone-50 group"
        >
          <Avatar name={e.paidBy.name} size="md" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-stone-900 truncate tracking-tight">
              {e.description}{' '}
              <span className="font-normal text-stone-400">· {item.groupName}</span>
            </p>
            <p className="text-xs text-stone-500 truncate">{detail}</p>
          </div>
          <span className="text-base font-bold tabular-nums text-stone-900 shrink-0">
            {formatCurrency(e.amount)}
          </span>
        </Link>
      </li>
    );
  }
  const s = item.settlement;
  const isOutbound = s.fromUserId === currentUserId;
  const fromLabel = isOutbound ? 'You' : s.fromUser.name;
  const toLabel = s.toUserId === currentUserId ? 'you' : s.toUser.name;
  return (
    <li>
      <Link
        to={`/groups/${item.groupId}`}
        className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-stone-50 group"
      >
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
          <p className="text-sm font-semibold text-stone-900 truncate tracking-tight">
            <span>
              {fromLabel} paid {toLabel}
            </span>{' '}
            <span className="font-normal text-stone-400">· {item.groupName}</span>
          </p>
          <p className="text-xs text-stone-500">Settlement recorded</p>
        </div>
        <span
          className={`text-base font-bold tabular-nums shrink-0 ${
            isOutbound ? 'text-orange-700' : 'text-emerald-700'
          }`}
        >
          {formatCurrency(s.amount)}
        </span>
      </Link>
    </li>
  );
}
