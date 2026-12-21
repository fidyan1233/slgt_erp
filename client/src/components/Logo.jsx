
import { useId } from 'react';

// SLGT logo: gradient rounded square + S mark + wordmark
export default function Logo({ size = 40, showText = true }) {
  const gradientId = `slgt-grad-${useId().replace(/:/g, '')}`;

  return (
    <div className="logo">
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        role="img"
        aria-label="SLGT"
      >
        <defs>
          <linearGradient
            id={gradientId}
            x1="0"
            y1="0"
            x2="1"
            y2="1"
          >
            <stop offset="0" stopColor="#3b82f6" />
            <stop offset="1" stopColor="#7c3aed" />
          </linearGradient>
        </defs>

        <rect
          width="40"
          height="40"
          rx="11"
          fill={`url(#${gradientId})`}
        />

        <path
          d="M28 10 H16 a5 5 0 0 0 0 10 H24 a5 5 0 0 1 0 10 H12"
          fill="none"
          stroke="#fff"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {showText && (
        <div className="logo-text">
          <strong>SLGT</strong>
          <span>Parts Inventory</span>
        </div>
      )}
    </div>
  );
}
