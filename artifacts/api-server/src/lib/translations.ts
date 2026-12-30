import { EXTRA_LANGUAGES, type Course, type Question, type QuestionTranslations } from "@workspace/db";

export const optionCount = (q: { questionType?: string | null; options?: string[] | null }) =>
  q.questionType === "multiple" ? (q.options?.length ?? 0) : 4;

/**
 * Trims what was typed and drops languages left completely blank.
 * A language that is only partly filled in is an error, so students never see a mix.
 */
export function cleanTranslations(input: QuestionTranslations | null | undefined, options: number) {
  const out: QuestionTranslations = {};
  for (const lang of EXTRA_LANGUAGES) {
    const t = input?.[lang];
    if (!t) continue;
    const topic = t.topic.trim();
    const question = t.question.trim();
    const list = t.options.map((o) => o.trim());
    if (!topic && !question && list.every((o) => !o)) continue;
    if (!topic || !question || list.length !== options || list.some((o) => !o)) {
      const name = lang === "hi" ? "Hindi" : "Marathi";
      return { error: `Complete the ${name} topic, question and all ${options} options, or leave ${name} empty` };
    }
    out[lang] = { topic, question, options: list };
  }
  return { translations: out };
}

/** English always; another language only when the course name and every question have it. */
export function availableLanguages(course: Course | undefined, questions: Question[]) {
  const ready = EXTRA_LANGUAGES.filter(
    (lang) =>
      !!course?.nameTranslations?.[lang] &&
      questions.length > 0 &&
      questions.every((q) => q.translations?.[lang]?.options.length === optionCount(q)),
  );
  return ["en" as const, ...ready];
}
