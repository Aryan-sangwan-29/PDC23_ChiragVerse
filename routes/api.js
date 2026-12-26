import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createUser, dbHealth, findUser, saveRun } from "../db/store.js";

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || "chiragverse-dev-secret";
const RUNNER_URL = process.env.RUNNER_API_URL || "https://emkc.org/api/v2/piston/execute";

const LANG_MAP = {
  javascript: { piston: "javascript", version: "18.15.0" },
  python: { piston: "python", version: "3.10.0" },
  c: { piston: "c", version: "10.2.0" },
  cpp: { piston: "c++", version: "10.2.0" },
  java: { piston: "java", version: "15.0.2" },
  typescript: { piston: "typescript", version: "5.0.3" },
  go: { piston: "go", version: "1.16.2" },
  rust: { piston: "rust", version: "1.68.2" },
  php: { piston: "php", version: "8.2.3" },
  ruby: { piston: "ruby", version: "3.0.1" },
  sql: { piston: "sqlite3", version: "3.36.0" }
};

function suggestFix(lang, code, errText) {
  if (!errText) return null;
  let fixed = code;
  let hint = "Check syntax, brackets, imports, or variable names near the error.";
  if (/expected ';'/i.test(errText)) {
    hint = "Missing semicolon (;) detected.";
    fixed = code
      .split("\n")
      .map((l) => (l.trim() && !/[;{}]$/.test(l.trim()) ? `${l};` : l))
      .join("\n");
  } else if (/SyntaxError/i.test(errText) && lang === "python") {
    hint = "Python syntax error: check missing colons (:) or indentation.";
    fixed = code
      .split("\n")
      .map((l) => (/^(if|for|while|def|class)\b.*[^:]$/.test(l.trim()) ? `${l}:` : l))
      .join("\n");
  } else if (/not defined|undeclared/i.test(errText)) {
    hint = "Identifier used before declaration or missing header/import.";
  } else if (/Unexpected token|missing \)/i.test(errText)) {
    hint = "Unclosed parenthesis or bracket detected.";
    fixed = `${code})`;
  }
  return { hint, fixedCode: fixed };
}

router.get("/health", async (_req, res) => res.json(await dbHealth()));
router.get("/languages", (_req, res) => res.json({ languages: Object.keys(LANG_MAP) }));

router.post("/auth/register", async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password || password.length < 6) {
    return res.status(400).json({ error: "Name, email, and 6+ char password required." });
  }
  try {
    const user = await createUser({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password_hash: await bcrypt.hash(password, 10)
    });
    const token = jwt.sign(user, JWT_SECRET, { expiresIn: "7d" });
    res.status(201).json({ user, token });
  } catch (err) {
    res.status(409).json({ error: err.message });
  }
});

router.post("/auth/login", async (req, res) => {
  const { email, password } = req.body || {};
  const user = await findUser(String(email || "").trim().toLowerCase());
  if (!user || !(await bcrypt.compare(password || "", user.password_hash))) {
    return res.status(401).json({ error: "Invalid email or password." });
  }
  const safe = { id: user.id, name: user.name, email: user.email };
  const token = jwt.sign(safe, JWT_SECRET, { expiresIn: "7d" });
  res.json({ user: safe, token });
});

router.post("/run", async (req, res) => {
  const { language, code, stdin = "" } = req.body || {};
  const spec = LANG_MAP[language];
  if (!spec) return res.status(400).json({ error: "Unsupported language." });

  const t0 = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const resp = await fetch(RUNNER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        language: spec.piston,
        version: spec.version,
        files: [{ name: language === "java" ? "Main.java" : undefined, content: code || "" }],
        stdin
      })
    });

    const raw = await resp.text();
    let data = {};
    try { data = JSON.parse(raw); } catch { data = { message: raw }; }

    if (!resp.ok) {
      const msg = data?.message || `Runner HTTP ${resp.status}`;
      return res.status(502).json({
        stdout: "",
        stderr: msg,
        exitCode: resp.status,
        elapsedMs: Date.now() - t0,
        fix: suggestFix(language, code || "", msg)
      });
    }

    const stdout = data?.run?.stdout || "";
    const stderr = data?.run?.stderr || data?.compile?.stderr || "";
    const fix = stderr ? suggestFix(language, code || "", stderr) : null;
    const elapsedMs = Date.now() - t0;

    const auth = req.headers.authorization || "";
    if (auth.startsWith("Bearer ")) {
      try {
        const u = jwt.verify(auth.slice(7), JWT_SECRET);
        await saveRun({ user_id: u.id, language, code: code || "", output: stdout || stderr });
      } catch {}
    }

    res.json({ stdout, stderr, exitCode: data?.run?.code ?? 0, elapsedMs, fix });
  } catch (err) {
    const msg = err.name === "AbortError" ? "Runner timed out (12s)." : `Runner unavailable: ${err.message}`;
    res.status(502).json({
      stdout: "",
      stderr: msg,
      exitCode: 1,
      elapsedMs: Date.now() - t0,
      fix: suggestFix(language, code || "", msg)
    });
  } finally {
    clearTimeout(timer);
  }
});

export default router;
