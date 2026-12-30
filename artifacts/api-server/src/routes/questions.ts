import { Router, type IRouter } from "express";
import { eq, and, ilike, sql } from "drizzle-orm";
import { db, questionsTable, coursesTable } from "@workspace/db";
import { CreateQuestionBody, UpdateQuestionBody, BulkUploadQuestionsBody } from "@workspace/api-zod";
import { requireAdmin } from "../middlewares/requireAuth";
import { cleanTranslations, optionCount } from "../lib/translations";

const router: IRouter = Router();

/** Checks a complete question and returns the columns to store, or an error message. */
function questionColumns(q: {
  questionType?: string; options?: string[] | null; correctAnswer: string;
  optionA: string; optionB: string; optionC: string; optionD: string;
  marks?: number; partialMarking?: boolean;
}) {
  if (q.questionType !== "multiple") {
    const four = [q.optionA, q.optionB, q.optionC, q.optionD];
    if (!["A", "B", "C", "D"].includes(q.correctAnswer) || four.some((o) => !o.trim())) {
      return { error: "A single-answer question needs options A to D and one correct answer" };
    }
    return {
      columns: {
        questionType: "single", options: null, correctAnswer: q.correctAnswer,
        optionA: q.optionA, optionB: q.optionB, optionC: q.optionC, optionD: q.optionD,
        marks: "1", partialMarking: false,
      },
    };
  }
  const options = (q.options ?? []).map((o) => o.trim());
  if (options.length < 2 || options.length > 8 || options.some((o) => !o)) {
    return { error: "A multiple-select question needs 2 to 8 options, none empty" };
  }
  const letters = [...new Set(q.correctAnswer.split(","))].sort();
  if (letters.length < 2 || letters.some((l) => !"ABCDEFGH".slice(0, options.length).split("").includes(l))) {
    return { error: "Mark at least two of the options as correct" };
  }
  const marks = q.marks ?? 1;
  if (!(marks > 0 && marks <= 100)) return { error: "Marks must be between 0 and 100" };
  return {
    columns: {
      questionType: "multiple", options, correctAnswer: letters.join(","),
      optionA: options[0], optionB: options[1], optionC: options[2] ?? "", optionD: options[3] ?? "",
      marks: String(marks), partialMarking: q.partialMarking ?? false,
    },
  };
}

function toResponse(q: typeof questionsTable.$inferSelect, courseName: string) {
  return { ...q, marks: Number(q.marks), courseName, createdAt: q.createdAt.toISOString() };
}

// Only admins may browse the question bank (which includes correctAnswer).
// Students obtain questions through /api/tests/start, which strips correctAnswer.
router.get("/questions", requireAdmin, async (req, res): Promise<void> => {
  const courseIdQ = req.query.courseId ? parseInt(String(req.query.courseId), 10) : undefined;
  const topic = req.query.topic ? String(req.query.topic) : undefined;
  const difficulty = req.query.difficulty ? String(req.query.difficulty) : undefined;
  const search = req.query.search ? String(req.query.search) : undefined;
  const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 50;
  const offset = req.query.offset ? parseInt(String(req.query.offset), 10) : 0;

  const conditions = [];
  if (courseIdQ && !isNaN(courseIdQ)) conditions.push(eq(questionsTable.courseId, courseIdQ));
  if (topic) conditions.push(eq(questionsTable.topic, topic));
  if (difficulty) conditions.push(eq(questionsTable.difficulty, difficulty));
  if (search) conditions.push(ilike(questionsTable.question, `%${search}%`));

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [totalRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(questionsTable)
    .where(where);

  const questions = await db
    .select()
    .from(questionsTable)
    .where(where)
    .limit(limit)
    .offset(offset)
    .orderBy(questionsTable.id);

  // Fetch course names
  const courseIds = [...new Set(questions.map(q => q.courseId))];
  const courses = courseIds.length > 0
    ? await db.select().from(coursesTable).where(
        courseIds.length === 1
          ? eq(coursesTable.id, courseIds[0])
          : sql`${coursesTable.id} = ANY(${courseIds})`
      )
    : [];
  const courseMap = new Map(courses.map(c => [c.id, c.courseName]));

  res.json({
    questions: questions.map(q => toResponse(q, courseMap.get(q.courseId) ?? "")),
    total: totalRow?.count ?? 0,
  });
});

router.post("/questions/bulk-upload", requireAdmin, async (req, res): Promise<void> => {
  const parsed = BulkUploadQuestionsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { courseId, questions } = parsed.data;
  let inserted = 0;
  let failed = 0;
  const errors: string[] = [];

  for (let i = 0; i < questions.length; i++) {
    try {
      const item = questions[i];
      const correctAnswer = item.correctAnswer.replace(/\s/g, "").toUpperCase();
      // "A,C" means multiple-select even if questionType was left out.
      const questionType = item.questionType ?? (correctAnswer.includes(",") ? "multiple" : "single");
      const four = [item.optionA, item.optionB, item.optionC, item.optionD];
      // Options may be given as a list, or as optionA to optionD.
      const options = item.options ?? four.filter((o): o is string => !!o?.trim());
      const [optionA = "", optionB = "", optionC = "", optionD = ""] = four.some(Boolean) ? four : options;
      const { columns, error } = questionColumns({
        ...item, questionType, correctAnswer, options, optionA, optionB, optionC, optionD,
      });
      if (!columns) throw new Error(error);
      const translated = cleanTranslations(item.translations, optionCount(columns));
      if (!translated.translations) throw new Error(translated.error);
      await db.insert(questionsTable).values({
        courseId: courseId,
        topic: questions[i].topic,
        question: questions[i].question,
        difficulty: questions[i].difficulty,
        translations: translated.translations,
        ...columns,
      });
      inserted++;
    } catch (e) {
      failed++;
      errors.push(`Row ${i + 1}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  res.status(201).json({ inserted, failed, errors });
});

router.post("/questions", requireAdmin, async (req, res): Promise<void> => {
  const parsed = CreateQuestionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { columns, error } = questionColumns(parsed.data);
  if (!columns) { res.status(400).json({ error }); return; }
  const translated = cleanTranslations(parsed.data.translations, optionCount(columns));
  if (!translated.translations) { res.status(400).json({ error: translated.error }); return; }

  const [course] = await db.select().from(coursesTable).where(eq(coursesTable.id, parsed.data.courseId)).limit(1);

  const [question] = await db.insert(questionsTable).values({
    courseId: parsed.data.courseId,
    topic: parsed.data.topic,
    question: parsed.data.question,
    difficulty: parsed.data.difficulty,
    translations: translated.translations,
    ...columns,
  }).returning();

  res.status(201).json(toResponse(question, course?.courseName ?? ""));
});

router.patch("/questions/:id", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const parsed = UpdateQuestionBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const [existing] = await db.select().from(questionsTable).where(eq(questionsTable.id, id)).limit(1);
  if (!existing) { res.status(404).json({ error: "Question not found" }); return; }

  const { columns, error } = questionColumns({ ...existing, marks: Number(existing.marks), ...parsed.data });
  if (!columns) { res.status(400).json({ error }); return; }
  const { topic, question: text, difficulty } = parsed.data;
  let translations: typeof existing.translations | undefined;
  if (parsed.data.translations !== undefined) {
    const translated = cleanTranslations(parsed.data.translations, optionCount(columns));
    if (!translated.translations) { res.status(400).json({ error: translated.error }); return; }
    translations = translated.translations;
  }

  const [question] = await db.update(questionsTable)
    .set({ topic, question: text, difficulty, translations, ...columns })
    .where(eq(questionsTable.id, id))
    .returning();

  const [course] = await db.select().from(coursesTable).where(eq(coursesTable.id, question.courseId)).limit(1);
  res.json(toResponse(question, course?.courseName ?? ""));
});

router.delete("/questions/:id", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  await db.delete(questionsTable).where(eq(questionsTable.id, id));
  res.json({ success: true });
});

export default router;
