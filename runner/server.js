import express from "express";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { spawn } from "child_process";

const app = express();
app.use(express.json({ limit: "512kb" }));

const AUTH_TOKEN = (process.env.RUNNER_AUTH_TOKEN || "").trim();

app.use((req, res, next) => {
  if (req.path === "/health") return next();
  if (AUTH_TOKEN && req.headers.authorization !== `Bearer ${AUTH_TOKEN}`) {
    return res.status(401).json({ error: "Unauthorized runner request" });
  }
  next();
});

app.get("/health", (_req, res) => res.json({ ok: true, warm: true }));

function runProc(cmd, args, cwd, stdin = "", timeoutMs = 4500) {
  return new Promise((resolve) => {
    const env = { ...process.env, GOCACHE: "/tmp/gocache", GOMODCACHE: "/tmp/gomodcache" };
    const child = spawn(cmd, args, { cwd, env });
    let stdout = "";
    let stderr = "";
    let finished = false;

    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      child.kill("SIGKILL");
      resolve({ stdout, stderr: `${stderr}\nExecution timed out`.trim(), exitCode: 124 });
    }, timeoutMs);

    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));

    if (stdin) {
      child.stdin.write(stdin);
    }
    child.stdin.end();

    child.on("close", (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve({ stdout, stderr, exitCode: code ?? 0 });
    });
  });
}

app.post("/", async (req, res) => {
  const { language, files = [], stdin = "" } = req.body || {};
  const code = files?.[0]?.content || "";
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "cv-"));

  try {
    let result;
    if (language === "python") {
      await fs.writeFile(path.join(dir, "main.py"), code);
      result = await runProc("python3", ["main.py"], dir, stdin);
    } else if (language === "c") {
      await fs.writeFile(path.join(dir, "main.c"), code);
      const comp = await runProc("gcc", ["main.c", "-O2", "-o", "main"], dir, "", 6000);
      result = comp.exitCode ? comp : await runProc("./main", [], dir, stdin);
    } else if (language === "cpp") {
      await fs.writeFile(path.join(dir, "main.cpp"), code);
      const comp = await runProc("g++", ["main.cpp", "-O2", "-std=c++20", "-o", "main"], dir, "", 7000);
      result = comp.exitCode ? comp : await runProc("./main", [], dir, stdin);
    } else if (language === "java") {
      await fs.writeFile(path.join(dir, "Main.java"), code);
      const comp = await runProc("javac", ["Main.java"], dir, "", 7000);
      result = comp.exitCode ? comp : await runProc("java", ["-Xmx256m", "Main"], dir, stdin);
    } else if (language === "go") {
      await fs.writeFile(path.join(dir, "main.go"), code);
      result = await runProc("go", ["run", "main.go"], dir, stdin, 8000);
    } else if (language === "rust") {
      await fs.writeFile(path.join(dir, "main.rs"), code);
      const comp = await runProc("rustc", ["main.rs", "-o", "main"], dir, "", 9000);
      result = comp.exitCode ? comp : await runProc("./main", [], dir, stdin);
    } else if (language === "php") {
      await fs.writeFile(path.join(dir, "main.php"), code);
      result = await runProc("php", ["main.php"], dir, stdin);
    } else if (language === "ruby") {
      await fs.writeFile(path.join(dir, "main.rb"), code);
      result = await runProc("ruby", ["main.rb"], dir, stdin);
    } else {
      return res.status(400).json({ error: `Unsupported language: ${language}` });
    }
    res.json(result);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

app.listen(process.env.PORT || 8080, () => console.log("ChiragVerse runner up"));
