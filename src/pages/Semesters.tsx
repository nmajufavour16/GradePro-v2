import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import { calculateGPA } from '../utils/gpa';
import { generateCurriculum } from '../utils/ai';
import { Plus, Trash2, ChevronRight, BookOpen, Sparkles, Loader2 as LoaderIcon, FileUp } from 'lucide-react';
import TranscriptScanner from '../components/TranscriptScanner';
import { motion, AnimatePresence } from 'motion/react';
import { SemestersSkeleton } from '../components/Skeletons';
import { InlineFeedback, FeedbackState } from '../components/InlineFeedback';

export default function Semesters() {
  const { user, profile } = useAuth();
  const { semesters, courses, loading: dataLoading, addSemester, deleteSemester } = useData();
  const [isAdding, setIsAdding] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [level, setLevel] = useState('100L');
  const [name, setName] = useState('First Semester');

  if (dataLoading) {
    return <SemestersSkeleton />;
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFeedback(null);
    try {
      await addSemester({ level, name });
      setIsAdding(false);
      setLevel('100L');
      setName('First Semester');
      setFeedback({ type: 'success', message: `${level} ${name} added.` });
    } catch (error) {
      console.error('Error adding semester:', error);
      setFeedback({ type: 'error', message: 'Failed to add semester. Please try again.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAutoGenerate = async () => {
    if (!profile || !user) return;

    setIsGenerating(true);
    setFeedback(null);
    try {
      await generateCurriculum(
        profile.institution || 'University',
        profile.department || 'Department',
        level,
        user.uid,
        profile.gradingScale ?? 5.0
      );
      setIsAdding(false);
      setFeedback({ type: 'success', message: `Generated ${level} curriculum.` });
    } catch (error) {
      console.error('Error auto-generating curriculum:', error);
      setFeedback({ type: 'error', message: 'Failed to generate curriculum. Please try again.' });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDeleteSemester = async (id: string) => {
    setDeletingId(id);
    setFeedback(null);
    try {
      await deleteSemester(id);
      setFeedback({ type: 'success', message: 'Semester deleted.' });
    } catch (error) {
      console.error('Error deleting semester:', error);
      setFeedback({ type: 'error', message: 'Failed to delete semester. Please try again.' });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6 sm:space-y-8"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Semesters</h1>
          <p className="text-sm sm:text-base text-slate-600 mt-1">Manage your academic terms and courses.</p>
        </div>
        <div className="flex flex-wrap gap-2.5 sm:gap-3 w-full sm:w-auto">
          <button
            onClick={() => setIsScanning(true)}
            className="flex-1 sm:flex-none flex items-center justify-center px-4 py-2.5 sm:py-2 bg-white text-indigo-600 border border-indigo-200 font-medium rounded-xl hover:bg-indigo-50 transition-all shadow-sm active:scale-95 text-sm sm:text-base"
          >
            <FileUp className="h-4 w-4 sm:h-5 sm:w-5 mr-2 shrink-0" />
            AI Scanner
          </button>
          <button
            onClick={() => setIsAdding(true)}
            className="flex-1 sm:flex-none flex items-center justify-center px-4 py-2.5 sm:py-2 bg-indigo-600 text-white font-medium rounded-xl hover:bg-indigo-700 transition-all shadow-sm active:scale-95 text-sm sm:text-base"
          >
            <Plus className="h-4 w-4 sm:h-5 sm:w-5 mr-2 shrink-0" />
            Add Semester
          </button>
        </div>
      </div>

      {isScanning && <TranscriptScanner onClose={() => setIsScanning(false)} />}

      <InlineFeedback feedback={feedback} onDismiss={() => setFeedback(null)} />

      <AnimatePresence>
        {isAdding && (
          <motion.div
            initial={{ opacity: 0, height: 0, y: -20 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0, height: 0, y: -20 }}
            className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-indigo-100"
          >
            <form onSubmit={handleAdd} className="flex flex-col lg:flex-row gap-4 lg:items-end">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 w-full">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1">Level</label>
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 text-slate-900 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all text-sm sm:text-base"
                  >
                    {['100L', '200L', '300L', '400L', '500L', '600L'].map(l => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1">Semester Name</label>
                  <select
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 text-slate-900 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all text-sm sm:text-base"
                  >
                    {['First Semester', 'Second Semester', 'Summer'].map(n => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap sm:flex-nowrap gap-2 w-full lg:w-auto">
                <button
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="flex-1 sm:flex-none px-4 py-2 bg-slate-100 text-slate-700 font-medium rounded-xl hover:bg-slate-200 transition-colors whitespace-nowrap text-sm"
                  disabled={isGenerating || isSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAutoGenerate}
                  disabled={isGenerating || isSubmitting || !profile?.department}
                  className="flex-1 sm:flex-none px-4 py-2 bg-indigo-50 text-indigo-700 font-medium rounded-xl hover:bg-indigo-100 border border-indigo-200 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center whitespace-nowrap text-sm"
                  title={!profile?.department ? 'Please set your department in profile first' : ''}
                >
                  {isGenerating ? (
                    <LoaderIcon className="h-4 w-4 mr-1.5 animate-spin shrink-0" />
                  ) : (
                    <Sparkles className="h-4 w-4 mr-1.5 shrink-0" />
                  )}
                  AI Generate
                </button>
                <button
                  type="submit"
                  disabled={isGenerating || isSubmitting}
                  className="w-full sm:w-auto px-5 py-2 bg-indigo-600 text-white font-medium rounded-xl hover:bg-indigo-700 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center min-w-[96px] whitespace-nowrap text-sm"
                >
                  {isSubmitting ? <LoaderIcon className="h-4 w-4 animate-spin" /> : 'Save'}
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {semesters.length === 0 && !isAdding ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center py-12 sm:py-16 px-4 bg-white rounded-2xl border border-slate-200 border-dashed"
        >
          <BookOpen className="mx-auto h-12 w-12 text-slate-300 mb-4" />
          <h3 className="text-lg font-medium text-slate-900">No semesters yet</h3>
          <p className="mt-1 text-sm text-slate-500">Get started by adding your first semester.</p>
        </motion.div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          <AnimatePresence>
            {semesters.map((semester, index) => {
              const semesterCourses = courses.filter(c => c.semesterId === semester.id);
              const gpa = calculateGPA(semesterCourses, profile?.gradingScale ?? 5.0);
              const totalUnits = semesterCourses.reduce((acc, c) => acc + (Number(c.units) || 0), 0);

              return (
                <motion.div
                  key={semester.id}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ delay: Math.min(index * 0.05, 0.3) }}
                  whileHover={{ y: -4 }}
                  className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden hover:shadow-md hover:border-indigo-200 transition-all group flex flex-col"
                >
                  <div className="p-5 sm:p-6 flex-1">
                    <div className="flex justify-between items-start gap-2 mb-4">
                      <div className="min-w-0">
                        <span className="inline-block px-3 py-1 bg-indigo-50 text-indigo-700 text-xs font-semibold rounded-full mb-2">
                          {semester.level}
                        </span>
                        <h3 className="text-lg sm:text-xl font-bold text-slate-900 group-hover:text-indigo-600 transition-colors truncate">
                          {semester.name}
                        </h3>
                      </div>
                      <button
                        onClick={() => handleDeleteSemester(semester.id)}
                        disabled={deletingId === semester.id}
                        aria-label={`Delete ${semester.name}`}
                        className={`p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all shrink-0 ${
                          deletingId === semester.id
                            ? 'opacity-100 text-red-500'
                            : 'opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100'
                        }`}
                      >
                        {deletingId === semester.id ? (
                          <LoaderIcon className="h-5 w-5 animate-spin" />
                        ) : (
                          <Trash2 className="h-5 w-5" />
                        )}
                      </button>
                    </div>

                    <div className="flex items-center justify-between mt-5 pt-5 border-t border-slate-100 tabular-nums">
                      <div>
                        <p className="text-xs sm:text-sm text-slate-500">GPA</p>
                        <p className="text-xl sm:text-2xl font-bold text-slate-900">{gpa.toFixed(2)}</p>
                      </div>
                      <div>
                        <p className="text-xs sm:text-sm text-slate-500">Units</p>
                        <p className="text-xl sm:text-2xl font-bold text-slate-900">{totalUnits}</p>
                      </div>
                      <div>
                        <p className="text-xs sm:text-sm text-slate-500">Courses</p>
                        <p className="text-xl sm:text-2xl font-bold text-slate-900">{semesterCourses.length}</p>
                      </div>
                    </div>
                  </div>
                  <div className="bg-slate-50 px-5 sm:px-6 py-3.5 sm:py-4 border-t border-slate-100 group-hover:bg-indigo-50/50 transition-colors">
                    <Link
                      to={`/semesters/${semester.id}`}
                      className="flex items-center justify-between text-sm sm:text-base text-indigo-600 font-medium hover:text-indigo-700 transition-colors"
                    >
                      View Courses
                      <ChevronRight className="h-5 w-5 transform group-hover:translate-x-1 transition-transform" />
                    </Link>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </motion.div>
  );
}
