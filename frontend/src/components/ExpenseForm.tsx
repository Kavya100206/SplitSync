import { useMemo, useState, type FormEvent } from 'react';
import * as expensesApi from '../api/expenses';
import { extractApiError } from '../api/client';
import { bpsToPercent, percentToBps, shareToWeight } from '../lib/money';
import {
  formatCurrency,
  paiseToRupees,
  rupeesToPaise,
} from '../lib/currency';
import { resolveSplits, SplitError } from '../lib/splits';
import { Button } from './ui/Button';
import { Input, inputClass } from './ui/Input';
import { Select } from './ui/Select';
import type { ExpenseDetail, GroupMember, SplitType } from '../types';

type Props = {
  groupId: string;
  members: GroupMember[];
  currentUserId: string;
  initial?: ExpenseDetail;
  onSaved: (expense: ExpenseDetail) => void;
  onCancel?: () => void;
};

type ParticipantState = { selected: boolean; rawText: string };

const SPLIT_LABELS: Record<SplitType, string> = {
  EQUAL: 'Equal',
  UNEQUAL: 'Unequal',
  PERCENTAGE: 'Percent',
  SHARE: 'Share',
};

function initialAmountText(initial?: ExpenseDetail) {
  return initial ? paiseToRupees(initial.amount) : '';
}

function initialParticipants(members: GroupMember[], initial?: ExpenseDetail): Record<string, ParticipantState> {
  const map: Record<string, ParticipantState> = {};
  for (const m of members) {
    const split = initial?.splits.find((s) => s.userId === m.userId);
    const selected = initial ? !!split : true;
    let rawText = '';
    if (split && initial) {
      if (initial.splitType === 'UNEQUAL' && split.rawValue != null) rawText = paiseToRupees(split.rawValue);
      else if (initial.splitType === 'PERCENTAGE' && split.rawValue != null) rawText = bpsToPercent(split.rawValue);
      else if (initial.splitType === 'SHARE' && split.rawValue != null) rawText = String(split.rawValue);
    }
    map[m.userId] = { selected, rawText };
  }
  return map;
}

export function ExpenseForm({ groupId, members, currentUserId, initial, onSaved, onCancel }: Props) {
  const [description, setDescription] = useState(initial?.description ?? '');
  const [amountText, setAmountText] = useState(initialAmountText(initial));
  const [paidById, setPaidById] = useState(initial?.paidById ?? currentUserId);
  const [splitType, setSplitType] = useState<SplitType>(initial?.splitType ?? 'EQUAL');
  const [participants, setParticipants] = useState<Record<string, ParticipantState>>(() =>
    initialParticipants(members, initial),
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const amountCents = useMemo(() => {
    if (!amountText.trim()) return null;
    try {
      return rupeesToPaise(amountText);
    } catch {
      return null;
    }
  }, [amountText]);

  const participantInputs = useMemo(() => {
    return members
      .filter((m) => participants[m.userId]?.selected)
      .map((m) => {
        const ps = participants[m.userId];
        let rawValue: number | undefined;
        try {
          if (splitType === 'UNEQUAL') rawValue = ps.rawText ? rupeesToPaise(ps.rawText) : undefined;
          else if (splitType === 'PERCENTAGE') rawValue = ps.rawText ? percentToBps(ps.rawText) : undefined;
          else if (splitType === 'SHARE') rawValue = ps.rawText ? shareToWeight(ps.rawText) : undefined;
        } catch {
          rawValue = undefined;
        }
        return { userId: m.userId, rawValue };
      });
  }, [members, participants, splitType]);

  const preview = useMemo(() => {
    if (amountCents == null || amountCents <= 0) return { error: 'Enter an amount.' };
    if (participantInputs.length === 0) return { error: 'Select at least one participant.' };
    if (splitType !== 'EQUAL' && participantInputs.some((p) => p.rawValue == null)) {
      return { error: 'Enter a value for each selected participant.' };
    }
    try {
      const rows = resolveSplits({ amount: amountCents, splitType, participants: participantInputs });
      return { rows };
    } catch (e) {
      return { error: e instanceof SplitError ? e.message : 'Invalid splits.' };
    }
  }, [amountCents, splitType, participantInputs]);

  function toggleSelected(userId: string) {
    setParticipants((prev) => ({
      ...prev,
      [userId]: { ...prev[userId], selected: !prev[userId].selected },
    }));
  }

  function setRawText(userId: string, text: string) {
    setParticipants((prev) => ({
      ...prev,
      [userId]: { ...prev[userId], rawText: text },
    }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if ('error' in preview) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      const input = {
        description: description.trim(),
        amount: amountCents!,
        paidById,
        splitType,
        participants: participantInputs.map((p) => ({
          userId: p.userId,
          ...(p.rawValue != null ? { rawValue: p.rawValue } : {}),
        })),
      };
      const saved = initial
        ? await expensesApi.updateExpense(initial.id, input)
        : await expensesApi.createExpense(groupId, input);
      onSaved(saved);
    } catch (err) {
      setSubmitError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  }

  const previewRows = 'rows' in preview ? preview.rows : null;

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-3">
          <Input
            label="Description"
            type="text"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Dinner at Goa"
          />
        </div>
        <Input
          label="Amount"
          type="text"
          inputMode="decimal"
          required
          value={amountText}
          onChange={(e) => setAmountText(e.target.value)}
          placeholder="0.00"
        />
        <Select
          label="Paid by"
          value={paidById}
          onChange={(e) => setPaidById(e.target.value)}
          className="sm:col-span-2"
        >
          {members.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.user.name}
              {m.userId === currentUserId ? ' (you)' : ''}
            </option>
          ))}
        </Select>
      </div>

      <div>
        <span className="block text-sm font-medium text-stone-700 mb-2">Split type</span>
        <div className="inline-flex rounded-full bg-stone-100 p-1">
          {(Object.keys(SPLIT_LABELS) as SplitType[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setSplitType(t)}
              className={`px-4 h-8 text-xs font-semibold rounded-full transition-all ${
                splitType === t
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-stone-500 hover:text-stone-900'
              }`}
            >
              {SPLIT_LABELS[t]}
            </button>
          ))}
        </div>
      </div>

      <div>
        <span className="block text-sm font-medium text-stone-700 mb-2">Participants</span>
        <ul className="divide-y divide-stone-100 ring-1 ring-stone-200 rounded-xl bg-white overflow-hidden">
          {members.map((m) => {
            const ps = participants[m.userId];
            const row = previewRows?.find((r) => r.userId === m.userId);
            return (
              <li key={m.userId} className={`flex items-center gap-3 px-4 py-3 ${ps.selected ? 'bg-white' : 'bg-stone-50/60'}`}>
                <input
                  type="checkbox"
                  checked={ps.selected}
                  onChange={() => toggleSelected(m.userId)}
                  className="h-4 w-4 rounded border-stone-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span className="flex-1 text-sm text-stone-800 truncate">
                  {m.user.name}
                  {m.userId === currentUserId && <span className="ml-1 text-xs text-stone-500">(you)</span>}
                </span>

                {ps.selected && splitType !== 'EQUAL' && (
                  <input
                    type="text"
                    inputMode={splitType === 'SHARE' ? 'numeric' : 'decimal'}
                    placeholder={splitType === 'UNEQUAL' ? '0.00' : splitType === 'PERCENTAGE' ? '%' : 'shares'}
                    value={ps.rawText}
                    onChange={(e) => setRawText(m.userId, e.target.value)}
                    className={`${inputClass} h-8 w-20 text-right`}
                  />
                )}

                <span className="w-24 text-right text-sm tabular-nums font-semibold text-stone-700">
                  {ps.selected && row ? formatCurrency(row.amountOwed) : '—'}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="text-sm">
        {'error' in preview ? (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 ring-1 ring-amber-200 text-amber-800">
            {preview.error}
          </div>
        ) : (
          <p className="text-stone-500">
            Splits sum to{' '}
            <span className="font-semibold text-stone-700 tabular-nums">
              {formatCurrency(previewRows!.reduce((s, r) => s + r.amountOwed, 0))}
            </span>{' '}
            — matches total.
          </p>
        )}
      </div>

      {submitError && (
        <div className="rounded-lg bg-rose-50 ring-1 ring-rose-200 px-3 py-2 text-sm text-rose-700">
          {submitError}
        </div>
      )}

      <div className="flex items-center gap-2 pt-1">
        <Button type="submit" disabled={submitting || 'error' in preview}>
          {submitting ? 'Saving…' : initial ? 'Save changes' : 'Add expense'}
        </Button>
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
