import React from 'react';

interface MedBridgeLogoProps {
  variant?: 'dark' | 'light';
  showTagline?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Brand mark for MEDBRIDGE: two interconnected clinical nodes bridged by a teal pathway.
 */
export const MedBridgeLogo: React.FC<MedBridgeLogoProps> = ({
  variant = 'dark',
  showTagline = false,
  size = 'md',
}) => {
  const iconSizes = {
    sm: 'h-8 w-8',
    md: 'h-9 w-9',
    lg: 'h-11 w-11',
  };

  const textSizes = {
    sm: 'text-base',
    md: 'text-lg',
    lg: 'text-xl',
  };

  const wordmarkColor = variant === 'light' ? 'text-white' : 'text-[#0A1628]';
  const taglineColor = variant === 'light' ? 'text-[#A7F3D0]' : 'text-[#0F766E]';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconSizes[size]} shrink-0`}
        aria-hidden="true"
      >
        <rect
          width="40"
          height="40"
          rx="10"
          fill={variant === 'light' ? '#0F766E' : '#0A1628'}
        />
        {/* Bridge arc connecting two facility nodes */}
        <path
          d="M11 23C11 16.9249 15.0294 12 20 12C24.9706 12 29 16.9249 29 23"
          stroke="#6EE7B7"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Baseline supply pathway */}
        <path
          d="M11 25.5H29"
          stroke="#14B8A6"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeDasharray="2 3"
        />
        {/* Left node */}
        <circle cx="11" cy="25.5" r="3.5" fill="#FFFFFF" />
        {/* Right node */}
        <circle cx="29" cy="25.5" r="3.5" fill="#D1FAE5" />
        {/* Apex medical cross node */}
        <circle cx="20" cy="12" r="4" fill="#0F766E" stroke="#A7F3D0" strokeWidth="1.5" />
        <path
          d="M20 10.2V13.8M18.2 12H21.8"
          stroke="#FFFFFF"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      <div className="flex flex-col leading-none">
        <span
          className={`font-display font-bold tracking-tight ${textSizes[size]} ${wordmarkColor}`}
        >
          MED<span className={variant === 'light' ? 'text-[#6EE7B7]' : 'text-[#0F766E]'}>BRIDGE</span>
        </span>
        {showTagline && (
          <span className={`mt-0.5 text-[10px] font-semibold tracking-widest uppercase ${taglineColor}`}>
            Predict. Connect. Deliver.
          </span>
        )}
      </div>
    </div>
  );
};
