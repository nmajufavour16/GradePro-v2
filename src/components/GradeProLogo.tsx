import React from 'react';

interface GradeProLogoProps {
  className?: string;
  compact?: boolean;
}

export function GradeProLogo({ className = 'h-8', compact = false }: GradeProLogoProps) {
  if (compact) {
    return (
      <img
        key="compact"
        src="/favicon.svg"
        alt="GradePro"
        className={`aspect-square object-contain select-none shrink-0 ${className}`}
      />
    );
  }

  return (
    <img
      key="full"
      src="/logo.svg"
      alt="GradePro"
      className={`w-auto object-contain select-none shrink-0 ${className}`}
    />
  );
}
