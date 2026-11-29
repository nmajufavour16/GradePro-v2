import React from 'react';
import { Navigate, Link } from 'react-router-dom';
import { useAuth } from '@/src/contexts/AuthContext';
import { TrendingUp, BrainCircuit, FileText, Loader2 } from 'lucide-react';
import { GradeProLogo } from '../components/GradeProLogo';

export default function Landing() {
  const { user, login, isLoggingIn } = useAuth();

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between bg-white border-b border-slate-200 sticky top-0 z-20">
        <GradeProLogo className="h-8 sm:h-9" />
        <button
          onClick={login}
          disabled={isLoggingIn}
          className="px-4 sm:px-6 py-2 bg-indigo-600 text-white text-sm sm:text-base font-medium rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-50 flex items-center gap-2 shrink-0"
        >
          {isLoggingIn && <Loader2 className="h-4 w-4 animate-spin" />}
          Sign In
        </button>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 py-12 sm:p-6 md:py-16 text-center">
        <div className="max-w-4xl w-full space-y-6 sm:space-y-8">
          <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold text-slate-900 tracking-tight leading-tight">
            Master your grades with <span className="text-indigo-600">GradePro AI</span>
          </h1>
          <p className="text-base sm:text-xl text-slate-600 max-w-2xl mx-auto leading-relaxed">
            The ultimate CGPA calculator and academic assistant. Track your progress, project future grades, and get personalized study tips.
          </p>

          <div className="pt-4 sm:pt-6 flex flex-col sm:flex-row items-center justify-center gap-4">
            <button
              onClick={login}
              disabled={isLoggingIn}
              className="w-full sm:w-auto justify-center px-8 py-3.5 sm:py-4 bg-indigo-600 text-white text-base sm:text-lg font-semibold rounded-2xl hover:bg-indigo-700 transition-all sm:hover:scale-105 shadow-lg shadow-indigo-200/60 disabled:opacity-50 flex items-center gap-2"
            >
              {isLoggingIn && <Loader2 className="h-5 w-5 animate-spin" />}
              Get Started for Free
            </button>
          </div>

          <div className="pt-10 sm:pt-16 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 sm:gap-6 md:gap-8 text-left">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
              <TrendingUp className="h-9 w-9 sm:h-10 sm:w-10 text-indigo-600 mb-4" />
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-2">Track Progress</h3>
              <p className="text-sm sm:text-base text-slate-600">Calculate your CGPA dynamically and project what you need to hit your target.</p>
            </div>
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
              <BrainCircuit className="h-9 w-9 sm:h-10 sm:w-10 text-indigo-600 mb-4" />
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-2">AI Assistant</h3>
              <p className="text-sm sm:text-base text-slate-600">Get personalized study tips and academic advice from GradePro AI.</p>
            </div>
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 sm:col-span-2 md:col-span-1">
              <FileText className="h-9 w-9 sm:h-10 sm:w-10 text-indigo-600 mb-4" />
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-2">Export Reports</h3>
              <p className="text-sm sm:text-base text-slate-600">Generate and print clean academic reports to share or keep for your records.</p>
            </div>
          </div>
        </div>
      </main>

      <footer className="py-6 sm:py-8 px-4 text-center text-slate-500 text-sm border-t border-slate-200/70 bg-white/60">
        <p className="flex items-center justify-center flex-wrap gap-x-4 gap-y-2">
          <Link to="/privacy-policy" className="hover:text-indigo-600 transition-colors">Privacy Policy</Link>
          <span>&middot;</span>
          <Link to="/terms-of-service" className="hover:text-indigo-600 transition-colors">Terms of Service</Link>
        </p>
      </footer>
    </div>
  );
}
