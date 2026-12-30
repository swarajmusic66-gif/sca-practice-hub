// Adds new columns only; existing rows are kept. Safe to run on every deploy.
const { Client } = require("pg");

(async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  await client.query("ALTER TABLE students ADD COLUMN IF NOT EXISTS password_encrypted text");
  await client.query(`ALTER TABLE questions
    ADD COLUMN IF NOT EXISTS question_type text NOT NULL DEFAULT 'single',
    ADD COLUMN IF NOT EXISTS options jsonb,
    ADD COLUMN IF NOT EXISTS marks numeric(6,2) NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS partial_marking boolean NOT NULL DEFAULT false`);
  await client.query(`ALTER TABLE test_attempts
    ADD COLUMN IF NOT EXISTS marks_obtained numeric(8,2),
    ADD COLUMN IF NOT EXISTS total_marks numeric(8,2)`);
  await client.query("ALTER TABLE questions ADD COLUMN IF NOT EXISTS translations jsonb");
  await client.query("ALTER TABLE courses ADD COLUMN IF NOT EXISTS name_translations jsonb");
  await client.query("ALTER TABLE students ADD COLUMN IF NOT EXISTS language text");
  await client.end();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
