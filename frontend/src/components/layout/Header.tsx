import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { Avatar } from './Avatar';
import { MenuIcon, LogOutIcon } from '../ui/Icons';

type Props = {
  onMenu: () => void;
};

export function Header({ onMenu }: Props) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function onLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <header className="sticky top-0 z-20 h-16 bg-white border-b border-stone-200/70 px-4 lg:px-6 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onMenu}
          aria-label="Open menu"
          className="lg:hidden p-1.5 rounded-md text-stone-700 hover:bg-stone-100"
        >
          <MenuIcon size={18} />
        </button>
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-white flex items-center justify-center font-bold text-sm shadow-sm shadow-emerald-600/30">
            <SplitMark />
          </div>
          <span className="font-bold text-stone-900 tracking-tight text-[15px]">SplitSync</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {user && (
          <div className="flex items-center gap-2.5">
            <Avatar name={user.name} size="sm" />
            <span className="hidden sm:inline text-sm font-medium text-stone-800">{user.name}</span>
          </div>
        )}
        <div className="hidden sm:block h-5 w-px bg-stone-200" aria-hidden />
        <button
          type="button"
          onClick={onLogout}
          aria-label="Log out"
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-sm text-stone-600 hover:bg-stone-100 hover:text-stone-900"
        >
          <LogOutIcon size={15} />
          <span className="hidden sm:inline">Log out</span>
        </button>
      </div>
    </header>
  );
}

// Stylized "split" mark — two halves divided.
function SplitMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <path d="M5 9h14" />
      <path d="M5 15h14" />
    </svg>
  );
}
