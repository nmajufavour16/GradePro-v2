import { Course, Semester } from '../types';

export type CourseCategory = 'General' | 'Core' | 'Elective' | 'Practical';

export function roundToTwo(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatGPA(value: number): string {
  return roundToTwo(value).toFixed(2);
}

export function getAvailableGrades(scale: number = 5.0): string[] {
  if (scale === 7.0) {
    return ['A', 'A-', 'B+', 'B', 'C', 'D', 'E', 'F'];
  }
  if (scale === 4.0) {
    return ['A', 'B', 'C', 'D', 'F'];
  }
  return ['A', 'B', 'C', 'D', 'E', 'F'];
}

export function getGradePoint(grade: string, scale: number = 5.0): number {
  const upperGrade = (grade || '').trim().toUpperCase();

  if (scale === 7.0) {
    switch (upperGrade) {
      case 'A+':
      case 'A':
        return 7.0;
      case 'A-':
        return 6.0;
      case 'B+':
        return 5.0;
      case 'B':
      case 'B-':
        return 4.0;
      case 'C+':
      case 'C':
        return 3.0;
      case 'C-':
      case 'D':
        return 2.0;
      case 'E':
        return 1.0;
      case 'F':
        return 0.0;
      default:
        return 0.0;
    }
  }

  if (scale === 4.0) {
    switch (upperGrade) {
      case 'A+':
      case 'A':
        return 4.0;
      case 'A-':
        return 3.7;
      case 'B+':
        return 3.3;
      case 'B':
        return 3.0;
      case 'B-':
        return 2.7;
      case 'C+':
        return 2.3;
      case 'C':
        return 2.0;
      case 'C-':
        return 1.7;
      case 'D+':
        return 1.3;
      case 'D':
        return 1.0;
      case 'E':
      case 'F':
        return 0.0;
      default:
        return 0.0;
    }
  }

  // Standard 5.0 scale
  switch (upperGrade) {
    case 'A+':
    case 'A':
      return 5.0;
    case 'A-':
      return 4.5;
    case 'B+':
    case 'B':
      return 4.0;
    case 'B-':
    case 'C+':
    case 'C':
      return 3.0;
    case 'D':
      return 2.0;
    case 'E':
      return 1.0;
    case 'F':
      return 0.0;
    default:
      return 0.0;
  }
}

export function getCourseGradePoint(
  course: Pick<Course, 'grade' | 'gradePoint'>,
  scale: number = 5.0
): number {
  if (course.grade && course.grade.trim().length > 0) {
    return getGradePoint(course.grade, scale);
  }
  if (typeof course.gradePoint === 'number' && Number.isFinite(course.gradePoint)) {
    return Math.min(Math.max(course.gradePoint, 0), scale);
  }
  return 0.0;
}

export function calculateRawGPA(courses: Course[], scale: number = 5.0): number {
  if (!courses || courses.length === 0) return 0;

  let totalPoints = 0;
  let totalUnits = 0;

  courses.forEach((course) => {
    const units = Number(course.units);
    if (!Number.isFinite(units) || units <= 0) return;
    const gp = getCourseGradePoint(course, scale);
    totalPoints += gp * units;
    totalUnits += units;
  });

  return totalUnits === 0 ? 0 : totalPoints / totalUnits;
}

export function calculateGPA(courses: Course[], scale: number = 5.0): number {
  return roundToTwo(calculateRawGPA(courses, scale));
}

export function calculateCGPA(
  semesters: Semester[],
  allCourses: Course[],
  scale: number = 5.0
): number {
  if (semesters.length === 0 || allCourses.length === 0) return 0;

  const validSemesterIds = new Set(semesters.map((s) => s.id));
  const validCourses = allCourses.filter((c) => validSemesterIds.has(c.semesterId));

  return calculateGPA(validCourses, scale);
}

function parseLevelNumber(level?: string): number {
  if (!level) return 9999;
  const match = level.match(/\d+/);
  return match ? parseInt(match[0], 10) : 9999;
}

function parseSemesterOrder(name?: string): number {
  const lower = (name || '').toLowerCase();
  if (lower.includes('first') || lower.includes('1st') || lower.includes('harmattan') || lower.includes('fall')) {
    return 1;
  }
  if (lower.includes('second') || lower.includes('2nd') || lower.includes('rain') || lower.includes('spring')) {
    return 2;
  }
  if (lower.includes('summer') || lower.includes('third') || lower.includes('3rd')) {
    return 3;
  }
  return 4;
}

export function sortSemestersChronologically(semesters: Semester[]): Semester[] {
  return [...semesters].sort((a, b) => {
    const levelDiff = parseLevelNumber(a.level) - parseLevelNumber(b.level);
    if (levelDiff !== 0) return levelDiff;

    const termDiff = parseSemesterOrder(a.name) - parseSemesterOrder(b.name);
    if (termDiff !== 0) return termDiff;

    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });
}

export function formatSemesterLabel(semester: Pick<Semester, 'level' | 'name'>): string {
  const lvlMatch = (semester.level || '').match(/\d+/);
  const shortLevel = lvlMatch ? `${lvlMatch[0]}L` : (semester.level || '').trim();
  const order = parseSemesterOrder(semester.name);
  const shortTerm = order === 1 ? 'S1' : order === 2 ? 'S2' : order === 3 ? 'Sum' : semester.name;
  return shortLevel ? `${shortLevel} · ${shortTerm}` : semester.name;
}

export function inferCourseCategory(
  course: Pick<Course, 'code' | 'title' | 'category'>
): CourseCategory {
  if (
    course.category === 'General' ||
    course.category === 'Core' ||
    course.category === 'Elective' ||
    course.category === 'Practical'
  ) {
    return course.category;
  }

  const code = (course.code || '').toUpperCase().replace(/\s+/g, '');
  const title = (course.title || '').toLowerCase();

  if (/^(GST|GNS|GED|ENT|ESP)/.test(code) || title.includes('general studies') || title.includes('entrepreneurship')) {
    return 'General';
  }
  if (
    /(107|108|207|208|399|499)$/.test(code) ||
    title.includes('lab') ||
    title.includes('practical') ||
    title.includes('workshop') ||
    title.includes('studio') ||
    title.includes('siwes') ||
    title.includes('internship')
  ) {
    return 'Practical';
  }
  if (title.includes('elective')) {
    return 'Elective';
  }

  return 'Core';
}
