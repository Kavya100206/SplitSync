import { useMemo, useState, type FormEvent } from 'react';
import * as settlementsApi from '../api/settlements';
import { extractApiError } from '../api/client';
import { formatCurrency, paiseToRupees, rupeesToPaise } from '../lib/currency';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Select } from './ui/Select';
import type { Balances, GroupMember, Settlement } from '../types';

type Props = {
  open: boolean;
  groupId: string;
  members: GroupMember[];
  currentUserId: string;
  balances: Balances;
  onClose: () => void;
  onSettled: (settlement: Settlement) => void;
};

export function SettleUpModal({
  open,
  groupId,
  members,
  currentUserId,
  balances,
  onClose,
  onSettled,
}: Props) {
  const myBiggestDebt = useMemo(() => {
    const debts = balances.pairwise.filter((p) => p.from === currentUserId);
    if (debts.length === 0) return null;
    return debts.reduce((max, d) => (d.amount > max.amount ? d : max));
  }, [balances, currentUserId]);

  const otherMembers = members.filter((m) => m.userId !== currentUserId);

  const [fromUserId, setFromUserId] = useState(currentUserId);
  const [toUserId, setToUserId] = useState(myBiggestDebt?.to ?? otherMembers[0]?.userId ?? '');
  const [amountText, setAmountText] = useState(
    myBiggestDebt ? paiseToRupees(myBiggestDebt.amount) : '',
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const amountCents = useMemo(() => {
    if (!amountText.trim()) return null;
    try {
      return rupeesToPaise(amountText);
    } catch {
      return null;
    }
  }, [amountText]);

  const valid =
    fromUserId &&
    toUserId &&
    fromUserId !== toUserId &&
    amountCents != null &&
    amountCents > 0;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setError(null);
    setSubmitting(true);
    try {
      const created = await settlementsApi.createSettlement(groupId, {
        fromUserId,
        toUserId,
        amount: amountCents!,
      });
      onSettled(created);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Settle up">
      <form onSubmit={onSubmit} className="space-y-4">
        <Select
          label="From"
          value={fromUserId}
          onChange={(e) => setFromUserId(e.target.value)}
        >
          {members.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.user.name}
              {m.userId === currentUserId ? ' (you)' : ''}
            </option>
          ))}
        </Select>

        <Select label="To" value={toUserId} onChange={(e) => setToUserId(e.target.value)}>
          {members
            .filter((m) => m.userId !== fromUserId)
            .map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.user.name}
                {m.userId === currentUserId ? ' (you)' : ''}
              </option>
            ))}
        </Select>

        <Input
          label="Amount"
          type="text"
          inputMode="decimal"
          required
          value={amountText}
          onChange={(e) => setAmountText(e.target.value)}
          placeholder="0.00"
          hint={
            amountCents != null && amountCents > 0
              ? `Records ${formatCurrency(amountCents)} paid ${
                  fromUserId === currentUserId ? 'by you' : `by ${members.find((m) => m.userId === fromUserId)?.user.name}`
                } to ${
                  toUserId === currentUserId ? 'you' : members.find((m) => m.userId === toUserId)?.user.name
                }.`
              : undefined
          }
        />

        {error && (
          <div className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          <Button type="submit" disabled={submitting || !valid}>
            {submitting ? 'Saving…' : 'Record payment'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}
