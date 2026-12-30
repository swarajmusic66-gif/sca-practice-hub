import { Router, type IRouter, type Request } from "express";
import { eq } from "drizzle-orm";
import { db, studentsTable, coursesTable, questionsTable } from "@workspace/db";
import { SetLanguageBody } from "@workspace/api-zod";
import { requireStudent } from "../middlewares/requireAuth";
import { availableLanguages } from "../lib/translations";

const router: IRouter = Router();

async function languageState(req: Request) {
  const id: number = (req as any).jwtPayload?.studentDbId ?? req.session.studentDbId;
  const [student] = await db.select().from(studentsTable).where(eq(studentsTable.id, id)).limit(1);
  if (!student) return null;
  const courses = await db.select().from(coursesTable);
  const questions = await db.select().from(questionsTable).where(eq(questionsTable.courseId, student.courseId));
  return {
    language: (student.language ?? "en") as "en" | "hi" | "mr",
    available: availableLanguages(courses.find((c) => c.id === student.courseId), questions),
    courses: courses.map((c) => ({ id: c.id, names: c.nameTranslations ?? {} })),
  };
}

router.get("/language", requireStudent, async (req, res): Promise<void> => {
  const state = await languageState(req);
  if (!state) { res.status(404).json({ error: "Student not found" }); return; }
  res.json(state);
});

router.put("/language", requireStudent, async (req, res): Promise<void> => {
  const parsed = SetLanguageBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const state = await languageState(req);
  if (!state) { res.status(404).json({ error: "Student not found" }); return; }
  const { language } = parsed.data;
  if (!state.available.includes(language)) {
    res.status(400).json({ error: "This language is not available for your course yet" });
    return;
  }
  const id: number = (req as any).jwtPayload?.studentDbId ?? req.session.studentDbId;
  await db.update(studentsTable).set({ language }).where(eq(studentsTable.id, id));
  res.json({ ...state, language });
});

export default router;
