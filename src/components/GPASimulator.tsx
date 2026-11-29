import React, { useState, useEffect } from 'react';
import { Course, UserProfile } from '../types';
import { calculateGPA, getAvailableGrades, getGradePoint, roundToTwo } from '../utils/gpa';
import { motion } from 'motion/react';
import { X, TrendingUp, Info } from 'lucide-react';

interface GPASimulatorProps {
  currentCourses: Course[];
  profile: UserProfile | null;
  onClose: () => void;
}

export default function GPASimulator({ currentCourses, profile, onClose }: GPASimulatorProps) {
  const [simulatedCourses, setSimulatedCourses] = useState<Course[]>([]);
  const gradingScale = profile?.gradingScale ?? 5.0;
  const targetCGPA = profile?.targetCGPA ?? 4.5;
  const availableGrades = getAvailableGrades(gradingScale);

  useEffect(() => {
    setSimulatedCourses(JSON.parse(JSON.stringify(currentCourses)));
  }, [currentCourses]);

  const updateSimulatedGrade = (courseId: string, newGrade: string) => {
    setSimulatedCourses(courses => 
      courses.map(c => c.id === courseId ? { 
        ...c, 
        grade: newGrade, 
        gradePoint: getGradePoint(newGrade, gradingScale) 
      } : c)
    );
  };

  const simulatedGPA = calculateGPA(simulatedCourses, gradingScale);
  const currentGPA = calculateGPA(currentCourses, gradingScale);
  const diff = roundToTwo(simulatedGPA - currentGPA);
  const totalUnits = simulatedCourses.reduce((acc, c) => acc + (Number(c.units) || 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-sm">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden flex flex-col max-h-[92dvh]"
      >
        <div className="p-4 sm:p-6 border-b border-slate-100 flex justify-between items-center bg-emerald-600 text-white shrink-0">
          <div>
            <h2 className="text-lg sm:text-xl font-bold">GPA "What-If" Simulator</h2>
            <p className="text-emerald-100 text-xs sm:text-sm">See how different grades affect your target</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full transition-colors" aria-label="Close simulator">
            <X className="h-5 w-5 sm:h-6 sm:w-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
          <div className="lg:col-span-2 space-y-4">
            <h3 className="font-bold text-slate-900 flex items-center">
              <TrendingUp className="h-5 w-5 mr-2 text-indigo-600" />
              Adjust Course Grades
            </h3>
            
            <div className="space-y-3">
              {simulatedCourses.map((course) => (
                <div key={course.id} className="p-3.5 sm:p-4 bg-slate-50 rounded-2xl border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-slate-900">{course.code}</p>
                    <p className="text-xs text-slate-500 truncate">{course.title || 'No title'}</p>
                  </div>
                  
                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <div className="text-left sm:text-right shrink-0">
                      <p className="text-[10px] text-slate-400 font-bold uppercase">Units</p>
                      <p className="font-bold text-slate-700 tabular-nums">{course.units}</p>
                    </div>
                    
                    <div className="flex flex-wrap gap-1.5">
                      {availableGrades.map((g) => (
                        <button
                          key={g}
                          onClick={() => updateSimulatedGrade(course.id, g)}
                          className={`w-8 h-8 rounded-lg font-bold text-xs sm:text-sm flex items-center justify-center transition-all ${
                            course.grade === g 
                              ? 'bg-indigo-600 text-white shadow-md scale-105' 
                              : 'bg-white text-slate-600 hover:bg-indigo-50 border border-slate-200'
                          }`}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-5">
            <div className="p-5 sm:p-6 bg-slate-900 text-white rounded-3xl shadow-xl border border-slate-800">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">Simulated Outcome</h3>
              
              <div className="space-y-5">
                <div>
                  <p className="text-xs text-slate-400 mb-1">Projected Semester GPA</p>
                  <div className="flex items-baseline space-x-2 tabular-nums">
                    <span className="text-3xl sm:text-4xl font-bold text-white">{simulatedGPA.toFixed(2)}</span>
                    <span className={`text-sm font-bold px-2 py-0.5 rounded-full ${diff >= 0 ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}`}>
                      {diff > 0 ? '+' : ''}{diff.toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(100, (simulatedGPA / gradingScale) * 100)}%` }}
                    className={`h-full ${simulatedGPA >= gradingScale * 0.9 ? 'bg-indigo-500' : simulatedGPA >= gradingScale * 0.7 ? 'bg-emerald-500' : 'bg-amber-500'}`}
                  />
                </div>

                <div className="pt-4 border-t border-white/10 space-y-3 tabular-nums">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Target CGPA</span>
                    <span className="font-bold">{targetCGPA.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Total Units</span>
                    <span className="font-bold">{totalUnits}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 bg-indigo-50 text-indigo-800 rounded-2xl border border-indigo-100 flex items-start space-x-3">
              <Info className="h-5 w-5 mt-0.5 shrink-0 text-indigo-600" />
              <div className="text-xs space-y-1.5">
                <p className="font-bold">Proactive Insight:</p>
                {simulatedGPA >= targetCGPA ? (
                  <p>Great! Maintaining these grades will keep you on track for your {targetCGPA.toFixed(2)} target goal.</p>
                ) : (
                  <p>To reach your {targetCGPA.toFixed(2)} goal, try converting more grades to 'A's. High-unit courses have the biggest impact.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
