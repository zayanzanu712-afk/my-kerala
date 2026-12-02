import React from 'react';

interface LittleKeralaLogoProps {
  variant?: 'hero' | 'compact';
  showTagline?: boolean;
  className?: string;
}

export const LittleKeralaLogo: React.FC<LittleKeralaLogoProps> = ({
  variant = 'hero',
  showTagline = false,
  className = '',
}) => {
  const isCompact = variant === 'compact';

  return (
    <div className={`inline-flex items-center gap-2.5 sm:gap-3 ${className}`}>
      <svg
        viewBox="0 0 64 64"
        className={isCompact ? 'w-8 h-8 shrink-0' : 'w-11 h-11 sm:w-12 sm:h-12 shrink-0'}
        aria-label="MY KERALA Logo"
      >
        <defs>
          <linearGradient id="lkBadgeBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#065F46" />
            <stop offset="55%" stopColor="#0F766E" />
            <stop offset="100%" stopColor="#0B3B49" />
          </linearGradient>
          <linearGradient id="lkGold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="55%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
          <linearGradient id="lkWave" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#5EEAD4" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
        </defs>

        {/* Hexagonal Modern Gaming Emblem */}
        <path
          d="M32 3 L57 17.5 V46.5 L32 61 L7 46.5 V17.5 Z"
          fill="url(#lkBadgeBg)"
          stroke="url(#lkGold)"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />

        {/* Golden Rising Sun */}
        <circle cx="32" cy="24" r="10.5" fill="url(#lkGold)" opacity="0.95" />

        {/* Stylized Kerala Coconut Palm Silhouette */}
        <path
          d="M31.5 43 C31.5 34, 33 27, 35 21"
          stroke="#062822"
          strokeWidth="3.2"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M35 21 C29 17, 22 18, 17 22 C22 21.5, 28 21, 35 21 Z"
          fill="#062822"
        />
        <path
          d="M35 21 C31 14, 24 12, 19 14 C24 15.5, 30 17.5, 35 21 Z"
          fill="#062822"
        />
        <path
          d="M35 21 C41 16, 47 17, 51 21 C46 20.5, 41 20.5, 35 21 Z"
          fill="#062822"
        />
        <path
          d="M35 21 C39 14, 45 12, 49 14 C44 15.5, 39 17.5, 35 21 Z"
          fill="#062822"
        />

        {/* Backwater Ripples */}
        <path
          d="M15 44 C23 39.5, 41 48.5, 49 43.5"
          stroke="url(#lkWave)"
          strokeWidth="3.2"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M20 50 C27 46.5, 38 53, 44 49.5"
          stroke="#FDE68A"
          strokeWidth="2.2"
          strokeLinecap="round"
          fill="none"
          opacity="0.9"
        />
      </svg>

      <div className="min-w-0">
        <div
          className={`font-extrabold tracking-tight leading-none text-white whitespace-nowrap ${
            isCompact ? 'text-sm sm:text-base' : 'text-2xl sm:text-3xl'
          }`}
        >
          MY <span className="text-amber-300">KERALA</span>
        </div>
        {showTagline && (
          <p className="text-xs sm:text-sm text-amber-100/90 font-medium mt-1">
            Your World. Your Friends. Your Adventure.
          </p>
        )}
      </div>
    </div>
  );
};
