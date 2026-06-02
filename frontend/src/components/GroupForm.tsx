import { useState, type FormEvent } from 'react';
import * as groupsApi from '../api/groups';
import { extractApiError } from '../api/client';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import type { GroupSummary } from '../types';

type Props = {
  onCreated: (group: GroupSummary) => void;
};

export function GroupForm({ onCreated }: Props) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const group = await groupsApi.createGroup(name.trim());
      setName('');
      onCreated(group);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col sm:flex-row gap-2 sm:items-start">
      <div className="flex-1">
        <Input
          placeholder="e.g. Roommates, Goa trip"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={error ?? undefined}
        />
      </div>
      <Button type="submit" disabled={submitting || !name.trim()}>
        {submitting ? 'Creating…' : 'Create group'}
      </Button>
    </form>
  );
}
