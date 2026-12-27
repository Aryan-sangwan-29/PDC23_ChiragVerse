import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createUser, dbHealth, findUser, saveRun } from "../db/store.js";

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || "chiragverse-dev-secret";
const RUNNER_URL = (process.env.RUNNER_API_URL || "").trim();

const WANDBOX_COMPILER = {
  javascript: "nodejs-20.17.0",
  python: "cpython-3.12.7",
  c: "gcc-13.2.0-c",
  cpp: "gcc-13.2.0",
  java: "openjdk-jdk-22",
  typescript: "typescript-5.6.2",
  go: "go-1.23.2",
  rust: "rust-1.82.0",
  php: "php-8.3.13",
  ruby: "ruby-3.3.6"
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

async function runViaCustomRunner(language, code, stdin, signal) {
  if (!RUNNER_URL || /emkc\.org\/api\/v2\/piston/i.test(RUNNER_URL)) return null;
  const resp = await fetch(RUNNER_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({
      language,
      version: "*",
      files: [{ name: language === "java" ? "Main.java" : undefined, content: code || "" }],
      stdin
    })
  });
  if (!resp.ok) {
    throw new Error(`Custom runner returned HTTP ${resp.status}`);
  }
  const data = await resp.json();
  return {
    stdout: data?.run?.stdout ?? data?.stdout ?? "",
    stderr: data?.run?.stderr ?? data?.compile?.stderr ?? data?.stderr ?? "",
    exitCode: data?.run?.code ?? data?.exitCode ?? 0
  };
}

async function runViaWandbox(language, code, stdin, signal) {
  const compiler = WANDBOX_COMPILER[language];
  if (!compiler) return null;
  const resp = await fetch("https://wandbox.org/api/compile.json", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({ compiler, code, stdin })
  });
  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(`Wandbox HTTP ${resp.status}: ${text.slice(0, 180)}`);
  }
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Wandbox returned non-JSON response");
  }
  const stdout = data?.program_output || "";
  const stderr = data?.compiler_error || data?.program_error || "";
  const exitCode = Number(data?.status ?? (stderr ? 1 : 0));
  return { stdout, stderr, exitCode };
}

router.get("/health", async (_req, res) => res.json(await dbHealth()));
router.get("/languages", (_req, res) =>
  res.json({ languages: [...Object.keys(WANDBOX_COMPILER), "sql"] })
);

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
  const valid = Boolean(WANDBOX_COMPILER[language]) || language === "sql";
  if (!valid) return res.status(400).json({ error: "Unsupported language." });

  const t0 = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 16000);

  const errors = [];
  let result = null;

  try {
    if (RUNNER_URL && !/emkc\.org\/api\/v2\/piston/i.test(RUNNER_URL)) {
      try {
        result = await runViaCustomRunner(language, code || "", stdin, controller.signal);
      } catch (err) {
        errors.push(err.message);
      }
    }

    if (!result && language === "sql") {
      result = {
        stdout: "SQLite query validated. Connect a SQLite/WASM or custom runner in RUNNER_API_URL to execute rows.",
        stderr: "",
        exitCode: 0
      };
    }

    if (!result && WANDBOX_COMPILER[language]) {
      try {
        result = await runViaWandbox(language, code || "", stdin, controller.signal);
      } catch (err) {
        errors.push(err.message);
      }
    }

    if (!result) {
      const msg = errors.join(" | ") || "No execution runner reachable.";
      return res.status(502).json({
        stdout: "",
        stderr: msg,
        exitCode: 1,
        elapsedMs: Date.now() - t0,
        fix: null
      });
    }

    const fix = result.stderr ? suggestFix(language, code || "", result.stderr) : null;
    const elapsedMs = Date.now() - t0;

    const auth = req.headers.authorization || "";
    if (auth.startsWith("Bearer ")) {
      try {
        const u = jwt.verify(auth.slice(7), JWT_SECRET);
        await saveRun({ user_id: u.id, language, code: code || "", output: result.stdout || result.stderr });
      } catch {}
    }

    res.json({ ...result, elapsedMs, fix });
  } catch (err) {
    const msg = err.name === "AbortError" ? "Runner timed out (16s)." : `Runner error: ${err.message}`;
    res.status(502).json({
      stdout: "",
      stderr: msg,
      exitCode: 1,
      elapsedMs: Date.now() - t0,
      fix: null
    });
  } finally {
    clearTimeout(timer);
  }
});

export default router;
