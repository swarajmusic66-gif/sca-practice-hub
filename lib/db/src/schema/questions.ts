import { pgTable, serial, text, timestamp, integer, jsonb, numeric, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import type { QuestionTranslations } from "./translations";

export const questionsTable = pgTable("questions", {
  id: serial("id").primaryKey(),
  courseId: integer("course_id").notNull(),
  topic: text("topic").notNull(),
  question: text("question").notNull(),
  optionA: text("option_a").notNull(),
  optionB: text("option_b").notNull(),
  optionC: text("option_c").notNull(),
  optionD: text("option_d").notNull(),
  correctAnswer: text("correct_answer").notNull(),
  difficulty: text("difficulty").notNull().default("medium"),
  questionType: text("question_type").notNull().default("single"),
  // Multiple-select only: every option in order (A, B, C ...). correctAnswer then holds e.g. "A,C".
  options: jsonb("options").$type<string[]>(),
  marks: numeric("marks", { precision: 6, scale: 2 }).notNull().default("1"),
  partialMarking: boolean("partial_marking").notNull().default(false),
  // Hindi and Marathi wording. Answers, marks and the question ID are shared with English.
  translations: jsonb("translations").$type<QuestionTranslations>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertQuestionSchema = createInsertSchema(questionsTable).omit({ id: true, createdAt: true });
export type InsertQuestion = z.infer<typeof insertQuestionSchema>;
export type Question = typeof questionsTable.$inferSelect;
