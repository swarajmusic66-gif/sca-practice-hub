// Adds the column for the admin's password view. Safe to run on every deploy.
const { Client } = require("pg");

(async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  await client.query("ALTER TABLE students ADD COLUMN IF NOT EXISTS password_encrypted text");
  await client.end();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
