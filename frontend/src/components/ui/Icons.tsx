import type { SVGProps } from 'react';

type Props = SVGProps<SVGSVGElement> & { size?: number };

function svgProps({ size = 16, className, ...rest }: Props) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    ...rest,
  };
}

export const HomeIcon = (p: Props) => (
  <svg {...svgProps(p)}>
    <path d="M3 9.5 12 3l9 6.5V21H3z" />
    <path d="M9 21v-9h6v9" />
  </svg>
);

export const UsersIcon = (p: Props) => (
  <svg {...svgProps(p)}>
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

export const ScaleIcon = (p: Props) => (
  <svg {...svgProps(p)}>
    <path d="M12 3v18" />
    <path d="M5 7h14" />
    <path d="M5 7 2 14a3 3 0 0 0 6 0L5 7z" />
    <path d="M19 7l-3 7a3 3 0 0 0 6 0l-3-7z" />
  </svg>
);

export const ArrowRightLeftIcon = (p: Props) => (
  <svg {...svgProps(p)}>
    <path d="m17 3 4 4-4 4" />
    <path d="M3 7h18" />
    <path d="m7 21-4-4 4-4" />
    <path d="M21 17H3" />
  </svg>
);

export const UserIcon = (p: Props) => (
  <svg {...svgProps(p)}>
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

export const PlusIcon = (p: Props) => (
  <svg {...svgProps(p)}>
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </svg>
);

export const MenuIcon = (p: Props) => (
  <svg {...svgProps(p)}>
    <path d="M3 6h18" />
    <path d="M3 12h18" />
    <path d="M3 18h18" />
  </svg>
);

export const CloseIcon = (p: Props) => (
  <svg {...svgProps(p)}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
);

export const ChevronRightIcon = (p: Props) => (
  <svg {...svgProps(p)}>
    <path d="m9 18 6-6-6-6" />
  </svg>
);

export const ChevronLeftIcon = (p: Props) => (
  <svg {...svgProps(p)}>
    <path d="m15 18-6-6 6-6" />
  </svg>
);

export const ReceiptIcon = (p: Props) => (
  <svg {...svgProps(p)}>
    <path d="M4 2v20l3-2 3 2 3-2 3 2 3-2 3 2V2l-3 2-3-2-3 2-3-2-3 2-3-2z" />
    <path d="M8 8h8" />
    <path d="M8 12h8" />
    <path d="M8 16h5" />
  </svg>
);

export const HandCoinsIcon = (p: Props) => (
  <svg {...svgProps(p)}>
    <circle cx="8" cy="8" r="6" />
    <path d="M18.09 10.37A6 6 0 1 1 10.34 18" />
    <path d="M7 6h1v4" />
    <path d="m16.71 13.88.7.71-2.82 2.82" />
  </svg>
);

export const InboxIcon = (p: Props) => (
  <svg {...svgProps(p)}>
    <path d="M22 12h-6l-2 3h-4l-2-3H2" />
    <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
  </svg>
);

export const LogOutIcon = (p: Props) => (
  <svg {...svgProps(p)}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <path d="m16 17 5-5-5-5" />
    <path d="M21 12H9" />
  </svg>
);

export const CopyIcon = (p: Props) => (
  <svg {...svgProps(p)}>
    <rect x="9" y="9" width="13" height="13" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

export const SearchIcon = (p: Props) => (
  <svg {...svgProps(p)}>
    <circle cx="11" cy="11" r="7" />
    <path d="m21 21-4.3-4.3" />
  </svg>
);

export const TrendingUpIcon = (p: Props) => (
  <svg {...svgProps(p)}>
    <path d="m3 17 6-6 4 4 8-8" />
    <path d="M14 7h7v7" />
  </svg>
);

export const TrendingDownIcon = (p: Props) => (
  <svg {...svgProps(p)}>
    <path d="m3 7 6 6 4-4 8 8" />
    <path d="M21 17h-7v-7" />
  </svg>
);
