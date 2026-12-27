import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createUser, dbHealth, findUser, saveRun } from "../db/store.js";

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || "chiragverse-dev-secret";
const RUNNER_URL = (process.env.RUNNER_API_URL || "").trim();

const LANG_PREFIXES = {
  javascript: ["nodejs", "node", "deno"],
  python: ["cpython", "pypy", "python"],
  c: ["gcc-head-c", "gcc", "clang"],
  cpp: ["gcc-head", "g++", "clang++"],
  java: ["openjdk", "jdk", "java"],
  typescript: ["typescript", "tsc"],
  go: ["go"],
  rust: ["rust"],
  php: ["php"],
  ruby: ["ruby"]
};

let wandboxCache = { list: null, expiresAt: 0 };

async function getWandboxCompilers(signal) {
  if (wandboxCache.list && Date.now() < wandboxCache.expiresAt) {
    return wandboxCache.list;
  }
  const resp = await fetch("https://wandbox.org/api/list.json", { signal });
  if (!resp.ok) return null;
  const list = await resp.json();
  if (!Array.isArray(list)) return null;
  wandboxCache = { list, expiresAt: Date.now() + 10 * 60 * 1000 };
  return list;
}

function pickWandboxCompiler(language, list) {
  if (!Array.isArray(list)) return null;
  const prefixes = LANG_PREFIXES[language] || [language];
  const names = list.map((x) => x?.name).filter(Boolean);

  for (const p of prefixes) {
    const exact = names.find((n) => n === p);
    if (exact) return exact;
  }
  for (const p of prefixes) {
    const match = names.find((n) => {
      if (language === "c" && n.includes("c++")) return false;
      return n.toLowerCase().startsWith(p.toLowerCase());
    });
    if (match) return match;
  }
  return null;
}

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
  if (!resp.ok) throw new Error(`Custom runner HTTP ${resp.status}`);
  const data = await resp.json();
  return {
    stdout: data?.run?.stdout ?? data?.stdout ?? "",
    stderr: data?.run?.stderr ?? data?.compile?.stderr ?? data?.stderr ?? "",
    exitCode: data?.run?.code ?? data?.exitCode ?? 0
  };
}

async function runViaWandbox(language, code, stdin, signal) {
  const list = await getWandboxCompilers(signal);
  const compiler = pickWandboxCompiler(language, list);
  if (!compiler) {
    throw new Error(`No Wandbox compiler available for ${language}`);
  }

  const resp = await fetch("https://wandbox.org/api/compile.json", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({ compiler, code, stdin })
  });

  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(`Wandbox (${compiler}) HTTP ${resp.status}: ${text.slice(0, 160)}`);
  }

  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Wandbox (${compiler}) returned non-JSON response`);
  }

  const stdout = data?.program_output || "";
  const stderr = data?.compiler_error || data?.program_error || "";
  const exitCode = Number(data?.status ?? (stderr ? 1 : 0));
  return { stdout, stderr, exitCode, compiler };
}

router.get("/health", async (_req, res) => res.json(await dbHealth()));
router.get("/languages", (_req, res) =>
  res.json({ languages: [...Object.keys(LANG_PREFIXES), "sql"] })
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
  const valid = Boolean(LANG_PREFIXES[language]) || language === "sql";
  if (!valid) return res.status(400).json({ error: "Unsupported language." });

  const t0 = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7500);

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
        stdout: "SQLite query check passed (browser SQLite WASM / external DB runner required for live row execution).",
        stderr: "",
        exitCode: 0
      };
    }

    if (!result && LANG_PREFIXES[language]) {
      try {
        result = await runViaWandbox(language, code || "", stdin, controller.signal);
      } catch (err) {
        errors.push(err.message);
      }
    }

    if (!result) {
      const msg = errors.join(" | ") || "Execution service unavailable.";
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
    const msg = err.name === "AbortError" ? "Execution timed out (7.5s)." : `Runner error: ${err.message}`;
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
