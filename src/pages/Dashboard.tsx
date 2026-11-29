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
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Welcome back, {profile?.displayName?.split(' ')[0]}!</h1>
          <p className="text-slate-600 mt-1">Here's your academic overview.</p>
        </div>
      </div>

      <InlineFeedback feedback={feedback} onDismiss={() => setFeedback(null)} />

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6"
      >
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }} whileHover={{ y: -5 }} id="tour-cgpa" className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col hover:shadow-lg transition-all group">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-slate-500 uppercase tracking-wider group-hover:text-indigo-600 transition-colors">Current CGPA</h3>
            <div className="p-2 bg-indigo-50 rounded-lg group-hover:bg-indigo-100 transition-colors">
              <GraduationCap className="h-5 w-5 text-indigo-600 group-hover:scale-110 transition-transform" />
            </div>
          </div>
          <div className="text-4xl font-bold text-slate-900 group-hover:text-indigo-700 transition-colors tabular-nums">{cgpa.toFixed(2)}</div>
          <p className="text-sm text-slate-500 mt-2 tabular-nums">Out of {gradingScale.toFixed(1)}</p>
        </motion.div>

        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.2 }} whileHover={{ y: -5 }} id="tour-target" className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col hover:shadow-lg transition-all group">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-medium text-slate-500 uppercase tracking-wider group-hover:text-emerald-600 transition-colors">Target CGPA</h3>
              <SavedBadge show={targetSaved} />
            </div>
            <div className="p-2 bg-emerald-50 rounded-lg group-hover:bg-emerald-100 transition-colors">
              <Target className="h-5 w-5 text-emerald-600 group-hover:scale-110 transition-transform" />
            </div>
          </div>
          <div className="flex items-center space-x-2">
            {isEditingTarget ? (
              <div className="flex items-center space-x-2">
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max={profile?.gradingScale || 5}
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  disabled={isSavingTarget}
                  className="w-24 text-3xl font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 tabular-nums"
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
                <div className="text-4xl font-bold text-slate-900 tabular-nums">{targetCGPA.toFixed(2)}</div>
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
          <p className="text-sm text-slate-500 mt-2 tabular-nums">
            {targetDelta <= 0 ? 'You are hitting your target!' : `Need ${targetDelta.toFixed(2)} more to reach target`}
          </p>
        </motion.div>

        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3 }} whileHover={{ y: -5 }} className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col hover:shadow-lg transition-all group">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-slate-500 uppercase tracking-wider group-hover:text-amber-600 transition-colors">Total Units</h3>
            <div className="p-2 bg-amber-50 rounded-lg group-hover:bg-amber-100 transition-colors">
              <BookOpen className="h-5 w-5 text-amber-600 group-hover:scale-110 transition-transform" />
            </div>
          </div>
          <div className="text-4xl font-bold text-slate-900 group-hover:text-amber-700 transition-colors tabular-nums">{totalUnits}</div>
          <p className="text-sm text-slate-500 mt-2">Completed units</p>
        </motion.div>

        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.4 }} whileHover={{ y: -5 }} className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col hover:shadow-lg transition-all group">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-slate-500 uppercase tracking-wider group-hover:text-blue-600 transition-colors">Semesters</h3>
            <div className="p-2 bg-blue-50 rounded-lg group-hover:bg-blue-100 transition-colors">
              <TrendingUp className="h-5 w-5 text-blue-600 group-hover:scale-110 transition-transform" />
            </div>
          </div>
          <div className="text-4xl font-bold text-slate-900 group-hover:text-blue-700 transition-colors tabular-nums">{semesters.length}</div>
          <p className="text-sm text-slate-500 mt-2">Recorded semesters</p>
        </motion.div>
      </motion.div>

      {semesters.length > 0 && (
        <div className="space-y-8">
          {/* AI Insights Bar */}
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-gradient-to-r from-indigo-600 to-violet-700 rounded-3xl p-1 shadow-lg overflow-hidden"
          >
            <div className="bg-white/95 backdrop-blur-sm rounded-[1.4rem] p-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center space-x-4">
                  <div className="p-3 bg-indigo-600 rounded-2xl shadow-indigo-100 shadow-lg">
                    <BrainCircuit className="h-6 w-6 text-white" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-slate-900 tracking-tight">AI Academic Coach</h3>
                    <p className="text-slate-500 text-sm font-medium">Personalized strategy based on your actual performance data.</p>
                  </div>
                </div>
                {!aiInsight && !isGeneratingInsight && (
                  <button 
                    onClick={generateAIInsight}
                    className="flex items-center px-6 py-3 bg-indigo-600 text-white font-bold rounded-2xl hover:bg-indigo-700 transition-all active:scale-95 shadow-md"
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
                    className="mt-6 flex flex-col items-center justify-center py-8 space-y-4"
                  >
                    <div className="flex space-x-2">
                      <div className="h-3 w-3 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                      <div className="h-3 w-3 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                      <div className="h-3 w-3 bg-indigo-600 rounded-full animate-bounce"></div>
                    </div>
                    <p className="text-indigo-600 font-bold uppercase tracking-widest text-xs animate-pulse">Consulting the Knowledge Engine...</p>
                  </motion.div>
                )}

                {aiInsight && !isGeneratingInsight && (
                  <motion.div 
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    className="mt-6 p-6 bg-slate-50 rounded-2xl border border-indigo-100/50 relative overflow-hidden"
                  >
                    <Lightbulb className="absolute -top-4 -right-4 h-24 w-24 text-indigo-500/5" />
                    <div className="prose prose-sm prose-indigo max-w-none relative z-10 font-medium text-slate-700 leading-relaxed">
                      <ReactMarkdown>{aiInsight}</ReactMarkdown>
                    </div>
                    <div className="mt-4 flex justify-end">
                      <button 
                        onClick={() => setAiInsight(null)}
                        className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest hover:underline"
                      >
                        Dismiss Analysis
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div id="tour-trend" className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900 mb-6 font-mono">GPA Trend</h3>
            <div className="h-72 w-full relative group">
              {chartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-sm text-slate-400">
                  Add graded courses to view your semester GPA trend.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} dy={10} />
                    <YAxis domain={[0, gradingScale]} axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} dx={-10} />
                    <Tooltip 
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', padding: '12px' }}
                      cursor={{ stroke: '#e2e8f0', strokeWidth: 2 }}
                      formatter={(value: number) => [value.toFixed(2), 'GPA']}
                    />
                    <Line 
                      type="monotone" 
                      dataKey="gpa" 
                      stroke="#4f46e5" 
                      strokeWidth={4}
                      dot={{ r: 6, fill: '#4f46e5', strokeWidth: 2, stroke: '#fff' }}
                      activeDot={{ r: 10, fill: '#4f46e5', stroke: '#fff', strokeWidth: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900 mb-6 font-mono">Performance Radar</h3>
            <div className="h-72 w-full flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="80%" data={categoryData}>
                  <PolarGrid stroke="#e2e8f0" />
                  <PolarAngleAxis dataKey="subject" tick={{ fill: '#64748b', fontSize: 12 }} />
                  <PolarRadiusAxis angle={90} domain={[0, gradingScale]} tick={false} axisLine={false} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                    formatter={(value: number) => [value.toFixed(2), 'Avg GPA']}
                  />
                  <Radar
                    name="GPA"
                    dataKey="A"
                    stroke="#4f46e5"
                    fill="#4f46e5"
                    fillOpacity={0.6}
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
