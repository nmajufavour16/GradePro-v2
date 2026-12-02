import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { AppMetadata } from '../types';
import { calculateGPA, getAvailableGrades, getCourseGradePoint, getGradePoint, inferCourseCategory, CourseCategory } from '../utils/gpa';
import { ArrowLeft, Plus, Trash2, Edit2, Sparkles, Loader2 as LoaderIcon, Target as SimulatorIcon, Calendar as RoadmapIcon } from 'lucide-react';
import { generateCoursesForSemester } from '../utils/ai';
import GPASimulator from '../components/GPASimulator';
import AssessmentManager from '../components/AssessmentManager';
import { fireSingleConfetti } from '../utils/confetti';
import { motion, AnimatePresence } from 'motion/react';
import { SemesterDetailSkeleton } from '../components/Skeletons';
import { InlineFeedback, FeedbackState } from '../components/InlineFeedback';

export default function SemesterDetail() {
  const { id } = useParams<{ id: string }>();
  const { semesters, courses, loading: dataLoading, addCourse, updateCourse, deleteCourse } = useData();
  const { user, profile } = useAuth();
  const [metadata, setMetadata] = useState<AppMetadata | null>(null);

  const gradingScale = profile?.gradingScale ?? 5.0;
  const semester = semesters.find(s => s.id === id);
  const semesterCourses = courses.filter(c => c.semesterId === id);
  const gpa = calculateGPA(semesterCourses, gradingScale);
  const totalUnits = semesterCourses.reduce((acc, c) => acc + (Number(c.units) || 0), 0);

  const [isAdding, setIsAdding] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [confirmAutoGenerate, setConfirmAutoGenerate] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [managingCourseId, setManagingCourseId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [hasManualCategory, setHasManualCategory] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const [formData, setFormData] = useState({
    code: '',
    title: '',
    units: 3,
    grade: 'A',
    score: '',
    category: 'Core' as CourseCategory,
    isCarryover: false
  });

  useEffect(() => {
    const fetchMetadata = async () => {
      try {
        const docRef = doc(db, 'metadata', 'app-config');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setMetadata({ id: docSnap.id, ...docSnap.data() } as AppMetadata);
        }
      } catch (error) {
        console.error('Error fetching metadata:', error);
      }
    };
    fetchMetadata();
  }, []);

  const handleCodeChange = (code: string) => {
    const upperCode = code.toUpperCase();
    const template = metadata?.courseTemplates?.find(t => t.code === upperCode);

    setFormData(prev => {
      const nextTitle = template ? template.title : prev.title;
      const nextUnits = template ? template.units : prev.units;
      const nextCategory = hasManualCategory
        ? prev.category
        : inferCourseCategory({ code: upperCode, title: nextTitle });

      return {
        ...prev,
        code: upperCode,
        title: nextTitle,
        units: nextUnits,
        category: nextCategory
      };
    });
  };

  if (dataLoading) {
    return <SemesterDetailSkeleton />;
  }

  if (!semester) {
    return (
      <div className="text-center py-16">
        <h2 className="text-2xl font-bold text-slate-900">Semester not found</h2>
        <Link to="/semesters" className="text-indigo-600 hover:underline mt-4 inline-block">Back to Semesters</Link>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const parsedUnits = Number(formData.units);
    if (!Number.isFinite(parsedUnits) || parsedUnits < 0 || parsedUnits > 10) {
      setFeedback({ type: 'error', message: 'Course units must be between 0 and 10.' });
      return;
    }

    if (formData.score !== '') {
      const parsedScore = Number(formData.score);
      if (!Number.isFinite(parsedScore) || parsedScore < 0 || parsedScore > 100) {
        setFeedback({ type: 'error', message: 'Score must be between 0 and 100.' });
        return;
      }
    }

    setIsSubmitting(true);
    const gradePoint = getGradePoint(formData.grade, gradingScale);

    const courseData: any = {
      code: formData.code.trim().toUpperCase(),
      title: formData.title.trim(),
      units: parsedUnits,
      grade: formData.grade,
      gradePoint,
      category: formData.category,
      isCarryover: formData.isCarryover
    };

    if (formData.score !== '') {
      courseData.score = Number(formData.score);
    } else if (editingId) {
      courseData.score = null;
    }

    try {
      if (editingId) {
        await updateCourse(editingId, courseData);
        setEditingId(null);
        setIsAdding(false);
        setFeedback({ type: 'success', message: `${courseData.code} updated successfully.` });
      } else {
        await addCourse({
          semesterId: id!,
          ...courseData
        });
        setIsAdding(false);
        setFeedback({ type: 'success', message: `${courseData.code} added to semester.` });

        if (formData.grade === 'A' || formData.grade === 'A+') {
          fireSingleConfetti();
        }
      }
      setHasManualCategory(false);
      setFormData({ code: '', title: '', units: 3, grade: 'A', score: '', isCarryover: false, category: 'Core' });
    } catch (error) {
      console.error('Error saving course:', error);
      setFeedback({ type: 'error', message: 'Failed to save course changes. Please check your permissions or try again.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (course: any) => {
    setFeedback(null);
    setHasManualCategory(true);
    setFormData({
      code: course.code,
      title: course.title || '',
      units: course.units,
      grade: course.grade,
      score: course.score !== undefined && course.score !== null ? course.score.toString() : '',
      category: inferCourseCategory(course),
      isCarryover: course.isCarryover || false
    });
    setEditingId(course.id);
    setIsAdding(true);
  };

  const handleDeleteCourse = async (courseId: string, courseCode: string) => {
    setDeletingId(courseId);
    setFeedback(null);
    try {
      await deleteCourse(courseId);
      setFeedback({ type: 'success', message: `${courseCode} removed.` });
    } catch (error) {
      console.error('Error deleting course:', error);
      setFeedback({ type: 'error', message: 'Failed to delete course. Please try again.' });
    } finally {
      setDeletingId(null);
    }
  };

  const executeAutoGenerate = async () => {
    if (!profile || !user || !semester) return;
    setConfirmAutoGenerate(false);
    setIsGenerating(true);
    setFeedback(null);
    try {
      await generateCoursesForSemester(
        profile.institution || 'University',
        profile.department || 'Department',
        semester.level,
        semester.name,
        user.uid,
        semester.id,
        gradingScale
      );
      setFeedback({ type: 'success', message: 'Standard courses generated for this semester.' });
    } catch (error) {
      console.error('Error auto-generating courses:', error);
      setFeedback({ type: 'error', message: 'Failed to generate courses. Please try again.' });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAutoGenerate = () => {
    if (!profile || !user || !semester) return;
    if (semesterCourses.length > 0) {
      setConfirmAutoGenerate(true);
      return;
    }
    executeAutoGenerate();
  };

  const scaleGrades = getAvailableGrades(gradingScale);
  const gradeOptions = scaleGrades.includes(formData.grade) ? scaleGrades : [formData.grade, ...scaleGrades];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6 sm:space-y-8"
    >
      <div className="flex items-start md:items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
        <Link to="/semesters" className="p-2 bg-white border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 transition-colors shadow-sm shrink-0 mt-0.5 md:mt-0">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-100 text-xs font-semibold rounded-md uppercase tracking-wider w-fit">
              {semester.level}
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-tight truncate">{semester.name}</h1>
          </div>
          <p className="text-sm text-slate-500 mt-1.5 font-medium tabular-nums">
            {semester.level} · GPA <span className="text-indigo-600 font-semibold">{gpa.toFixed(2)}</span> · {totalUnits} {totalUnits === 1 ? 'Unit' : 'Units'}
          </p>
        </div>
      </div>

      <div className="flex flex-col xl:flex-row xl:justify-between items-start xl:items-center bg-white p-4 rounded-2xl shadow-sm border border-slate-200 gap-3 sm:gap-4">
        <h2 className="text-lg sm:text-xl font-bold text-slate-900">Courses</h2>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full xl:w-auto">
          <button
            onClick={() => setIsSimulating(true)}
            disabled={semesterCourses.length === 0}
            className="flex-1 sm:flex-none justify-center flex items-center px-3.5 sm:px-4 py-2 bg-white text-emerald-700 font-medium rounded-xl hover:bg-emerald-50 border border-emerald-200 transition-colors shadow-sm disabled:opacity-50 whitespace-nowrap text-sm"
          >
            <SimulatorIcon className="h-4 w-4 mr-1.5 sm:mr-2 shrink-0" />
            <span>GPA Simulator</span>
          </button>
          <button
            onClick={handleAutoGenerate}
            disabled={isGenerating || !profile?.department}
            className="flex-1 sm:flex-none justify-center flex items-center px-3.5 sm:px-4 py-2 bg-slate-50 text-indigo-600 font-medium rounded-xl hover:bg-indigo-50 border border-indigo-200 transition-colors shadow-sm disabled:opacity-50 whitespace-nowrap text-sm"
            title={!profile?.department ? 'Please set your department in profile first' : ''}
          >
            {isGenerating ? (
              <LoaderIcon className="h-4 w-4 mr-1.5 sm:mr-2 animate-spin shrink-0" />
            ) : (
              <Sparkles className="h-4 w-4 mr-1.5 sm:mr-2 shrink-0" />
            )}
            <span>AI Generate</span>
          </button>
          {!isAdding && (
            <button
              onClick={() => setIsAdding(true)}
              className="w-full sm:w-auto justify-center flex items-center px-4 py-2 bg-indigo-600 text-white font-medium rounded-xl hover:bg-indigo-700 transition-colors shadow-sm whitespace-nowrap text-sm"
            >
              <Plus className="h-4 w-4 sm:h-5 sm:w-5 mr-1.5 sm:mr-2 shrink-0" />
              <span>Add Course</span>
            </button>
          )}
        </div>
      </div>

      <InlineFeedback feedback={feedback} onDismiss={() => setFeedback(null)} />

      <AnimatePresence>
        {confirmAutoGenerate && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <p className="text-sm font-medium text-amber-900">
              This will append standard AI-generated courses to your existing courses in this semester. Continue?
            </p>
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
              <button
                type="button"
                onClick={() => setConfirmAutoGenerate(false)}
                className="px-4 py-1.5 bg-white text-slate-700 border border-slate-200 text-sm font-medium rounded-xl hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeAutoGenerate}
                className="px-4 py-1.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors"
              >
                Continue
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isAdding && (
          <motion.div
            initial={{ opacity: 0, height: 0, y: -20 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0, height: 0, y: -20 }}
            className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-indigo-200"
          >
            <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-4">{editingId ? 'Edit Course' : 'Add New Course'}</h3>
            <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
              <div>
                <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1">Course Code</label>
                <input
                  required
                  type="text"
                  list="course-templates"
                  placeholder="e.g. MTH101"
                  value={formData.code}
                  onChange={(e) => handleCodeChange(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none uppercase text-sm sm:text-base"
                />
                <datalist id="course-templates">
                  {metadata?.courseTemplates.map((t, index) => <option key={`${t.code}-${index}`} value={t.code}>{t.title}</option>)}
                </datalist>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1">Title (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Calculus I"
                  value={formData.title}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setFormData(prev => ({
                      ...prev,
                      title: nextTitle,
                      category: hasManualCategory ? prev.category : inferCourseCategory({ code: prev.code, title: nextTitle })
                    }));
                  }}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm sm:text-base"
                />
              </div>
              <div>
                <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1">Units</label>
                <input
                  required
                  type="number"
                  min="0"
                  max="10"
                  value={formData.units}
                  onChange={(e) => setFormData({ ...formData, units: Number(e.target.value) })}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 text-slate-900 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm sm:text-base"
                />
              </div>
              <div>
                <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1">Grade</label>
                <select
                  value={formData.grade}
                  onChange={(e) => setFormData({ ...formData, grade: e.target.value })}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 text-slate-900 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm sm:text-base"
                >
                  {gradeOptions.map(g => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1">Score (Optional)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  placeholder="0-100"
                  value={formData.score}
                  onChange={(e) => setFormData({ ...formData, score: e.target.value })}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm sm:text-base"
                />
              </div>
              <div>
                <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={formData.category}
                  onChange={(e) => {
                    setHasManualCategory(true);
                    setFormData({ ...formData, category: e.target.value as CourseCategory });
                  }}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 text-slate-900 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm sm:text-base"
                >
                  {['General', 'Core', 'Elective', 'Practical'].map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-center h-full py-1 sm:pb-2">
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.isCarryover}
                    onChange={(e) => setFormData({ ...formData, isCarryover: e.target.checked })}
                    className="w-4 h-4 text-indigo-600 rounded border-slate-300 bg-white focus:ring-indigo-500"
                  />
                  <span className="text-sm font-medium text-slate-700">Carryover Course</span>
                </label>
              </div>
              <div className="sm:col-span-2 lg:col-span-5 flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 mt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setIsAdding(false);
                    setEditingId(null);
                    setHasManualCategory(false);
                    setFormData({ code: '', title: '', units: 3, grade: 'A', score: '', isCarryover: false, category: 'Core' });
                  }}
                  className="w-full sm:w-auto px-6 py-2.5 bg-slate-100 text-slate-700 font-medium rounded-xl hover:bg-slate-200 transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto px-6 py-2.5 bg-indigo-600 text-white font-medium rounded-xl hover:bg-indigo-700 transition-colors shadow-sm disabled:opacity-50 flex items-center justify-center min-w-[140px] whitespace-nowrap"
                >
                  {isSubmitting ? (
                    <LoaderIcon className="h-4 w-4 animate-spin" />
                  ) : (
                    editingId ? 'Update Course' : 'Save Course'
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[660px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="px-4 sm:px-6 py-3.5 sm:py-4 text-xs sm:text-sm font-semibold text-slate-600 uppercase tracking-wider">Course Code</th>
                <th className="px-4 sm:px-6 py-3.5 sm:py-4 text-xs sm:text-sm font-semibold text-slate-600 uppercase tracking-wider">Title</th>
                <th className="px-4 sm:px-6 py-3.5 sm:py-4 text-xs sm:text-sm font-semibold text-slate-600 uppercase tracking-wider text-center">Category</th>
                <th className="px-4 sm:px-6 py-3.5 sm:py-4 text-xs sm:text-sm font-semibold text-slate-600 uppercase tracking-wider text-center">Units</th>
                <th className="px-4 sm:px-6 py-3.5 sm:py-4 text-xs sm:text-sm font-semibold text-slate-600 uppercase tracking-wider text-center">Grade</th>
                <th className="px-4 sm:px-6 py-3.5 sm:py-4 text-xs sm:text-sm font-semibold text-slate-600 uppercase tracking-wider text-center">Points</th>
                <th className="px-4 sm:px-6 py-3.5 sm:py-4 text-xs sm:text-sm font-semibold text-slate-600 uppercase tracking-wider text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <AnimatePresence>
                {semesterCourses.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-slate-500 text-sm">
                      No courses added yet.
                    </td>
                  </tr>
                ) : (
                  semesterCourses.map((course, index) => (
                    <motion.tr
                      key={course.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ delay: Math.min(index * 0.04, 0.3) }}
                      className="hover:bg-slate-50 transition-colors group"
                    >
                      <td className="px-4 sm:px-6 py-3.5 sm:py-4">
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-slate-900">{course.code}</span>
                          {course.isCarryover && (
                            <span className="px-2 py-0.5 bg-orange-50 text-orange-700 border border-orange-200/80 text-[10px] font-semibold rounded-md uppercase tracking-wider">
                              Carryover
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 sm:px-6 py-3.5 sm:py-4 text-slate-600 text-sm">{course.title || '-'}</td>
                      <td className="px-4 sm:px-6 py-3.5 sm:py-4 text-center">
                        <span className="inline-block px-2.5 py-0.5 bg-slate-100 text-slate-700 text-xs font-medium rounded-md">
                          {inferCourseCategory(course)}
                        </span>
                      </td>
                      <td className="px-4 sm:px-6 py-3.5 sm:py-4 text-center font-medium text-slate-900 tabular-nums">{course.units}</td>
                      <td className="px-4 sm:px-6 py-3.5 sm:py-4 text-center">
                        <span className={`inline-flex items-center justify-center w-8 h-8 rounded-lg font-bold text-sm tabular-nums
                          ${course.grade.startsWith('A') ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70' :
                            course.grade.startsWith('B') ? 'bg-blue-50 text-blue-700 border border-blue-200/70' :
                            course.grade.startsWith('C') ? 'bg-amber-50 text-amber-700 border border-amber-200/70' :
                            course.grade.startsWith('D') ? 'bg-orange-50 text-orange-700 border border-orange-200/70' :
                            'bg-red-50 text-red-700 border border-red-200/70'
                          }
                        `}>
                          {course.grade}
                        </span>
                      </td>
                      <td className="px-4 sm:px-6 py-3.5 sm:py-4 text-center font-medium text-slate-900 tabular-nums">
                        {(getCourseGradePoint(course, gradingScale) * (Number(course.units) || 0)).toFixed(1)}
                      </td>
                      <td className="px-4 sm:px-6 py-3.5 sm:py-4 text-right">
                        <div className={`flex items-center justify-end space-x-1 sm:space-x-2 transition-opacity ${deletingId === course.id ? 'opacity-100' : 'opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100'}`}>
                          <button
                            onClick={() => setManagingCourseId(course.id)}
                            disabled={deletingId === course.id}
                            className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors disabled:opacity-50"
                            title="Roadmap/Assessments"
                          >
                            <RoadmapIcon className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleEdit(course)}
                            disabled={deletingId === course.id}
                            className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors disabled:opacity-50"
                            title="Edit course"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteCourse(course.id, course.code)}
                            disabled={deletingId === course.id}
                            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                            title="Delete course"
                          >
                            {deletingId === course.id ? (
                              <LoaderIcon className="h-4 w-4 animate-spin text-red-500" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </td>
                    </motion.tr>
                  ))
                )}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
      </div>
      <AnimatePresence>
        {isSimulating && (
          <GPASimulator
            currentCourses={semesterCourses}
            profile={profile}
            onClose={() => setIsSimulating(false)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {managingCourseId && (
          <AssessmentManager
            course={semesterCourses.find(c => c.id === managingCourseId)!}
            onClose={() => setManagingCourseId(null)}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}
