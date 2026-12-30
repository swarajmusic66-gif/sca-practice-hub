/** Languages besides English, which lives in the ordinary columns. */
export const EXTRA_LANGUAGES = ["hi", "mr"] as const;

export type QuestionTranslation = { topic: string; question: string; options: string[] };
export type QuestionTranslations = Partial<Record<(typeof EXTRA_LANGUAGES)[number], QuestionTranslation>>;
export type NameTranslations = Partial<Record<(typeof EXTRA_LANGUAGES)[number], string>>;
