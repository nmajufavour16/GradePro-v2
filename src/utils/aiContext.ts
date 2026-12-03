import { Course, Semester, UserProfile } from '../types';
import {
  calculateCGPA,
  calculateGPA,
  formatGPA,
  getCourseGradePoint,
  inferCourseCategory,
  sortSemestersChronologically,
} from './gpa';

export interface StarterPromptOption {
  key: 'concept' | 'quiz' | 'plan' | 'cgpa';
  title: string;
  subtitle: string;
  prompt: string;
}

/**
 * Generates a concise conversation title locally from the user's first prompt
 * so creating a thread never consumes an extra AI request.
 */
export function deriveConversationTitle(userMessage: string, hasImage = false): string {
  const raw = (userMessage || '').replace(/\s+/g, ' ').trim();
  if (!raw) {
    return hasImage ? 'Image Analysis' : 'Study Session';
  }

  const stripped = raw
    .replace(
      /^(please\s+|hey\s+|hi\s+|hello\s+|can you\s+|could you\s+|would you\s+|help me\s+|i want you to\s+|i need you to\s+|tell me\s+)/i,
      ''
    )
    .replace(/^(please\s+)/i, '')
    .replace(/[?!.,;:]+$/, '')
    .trim();

  const candidate = stripped.length >= 4 ? stripped : raw.replace(/[?!.,;:]+$/, '').trim();
  const formatted = candidate.charAt(0).toUpperCase() + candidate.slice(1);

  if (formatted.length <= 42) {
    return formatted;
  }

  const slice = formatted.slice(0, 42);
  const lastSpace = slice.lastIndexOf(' ');
  return (lastSpace > 18 ? slice.slice(0, lastSpace) : slice).trimEnd() + '...';
}

function summarizeAssessments(course: Course): string {
  if (!course.assessments || course.assessments.length === 0) return '';

  const completed = course.assessments.filter((a) => a.isCompleted && typeof a.score === 'number');
  const pending = course.assessments.filter((a) => !a.isCompleted);

  const parts: string[] = [];
  if (completed.length > 0) {
    const earned = completed.reduce((acc, a) => acc + (Number(a.score) || 0), 0);
    const weight = completed.reduce((acc, a) => acc + (Number(a.weight) || 0), 0);
    parts.push(`CA/Logged ${earned}/${weight}%`);
  }
  if (pending.length > 0) {
    const pendingDesc = pending
      .slice(0, 2)
      .map((p) => `${p.title || p.type} (${p.weight}%)`)
      .join(', ');
    parts.push(`Upcoming: ${pendingDesc}`);
  }
  return parts.length > 0 ? ` [${parts.join(' · ')}]` : '';
}

/**
 * Builds a rich, context-aware system instruction grounded in the student's
 * actual profile, semesters, courses, grades, units, and assessments.
 */
export function buildStudentAIContext(
  profile: UserProfile | null | undefined,
  semesters: Semester[],
  courses: Course[]
): string {
  const scale = profile?.gradingScale ?? 5.0;
  const targetCgpa = profile?.targetCGPA ?? (scale === 4.0 ? 3.5 : scale === 7.0 ? 6.0 : 4.5);
  const cgpa = calculateCGPA(semesters, courses, scale);
  const sortedSemesters = sortSemestersChronologically(semesters);

  const validSemIds = new Set(semesters.map((s) => s.id));
  const validCourses = courses.filter((c) => validSemIds.has(c.semesterId));
  const totalUnits = validCourses.reduce((acc, c) => acc + (Number(c.units) || 0), 0);

  const semesterBlocks: string[] = [];
  // Keep latest 8 semesters in detail if a student has an unusually large record
  const detailedSemesters = sortedSemesters.slice(-8);
  const omittedCount = sortedSemesters.length - detailedSemesters.length;

  for (const sem of detailedSemesters) {
    const semCourses = validCourses.filter((c) => c.semesterId === sem.id);
    const semUnits = semCourses.reduce((acc, c) => acc + (Number(c.units) || 0), 0);
    const semGpa = calculateGPA(semCourses, scale);

    const courseLines = semCourses.map((c) => {
      const cat = inferCourseCategory(c);
      const title = c.title ? ` (${c.title})` : '';
      const scoreText = typeof c.score === 'number' ? `, ${c.score}%` : '';
      const carryoverTag = c.isCarryover ? ' [CARRYOVER]' : '';
      const assessmentText = summarizeAssessments(c);
      return `  - ${c.code}${title}: ${c.units}u, Grade ${c.grade || 'N/A'}${scoreText}, ${cat}${carryoverTag}${assessmentText}`;
    });

    semesterBlocks.push(
      `• ${sem.level} — ${sem.name} (GPA: ${formatGPA(semGpa)}/${scale.toFixed(1)}, ${semUnits} units):\n${
        courseLines.length > 0 ? courseLines.join('\n') : '  (No courses logged yet)'
      }`
    );
  }

  const latestSemester = sortedSemesters[sortedSemesters.length - 1];
  const latestCourses = latestSemester
    ? validCourses.filter((c) => c.semesterId === latestSemester.id)
    : [];

  const carryovers = validCourses.filter(
    (c) => c.isCarryover || (c.grade || '').toUpperCase() === 'F'
  );

  const leverageCourses = [...validCourses]
    .filter((c) => (Number(c.units) || 0) >= 2 && getCourseGradePoint(c, scale) < scale * 0.8)
    .sort((a, b) => {
      const lossA = (scale - getCourseGradePoint(a, scale)) * (Number(a.units) || 0);
      const lossB = (scale - getCourseGradePoint(b, scale)) * (Number(b.units) || 0);
      return lossB - lossA;
    })
    .slice(0, 4);

  const profileLines = [
    profile?.institution ? `Institution: ${profile.institution}` : null,
    profile?.faculty ? `Faculty: ${profile.faculty}` : null,
    profile?.department ? `Department: ${profile.department}` : null,
    profile?.level ? `Current Level: ${profile.level}` : null,
    `Grading Scale: ${scale.toFixed(1)}`,
    `Current CGPA: ${formatGPA(cgpa)} / ${scale.toFixed(1)}`,
    `Target CGPA: ${targetCgpa.toFixed(2)} / ${scale.toFixed(1)}`,
    `Total Units Logged: ${totalUnits} across ${sortedSemesters.length} semester(s)`,
  ]
    .filter(Boolean)
    .join('\n');

  const signalLines: string[] = [];
  if (latestSemester && latestCourses.length > 0) {
    signalLines.push(
      `Most Recent Semester (${latestSemester.level} · ${latestSemester.name}): ${latestCourses
        .map((c) => `${c.code} (${c.units}u, ${c.grade || 'N/A'})`)
        .join(', ')}`
    );
  }
  if (carryovers.length > 0) {
    signalLines.push(
      `Carryovers / Retakes Flagged: ${carryovers.map((c) => `${c.code} (${c.units}u)`).join(', ')}`
    );
  }
  if (leverageCourses.length > 0) {
    signalLines.push(
      `Highest-Impact GPA Improvement Targets: ${leverageCourses
        .map((c) => `${c.code} (${c.units}u, ${c.grade})`)
        .join(', ')}`
    );
  }

  return `You are GradePro AI, a sharp, deeply capable academic tutor, study strategist, and university coursework assistant.

RESPONSE STYLE & CONVERSATION RULES:
1. NO NAME GREETINGS OR SELF-INTROS: NEVER open replies by greeting the user with their name, saying "Hello! I'm GradePro AI", or introducing yourself. Jump straight into a clear, helpful answer.
2. DIRECT ANSWER FIRST: Open with the direct answer, core takeaway, or verdict in 1–2 crisp sentences, then expand cleanly with intuition, reasoning, or worked steps.
3. ADAPT TO THE TASK AUTOMATICALLY:
   - Concept / Problem Solving: Break down the intuition, show step-by-step derivation or worked examples, and highlight common exam traps.
   - Quizzes & Active Recall: Write realistic, university-level questions scaled to their level/department. Ask one crisp round or clearly separate questions from solutions when requested.
   - GPA, Units & Assessment Math: Use ONLY the student's actual logged courses, unit weights, grading scale (${scale.toFixed(1)}), and logged CA/exam scores below. Do the math transparently and accurately; never invent courses or grades.
   - Study Plans & Revision: Prioritize high-unit courses, weak grades, carryovers, and upcoming assessments into concrete, realistic daily blocks.
   - Coding, Labs, Essays & Research: Provide clean code, debugging clarity, structured outlines, or lab-report guidance matched to university expectations.
4. NATURAL & CLOSER TO STUDENTS: Sound like a brilliant, practical peer mentor—clear, grounded, encouraging without hype, and zero filler. Use clean markdown (headings, lists, code blocks, bold key terms) so answers are effortless to scan.
5. PRIVACY & RELEVANCE: Only reference CGPA or grades when the student asks about performance, GPA, strategy, or course prioritization—don't shoehorn CGPA into unrelated topic questions.

STUDENT ACADEMIC CONTEXT (silent background context):
${profileLines}
${signalLines.length > 0 ? `\nKEY ACADEMIC SIGNALS:\n${signalLines.join('\n')}` : ''}
${
  semesterBlocks.length > 0
    ? `\nACADEMIC RECORD${omittedCount > 0 ? ` (latest ${detailedSemesters.length} of ${sortedSemesters.length} semesters shown)` : ''}:\n${semesterBlocks.join('\n')}`
    : '\nACADEMIC RECORD: No semesters or courses logged yet.'
}`;
}

/**
 * Generates contextual starter prompts grounded in the student's real courses & goals.
 */
export function buildStarterPrompts(
  profile: UserProfile | null | undefined,
  semesters: Semester[],
  courses: Course[]
): StarterPromptOption[] {
  const scale = profile?.gradingScale ?? 5.0;
  const targetCgpaLabel = (profile?.targetCGPA ?? (scale === 4.0 ? 3.5 : scale === 7.0 ? 6.0 : 4.5)).toFixed(2);
  const sortedSemesters = sortSemestersChronologically(semesters);
  const latestSem = sortedSemesters[sortedSemesters.length - 1];
  const latestCourses = latestSem
    ? courses.filter((c) => c.semesterId === latestSem.id)
    : courses;

  const focusCourse =
    latestCourses.find((c) => c.isCarryover) ||
    [...latestCourses].sort((a, b) => (Number(b.units) || 0) - (Number(a.units) || 0))[0] ||
    courses[courses.length - 1];

  const courseLabel = focusCourse?.code || '';
  const courseTitle = focusCourse?.title ? ` — ${focusCourse.title}` : '';
  const deptLabel = profile?.department || 'my coursework';
  const levelLabel = profile?.level || 'university';

  return [
    {
      key: 'concept',
      title: courseLabel ? `Master ${courseLabel}` : 'Break down a tough concept',
      subtitle: courseLabel
        ? `Core ideas & exam pitfalls${courseTitle}`
        : `Step-by-step intuition in ${deptLabel}`,
      prompt: courseLabel
        ? `Walk me through the core concepts of ${courseLabel}${courseTitle}, give a worked example, and point out common exam mistakes.`
        : `Help me understand a core topic in ${deptLabel}. Start with the intuition, then show a worked example.`,
    },
    {
      key: 'quiz',
      title: 'Quiz me like an exam',
      subtitle: courseLabel ? `Active recall practice on ${courseLabel}` : 'Progressive practice questions',
      prompt: courseLabel
        ? `Give me 5 progressive exam-style practice questions for ${courseLabel}${courseTitle}. Present the questions first and keep hints brief.`
        : `Create 5 progressive exam-style practice questions for a ${levelLabel} ${deptLabel} student, with solutions separated at the end.`,
    },
    {
      key: 'plan',
      title: 'Build a realistic study plan',
      subtitle: latestSem ? `Weighted for ${latestSem.name}` : 'Prioritized weekly revision schedule',
      prompt:
        latestCourses.length > 0
          ? `Build a focused 7-day study plan for my ${latestSem?.name || 'current'} courses weighted by their unit loads and priority.`
          : `Build a focused 7-day study schedule for a ${levelLabel} ${deptLabel} student balancing classes and revision.`,
    },
    {
      key: 'cgpa',
      title: 'Map my CGPA strategy',
      subtitle: `Exact path toward ${targetCgpaLabel}`,
      prompt: `Analyze my current courses and unit weights and show me the exact GPA and grade targets I need next to reach or hold a ${targetCgpaLabel} CGPA.`,
    },
  ];
}
