import React from 'react';
import { CheckCircle2, AlertCircle, Info, X, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export interface FeedbackState {
  type: 'success' | 'error' | 'info';
  message: string;
}

interface InlineFeedbackProps {
  feedback: FeedbackState | null;
  onDismiss?: () => void;
  className?: string;
}

export function InlineFeedback({ feedback, onDismiss, className = '' }: InlineFeedbackProps) {
  return (
    <AnimatePresence>
      {feedback && (
        <motion.div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18 }}
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : feedback.type === 'error'
              ? 'bg-red-50 text-red-800 border-red-200'
              : 'bg-indigo-50 text-indigo-800 border-indigo-200'
          } ${className}`}
        >
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            {feedback.type === 'success' && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />}
            {feedback.type === 'error' && <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5 sm:mt-0" />}
            {feedback.type === 'info' && <Info className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5 sm:mt-0" />}
            <span className="break-words leading-snug">{feedback.message}</span>
          </div>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss message"
              className="p-1 rounded-lg hover:bg-black/5 transition-colors shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SavedBadge({ show, label = 'Saved' }: { show: boolean; label?: string }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.span
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.9 }}
          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md"
        >
          <Check className="h-3 w-3" />
          <span>{label}</span>
        </motion.span>
      )}
    </AnimatePresence>
  );
}
