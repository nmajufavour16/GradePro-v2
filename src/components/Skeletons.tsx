import React from 'react';

function Bone({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-slate-200/80 ${className}`} />;
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6 sm:space-y-8" aria-busy="true" aria-label="Loading dashboard">
      <div className="space-y-2">
        <Bone className="h-8 sm:h-9 w-56 sm:w-64" />
        <Bone className="h-4 w-44 sm:w-48" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <Bone className="h-4 w-24" />
              <Bone className="h-9 w-9 rounded-lg" />
            </div>
            <Bone className="h-10 w-24" />
            <Bone className="h-4 w-32" />
          </div>
        ))}
      </div>

      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 border-l-4 border-l-indigo-600 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Bone className="h-11 w-11 rounded-xl shrink-0" />
          <div className="space-y-2">
            <Bone className="h-5 w-40" />
            <Bone className="h-4 w-56 sm:w-64" />
          </div>
        </div>
        <Bone className="h-10 w-full md:w-36 rounded-xl" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 space-y-6">
          <div className="flex items-center justify-between">
            <Bone className="h-6 w-36" />
            <Bone className="h-4 w-24" />
          </div>
          <Bone className="h-64 sm:h-72 w-full rounded-xl" />
        </div>
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 space-y-5">
          <div className="flex items-center justify-between">
            <Bone className="h-6 w-44" />
            <Bone className="h-4 w-20" />
          </div>
          <Bone className="h-56 sm:h-64 w-full rounded-xl" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-1.5">
                <Bone className="h-3 w-14" />
                <Bone className="h-5 w-12" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SemestersSkeleton() {
  return (
    <div className="space-y-6 sm:space-y-8" aria-busy="true" aria-label="Loading semesters">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <Bone className="h-9 w-40" />
          <Bone className="h-4 w-60 sm:w-64" />
        </div>
        <div className="flex flex-wrap gap-3">
          <Bone className="h-10 w-32 rounded-xl" />
          <Bone className="h-10 w-36 rounded-xl" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
        {[0, 1, 2].map((i) => (
          <div key={i} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-6 space-y-6">
              <div className="space-y-2">
                <Bone className="h-4 w-28" />
                <Bone className="h-6 w-40" />
              </div>
              <div className="flex items-center justify-between pt-6 border-t border-slate-100">
                <div className="space-y-1.5">
                  <Bone className="h-3 w-10" />
                  <Bone className="h-7 w-14" />
                </div>
                <div className="space-y-1.5">
                  <Bone className="h-3 w-10" />
                  <Bone className="h-7 w-10" />
                </div>
                <div className="space-y-1.5">
                  <Bone className="h-3 w-14" />
                  <Bone className="h-7 w-10" />
                </div>
              </div>
            </div>
            <div className="bg-slate-50 px-6 py-4 border-t border-slate-100">
              <Bone className="h-5 w-28" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SemesterDetailSkeleton() {
  return (
    <div className="space-y-6 sm:space-y-8" aria-busy="true" aria-label="Loading semester courses">
      <div className="flex items-start md:items-center gap-4">
        <Bone className="h-10 w-10 rounded-xl shrink-0" />
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <Bone className="h-5 w-14 rounded-md" />
            <Bone className="h-8 w-44 sm:w-48" />
          </div>
          <Bone className="h-4 w-36" />
        </div>
      </div>

      <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <Bone className="h-7 w-24" />
        <div className="flex flex-wrap gap-3">
          <Bone className="h-10 w-32 rounded-xl" />
          <Bone className="h-10 w-28 rounded-xl" />
          <Bone className="h-10 w-32 rounded-xl" />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 grid grid-cols-3 sm:grid-cols-6 gap-4">
          {[0, 1, 2, 3, 4, 5].map((col) => (
            <Bone key={col} className="h-4 w-full max-w-[80px]" />
          ))}
        </div>
        <div className="divide-y divide-slate-100">
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="px-4 sm:px-6 py-4 grid grid-cols-3 sm:grid-cols-6 gap-4 items-center">
              <Bone className="h-5 w-20" />
              <Bone className="h-4 w-full max-w-[140px]" />
              <Bone className="hidden sm:block h-4 w-8 mx-auto" />
              <Bone className="hidden sm:block h-8 w-8 rounded-lg mx-auto" />
              <Bone className="hidden sm:block h-4 w-10 mx-auto" />
              <Bone className="h-6 w-20 ml-auto" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ReportSkeleton() {
  return (
    <div className="space-y-6 sm:space-y-8" aria-busy="true" aria-label="Loading academic report">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <Bone className="h-9 w-52" />
          <Bone className="h-4 w-60 sm:w-64" />
        </div>
        <div className="flex flex-wrap gap-3">
          <Bone className="h-11 w-36 rounded-xl" />
          <Bone className="h-11 w-44 rounded-xl" />
        </div>
      </div>

      <div className="bg-white p-5 sm:p-8 md:p-12 rounded-2xl border border-slate-200 space-y-8 sm:space-y-10">
        <div className="flex justify-between items-center border-b border-slate-200 pb-6">
          <Bone className="h-10 w-36" />
          <Bone className="h-8 w-28" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-2">
              <Bone className="h-3 w-24" />
              <Bone className="h-6 w-48" />
            </div>
          ))}
        </div>
        <Bone className="h-28 w-full rounded-2xl" />
        <Bone className="h-56 w-full rounded-xl" />
      </div>
    </div>
  );
}

export function CourseLibrarySkeleton() {
  return (
    <div className="space-y-6 sm:space-y-8" aria-busy="true" aria-label="Loading course library">
      <div className="bg-white border border-slate-200 p-5 sm:p-7 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-start gap-4 max-w-xl w-full">
          <Bone className="h-11 w-11 rounded-xl shrink-0" />
          <div className="space-y-2.5 flex-1">
            <Bone className="h-8 w-52" />
            <Bone className="h-4 w-full" />
            <Bone className="h-4 w-3/4" />
          </div>
        </div>
        <Bone className="h-11 w-full sm:w-44 rounded-xl shrink-0" />
      </div>

      <div className="flex flex-col lg:flex-row gap-6 sm:gap-8">
        <div className="lg:w-1/3 space-y-5">
          <Bone className="h-12 w-full rounded-xl" />
          <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
            <Bone className="h-4 w-24 mb-3" />
            {[0, 1, 2, 3, 4].map((i) => (
              <Bone key={i} className="h-16 w-full rounded-xl" />
            ))}
          </div>
        </div>
        <div className="lg:w-2/3">
          <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 min-h-[380px] sm:min-h-[460px] flex flex-col items-center justify-center space-y-4">
            <Bone className="h-16 w-16 rounded-2xl" />
            <Bone className="h-7 w-56" />
            <Bone className="h-4 w-64 sm:w-80" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminSkeleton() {
  return (
    <div className="space-y-6 sm:space-y-8" aria-busy="true" aria-label="Loading admin dashboard">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <Bone className="h-9 w-52" />
          <Bone className="h-4 w-64" />
        </div>
        <Bone className="h-11 w-full sm:w-64 rounded-xl" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[0, 1, 2].map((i) => (
          <div key={i} className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <Bone className="h-11 w-11 rounded-xl" />
              <Bone className="h-3 w-24" />
            </div>
            <Bone className="h-9 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}
