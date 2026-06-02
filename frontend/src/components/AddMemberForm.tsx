import { useState, type FormEvent } from 'react';
import * as groupsApi from '../api/groups';
import { extractApiError } from '../api/client';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import type { GroupDetail } from '../types';

type Props = {
  groupId: string;
  onAdded: (group: GroupDetail) => void;
};

export function AddMemberForm({ groupId, onAdded }: Props) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const group = await groupsApi.addMember(groupId, email.trim());
      setEmail('');
      onAdded(group);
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
          type="email"
          placeholder="member@example.com"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={error ?? undefined}
        />
      </div>
      <Button type="submit" variant="secondary" disabled={submitting || !email.trim()}>
        {submitting ? 'Adding…' : 'Add'}
      </Button>
    </form>
  );
}
