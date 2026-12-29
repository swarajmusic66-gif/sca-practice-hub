import { Router, type IRouter, type Response } from "express";
import { eq, ilike, and, desc, max } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db, studentsTable, coursesTable, testAttemptsTable } from "@workspace/db";
import { CreateStudentBody, UpdateStudentBody, BulkCreateStudentsBody } from "@workspace/api-zod";
import { requireAdmin, requireAnyAuth } from "../middlewares/requireAuth";
import { encryptPassword, decryptPassword } from "../lib/password-vault";
import { attemptMarks } from "../lib/scoring";

const router: IRouter = Router();

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Next number after the highest existing one, so deleted records never cause a duplicate ID.
async function generateStudentId(courseCode: string, tx: Tx | typeof db = db): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `${courseCode.toUpperCase()}-${year}-`;

  const rows = await tx
    .select({ studentId: studentsTable.studentId })
    .from(studentsTable)
    .where(ilike(studentsTable.studentId, `${prefix}%`));

  const max = rows.reduce((m, r) => Math.max(m, parseInt(r.studentId.slice(prefix.length), 10) || 0), 0);
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
}

// The academy's default: first name in small letters + last 2 digits of the Student ID.
function defaultPassword(fullName: string, studentId: string): string {
  return fullName.trim().split(/\s+/)[0].toLowerCase() + studentId.slice(-2);
}

// The database requires these; the registration form no longer asks for them.
function registrationDefaults() {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  return { mobile: "", batch: "", admissionDate: today };
}

function buildStudentResponse(student: typeof studentsTable.$inferSelect, courseName: string) {
  return {
    id: student.id,
    studentId: student.studentId,
    fullName: student.fullName,
    mobile: student.mobile,
    email: student.email ?? null,
    dateOfBirth: student.dateOfBirth ?? null,
    gender: student.gender ?? null,
    address: student.address ?? null,
    courseId: student.courseId,
    courseName,
    batch: student.batch,
    trainer: student.trainer ?? null,
    admissionDate: student.admissionDate,
    courseDuration: student.courseDuration ?? null,
    createdAt: student.createdAt.toISOString(),
  };
}

router.get("/students", requireAdmin, async (req, res): Promise<void> => {
  const courseIdQ = req.query.courseId ? parseInt(String(req.query.courseId), 10) : undefined;
  const search = req.query.search ? String(req.query.search) : undefined;
  const batch = req.query.batch ? String(req.query.batch) : undefined;

  const conditions = [];
  if (courseIdQ && !isNaN(courseIdQ)) conditions.push(eq(studentsTable.courseId, courseIdQ));
  if (batch) conditions.push(eq(studentsTable.batch, batch));
  if (search) conditions.push(ilike(studentsTable.fullName, `%${search}%`));

  const students = await db
    .select()
    .from(studentsTable)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(studentsTable.createdAt));

  const courses = await db.select().from(coursesTable);
  const courseMap = new Map(courses.map(c => [c.id, c.courseName]));

  const bestRows = await db
    .select({ studentId: testAttemptsTable.studentId, best: max(testAttemptsTable.percentage) })
    .from(testAttemptsTable)
    .where(eq(testAttemptsTable.status, "completed"))
    .groupBy(testAttemptsTable.studentId);
  const bestMap = new Map(bestRows.map(r => [r.studentId, Number(r.best)]));

  res.json(students.map(s => ({
    ...buildStudentResponse(s, courseMap.get(s.courseId) ?? ""),
    bestPercentage: bestMap.get(s.id) ?? null,
  })));
});

router.post("/students", requireAdmin, async (req, res): Promise<void> => {
  const parsed = CreateStudentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { courseId, password, ...rest } = parsed.data;

  const [course] = await db.select().from(coursesTable).where(eq(coursesTable.id, courseId)).limit(1);
  if (!course) { res.status(400).json({ error: "Course not found" }); return; }

  const studentId = await generateStudentId(course.courseCode);
  const plainPassword = password || defaultPassword(rest.fullName, studentId);
  const defaults = registrationDefaults();
  const passwordHash = await bcrypt.hash(plainPassword, 10);

  const [student] = await db.insert(studentsTable).values({
    studentId,
    fullName: rest.fullName,
    mobile: rest.mobile ?? defaults.mobile,
    email: rest.email ?? null,
    dateOfBirth: rest.dateOfBirth ?? null,
    gender: rest.gender ?? null,
    address: rest.address ?? null,
    courseId,
    batch: rest.batch ?? defaults.batch,
    trainer: rest.trainer ?? null,
    admissionDate: rest.admissionDate || defaults.admissionDate,
    courseDuration: rest.courseDuration ?? null,
    passwordHash,
    passwordEncrypted: encryptPassword(plainPassword),
  }).returning();

  res.status(201).json({ ...buildStudentResponse(student, course.courseName), password: plainPassword });
});

router.post("/students/bulk", requireAdmin, async (req, res): Promise<void> => {
  const parsed = BulkCreateStudentsBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const courses = await db.select().from(coursesTable);
  const courseMap = new Map(courses.map(c => [c.id, c]));
  const entries = parsed.data.students.map(s => ({ fullName: s.fullName.trim(), course: courseMap.get(s.courseId) }));
  if (entries.some(e => !e.fullName || !e.course)) {
    res.status(400).json({ error: "Every row needs a student name and a valid course" });
    return;
  }

  // All rows are saved, or none.
  const created = await db.transaction(async (tx) => {
    const out = [];
    for (const { fullName, course } of entries) {
      const studentId = await generateStudentId(course!.courseCode, tx);
      const password = defaultPassword(fullName, studentId);
      const [student] = await tx.insert(studentsTable).values({
        ...registrationDefaults(),
        studentId,
        fullName,
        courseId: course!.id,
        passwordHash: await bcrypt.hash(password, 10),
        passwordEncrypted: encryptPassword(password),
      }).returning();
      out.push({ id: student.id, studentId: student.studentId, fullName, courseName: course!.courseName, password });
    }
    return out;
  });

  res.status(201).json(created);
});

router.post("/students/:id/reset-password", requireAdmin, async (req, res): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const [existing] = await db.select().from(studentsTable).where(eq(studentsTable.id, id)).limit(1);
  if (!existing) { res.status(404).json({ error: "Student not found" }); return; }

  const password = defaultPassword(existing.fullName, existing.studentId);
  const [student] = await db.update(studentsTable)
    .set({ passwordHash: await bcrypt.hash(password, 10), passwordEncrypted: encryptPassword(password) })
    .where(eq(studentsTable.id, id))
    .returning();
  if (!student) { res.status(404).json({ error: "Student not found" }); return; }

  const [course] = await db.select().from(coursesTable).where(eq(coursesTable.id, student.courseId)).limit(1);
  res.json({ id, studentId: student.studentId, fullName: student.fullName, courseName: course?.courseName ?? "", password });
});

/** Certificate from the best completed test of the student's current course. */
async function sendCertificate(id: number, res: Response): Promise<void> {
  const [student] = await db.select().from(studentsTable).where(eq(studentsTable.id, id)).limit(1);
  if (!student) { res.status(404).json({ error: "Student not found" }); return; }
  const [course] = await db.select().from(coursesTable).where(eq(coursesTable.id, student.courseId)).limit(1);

  const [best] = await db
    .select()
    .from(testAttemptsTable)
    .where(and(
      eq(testAttemptsTable.studentId, id),
      eq(testAttemptsTable.courseId, student.courseId),
      eq(testAttemptsTable.status, "completed"),
    ))
    .orderBy(desc(testAttemptsTable.percentage), desc(testAttemptsTable.completedAt))
    .limit(1);
  if (!course || !best?.completedAt) {
    res.status(404).json({ error: "A certificate needs at least one completed test" });
    return;
  }

  res.json({
    fullName: student.fullName,
    courseName: course.courseName,
    percentage: parseFloat(best.percentage),
    completedAt: best.completedAt.toISOString(),
  });
}

router.get("/students/:id/certificate", requireAdmin, async (req, res): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  await sendCertificate(id, res);
});

router.get("/students/credentials", requireAdmin, async (_req, res): Promise<void> => {
  const students = await db.select().from(studentsTable).orderBy(desc(studentsTable.createdAt));
  const courses = await db.select().from(coursesTable);
  const courseMap = new Map(courses.map(c => [c.id, c.courseName]));

  res.set("Cache-Control", "no-store");
  res.json(students.map(s => ({
    id: s.id,
    studentId: s.studentId,
    fullName: s.fullName,
    courseName: courseMap.get(s.courseId) ?? "",
    password: decryptPassword(s.passwordEncrypted),
  })));
});

// Admin-only: get any student by DB id.
// Students get their own profile via /api/auth/me (no PII endpoint needed for students).
router.get("/students/:id", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const [student] = await db.select().from(studentsTable).where(eq(studentsTable.id, id)).limit(1);
  if (!student) { res.status(404).json({ error: "Student not found" }); return; }

  const [course] = await db.select().from(coursesTable).where(eq(coursesTable.id, student.courseId)).limit(1);
  res.json(buildStudentResponse(student, course?.courseName ?? ""));
});

router.patch("/students/:id", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const parsed = UpdateStudentBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const { password, ...rest } = parsed.data;
  const updates: Record<string, unknown> = { ...rest };
  if (updates.dateOfBirth === "") updates.dateOfBirth = null; // empty date is rejected by the database

  if (password) {
    updates.passwordHash = await bcrypt.hash(password, 10);
    updates.passwordEncrypted = encryptPassword(password);
    delete updates.password;
  }

  const [student] = await db.update(studentsTable).set(updates).where(eq(studentsTable.id, id)).returning();
  if (!student) { res.status(404).json({ error: "Student not found" }); return; }

  const [course] = await db.select().from(coursesTable).where(eq(coursesTable.id, student.courseId)).limit(1);
  res.json(buildStudentResponse(student, course?.courseName ?? ""));
});

router.delete("/students/:id", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  await db.delete(studentsTable).where(eq(studentsTable.id, id));
  res.json({ success: true });
});

// Students may only fetch their own stats; admins may fetch any student's stats.
router.get("/students/:id/stats", requireAnyAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const jwt = (req as any).jwtPayload as { role?: string; studentDbId?: number } | undefined;
  const role = jwt?.role ?? req.session.role;
  const studentDbId = jwt?.studentDbId ?? req.session.studentDbId;
  const isAdmin = role === "admin";
  const isOwnRecord = role === "student" && studentDbId === id;
  if (!isAdmin && !isOwnRecord) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const attempts = await db
    .select()
    .from(testAttemptsTable)
    .where(and(eq(testAttemptsTable.studentId, id), eq(testAttemptsTable.status, "completed")))
    .orderBy(desc(testAttemptsTable.completedAt));

  const totalAttempts = attempts.length;
  const scores = attempts.map(a => attemptMarks(a).score);
  const highestScore = totalAttempts > 0 ? Math.max(...scores) : 0;
  const averageScore = totalAttempts > 0 ? scores.reduce((sum, n) => sum + n, 0) / totalAttempts : 0;
  const highestPercentage = totalAttempts > 0 ? Math.max(...attempts.map(a => parseFloat(String(a.percentage)))) : 0;
  const averagePercentage = totalAttempts > 0 ? attempts.reduce((sum, a) => sum + parseFloat(String(a.percentage)), 0) / totalAttempts : 0;

  const recentAttempts = attempts.slice(0, 5).map(a => ({
    id: a.id,
    courseId: a.courseId,
    courseName: "",
    ...attemptMarks(a),
    totalQuestions: a.totalQuestions,
    correct: a.correct,
    wrong: a.wrong,
    skipped: a.skipped,
    percentage: parseFloat(String(a.percentage)),
    durationSeconds: a.durationSeconds,
    completedAt: a.completedAt?.toISOString() ?? new Date().toISOString(),
  }));

  res.json({
    totalAttempts,
    highestScore,
    averageScore: Math.round(averageScore * 10) / 10,
    highestPercentage: Math.round(highestPercentage * 10) / 10,
    averagePercentage: Math.round(averagePercentage * 10) / 10,
    recentAttempts,
  });
});

export default router;
