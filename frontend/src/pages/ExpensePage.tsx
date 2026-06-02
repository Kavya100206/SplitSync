import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as expensesApi from '../api/expenses';
import * as groupsApi from '../api/groups';
import { extractApiError } from '../api/client';
import { formatCurrency } from '../lib/currency';
import { useAuth } from '../hooks/useAuth';
import { ExpenseForm } from '../components/ExpenseForm';
import { ChatPanel } from '../components/ChatPanel';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { ChevronLeftIcon } from '../components/ui/Icons';
import { Avatar } from '../components/layout/Avatar';
import type { ExpenseDetail, GroupDetail } from '../types';

const SPLIT_LABELS: Record<string, string> = {
  EQUAL: 'Equal split',
  UNEQUAL: 'Unequal split',
  PERCENTAGE: 'Percentage split',
  SHARE: 'Share-based split',
};

export function ExpensePage() {
  const { id: groupId, expenseId } = useParams<{ id: string; expenseId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [expense, setExpense] = useState<ExpenseDetail | null>(null);
  const [group, setGroup] = useState<GroupDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!expenseId || !groupId) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([expensesApi.getExpense(expenseId), groupsApi.getGroup(groupId)])
      .then(([e, g]) => {
        if (!cancelled) {
          setExpense(e);
          setGroup(g);
        }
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
  }, [expenseId, groupId]);

  async function onDelete() {
    if (!expense || !confirm('Delete this expense? This cannot be undone.')) return;
    setDeleting(true);
    try {
      await expensesApi.deleteExpense(expense.id);
      navigate(`/groups/${expense.groupId}`, { replace: true });
    } catch (err) {
      setError(extractApiError(err));
      setDeleting(false);
    }
  }

  if (loading) {
    return <div className="text-sm text-stone-400">Loading…</div>;
  }

  if (error || !expense || !group) {
    return (
      <div className="max-w-3xl mx-auto">
        <Link to="/" className="inline-flex items-center gap-1 text-sm text-stone-600 hover:text-stone-900 mb-4">
          <ChevronLeftIcon size={14} /> Back
        </Link>
        <Card>
          <p className="text-sm text-rose-700">{error ?? 'Expense not found.'}</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto">
      <div className="mb-5">
        <Link
          to={`/groups/${expense.groupId}`}
          className="inline-flex items-center gap-1 text-sm text-stone-600 hover:text-stone-900"
        >
          <ChevronLeftIcon size={14} /> {group.name}
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px] gap-5">
        <div className="space-y-5 min-w-0">
          {editing ? (
            <Card>
              <h2 className="text-base font-semibold text-stone-900 mb-4 tracking-tight">Edit expense</h2>
              <ExpenseForm
                groupId={expense.groupId}
                members={group.members}
                currentUserId={user?.id ?? ''}
                initial={expense}
                onSaved={(e) => {
                  setExpense(e);
                  setEditing(false);
                }}
                onCancel={() => setEditing(false)}
              />
            </Card>
          ) : (
            <Card padding="lg">
              <div className="flex items-start justify-between gap-3 mb-1">
                <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wider">
                  {SPLIT_LABELS[expense.splitType] ?? expense.splitType}
                </p>
                <div className="flex gap-2 shrink-0">
                  <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                    Edit
                  </Button>
                  <Button variant="danger" size="sm" onClick={onDelete} disabled={deleting}>
                    {deleting ? 'Deleting…' : 'Delete'}
                  </Button>
                </div>
              </div>
              <h1 className="mt-2 text-2xl font-bold text-stone-800 tracking-tight">
                {expense.description}
              </h1>
              <p className="mt-6 text-6xl font-bold text-stone-900 tabular-nums tracking-tighter">
                {formatCurrency(expense.amount)}
              </p>
              <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-emerald-50 pl-1 pr-3 py-1 ring-1 ring-emerald-100">
                <Avatar name={expense.paidBy.name} size="sm" />
                <span className="text-sm text-emerald-900">
                  Paid by{' '}
                  <span className="font-semibold">
                    {expense.paidById === user?.id ? 'you' : expense.paidBy.name}
                  </span>
                </span>
              </div>
            </Card>
          )}

          <Card>
            <CardHeader title="Split breakdown" description="How this expense was divided." />
            <ul className="divide-y divide-stone-100">
              {expense.splits.map((s) => {
                const pct = Math.round((s.amountOwed / expense.amount) * 100);
                const isSelf = s.userId === user?.id;
                return (
                  <li key={s.userId} className="flex items-center gap-3 py-3">
                    <Avatar name={s.user.name} size="md" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-stone-900 truncate">
                        {s.user.name}
                        {isSelf && (
                          <span className="ml-1.5 text-xs font-normal text-stone-500">(you)</span>
                        )}
                      </p>
                      <p className="text-xs text-stone-500">{s.user.email}</p>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 tabular-nums">
                      {pct}%
                    </span>
                    <span className="text-base font-bold tabular-nums text-stone-900 shrink-0 w-24 text-right">
                      {formatCurrency(s.amountOwed)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <Card padding="none" className="overflow-hidden">
            <div className="h-[640px]">
              <ChatPanel expenseId={expense.id} currentUserId={user?.id ?? ''} />
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
