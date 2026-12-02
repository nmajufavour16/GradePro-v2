import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface PageLoaderProps {
  fullScreen?: boolean;
  label?: string;
}

const LEFT_PAGE_PATH =
  'M 11.8 13.4 C 16.4 13.4, 20.6 13.9, 24 16.8 L 24 33.4 C 20.6 31.3, 16.4 31, 11.8 31 C 10.7 31, 10 30.3, 10 29.2 L 10 15.2 C 10 14.1, 10.7 13.4, 11.8 13.4 Z';
const RIGHT_PAGE_PATH =
  'M 36.2 13.4 C 31.6 13.4, 27.4 13.9, 24 16.8 L 24 33.4 C 27.4 31.3, 31.6 31, 36.2 31 C 37.3 31, 38 30.3, 38 29.2 L 38 15.2 C 38 14.1, 37.3 13.4, 36.2 13.4 Z';
const FLIPPING_PAGE_PATH =
  'M 24 16.8 C 27.4 13.9, 31.6 13.4, 36.2 13.4 C 37.3 13.4, 38 14.1, 38 15.2 L 38 29.2 C 38 30.3, 37.3 31, 36.2 31 C 31.6 31, 27.4 31.3, 24 33.4 Z';

export default function PageLoader({
  fullScreen = false,
  label = '',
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
      <div className="flex flex-col items-center gap-4">
        <div className="relative flex items-center justify-center w-24 h-24 rounded-full bg-white border border-slate-200/90 shadow-sm overflow-hidden">
          {/* Book-opening + page-flipping phase styled directly to match favicon.svg */}
          {!prefersReducedMotion && (
            <motion.svg
              viewBox="0 0 48 48"
              className="absolute inset-0 m-auto w-20 h-20"
              aria-hidden="true"
              animate={{
                opacity: [1, 1, 1, 0, 0, 1],
              }}
              transition={{
                duration: 2.8,
                times: [0, 0.45, 0.56, 0.64, 0.94, 1],
                repeat: Infinity,
                ease: 'easeInOut',
              }}
            >
              {/* Left open cover & page */}
              <motion.path
                d={LEFT_PAGE_PATH}
                fill="#ffffff"
                stroke="#5b3fd6"
                strokeWidth="2.8"
                strokeLinejoin="round"
                style={{ transformOrigin: '24px 24px' }}
                animate={{
                  scaleX: [0.18, 1, 1, 1],
                  opacity: [0.5, 1, 1, 1],
                }}
                transition={{
                  duration: 2.8,
                  times: [0, 0.16, 0.7, 1],
                  repeat: Infinity,
                  ease: 'easeOut',
                }}
              />

              {/* Right open cover & page */}
              <motion.path
                d={RIGHT_PAGE_PATH}
                fill="#ffffff"
                stroke="#5b3fd6"
                strokeWidth="2.8"
                strokeLinejoin="round"
                style={{ transformOrigin: '24px 24px' }}
                animate={{
                  scaleX: [0.18, 1, 1, 1],
                  opacity: [0.5, 1, 1, 1],
                }}
                transition={{
                  duration: 2.8,
                  times: [0, 0.16, 0.7, 1],
                  repeat: Infinity,
                  ease: 'easeOut',
                }}
              />

              {/* Flipping page 1 */}
              <motion.path
                d={FLIPPING_PAGE_PATH}
                fill="#ffffff"
                stroke="#6547dd"
                strokeWidth="2.2"
                strokeLinejoin="round"
                style={{ transformOrigin: '24px 24px' }}
                animate={{
                  scaleX: [1, 0.08, -1, -1],
                  opacity: [0, 1, 0.95, 0],
                }}
                transition={{
                  duration: 0.75,
                  delay: 0.18,
                  repeat: Infinity,
                  repeatDelay: 2.05,
                  ease: [0.4, 0, 0.2, 1],
                }}
              />

              {/* Flipping page 2 */}
              <motion.path
                d={FLIPPING_PAGE_PATH}
                fill="#f8fafc"
                stroke="#5b3fd6"
                strokeWidth="2.2"
                strokeLinejoin="round"
                style={{ transformOrigin: '24px 24px' }}
                animate={{
                  scaleX: [1, 0.08, -1, -1],
                  opacity: [0, 1, 0.95, 0],
                }}
                transition={{
                  duration: 0.75,
                  delay: 0.42,
                  repeat: Infinity,
                  repeatDelay: 2.05,
                  ease: [0.4, 0, 0.2, 1],
                }}
              />

              {/* Flipping page 3 */}
              <motion.path
                d={FLIPPING_PAGE_PATH}
                fill="#eef2ff"
                stroke="#6547dd"
                strokeWidth="2.2"
                strokeLinejoin="round"
                style={{ transformOrigin: '24px 24px' }}
                animate={{
                  scaleX: [1, 0.08, -1, -1],
                  opacity: [0, 1, 1, 0],
                }}
                transition={{
                  duration: 0.75,
                  delay: 0.66,
                  repeat: Infinity,
                  repeatDelay: 2.05,
                  ease: [0.4, 0, 0.2, 1],
                }}
              />

              {/* Central spine & bottom notch matching favicon.svg */}
              <line
                x1="24"
                y1="16.4"
                x2="24"
                y2="35.6"
                stroke="#5b3fd6"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            </motion.svg>
          )}

          {/* Resolved GradePro favicon.svg icon revealed as pages settle */}
          <motion.img
            src="/favicon.svg"
            alt="GradePro"
            className="w-20 h-20 object-contain select-none"
            animate={
              prefersReducedMotion
                ? { opacity: [0.75, 1, 0.75] }
                : {
                    opacity: [0, 0, 1, 1, 0],
                    scale: [0.92, 0.96, 1.03, 1, 0.94],
                  }
            }
            transition={
              prefersReducedMotion
                ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }
                : {
                    duration: 2.8,
                    times: [0, 0.48, 0.62, 0.88, 1],
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }
            }
          />
        </div>

        <div className="text-center space-y-1">
          <div className="flex items-center justify-center gap-0.5 font-display">
            <span className="text-lg font-bold tracking-tight text-slate-900">GradePro</span>
            <span className="text-lg font-bold tracking-tight text-[#6547dd]">+</span>
          </div>
          {label && (
            <p className="text-xs font-medium text-slate-500 tracking-wide">{label}</p>
          )}
        </div>
      </div>
    </div>
  );
}
