import { Avatar } from './layout/Avatar';
import type { GroupMember, GroupRole } from '../types';

type Props = {
  members: GroupMember[];
  currentUserId: string;
  currentUserRole: GroupRole;
  onRemove: (userId: string) => void;
  removingId?: string | null;
};

export function MemberList({ members, currentUserId, currentUserRole, onRemove, removingId }: Props) {
  return (
    <ul className="space-y-1">
      {members.map((m) => {
        const isSelf = m.userId === currentUserId;
        const canRemove = isSelf || currentUserRole === 'OWNER';
        return (
          <li key={m.userId} className="flex items-center gap-3 py-2">
            <Avatar name={m.user.name} size="md" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-semibold text-stone-900 truncate">{m.user.name}</p>
                {isSelf && <span className="text-xs font-normal text-stone-500">(you)</span>}
                {m.role === 'OWNER' && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700">
                    OWNER
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-500 truncate">{m.user.email}</p>
            </div>
            {canRemove && (
              <button
                type="button"
                onClick={() => onRemove(m.userId)}
                disabled={removingId === m.userId}
                className="text-xs font-medium text-stone-400 hover:text-rose-600 disabled:opacity-50 transition-colors"
              >
                {removingId === m.userId ? 'Removing…' : isSelf ? 'Leave' : 'Remove'}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
