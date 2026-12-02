import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { calculateCGPA, calculateGPA, formatSemesterLabel, getCourseGradePoint, inferCourseCategory, roundToTwo } from '../utils/gpa';
import { TrendingUp, Target, BookOpen, GraduationCap, Edit2, Check, X, Sparkles, BrainCircuit, ChevronRight, Loader2, ArrowRight } from 'lucide-react';
import {
  AreaChart,
  Area,
  ReferenceLine,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import { DashboardSkeleton } from '../components/Skeletons';
import { InlineFeedback, SavedBadge, FeedbackState } from '../components/InlineFeedback';
import { generateAIContent } from '../utils/aiClient';

interface GpaChartPoint {
  name: string;
  fullLabel: string;
  gpa: number;
  units: number;
}

interface CategoryChartPoint {
  subject: 'General' | 'Core' | 'Elective' | 'Practical';
  A: number;
  fullMark: number;
  count: number;
}

function GpaTrendTooltip({
  active,
  payload,
  gradingScale,
}: {
  active?: boolean;
  payload?: Array<{ payload: GpaChartPoint }>;
  gradingScale: number;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-lg text-slate-900">
      <p className="text-xs font-semibold text-slate-500">{point.fullLabel}</p>
      <p className="text-base font-bold text-slate-900 mt-0.5 tabular-nums">
        {point.gpa.toFixed(2)}{' '}
        <span className="text-xs font-medium text-slate-400">/ {gradingScale.toFixed(1)}</span>
      </p>
      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
        {point.units} {point.units === 1 ? 'unit' : 'units'}
      </p>
    </div>
  );
}

function RadarCategoryTooltip({
  active,
  payload,
  gradingScale,
}: {
  active?: boolean;
  payload?: Array<{ payload: CategoryChartPoint }>;
  gradingScale: number;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-lg text-slate-900">
      <p className="text-xs font-semibold text-slate-500">{point.subject}</p>
      <p className="text-base font-bold text-slate-900 mt-0.5 tabular-nums">
        {point.count > 0 ? (
          <>
            {point.A.toFixed(2)}{' '}
            <span className="text-xs font-medium text-slate-400">/ {gradingScale.toFixed(1)}</span>
          </>
        ) : (
          'No graded courses'
        )}
      </p>
      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
        {point.count} {point.count === 1 ? 'course' : 'courses'}
      </p>
    </div>
  );
}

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
  const chartTickColor = '#64748b';
  const chartStrokeColor = '#4f46e5';

  const gradingScale = profile?.gradingScale ?? 5.0;
  const targetCGPA = profile?.targetCGPA ?? 4.5;
  const validSemesterIds = new Set(semesters.map(s => s.id));
  const validCourses = courses.filter(c => validSemesterIds.has(c.semesterId));

  const cgpa = calculateCGPA(semesters, validCourses, gradingScale);
  const totalUnits = validCourses.reduce((acc, c) => acc + (Number(c.units) || 0), 0);
  const targetDelta = roundToTwo(targetCGPA - cgpa);

  const chartData: GpaChartPoint[] = semesters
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
    .filter((d): d is GpaChartPoint => d !== null);

  const latestPoint = chartData.length > 0 ? chartData[chartData.length - 1] : null;
  const prevPoint = chartData.length > 1 ? chartData[chartData.length - 2] : null;
  const latestDelta = latestPoint && prevPoint ? roundToTwo(latestPoint.gpa - prevPoint.gpa) : null;

  const categoryData: CategoryChartPoint[] = (['General', 'Core', 'Elective', 'Practical'] as const).map(cat => {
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
      setFeedback({
        type: 'error',
        message: err instanceof Error && err.message ? err.message : 'Failed to generate AI coaching insights. Please try again.',
      });
    } finally {
      setIsGeneratingInsight(false);
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Welcome back, {profile?.displayName?.split(' ')[0] || 'Student'}!
          </h1>
          <p className="text-sm sm:text-base text-slate-600 mt-1">Here's your academic overview.</p>
        </div>
      </div>

      <InlineFeedback feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <div
          id="tour-cgpa"
          className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 hover:border-slate-300 transition-colors flex flex-col"
        >
          <div className="flex items-center justify-between mb-3 sm:mb-4">
            <h3 className="text-xs sm:text-sm font-semibold text-slate-500 uppercase tracking-wider">
              Current CGPA
            </h3>
            <div className="p-2 bg-indigo-50 rounded-lg">
              <GraduationCap className="h-5 w-5 text-indigo-600" />
            </div>
          </div>
          <div className="text-3xl sm:text-4xl font-bold text-slate-900 tabular-nums tracking-tight">
            {cgpa.toFixed(2)}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-2 tabular-nums">
            Out of {gradingScale.toFixed(1)}
          </p>
        </div>

        <div
          id="tour-target"
          className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 hover:border-slate-300 transition-colors flex flex-col"
        >
          <div className="flex items-center justify-between mb-3 sm:mb-4">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-xs sm:text-sm font-semibold text-slate-500 uppercase tracking-wider truncate">
                Target CGPA
              </h3>
              <SavedBadge show={targetSaved} />
            </div>
            <div className="p-2 bg-emerald-50 rounded-lg shrink-0">
              <Target className="h-5 w-5 text-emerald-600" />
            </div>
          </div>
          <div className="flex items-center flex-wrap gap-2">
            {isEditingTarget ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max={gradingScale}
                  value={targetInput}
                  autoFocus
                  onChange={(e) => setTargetInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSaveTarget();
                    } else if (e.key === 'Escape') {
                      setIsEditingTarget(false);
                      setTargetInput(targetCGPA.toString());
                    }
                  }}
                  disabled={isSavingTarget}
                  className="w-24 text-2xl sm:text-3xl font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-lg px-2 py-0.5 tabular-nums outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  onClick={handleSaveTarget}
                  disabled={isSavingTarget}
                  className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg disabled:opacity-50 flex items-center justify-center shrink-0"
                  aria-label="Save target CGPA"
                >
                  {isSavingTarget ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingTarget(false);
                    setTargetInput(targetCGPA.toString());
                  }}
                  disabled={isSavingTarget}
                  className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg disabled:opacity-50 flex items-center justify-center shrink-0"
                  aria-label="Cancel target CGPA edit"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <>
                <div className="text-3xl sm:text-4xl font-bold text-slate-900 tabular-nums tracking-tight">
                  {targetCGPA.toFixed(2)}
                </div>
                <button
                  onClick={() => {
                    setTargetInput(targetCGPA.toString());
                    setIsEditingTarget(true);
                  }}
                  className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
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
        </div>

        <div className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 hover:border-slate-300 transition-colors flex flex-col">
          <div className="flex items-center justify-between mb-3 sm:mb-4">
            <h3 className="text-xs sm:text-sm font-semibold text-slate-500 uppercase tracking-wider">
              Total Units
            </h3>
            <div className="p-2 bg-amber-50 rounded-lg">
              <BookOpen className="h-5 w-5 text-amber-600" />
            </div>
          </div>
          <div className="text-3xl sm:text-4xl font-bold text-slate-900 tabular-nums tracking-tight">
            {totalUnits}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-2">Completed units</p>
        </div>

        <div className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 hover:border-slate-300 transition-colors flex flex-col">
          <div className="flex items-center justify-between mb-3 sm:mb-4">
            <h3 className="text-xs sm:text-sm font-semibold text-slate-500 uppercase tracking-wider">
              Semesters
            </h3>
            <div className="p-2 bg-blue-50 rounded-lg">
              <TrendingUp className="h-5 w-5 text-blue-600" />
            </div>
          </div>
          <div className="text-3xl sm:text-4xl font-bold text-slate-900 tabular-nums tracking-tight">
            {semesters.length}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-2">Recorded semesters</p>
        </div>
      </div>

      {semesters.length === 0 ? (
        <div className="bg-white border border-slate-200 border-dashed rounded-2xl p-8 sm:p-12 text-center">
          <div className="mx-auto w-12 h-12 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center mb-4">
            <GraduationCap className="h-6 w-6 text-indigo-600" />
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">No semesters recorded yet</h2>
          <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
            Add your first semester or scan a transcript to unlock your GPA trend chart, subject balance, and personalized academic coaching.
          </p>
          <Link
            to="/semesters"
            className="mt-5 inline-flex items-center justify-center px-5 py-2.5 bg-indigo-600 text-white text-sm font-semibold rounded-xl hover:bg-indigo-700 transition-colors"
          >
            Add your first semester
            <ArrowRight className="h-4 w-4 ml-2" />
          </Link>
        </div>
      ) : (
        <div className="space-y-6 sm:space-y-8">
          {/* AI Academic Coach */}
          <div className="bg-gradient-to-r from-indigo-600 to-indigo-700 rounded-2xl p-[1.5px] shadow-sm overflow-hidden">
            <div className="bg-white rounded-[0.9rem] p-4 sm:p-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3.5">
                  <div className="p-2.5 sm:p-3 bg-indigo-600 rounded-xl shadow-sm shrink-0">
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
                    className="w-full md:w-auto justify-center inline-flex items-center px-5 py-2.5 bg-indigo-600 text-white text-sm font-semibold rounded-xl hover:bg-indigo-700 transition-colors shrink-0"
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
                    className="mt-5 pt-5 border-t border-slate-100 flex items-center gap-3 text-sm text-slate-600"
                  >
                    <Loader2 className="h-4 w-4 animate-spin text-indigo-600 shrink-0" />
                    <span className="font-medium">Analyzing your semester data...</span>
                  </motion.div>
                )}

                {aiInsight && !isGeneratingInsight && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    className="mt-5 pt-5 border-t border-slate-100"
                  >
                    <div className="p-4 sm:p-5 bg-slate-50 rounded-xl border border-slate-200/80">
                      <div className="prose prose-sm prose-indigo max-w-none text-slate-700 leading-relaxed">
                        <ReactMarkdown>{aiInsight}</ReactMarkdown>
                      </div>
                      <div className="mt-4 flex justify-end">
                        <button
                          onClick={() => setAiInsight(null)}
                          className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 hover:underline"
                        >
                          Dismiss Analysis
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
            {/* GPA Trend Chart */}
            <div id="tour-trend" className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 min-w-0 flex flex-col">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">GPA Trend</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Semester performance vs. target</p>
                </div>
                {latestPoint && (
                  <div className="flex items-center gap-2 text-xs tabular-nums">
                    <span className="font-semibold text-slate-700">
                      Latest {latestPoint.gpa.toFixed(2)}
                    </span>
                    {latestDelta !== null && (
                      <span
                        className={`font-semibold px-1.5 py-0.5 rounded-md ${
                          latestDelta > 0
                            ? 'bg-emerald-50 text-emerald-700'
                            : latestDelta < 0
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {latestDelta > 0 ? `+${latestDelta.toFixed(2)}` : latestDelta.toFixed(2)} vs prior
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="h-64 sm:h-72 w-full relative">
                {chartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-sm text-slate-400 text-center px-4">
                    Add graded courses to view your semester GPA trend.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <AreaChart data={chartData} margin={{ top: 14, right: 12, left: -12, bottom: 4 }}>
                      <defs>
                        <linearGradient id="gpaAreaGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={chartStrokeColor} stopOpacity={0.18} />
                          <stop offset="100%" stopColor={chartStrokeColor} stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartGridColor} />
                      <XAxis
                        dataKey="name"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: chartTickColor, fontSize: 11 }}
                        dy={8}
                      />
                      <YAxis
                        domain={[0, gradingScale]}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: chartTickColor, fontSize: 11 }}
                        tickFormatter={(v) => Number(v).toFixed(2)}
                      />
                      <Tooltip
                        cursor={{ stroke: chartGridColor, strokeWidth: 1.5 }}
                        content={<GpaTrendTooltip gradingScale={gradingScale} />}
                      />
                      <ReferenceLine
                        y={targetCGPA}
                        stroke="#10b981"
                        strokeDasharray="4 4"
                        strokeWidth={1.5}
                        label={{
                          value: `Target ${targetCGPA.toFixed(2)}`,
                          position: 'insideTopRight',
                          fill: '#059669',
                          fontSize: 11,
                          fontWeight: 600,
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="gpa"
                        stroke={chartStrokeColor}
                        strokeWidth={2.5}
                        fill="url(#gpaAreaGradient)"
                        dot={{ r: 4, fill: chartStrokeColor, strokeWidth: 2, stroke: '#ffffff' }}
                        activeDot={{ r: 6, fill: chartStrokeColor, stroke: '#ffffff', strokeWidth: 2.5 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Performance Radar + Breakdown Strip */}
            <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 min-w-0 flex flex-col">
              <div className="flex items-baseline justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">Performance by Category</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Weighted GPA across course types</p>
                </div>
                <span className="text-xs text-slate-400 tabular-nums">
                  {validCourses.length} {validCourses.length === 1 ? 'course' : 'courses'}
                </span>
              </div>

              <div className="h-56 sm:h-60 w-full flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <RadarChart cx="50%" cy="50%" outerRadius="72%" data={categoryData}>
                    <PolarGrid stroke={chartGridColor} />
                    <PolarAngleAxis dataKey="subject" tick={{ fill: chartTickColor, fontSize: 11 }} />
                    <PolarRadiusAxis angle={90} domain={[0, gradingScale]} tick={false} axisLine={false} />
                    <Tooltip content={<RadarCategoryTooltip gradingScale={gradingScale} />} />
                    <Radar
                      name="GPA"
                      dataKey="A"
                      stroke={chartStrokeColor}
                      strokeWidth={2}
                      fill={chartStrokeColor}
                      fillOpacity={0.28}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 mt-2 border-t border-slate-100 tabular-nums">
                {categoryData.map((cat) => (
                  <div key={cat.subject} className="rounded-xl bg-slate-50 px-3 py-2.5 border border-slate-200/60">
                    <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">{cat.subject}</p>
                    <p className="text-base font-bold text-slate-900 mt-0.5">
                      {cat.count > 0 ? cat.A.toFixed(2) : '—'}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {cat.count} {cat.count === 1 ? 'course' : 'courses'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
