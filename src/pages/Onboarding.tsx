import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/src/contexts/AuthContext';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/src/firebase';
import { AppMetadata } from '@/src/types';
import { BookOpen, Loader2, Sparkles } from 'lucide-react';
import { generateCurriculum } from '@/src/utils/ai';
import { motion } from 'motion/react';
import { InlineFeedback, FeedbackState } from '@/src/components/InlineFeedback';

export default function Onboarding() {
  const { user, profile, updateProfile } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [metadata, setMetadata] = useState<AppMetadata | null>(null);
  const [formData, setFormData] = useState({
    institution: profile?.institution || '',
    faculty: profile?.faculty || '',
    department: profile?.department || '',
    level: profile?.level || ''
  });
  const [autoGenerate, setAutoGenerate] = useState(true);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  useEffect(() => {
    const fetchMetadata = async () => {
      const docRef = doc(db, 'metadata', 'app-config');
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        setMetadata({ id: docSnap.id, ...docSnap.data() } as AppMetadata);
      }
    };
    fetchMetadata();
  }, []);

  const LEVELS = ["100 Level", "200 Level", "300 Level", "400 Level", "500 Level", "600 Level"];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    try {
      await updateProfile(formData);
      if (autoGenerate && user?.uid) {
        await generateCurriculum(
          formData.institution,
          formData.department,
          formData.level,
          user.uid,
          profile?.gradingScale ?? 5.0
        );
      }
      navigate('/dashboard');
    } catch (error) {
      console.error("Failed to update profile", error);
      setFeedback({ type: 'error', message: 'Failed to save your academic profile. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8"
    >
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <BookOpen className="h-12 w-12 text-indigo-600" />
        </div>
        <h2 className="mt-5 text-center text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Complete your profile
        </h2>
        <p className="mt-2 text-center text-sm text-slate-600">
          Tell us a bit more about your academic journey
        </p>
      </div>

      <div className="mt-6 sm:mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-6 sm:py-8 px-4 sm:px-10 shadow-sm border border-slate-200 rounded-2xl">
          <InlineFeedback feedback={feedback} onDismiss={() => setFeedback(null)} className="mb-4" />
          <form className="space-y-5 sm:space-y-6" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="institution" className="block text-sm font-medium text-slate-700">
                Institution
              </label>
              <div className="mt-1">
                <input
                  type="text"
                  id="institution"
                  list="institutions"
                  required
                  value={formData.institution}
                  onChange={(e) => setFormData({ ...formData, institution: e.target.value })}
                  className="appearance-none block w-full px-3.5 py-2.5 bg-white text-slate-900 border border-slate-300 rounded-xl shadow-xs placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm"
                  placeholder="e.g. University of Lagos"
                />
                <datalist id="institutions">
                  {metadata?.institutions.map((inst, idx) => <option key={`${inst}-${idx}`} value={inst} />)}
                </datalist>
              </div>
            </div>

            <div>
              <label htmlFor="faculty" className="block text-sm font-medium text-slate-700">
                Faculty
              </label>
              <div className="mt-1">
                <input
                  type="text"
                  id="faculty"
                  list="faculties"
                  required
                  value={formData.faculty}
                  onChange={(e) => setFormData({ ...formData, faculty: e.target.value })}
                  className="appearance-none block w-full px-3.5 py-2.5 bg-white text-slate-900 border border-slate-300 rounded-xl shadow-xs placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm"
                  placeholder="e.g. Engineering"
                />
                <datalist id="faculties">
                  {metadata?.faculties.map((fac, idx) => <option key={`${fac}-${idx}`} value={fac} />)}
                </datalist>
              </div>
            </div>

            <div>
              <label htmlFor="department" className="block text-sm font-medium text-slate-700">
                Department
              </label>
              <div className="mt-1">
                <input
                  type="text"
                  id="department"
                  list="departments"
                  required
                  value={formData.department}
                  onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                  className="appearance-none block w-full px-3.5 py-2.5 bg-white text-slate-900 border border-slate-300 rounded-xl shadow-xs placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm"
                  placeholder="e.g. Computer Science"
                />
                <datalist id="departments">
                  {metadata?.departments.map((dep, idx) => <option key={`${dep}-${idx}`} value={dep} />)}
                </datalist>
              </div>
            </div>

            <div>
              <label htmlFor="level" className="block text-sm font-medium text-slate-700">
                Level
              </label>
              <div className="mt-1">
                <select
                  id="level"
                  required
                  value={formData.level}
                  onChange={(e) => setFormData({ ...formData, level: e.target.value })}
                  className="appearance-none block w-full px-3.5 py-2.5 bg-white text-slate-900 border border-slate-300 rounded-xl shadow-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm"
                >
                  <option value="" disabled>Select your level</option>
                  {LEVELS.map(level => (
                    <option key={level} value={level}>{level}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-start gap-2.5 mt-2">
                <input
                  id="autoGenerate"
                  type="checkbox"
                  checked={autoGenerate}
                  onChange={(e) => setAutoGenerate(e.target.checked)}
                  className="h-4 w-4 mt-0.5 text-indigo-600 focus:ring-indigo-500 border-slate-300 rounded shrink-0"
                />
                <label htmlFor="autoGenerate" className="block text-sm text-slate-700 leading-snug">
                  Auto-generate standard courses for my department using{' '}
                  <span className="inline-flex items-center font-medium text-indigo-600">
                    <Sparkles className="h-3.5 w-3.5 mr-1" /> GradePro AI
                  </span>
                </label>
              </div>
            </div>

            <div>
              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-xl shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Continue to Dashboard'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </motion.div>
  );
}
