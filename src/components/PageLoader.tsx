import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface PageLoaderProps {
  fullScreen?: boolean;
  label?: string;
}

export default function PageLoader({
  fullScreen = false,
  label = 'Loading GradePro...',
}: PageLoaderProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      role="status"
      aria-live="polite"
      className={
        fullScreen
          ? 'min-h-screen w-full flex flex-col items-center justify-center bg-slate-50 px-4'
          : 'w-full min-h-[60vh] flex flex-col items-center justify-center py-16 px-4'
      }
    >
      <div className="flex flex-col items-center gap-5">
        <div className="relative flex items-center justify-center w-24 h-24 rounded-3xl bg-white border border-slate-200 shadow-sm">
          <svg
            viewBox="0 0 96 96"
            className="w-16 h-16 overflow-visible"
            aria-hidden="true"
          >
            {/* Subtle base shadow under the book */}
            <ellipse cx="48" cy="76" rx="28" ry="4" fill="#e2e8f0" />

            {/* Book Back Cover / Base */}
            <rect
              x="16"
              y="26"
              width="64"
              height="44"
              rx="6"
              fill="#312e81"
            />

            {/* Left Open Page Block */}
            <motion.path
              d="M20 29 C28 27, 39 28, 48 33 L48 67 C39 63, 28 62, 20 64 Z"
              fill="#eef2ff"
              stroke="#4f46e5"
              strokeWidth="2.5"
              strokeLinejoin="round"
              initial={prefersReducedMotion ? { opacity: 1 } : { scaleX: 0.2, opacity: 0.7 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { scaleX: [0.2, 1, 1, 1], opacity: [0.7, 1, 1, 1] }}
              transition={
                prefersReducedMotion
                  ? undefined
                  : { duration: 2.2, repeat: Infinity, repeatDelay: 0.4, ease: 'easeInOut' }
              }
              style={{ transformOrigin: '48px 48px' }}
            />

            {/* Right Open Page Block */}
            <path
              d="M76 29 C68 27, 57 28, 48 33 L48 67 C57 63, 68 62, 76 64 Z"
              fill="#ffffff"
              stroke="#4f46e5"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />

            {/* Flipping Page 1 */}
            {!prefersReducedMotion && (
              <motion.path
                d="M48 33 C57 28, 68 27, 75 29 L75 64 C68 62, 57 63, 48 67 Z"
                fill="#ffffff"
                stroke="#6366f1"
                strokeWidth="2"
                strokeLinejoin="round"
                style={{ transformOrigin: '48px 50px' }}
                animate={{
                  scaleX: [1, 0.05, -1, -1],
                  opacity: [0, 1, 0.95, 0],
                }}
                transition={{
                  duration: 1.4,
                  delay: 0.15,
                  repeat: Infinity,
                  repeatDelay: 1.2,
                  ease: [0.4, 0, 0.2, 1],
                }}
              />
            )}

            {/* Flipping Page 2 */}
            {!prefersReducedMotion && (
              <motion.path
                d="M48 33 C57 28, 68 27, 75 29 L75 64 C68 62, 57 63, 48 67 Z"
                fill="#f8fafc"
                stroke="#4f46e5"
                strokeWidth="2"
                strokeLinejoin="round"
                style={{ transformOrigin: '48px 50px' }}
                animate={{
                  scaleX: [1, 0.05, -1, -1],
                  opacity: [0, 1, 0.95, 0],
                }}
                transition={{
                  duration: 1.4,
                  delay: 0.45,
                  repeat: Infinity,
                  repeatDelay: 1.2,
                  ease: [0.4, 0, 0.2, 1],
                }}
              />
            )}

            {/* Flipping Page 3 (settles into clean open spread) */}
            {!prefersReducedMotion && (
              <motion.path
                d="M48 33 C57 28, 68 27, 75 29 L75 64 C68 62, 57 63, 48 67 Z"
                fill="#eef2ff"
                stroke="#4f46e5"
                strokeWidth="2"
                strokeLinejoin="round"
                style={{ transformOrigin: '48px 50px' }}
                animate={{
                  scaleX: [1, 0.05, -1, -1],
                  opacity: [0, 1, 1, 0],
                }}
                transition={{
                  duration: 1.4,
                  delay: 0.75,
                  repeat: Infinity,
                  repeatDelay: 1.2,
                  ease: [0.4, 0, 0.2, 1],
                }}
              />
            )}

            {/* Static / Resolved Left & Right Page Lines (subtle) */}
            <path
              d="M25 39 L42 40 M25 46 L42 47 M25 53 L38 54"
              stroke="#c7d2fe"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M54 40 L71 39 M54 47 L71 46 M54 54 L66 53"
              stroke="#e2e8f0"
              strokeWidth="2"
              strokeLinecap="round"
            />

            {/* Spine Center Seam */}
            <line
              x1="48"
              y1="33"
              x2="48"
              y2="68"
              stroke="#4f46e5"
              strokeWidth="2.5"
              strokeLinecap="round"
            />

            {/* Signature GradePro Upward Academic Trend / Check Mark Badge */}
            <motion.g
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.7, y: 6 }}
              animate={
                prefersReducedMotion
                  ? { opacity: [0.85, 1, 0.85] }
                  : {
                      opacity: [0, 0, 1, 1, 0],
                      scale: [0.7, 0.7, 1.05, 1, 0.9],
                      y: [6, 6, 0, 0, -2],
                    }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 1.8, repeat: Infinity }
                  : {
                      duration: 2.6,
                      times: [0, 0.42, 0.62, 0.88, 1],
                      repeat: Infinity,
                      ease: 'easeOut',
                    }
              }
              style={{ transformOrigin: '48px 22px' }}
            >
              <circle cx="48" cy="21" r="11" fill="#10b981" stroke="#ffffff" strokeWidth="2.5" />
              <motion.path
                d="M42.5 22 L46.2 25.5 L53.5 17.5"
                fill="none"
                stroke="#ffffff"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </motion.g>
          </svg>
        </div>

        <div className="text-center space-y-1">
          <div className="flex items-center justify-center gap-1.5">
            <span className="text-lg font-bold tracking-tight text-slate-900">Grade</span>
            <span className="text-lg font-bold tracking-tight text-indigo-600">Pro</span>
          </div>
          {label && (
            <p className="text-xs font-medium text-slate-500 tracking-wide">{label}</p>
          )}
        </div>
      </div>
    </div>
  );
}
