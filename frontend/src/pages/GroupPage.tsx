import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as groupsApi from '../api/groups';
import * as expensesApi from '../api/expenses';
import * as settlementsApi from '../api/settlements';
import { extractApiError } from '../api/client';
import { useAuth } from '../hooks/useAuth';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { AddMemberForm } from '../components/AddMemberForm';
import { MemberList } from '../components/MemberList';
import { ExpenseList } from '../components/ExpenseList';
import { ExpenseForm } from '../components/ExpenseForm';
import { BalanceSummary } from '../components/BalanceSummary';
import { SettleUpModal } from '../components/SettleUpModal';
import { SettlementHistory } from '../components/SettlementHistory';
import { ChevronLeftIcon, CopyIcon, PlusIcon, ReceiptIcon } from '../components/ui/Icons';
import type {
  Balances,
  ExpenseDetail,
  GroupDetail,
  InviteLink,
  Settlement,
} from '../types';

export function GroupPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [group, setGroup] = useState<GroupDetail | null>(null);
  const [expenses, setExpenses] = useState<ExpenseDetail[]>([]);
  const [balances, setBalances] = useState<Balances | null>(null);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [invite, setInvite] = useState<InviteLink | null>(null);
  const [copied, setCopied] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [creatingExpense, setCreatingExpense] = useState(false);
  const [settleOpen, setSettleOpen] = useState(false);

  const refreshDerived = useCallback(async () => {
    if (!id) return;
    const [b, ss] = await Promise.all([
      settlementsApi.getBalances(id),
      settlementsApi.listSettlements(id),
    ]);
    setBalances(b);
    setSettlements(ss);
  }, [id]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([
      groupsApi.getGroup(id),
      expensesApi.listExpenses(id),
      settlementsApi.getBalances(id),
      settlementsApi.listSettlements(id),
    ])
      .then(([g, es, b, ss]) => {
        if (!cancelled) {
          setGroup(g);
          setExpenses(es);
          setBalances(b);
          setSettlements(ss);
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
  }, [id]);

  async function onCreateInvite() {
    if (!id) return;
    try {
      const i = await groupsApi.createInvite(id);
      setInvite(i);
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  function onCopyInvite() {
    if (!invite) return;
    navigator.clipboard.writeText(invite.url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  async function onRemove(userId: string) {
    if (!id || !group) return;
    if (!confirm(userId === user?.id ? 'Leave this group?' : 'Remove this member?')) return;
    setRemovingId(userId);
    try {
      await groupsApi.removeMember(id, userId);
      if (userId === user?.id) {
        navigate('/groups', { replace: true });
        return;
      }
      setGroup({ ...group, members: group.members.filter((m) => m.userId !== userId) });
      await refreshDerived();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setRemovingId(null);
    }
  }

  function onExpenseCreated(e: ExpenseDetail) {
    setExpenses((prev) => [e, ...prev]);
    setCreatingExpense(false);
    void refreshDerived();
  }

  function onSettled(s: Settlement) {
    setSettlements((prev) => [s, ...prev]);
    setSettleOpen(false);
    void refreshDerived();
  }

  if (loading) {
    return <div className="text-sm text-stone-400">Loading group…</div>;
  }

  if (error || !group) {
    return (
      <div className="max-w-3xl mx-auto">
        <Link
          to="/groups"
          className="inline-flex items-center gap-1 text-sm text-stone-600 hover:text-stone-900 mb-4"
        >
          <ChevronLeftIcon size={14} /> Back to groups
        </Link>
        <Card>
          <p className="text-sm text-rose-700">{error ?? 'Group not found.'}</p>
        </Card>
      </div>
    );
  }

  const myMembership = group.members.find((m) => m.userId === user?.id);
  const myRole = myMembership?.role ?? 'MEMBER';

  return (
    <div className="max-w-7xl mx-auto">
      <PageHeader
        title={group.name}
        description={`${group.members.length} ${
          group.members.length === 1 ? 'member' : 'members'
        } · ${myRole === 'OWNER' ? 'You are the owner' : 'You are a member'}`}
        back={
          <Link
            to="/groups"
            className="inline-flex items-center gap-1 text-sm text-stone-600 hover:text-stone-900"
          >
            <ChevronLeftIcon size={14} /> Groups
          </Link>
        }
        actions={
          <Button
            leading={<PlusIcon size={14} />}
            onClick={() => setCreatingExpense((v) => !v)}
          >
            {creatingExpense ? 'Close' : 'Add expense'}
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)_320px] gap-5">
        <aside className="space-y-5 order-2 lg:order-1">
          <Card>
            <CardHeader title="Members" />
            <MemberList
              members={group.members}
              currentUserId={user?.id ?? ''}
              currentUserRole={myRole}
              onRemove={onRemove}
              removingId={removingId}
            />
            <div className="pt-4 mt-4 border-t border-stone-100">
              <p className="text-sm font-medium text-stone-700 mb-2">Add by email</p>
              <AddMemberForm groupId={group.id} onAdded={setGroup} />
              <p className="mt-2 text-xs text-stone-500">
                The person must already have a SplitSync account.
              </p>
            </div>
          </Card>

          <Card>
            <CardHeader title="Invite link" />
            {invite ? (
              <div className="space-y-2">
                <div className="rounded-lg bg-stone-50 ring-1 ring-stone-200 px-2.5 py-2 text-xs text-stone-700 break-all font-mono">
                  {invite.url}
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  leading={<CopyIcon size={13} />}
                  onClick={onCopyInvite}
                  className="w-full"
                >
                  {copied ? 'Copied!' : 'Copy link'}
                </Button>
              </div>
            ) : (
              <>
                <p className="text-xs text-stone-500 mb-3">
                  Generate a shareable link for anyone with a SplitSync account.
                </p>
                <Button variant="secondary" size="sm" onClick={onCreateInvite} className="w-full">
                  Create invite link
                </Button>
              </>
            )}
          </Card>
        </aside>

        <section className="space-y-5 order-1 lg:order-2 min-w-0">
          {creatingExpense && (
            <Card>
              <h3 className="text-base font-semibold text-stone-900 mb-4 tracking-tight">
                Add an expense
              </h3>
              <ExpenseForm
                groupId={group.id}
                members={group.members}
                currentUserId={user?.id ?? ''}
                onSaved={onExpenseCreated}
                onCancel={() => setCreatingExpense(false)}
              />
            </Card>
          )}

          <Card padding="none">
            <div className="px-5 py-4 border-b border-stone-100">
              <h2 className="text-base font-semibold text-stone-900 tracking-tight">Expenses</h2>
            </div>
            <div className="px-4 py-1">
              {expenses.length === 0 ? (
                <EmptyState
                  icon={<ReceiptIcon size={22} />}
                  title="No expenses yet"
                  description="Add your first expense to start tracking who owes what."
                  action={
                    !creatingExpense && (
                      <Button
                        leading={<PlusIcon size={14} />}
                        onClick={() => setCreatingExpense(true)}
                      >
                        Add an expense
                      </Button>
                    )
                  }
                />
              ) : (
                <ExpenseList
                  expenses={expenses}
                  groupId={group.id}
                  currentUserId={user?.id ?? ''}
                />
              )}
            </div>
          </Card>

          {settlements.length > 0 && (
            <Card padding="none">
              <div className="px-5 py-4 border-b border-stone-100">
                <h2 className="text-base font-semibold text-stone-900 tracking-tight">Settlement history</h2>
              </div>
              <div className="px-4">
                <SettlementHistory settlements={settlements} currentUserId={user?.id ?? ''} />
              </div>
            </Card>
          )}
        </section>

        <aside className="order-3">
          <Card>
            <CardHeader title="Balances" />
            {balances && (
              <BalanceSummary
                balances={balances}
                members={group.members}
                currentUserId={user?.id ?? ''}
                onSettleUp={() => setSettleOpen(true)}
              />
            )}
          </Card>
        </aside>
      </div>

      {balances && (
        <SettleUpModal
          open={settleOpen}
          groupId={group.id}
          members={group.members}
          currentUserId={user?.id ?? ''}
          balances={balances}
          onClose={() => setSettleOpen(false)}
          onSettled={onSettled}
        />
      )}
    </div>
  );
}
