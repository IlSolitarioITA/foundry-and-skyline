import type { ResourceType } from '../config/resources';

export type IconResourceKey = ResourceType | 'money';

interface ResourceIconProps {
  type: IconResourceKey;
  size?: number;
  className?: string;
}

/**
 * Icone SVG grafiche pulite e immediatamente riconoscibili per tutte le risorse
 * grezze, raffinate e valuta ($) — sostituisce i vecchi pallini/rombi anonimi.
 */
export function ResourceIcon({ type, size = 18, className = '' }: ResourceIconProps) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    className: `inline-block shrink-0 ${className}`,
    'aria-hidden': true as const,
  };

  switch (type) {
    case 'wood':
      return (
        <svg {...common}>
          {/* Tronco di legno con anelli di taglio */}
          <path
            d="M4 9.5L15.5 5C17.8 4.4 20 6.5 20 9.5C20 12.2 18.4 14.3 16.5 14.9L5.5 19.2C3.7 19.8 2 18 2 15.2C2 12.5 2.7 10.1 4 9.5Z"
            fill="#8B5A2B"
            stroke="#4A2C12"
            strokeWidth="1.4"
          />
          <path d="M8.5 11.2L14 9.1M9.8 14.8L15.8 12.5" stroke="#5C3818" strokeWidth="1.2" strokeLinecap="round" />
          <ellipse cx="16.4" cy="9.9" rx="3.1" ry="4.5" transform="rotate(-12 16.4 9.9)" fill="#D9A86C" stroke="#5C3818" strokeWidth="1.2" />
          <ellipse cx="16.4" cy="9.9" rx="1.4" ry="2.2" transform="rotate(-12 16.4 9.9)" fill="none" stroke="#9A6633" strokeWidth="1" />
        </svg>
      );

    case 'stone':
      return (
        <svg {...common}>
          {/* Roccia sfaccettata */}
          <polygon points="4,16 6,8 13,5 19,9 20,16 14,19 7,19" fill="#94A3B8" stroke="#334155" strokeWidth="1.4" strokeLinejoin="round" />
          <polygon points="6,8 13,5 14,12 8,13" fill="#CBD5E1" />
          <polygon points="14,12 19,9 20,16 14,19" fill="#64748B" />
        </svg>
      );

    case 'coal':
      return (
        <svg {...common}>
          {/* Pezzo di carbone antracite con riflessi */}
          <polygon points="4,15 7,7 14,5 20,10 18,17 11,19" fill="#272C35" stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round" />
          <polygon points="7,7 14,5 13,11 8,12" fill="#475569" />
          <path d="M10 8.5L13 7.5M14.5 12L17 11" stroke="#94A3B8" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );

    case 'iron':
      return (
        <svg {...common}>
          {/* Minerale di ferro: roccia scura con pepite metalliche argento/ruggine */}
          <polygon points="3.5,15.5 6.5,7 13.5,5 19.5,9.5 19,17 11.5,19.5" fill="#4B5563" stroke="#1F2937" strokeWidth="1.4" strokeLinejoin="round" />
          <polygon points="8,10 11,8.5 12,11.5 9,12.5" fill="#D4A373" stroke="#7C4D2B" strokeWidth="0.8" />
          <polygon points="13.5,11.5 16.8,10.5 17.2,13.8 14,14.5" fill="#CBD5E1" stroke="#64748B" strokeWidth="0.8" />
          <polygon points="8.5,14.5 11.5,14 12,16.8 9,17" fill="#E2E8F0" />
        </svg>
      );

    case 'copper':
      return (
        <svg {...common}>
          {/* Minerale di rame: roccia con venature arancio-rame */}
          <polygon points="3.5,15.5 6.5,7 13.5,5 19.5,9.5 19,17 11.5,19.5" fill="#52525B" stroke="#27272A" strokeWidth="1.4" strokeLinejoin="round" />
          <polygon points="7.5,10 11.2,8 12.2,11.5 8.8,12.5" fill="#FB923C" stroke="#9A3412" strokeWidth="0.8" />
          <polygon points="13.2,11.2 17,10.5 17.5,14 13.8,14.8" fill="#F97316" stroke="#9A3412" strokeWidth="0.8" />
          <polygon points="8.8,14.8 12,14.2 12.4,17 9.2,17.2" fill="#FDBA74" />
        </svg>
      );

    case 'crystal':
      return (
        <svg {...common}>
          {/* Cluster di cristalli azzurri sfaccettati */}
          <polygon points="12,3 15.5,10 14,20 10,20 8.5,10" fill="#38BDF8" stroke="#0369A1" strokeWidth="1.3" strokeLinejoin="round" />
          <polygon points="12,3 15.5,10 12,12 8.5,10" fill="#BAE6FD" />
          <polygon points="6.5,8.5 9.2,13 8.5,20 5,20 4.2,14" fill="#0EA5E9" stroke="#0369A1" strokeWidth="1.2" strokeLinejoin="round" />
          <polygon points="17.8,9 20,14 19,20 15.8,20 15.2,13" fill="#7DD3FC" stroke="#0369A1" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );

    case 'plank':
      return (
        <svg {...common}>
          {/* Assi di legno segate */}
          <rect x="3" y="5.5" width="18" height="5.5" rx="1.2" fill="#E0A96D" stroke="#6B4220" strokeWidth="1.3" />
          <rect x="3" y="13" width="18" height="5.5" rx="1.2" fill="#C98F50" stroke="#6B4220" strokeWidth="1.3" />
          <path d="M6.5 8.2H15.5M8.5 15.7H17.5" stroke="#8C592B" strokeWidth="1.1" strokeLinecap="round" />
          <circle cx="5.2" cy="8.2" r="0.8" fill="#5C3818" />
          <circle cx="18.8" cy="8.2" r="0.8" fill="#5C3818" />
          <circle cx="5.2" cy="15.7" r="0.8" fill="#5C3818" />
          <circle cx="18.8" cy="15.7" r="0.8" fill="#5C3818" />
        </svg>
      );

    case 'iron_ingot':
      return (
        <svg {...common}>
          {/* Lingotto d'acciaio lucido */}
          <polygon points="5.5,15.5 8,8.5 16,8.5 18.5,15.5" fill="#CBD5E1" stroke="#334155" strokeWidth="1.4" strokeLinejoin="round" />
          <polygon points="8,8.5 16,8.5 14.8,11.5 9.2,11.5" fill="#F8FAFC" />
          <polygon points="5.5,15.5 18.5,15.5 17.5,18.2 6.5,18.2" fill="#64748B" stroke="#334155" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );

    case 'copper_ingot':
      return (
        <svg {...common}>
          {/* Lingotto di rame lucido */}
          <polygon points="5.5,15.5 8,8.5 16,8.5 18.5,15.5" fill="#F97316" stroke="#7C2D12" strokeWidth="1.4" strokeLinejoin="round" />
          <polygon points="8,8.5 16,8.5 14.8,11.5 9.2,11.5" fill="#FDBA74" />
          <polygon points="5.5,15.5 18.5,15.5 17.5,18.2 6.5,18.2" fill="#C2410C" stroke="#7C2D12" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );

    case 'money':
      return (
        <svg {...common}>
          {/* Banconota / Moneta $ */}
          <rect x="2.5" y="6" width="19" height="12" rx="2.2" fill="#10B981" stroke="#065F46" strokeWidth="1.4" />
          <rect x="5" y="8.2" width="14" height="7.6" rx="1" fill="#34D399" />
          <circle cx="12" cy="12" r="2.6" fill="#059669" />
          <text x="12" y="13.5" textAnchor="middle" fill="#ECFDF5" fontSize="5" fontWeight="bold" fontFamily="monospace">
            $
          </text>
        </svg>
      );
  }
}
