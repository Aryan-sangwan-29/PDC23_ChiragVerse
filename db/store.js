import { getPool, hasDb, initDb } from "./pool.js";

const memUsers = [];
const memRuns = [];

export async function dbHealth() {
  if (!hasDb()) return { ok: true, mode: "memory-fallback" };
  try {
    await initDb();
    await getPool().query("SELECT 1");
    return { ok: true, mode: "neon-postgres" };
  } catch (err) {
    return { ok: true, mode: "memory-fallback", error: err.message };
  }
}

export async function findUser(email) {
  const client = getPool();
  if (client) {
    try {
      await initDb();
      const { rows } = await client.query("SELECT * FROM cv_users WHERE email=$1 LIMIT 1", [email]);
      return rows[0] || null;
    } catch {}
  }
  return memUsers.find((u) => u.email === email) || null;
}

export async function createUser({ name, email, password_hash }) {
  const client = getPool();
  if (client) {
    try {
      await initDb();
      const { rows } = await client.query(
        "INSERT INTO cv_users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email",
        [name, email, password_hash]
      );
      return rows[0];
    } catch (err) {
      if (err.code === "23505") throw new Error("Email already registered");
    }
  }
  if (memUsers.some((u) => u.email === email)) throw new Error("Email already registered");
  const user = { id: Date.now(), name, email, password_hash };
  memUsers.push(user);
  return { id: user.id, name: user.name, email: user.email };
}

export async function saveRun({ user_id, language, code, output }) {
  const client = getPool();
  if (client) {
    try {
      await initDb();
      const { rows } = await client.query(
        "INSERT INTO cv_runs (user_id, language, code, output) VALUES ($1, $2, $3, $4) RETURNING *",
        [user_id, language, code, output]
      );
      return rows[0];
    } catch {}
  }
  const run = { id: Date.now(), user_id, language, code, output, created_at: new Date().toISOString() };
  memRuns.unshift(run);
  return run;
}
