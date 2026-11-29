import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { calculateCGPA, calculateGPA, formatSemesterLabel, getCourseGradePoint, inferCourseCategory, roundToTwo } from '../utils/gpa';
import { TrendingUp, Target, BookOpen, GraduationCap, Edit2, Check, Sparkles, BrainCircuit, Lightbulb, ChevronRight, Loader2 } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar } from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import { DashboardSkeleton } from '../components/Skeletons';
import { InlineFeedback, SavedBadge, FeedbackState } from '../components/InlineFeedback';
import { generateAIContent } from '../utils/aiClient';

export default function Dashboard() {
  const { profile, updateProfile } = useAuth();
  const { semesters, courses, loading: dataLoading } = useData();
  const [isEditingTarget, setIsEditingTarget] = useState(false);
  const [targetInput, setTargetInput] = useState(profile?.targetCGPA?.toString() || '4.5');
  const [isSavingTarget, setIsSavingTarget] = useState(false);
  const [targetSaved, setTargetSaved] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [aiInsight, setAiInsight] = useState<string | null>(null);
  const [isGeneratingInsight, setIsGeneratingInsight] = useState(false);

  if (dataLoading) {
    return <DashboardSkeleton />;
  }

  const chartGridColor = '#e2e8f0';
  const chartTickColor = '#475569';
  const chartStrokeColor = '#4f46e5';
  const chartDotBorder = '#ffffff';
  const chartTooltipStyle = {
    borderRadius: '12px',
    border: '1px solid #e2e8f0',
    backgroundColor: '#ffffff',
    color: '#0f172a',
    boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.08)',
    padding: '10px 12px',
  };

  const gradingScale = profile?.gradingScale ?? 5.0;
  const targetCGPA = profile?.targetCGPA ?? 4.5;
  const validSemesterIds = new Set(semesters.map(s => s.id));
  const validCourses = courses.filter(c => validSemesterIds.has(c.semesterId));

  const cgpa = calculateCGPA(semesters, validCourses, gradingScale);
  const totalUnits = validCourses.reduce((acc, c) => acc + (Number(c.units) || 0), 0);
  const targetDelta = roundToTwo(targetCGPA - cgpa);

  const chartData = semesters
    .map(s => {
      const sCourses = validCourses.filter(c => c.semesterId === s.id);
      const sUnits = sCourses.reduce((acc, c) => acc + (Number(c.units) || 0), 0);
      if (sUnits === 0) return null;
      return {
        name: formatSemesterLabel(s),
        fullLabel: `${s.level} · ${s.name}`,
        gpa: calculateGPA(sCourses, gradingScale),
        units: sUnits
      };
    })
    .filter((d): d is NonNullable<typeof d> => d !== null);

  const categoryData = (['General', 'Core', 'Elective', 'Practical'] as const).map(cat => {
    const catCourses = validCourses.filter(c => inferCourseCategory(c) === cat);
    const catUnits = catCourses.reduce((acc, c) => acc + (Number(c.units) || 0), 0);
    const gpa = catUnits > 0
      ? roundToTwo(
          catCourses.reduce((acc, c) => {
            const gp = getCourseGradePoint(c, gradingScale);
            return acc + gp * (Number(c.units) || 0);
          }, 0) / catUnits
        )
      : 0;
    return { subject: cat, A: gpa, fullMark: gradingScale, count: catCourses.length };
  });

  const handleSaveTarget = async () => {
    const val = parseFloat(targetInput);
    const maxScale = gradingScale;
    if (isNaN(val) || val < 0 || val > maxScale) {
      setFeedback({ type: 'error', message: `Target CGPA must be between 0.00 and ${maxScale.toFixed(1)}.` });
      return;
    }
    setIsSavingTarget(true);
    setFeedback(null);
    try {
      await updateProfile({ targetCGPA: val });
      setIsEditingTarget(false);
      setTargetSaved(true);
      setTimeout(() => setTargetSaved(false), 2500);
    } catch (error) {
      console.error('Error saving target CGPA:', error);
      setFeedback({ type: 'error', message: 'Could not save target CGPA. Please try again.' });
    } finally {
      setIsSavingTarget(false);
    }
  };

  const generateAIInsight = async () => {
    setIsGeneratingInsight(true);
    setFeedback(null);
    try {
      const prompt = `
        Analyze this student's academic profile and provide 3 ultra-concise, strategic insights or recommendations.
        
        Current CGPA: ${cgpa.toFixed(2)}
        Target CGPA: ${profile?.targetCGPA || 4.5}
        Grading Scale: ${profile?.gradingScale || 5.0}
        
        GPA Trend (by semester):
        ${chartData.map(d => `- ${d.name}: ${d.gpa.toFixed(2)}`).join('\n')}
        
        Performance by Category:
        ${categoryData.map(d => `- ${d.subject}: ${d.A.toFixed(2)}`).join('\n')}
        
        The student is in ${profile?.level || 'unknown level'} studying ${profile?.department || 'unknown department'}.
        
        Provide high-level academic coaching. Focus on which areas to prioritize based on the radar chart and how to reach the target based on the trend.
        Use a professional and motivational tone. Use markdown bullet points. Max 150 words.
      `;

      const result = await generateAIContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        thinkingLevel: 'MEDIUM',
      });
      setAiInsight(result.text || '');
    } catch (err) {
      console.error('AI Insight Error:', err);
      setFeedback({ type: 'error', message: 'Failed to generate AI coaching insights. Please try again.' });
    } finally {
      setIsGeneratingInsight(false);
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Welcome back, {profile?.displayName?.split(' ')[0]}!
          </h1>
          <p className="text-sm sm:text-base text-slate-600 mt-1">Here's your academic overview.</p>
        </div>
      </div>

      <InlineFeedback feedback={feedback} onDismiss={() => setFeedback(null)} />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.05 }}
          whileHover={{ y: -4 }}
          id="tour-cgpa"
          className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col hover:shadow-md transition-all group"
        >
          <div className="flex items-center justify-between mb-3 sm:mb-4">
            <h3 className="text-xs sm:text-sm font-semibold text-slate-500 uppercase tracking-wider group-hover:text-indigo-600 transition-colors">
              Current CGPA
            </h3>
            <div className="p-2 bg-indigo-50 rounded-lg group-hover:bg-indigo-100 transition-colors">
              <GraduationCap className="h-5 w-5 text-indigo-600" />
            </div>
          </div>
          <div className="text-3xl sm:text-4xl font-bold text-slate-900 group-hover:text-indigo-700 transition-colors tabular-nums">
            {cgpa.toFixed(2)}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-2 tabular-nums">Out of {gradingScale.toFixed(1)}</p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.1 }}
          whileHover={{ y: -4 }}
          id="tour-target"
          className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col hover:shadow-md transition-all group"
        >
          <div className="flex items-center justify-between mb-3 sm:mb-4">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-xs sm:text-sm font-semibold text-slate-500 uppercase tracking-wider group-hover:text-emerald-600 transition-colors truncate">
                Target CGPA
              </h3>
              <SavedBadge show={targetSaved} />
            </div>
            <div className="p-2 bg-emerald-50 rounded-lg group-hover:bg-emerald-100 transition-colors shrink-0">
              <Target className="h-5 w-5 text-emerald-600" />
            </div>
          </div>
          <div className="flex items-center flex-wrap gap-2">
            {isEditingTarget ? (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max={gradingScale}
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  disabled={isSavingTarget}
                  className="w-24 text-2xl sm:text-3xl font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 tabular-nums outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  onClick={handleSaveTarget}
                  disabled={isSavingTarget}
                  className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg disabled:opacity-50 flex items-center justify-center shrink-0"
                  aria-label="Save target CGPA"
                >
                  {isSavingTarget ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />}
                </button>
              </div>
            ) : (
              <>
                <div className="text-3xl sm:text-4xl font-bold text-slate-900 tabular-nums">{targetCGPA.toFixed(2)}</div>
                <button
                  onClick={() => {
                    setTargetInput(targetCGPA.toString());
                    setIsEditingTarget(true);
                  }}
                  className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                  aria-label="Edit target CGPA"
                >
                  <Edit2 className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-2 tabular-nums">
            {targetDelta <= 0 ? 'You are hitting your target!' : `Need ${targetDelta.toFixed(2)} more to reach target`}
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.15 }}
          whileHover={{ y: -4 }}
          className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col hover:shadow-md transition-all group"
        >
          <div className="flex items-center justify-between mb-3 sm:mb-4">
            <h3 className="text-xs sm:text-sm font-semibold text-slate-500 uppercase tracking-wider group-hover:text-amber-600 transition-colors">
              Total Units
            </h3>
            <div className="p-2 bg-amber-50 rounded-lg group-hover:bg-amber-100 transition-colors">
              <BookOpen className="h-5 w-5 text-amber-600" />
            </div>
          </div>
          <div className="text-3xl sm:text-4xl font-bold text-slate-900 group-hover:text-amber-700 transition-colors tabular-nums">
            {totalUnits}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-2">Completed units</p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2 }}
          whileHover={{ y: -4 }}
          className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col hover:shadow-md transition-all group"
        >
          <div className="flex items-center justify-between mb-3 sm:mb-4">
            <h3 className="text-xs sm:text-sm font-semibold text-slate-500 uppercase tracking-wider group-hover:text-blue-600 transition-colors">
              Semesters
            </h3>
            <div className="p-2 bg-blue-50 rounded-lg group-hover:bg-blue-100 transition-colors">
              <TrendingUp className="h-5 w-5 text-blue-600" />
            </div>
          </div>
          <div className="text-3xl sm:text-4xl font-bold text-slate-900 group-hover:text-blue-700 transition-colors tabular-nums">
            {semesters.length}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-2">Recorded semesters</p>
        </motion.div>
      </motion.div>

      {semesters.length > 0 && (
        <div className="space-y-6 sm:space-y-8">
          {/* AI Insights Bar */}
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-gradient-to-r from-indigo-600 to-indigo-700 rounded-2xl sm:rounded-3xl p-[2px] shadow-md overflow-hidden"
          >
            <div className="bg-white rounded-[0.9rem] sm:rounded-[1.4rem] p-4 sm:p-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3 sm:gap-4">
                  <div className="p-2.5 sm:p-3 bg-indigo-600 rounded-xl sm:rounded-2xl shadow-md shadow-indigo-100 shrink-0">
                    <BrainCircuit className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">AI Academic Coach</h3>
                    <p className="text-slate-600 text-xs sm:text-sm font-medium mt-0.5">
                      Personalized strategy based on your actual performance data.
                    </p>
                  </div>
                </div>
                {!aiInsight && !isGeneratingInsight && (
                  <button
                    onClick={generateAIInsight}
                    className="w-full md:w-auto justify-center flex items-center px-5 py-2.5 sm:px-6 sm:py-3 bg-indigo-600 text-white text-sm sm:text-base font-bold rounded-xl sm:rounded-2xl hover:bg-indigo-700 transition-all active:scale-95 shadow-sm shrink-0"
                  >
                    <Sparkles className="h-4 w-4 mr-2" />
                    Analyze Data
                    <ChevronRight className="h-4 w-4 ml-1" />
                  </button>
                )}
              </div>

              <AnimatePresence>
                {isGeneratingInsight && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="mt-6 flex flex-col items-center justify-center py-6 sm:py-8 space-y-4"
                  >
                    <div className="flex space-x-2">
                      <div className="h-3 w-3 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                      <div className="h-3 w-3 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                      <div className="h-3 w-3 bg-indigo-600 rounded-full animate-bounce"></div>
                    </div>
                    <p className="text-indigo-600 font-bold uppercase tracking-widest text-xs animate-pulse">
                      Consulting the Knowledge Engine...
                    </p>
                  </motion.div>
                )}

                {aiInsight && !isGeneratingInsight && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    className="mt-5 p-4 sm:p-6 bg-slate-50 rounded-2xl border border-indigo-100 relative overflow-hidden"
                  >
                    <Lightbulb className="hidden sm:block absolute -top-4 -right-4 h-24 w-24 text-indigo-500/5" />
                    <div className="prose prose-sm prose-indigo max-w-none relative z-10 font-medium text-slate-700 leading-relaxed">
                      <ReactMarkdown>{aiInsight}</ReactMarkdown>
                    </div>
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setAiInsight(null)}
                        className="text-xs font-bold text-indigo-600 uppercase tracking-wider hover:underline"
                      >
                        Dismiss Analysis
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8"
          >
            <div id="tour-trend" className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-200 min-w-0">
              <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-4 sm:mb-6 font-mono">GPA Trend</h3>
              <div className="h-64 sm:h-72 w-full relative">
                {chartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-sm text-slate-400 text-center px-4">
                    Add graded courses to view your semester GPA trend.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <LineChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartGridColor} />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: chartTickColor, fontSize: 11 }} dy={8} />
                      <YAxis domain={[0, gradingScale]} axisLine={false} tickLine={false} tick={{ fill: chartTickColor, fontSize: 11 }} />
                      <Tooltip
                        contentStyle={chartTooltipStyle}
                        itemStyle={{ color: '#0f172a' }}
                        labelStyle={{ color: chartTickColor, fontWeight: 600 }}
                        cursor={{ stroke: chartGridColor, strokeWidth: 2 }}
                        formatter={(value: number) => [value.toFixed(2), 'GPA']}
                      />
                      <Line
                        type="monotone"
                        dataKey="gpa"
                        stroke={chartStrokeColor}
                        strokeWidth={3.5}
                        dot={{ r: 5, fill: chartStrokeColor, strokeWidth: 2, stroke: chartDotBorder }}
                        activeDot={{ r: 8, fill: chartStrokeColor, stroke: chartDotBorder, strokeWidth: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-200 min-w-0">
              <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-4 sm:mb-6 font-mono">Performance Radar</h3>
              <div className="h-64 sm:h-72 w-full flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <RadarChart cx="50%" cy="50%" outerRadius="72%" data={categoryData}>
                    <PolarGrid stroke={chartGridColor} />
                    <PolarAngleAxis dataKey="subject" tick={{ fill: chartTickColor, fontSize: 11 }} />
                    <PolarRadiusAxis angle={90} domain={[0, gradingScale]} tick={false} axisLine={false} />
                    <Tooltip
                      contentStyle={chartTooltipStyle}
                      itemStyle={{ color: '#0f172a' }}
                      labelStyle={{ color: chartTickColor, fontWeight: 600 }}
                      formatter={(value: number) => [value.toFixed(2), 'Avg GPA']}
                    />
                    <Radar
                      name="GPA"
                      dataKey="A"
                      stroke={chartStrokeColor}
                      fill={chartStrokeColor}
                      fillOpacity={0.45}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
