import React from 'react';

interface AISparklesIconProps {
  className?: string;
}

export function AISparklesIcon({ className = 'h-5 w-5' }: AISparklesIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M10 2.75C10.7 8.4 13.1 10.8 18.75 11.5C13.1 12.2 10.7 14.6 10 20.25C9.3 14.6 6.9 12.2 1.25 11.5C6.9 10.8 9.3 8.4 10 2.75Z" />
      <path d="M18.75 1.75C19.05 3.7 19.8 4.45 21.75 4.75C19.8 5.05 19.05 5.8 18.75 7.75C18.45 5.8 17.7 5.05 15.75 4.75C17.7 4.45 18.45 3.7 18.75 1.75Z" />
      <path d="M18.25 16C18.48 17.45 19.05 18.02 20.5 18.25C19.05 18.48 18.48 19.05 18.25 20.5C18.02 19.05 17.45 18.48 16 18.25C17.45 18.02 18.02 17.45 18.25 16Z" />
    </svg>
  );
}
