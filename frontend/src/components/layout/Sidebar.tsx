import { NavLink } from 'react-router-dom';
import {
  HomeIcon,
  UsersIcon,
  ScaleIcon,
  ArrowRightLeftIcon,
  UserIcon,
  CloseIcon,
} from '../ui/Icons';

type Props = {
  open: boolean;
  onClose: () => void;
};

const NAV = [
  { to: '/', label: 'Dashboard', icon: HomeIcon, exact: true },
  { to: '/groups', label: 'Groups', icon: UsersIcon, exact: false },
  { to: '/balances', label: 'Balances', icon: ScaleIcon, exact: true },
  { to: '/settlements', label: 'Settlements', icon: ArrowRightLeftIcon, exact: true },
  { to: '/profile', label: 'Profile', icon: UserIcon, exact: true },
];

function NavItem({
  to,
  label,
  Icon,
  exact,
  onNavigate,
}: {
  to: string;
  label: string;
  Icon: typeof HomeIcon;
  exact: boolean;
  onNavigate: () => void;
}) {
  return (
    <NavLink
      to={to}
      end={exact}
      onClick={onNavigate}
      className={({ isActive }) =>
        `flex items-center gap-3 px-3 h-10 rounded-lg text-sm transition-colors ${
          isActive
            ? 'bg-emerald-50 text-emerald-800 font-semibold'
            : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <Icon size={17} className={isActive ? 'text-emerald-600' : 'text-stone-400'} />
          <span>{label}</span>
        </>
      )}
    </NavLink>
  );
}

export function Sidebar({ open, onClose }: Props) {
  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-stone-900/40 lg:hidden"
          onClick={onClose}
          aria-hidden
        />
      )}

      <aside
        className={`fixed lg:sticky top-0 lg:top-16 left-0 z-40 lg:z-0 w-60 h-screen lg:h-[calc(100vh-4rem)] bg-white border-r border-stone-200/70 shrink-0 transform transition-transform ${
          open ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-stone-200/70 lg:hidden">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-400 to-emerald-600 text-white flex items-center justify-center">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M5 9h14" />
                <path d="M5 15h14" />
              </svg>
            </div>
            <span className="font-bold text-stone-900 tracking-tight">SplitSync</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="p-1 rounded text-stone-500 hover:bg-stone-100"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="px-3 py-4">
          <nav className="space-y-1">
            {NAV.map((item) => (
              <NavItem
                key={item.to}
                to={item.to}
                label={item.label}
                Icon={item.icon}
                exact={item.exact}
                onNavigate={onClose}
              />
            ))}
          </nav>
        </div>
      </aside>
    </>
  );
}
