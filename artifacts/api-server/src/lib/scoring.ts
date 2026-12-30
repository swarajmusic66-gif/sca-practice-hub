import type { Question, TestAttempt } from "@workspace/db";

const round = (n: number) => Math.round(n * 100) / 100;
const letters = (s: string | null | undefined) => new Set((s ?? "").split(",").filter(Boolean));

/** Marks one question. Single-answer: all or nothing. Multiple-select: exact set, or partial if enabled. */
export function gradeQuestion(q: Question, selected: string | null) {
  const marks = Number(q.marks);
  const chosen = letters(selected);
  const right = letters(q.correctAnswer);
  const hits = [...chosen].filter((l) => right.has(l)).length;
  const misses = chosen.size - hits;
  const isCorrect = hits === right.size && misses === 0;
  let awarded = isCorrect ? marks : 0;
  if (!isCorrect && q.partialMarking && q.questionType === "multiple") {
    awarded = round((marks * Math.max(0, hits - misses)) / right.size);
  }
  return { isCorrect, awarded, marks };
}

/** Marks obtained and total for a stored attempt, including ones saved before marks existed. */
export function attemptMarks(a: TestAttempt) {
  return {
    score: a.marksObtained === null ? a.score : Number(a.marksObtained),
    totalMarks: a.totalMarks === null ? a.totalQuestions : Number(a.totalMarks),
  };
}

export function reviewRow(q: Question, selected: string | null, stored?: { isCorrect?: boolean; awarded?: number; marks?: number }) {
  const graded = gradeQuestion(q, selected);
  return {
    questionId: q.id,
    question: q.question,
    questionType: q.questionType as "single" | "multiple",
    options: q.options,
    translations: q.translations,
    optionA: q.optionA,
    optionB: q.optionB,
    optionC: q.optionC,
    optionD: q.optionD,
    selectedAnswer: selected,
    correctAnswer: q.correctAnswer,
    // Prefer what was recorded at submission, so later edits to the question don't change old marks.
    isCorrect: stored?.isCorrect ?? graded.isCorrect,
    marks: stored?.marks ?? graded.marks,
    marksAwarded: stored?.awarded ?? graded.awarded,
    topic: q.topic,
  };
}
