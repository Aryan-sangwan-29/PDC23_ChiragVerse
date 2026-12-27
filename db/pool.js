import pg from "pg";
const { Pool } = pg;

let pool = null;
let ready = false;

export function hasDb() {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());
}

export function getPool() {
  if (!hasDb()) return null;
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: 5
    });
  }
  return pool;
}

export async function initDb() {
  const client = getPool();
  if (!client) return false;
  if (ready) return true;

  await client.query(`
    CREATE TABLE IF NOT EXISTS cv_users (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS cv_runs (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES cv_users(id) ON DELETE CASCADE,
      language TEXT NOT NULL,
      code TEXT NOT NULL,
      output TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  ready = true;
  return true;
}
