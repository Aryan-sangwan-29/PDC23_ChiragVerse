import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createUser, dbHealth, findUser, saveRun } from "../db/store.js";

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || "chiragverse-dev-secret";
const RUNNER_URL = (process.env.RUNNER_API_URL || "").trim();
const RUNNER_AUTH_TOKEN = (process.env.RUNNER_AUTH_TOKEN || "").trim();
const EXTRA_RUNNERS = (process.env.EXTRA_RUNNER_URLS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const JUDGE0_HOST = (process.env.JUDGE0_API_HOST || "judge0-ce.p.rapidapi.com").trim();
const JUDGE0_KEY = (process.env.JUDGE0_API_KEY || "").trim();

const JUDGE0_LANG_ID = {
  c: 50,          // C (GCC 9.2.0)
  cpp: 54,        // C++ (GCC 9.2.0)
  java: 62,       // Java (OpenJDK 13.0.1)
  go: 60,         // Go (1.13.5)
  rust: 73,       // Rust (1.40.0)
  php: 68,        // PHP (7.4.1)
  ruby: 72,       // Ruby (2.7.0)
  python: 71,     // Python (3.8.1)
  javascript: 63, // JavaScript (Node.js 12.14.0)
  typescript: 74  // TypeScript (3.7.4)
};

const LANG_PREFIXES = {
  javascript: ["nodejs", "node"],
  python: ["cpython", "pypy"],
  c: ["gcc-head-c", "gcc"],
  cpp: ["gcc-head", "g++"],
  java: ["openjdk", "jdk"],
  typescript: ["typescript"],
  go: ["go"],
  rust: ["rust"],
  php: ["php"],
  ruby: ["ruby"]
};

const SUPPORTED_LANGS = [
  "javascript",
  "typescript",
  "sql",
  "python",
  "c",
  "cpp",
  "java",
  "go",
  "rust",
  "php",
  "ruby"
];

let wandboxCache = { list: null, expiresAt: 0 };

function suggestFix(lang, code, errText) {
  if (!errText) return null;
  let hint = "Check syntax, brackets, imports, or variable names.";
  let fixedCode = code;
  if (/expected ';'/i.test(errText)) {
    hint = "Missing semicolon (;) detected.";
    fixedCode = code
      .split("\n")
      .map((l) => (l.trim() && !/[;{}]$/.test(l.trim()) ? `${l};` : l))
      .join("\n");
  } else if (/SyntaxError/i.test(errText) && lang === "python") {
    hint = "Check missing colons (:) or indentation in Python.";
  }
  return { hint, fixedCode };
}

async function runViaJudge0(language, code, stdin, signal) {
  const language_id = JUDGE0_LANG_ID[language];
  if (!JUDGE0_KEY || !language_id) return null;

  const url = `https://${JUDGE0_HOST}/submissions?base64_encoded=false&wait=true`;
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-RapidAPI-Key": JUDGE0_KEY,
      "X-RapidAPI-Host": JUDGE0_HOST
    },
    signal,
    body: JSON.stringify({
      language_id,
      source_code: code || "",
      stdin: stdin || ""
    })
  });

  const text = await resp.text();
  if (!resp.ok) throw new Error(`Judge0 HTTP ${resp.status}: ${text.slice(0, 140)}`);

  const data = JSON.parse(text);
  const stdout = data?.stdout || "";
  const stderr = data?.stderr || data?.compile_output || data?.message || "";
  const exitCode = Number(data?.exit_code ?? (stderr ? 1 : 0));
  return { stdout, stderr, exitCode, compiler: "judge0-ce" };
}

async function callEndpoint(url, payload, signal) {
  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(RUNNER_AUTH_TOKEN ? { Authorization: `Bearer ${RUNNER_AUTH_TOKEN}` } : {}) },
    signal,
    body: JSON.stringify(payload)
  });
  const text = await resp.text();
  if (!resp.ok) throw new Error(`${new URL(url).hostname} HTTP ${resp.status}`);
  const data = JSON.parse(text);
  const stdout = data?.run?.stdout ?? data?.stdout ?? data?.program_output ?? "";
  const stderr =
    data?.run?.stderr ??
    data?.compile?.stderr ??
    data?.stderr ??
    data?.compiler_error ??
    data?.program_error ??
    "";
  const exitCode = Number(data?.run?.code ?? data?.exitCode ?? data?.status ?? (stderr ? 1 : 0));
  return { stdout, stderr, exitCode, compiler: new URL(url).hostname };
}

async function getWandboxList(signal) {
  if (wandboxCache.list && Date.now() < wandboxCache.expiresAt) return wandboxCache.list;
  const resp = await fetch("https://wandbox.org/api/list.json", { signal });
  if (!resp.ok) return null;
  const list = await resp.json();
  if (!Array.isArray(list)) return null;
  wandboxCache = { list, expiresAt: Date.now() + 10 * 60 * 1000 };
  return list;
}

function pickCompiler(language, list) {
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

async function callWandbox(language, code, stdin, signal) {
  const list = await getWandboxList(signal);
  const compiler = pickCompiler(language, list);
  if (!compiler) throw new Error(`No Wandbox compiler for ${language}`);
  const resp = await fetch("https://wandbox.org/api/compile.json", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({ compiler, code, stdin })
  });
  const text = await resp.text();
  if (!resp.ok) throw new Error(`wandbox HTTP ${resp.status}`);
  const data = JSON.parse(text);
  const stdout = data?.program_output || "";
  const stderr = data?.compiler_error || data?.program_error || "";
  if (/catatonit|failed to exec pid1/i.test(stderr)) {
    throw new Error(`wandbox runtime error (${compiler})`);
  }
  return { stdout, stderr, exitCode: Number(data?.status ?? (stderr ? 1 : 0)), compiler };
}

router.get("/health", async (_req, res) => {
  const health = await dbHealth();
  res.json({
    ...health,
    judge0Configured: Boolean(JUDGE0_KEY),
    customRunnerConfigured: Boolean(RUNNER_URL)
  });
});

router.get("/languages", (_req, res) => res.json({ languages: SUPPORTED_LANGS }));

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
  if (!SUPPORTED_LANGS.includes(language)) {
    return res.status(400).json({ error: "Unsupported language." });
  }

  const t0 = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort("Runner timeout (15s)"), 15000);

  const payload = {
    language,
    version: "*",
    files: [{ name: language === "java" ? "Main.java" : undefined, content: code || "" }],
    stdin
  };

  const candidates = [];
  if (JUDGE0_KEY && JUDGE0_LANG_ID[language]) {
    candidates.push(runViaJudge0(language, code || "", stdin, controller.signal));
  }
  for (const u of [RUNNER_URL, ...EXTRA_RUNNERS]) {
    if (u && !/emkc\.org\/api\/v2\/piston/i.test(u)) {
      candidates.push(callEndpoint(u, payload, controller.signal));
    }
  }
  if (LANG_PREFIXES[language]) {
    candidates.push(callWandbox(language, code || "", stdin, controller.signal));
  }

  try {
    const result = await Promise.any(candidates);
    const elapsedMs = Date.now() - t0;
    const fix = result.stderr ? suggestFix(language, code || "", result.stderr) : null;

    const auth = req.headers.authorization || "";
    if (auth.startsWith("Bearer ")) {
      try {
        const u = jwt.verify(auth.slice(7), JWT_SECRET);
        await saveRun({ user_id: u.id, language, code: code || "", output: result.stdout || result.stderr });
      } catch {}
    }

    res.json({ ...result, elapsedMs, fix });
  } catch (err) {
    const reasons = Array.isArray(err?.errors)
      ? err.errors.map((e) => e?.message || String(e)).join(" | ")
      : err?.message || "Runner failed";
    res.status(504).json({
      stdout: "",
      stderr: reasons,
      exitCode: 1,
      elapsedMs: Date.now() - t0,
      fix: suggestFix(language, code || "", reasons)
    });
  } finally {
    clearTimeout(timer);
  }
});

export default router;
