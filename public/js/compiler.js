const SAMPLES = {
  javascript: 'console.log("Hello ChiragVerse");\nconsole.log("Factorial 6 =", [1,2,3,4,5,6].reduce((a,b)=>a*b,1));',
  typescript: 'const msg: string = "Hello TypeScript";\nconsole.log(msg);',
  sql: 'SELECT "ChiragVerse" AS app, 720 AS factorial_6;',
  python: 'def fact(n):\n    return 1 if n <= 1 else n * fact(n - 1)\nprint("Factorial 6 =", fact(6))',
  c: '#include <stdio.h>\nint main(void) {\n  printf("Hello C\\n");\n  return 0;\n}',
  cpp: '#include <iostream>\nusing namespace std;\nint main() {\n  cout << "Hello C++\\n";\n  return 0;\n}',
  php: '<?php\necho "Hello PHP\\n";',
  ruby: 'puts "Hello Ruby"'
};

const BG_THEMES = {
  obsidian: { bg: "#0b1020", gutter: "#070b14", fg: "#64748b", light: false },
  dracula: { bg: "#282a36", gutter: "#1e1f29", fg: "#6272a4", light: false },
  forest: { bg: "#0b1f1a", gutter: "#071411", fg: "#5f8d7e", light: false },
  midnight: { bg: "#090d16", gutter: "#05070c", fg: "#64748b", light: false },
  slate: { bg: "#111827", gutter: "#0b1220", fg: "#64748b", light: false },
  tinted: { bg: "#131c2e", gutter: "#0c1322", fg: "#64748b", light: false },
  paper: { bg: "#f8fafc", gutter: "#e2e8f0", fg: "#334155", light: true },
  light: { bg: "#f8fafc", gutter: "#e2e8f0", fg: "#334155", light: true }
};

const TXT_THEMES = {
  white: "#f8fafc",
  "ice-blue": "#7dd3fc",
  emerald: "#34d399",
  "coral-red": "#fb7185",
  amber: "#fbbf24",
  charcoal: "#0f172a",
  cyan: "#22d3ee",
  violet: "#c084fc"
};

const langSel = document.getElementById("langSel");
const bgSel = document.getElementById("bgThemeSel");
const txtSel = document.getElementById("txtThemeSel");
const codeInput = document.getElementById("codeInput");
const syntaxLayer = document.getElementById("syntaxLayer");
const lineGutter = document.getElementById("lineGutter");
const ideBody = document.getElementById("ideBody");
const ideLangBadge = document.getElementById("ideLangBadge");
const runBtn = document.getElementById("runBtn");
const outputBox = document.getElementById("outputBox");
const runMeta = document.getElementById("runMeta");
const logoutBtn = document.getElementById("logoutBtn");

function matchTheme(val, map, fallback) {
  const k = String(val || "").toLowerCase();
  for (const [key, item] of Object.entries(map)) {
    if (k.includes(key)) return item;
  }
  return fallback;
}

function getLangKey(val) {
  const k = String(val || "").toLowerCase();
  if (k.includes("typescript")) return "typescript";
  if (k.includes("javascript")) return "javascript";
  if (k.includes("sql")) return "sql";
  if (k.includes("python")) return "python";
  if (k.includes("cpp") || k.includes("c++")) return "cpp";
  if (k === "c" || k.startsWith("c ") || k.includes("c (")) return "c";
  if (k.includes("php")) return "php";
  if (k.includes("ruby")) return "ruby";
  return k || "javascript";
}

function clearConsole(msg = "Output will appear here...") {
  if (!outputBox) return;
  outputBox.classList.remove("is-error");
  outputBox.textContent = msg;
}

let __cvRaf = 0;
function syncUI() {
  if (__cvRaf) return;
  __cvRaf = requestAnimationFrame(() => { __cvRaf = 0; __syncUINow(); });
}
function __syncUINow() {
  if (!codeInput) return;
  const val = codeInput.value || "";
  const bgTheme = matchTheme(bgSel && bgSel.value, BG_THEMES, BG_THEMES.obsidian);
  let fg = matchTheme(txtSel && txtSel.value, TXT_THEMES, "#f8fafc");
  if (bgTheme.light && fg === "#f8fafc") fg = "#0f172a";

  if (ideBody) {
    ideBody.style.setProperty("--editor-bg", bgTheme.bg);
    ideBody.style.setProperty("--gutter-bg", bgTheme.gutter);
    ideBody.style.setProperty("--gutter-fg", bgTheme.fg);
    ideBody.style.setProperty("--code-fg", fg);
    ideBody.style.backgroundColor = bgTheme.bg;
  }

  codeInput.disabled = false;
  codeInput.readOnly = false;
  codeInput.style.color = fg;
  codeInput.style.caretColor = bgTheme.light ? "#0f172a" : "#22d3ee";

  if (syntaxLayer) {
    syntaxLayer.textContent = val;
    syntaxLayer.style.color = fg;
    syntaxLayer.scrollTop = codeInput.scrollTop;
    syntaxLayer.scrollLeft = codeInput.scrollLeft;
  }

  if (lineGutter) {
    const lines = val.split("\n").length;
    if (lineGutter.dataset.lines !== String(lines)) {
      lineGutter.dataset.lines = String(lines);
      lineGutter.innerHTML = Array.from({ length: lines }, (_, i) => "<span>" + (i + 1) + "</span>").join("\n");
    }
    lineGutter.scrollTop = codeInput.scrollTop;
  }

  if (ideLangBadge && langSel) {
    ideLangBadge.textContent = getLangKey(langSel.value).toUpperCase();
  }
}

function runLocalJs(code) {
  const logs = [];
  const orig = console.log;
  console.log = (...args) => logs.push(args.map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a))).join(" "));
  try {
    const clean = code.replace(/:\s*(string|number|boolean|any)\b/g, "");
    Function('"use strict";' + clean)();
  } finally {
    console.log = orig;
  }
  return logs.join("\n") || "(no output)";
}

function runLocalSql(code) {
  const m = code.match(/SELECT\s+(.+?);?$/i);
  if (!m) return "Executed SQL (local preview)";
  return m[1].split(",").map((part) => part.trim()).join(" | ");
}

if (codeInput) {
  if (!codeInput.value.trim()) {
    const k = getLangKey(langSel && langSel.value);
    codeInput.value = SAMPLES[k] || SAMPLES.javascript;
  }
  codeInput.addEventListener("input", syncUI);
  codeInput.addEventListener("scroll", () => {
    if (syntaxLayer) {
      syntaxLayer.scrollTop = codeInput.scrollTop;
      syntaxLayer.scrollLeft = codeInput.scrollLeft;
    }
    if (lineGutter) {
      lineGutter.scrollTop = codeInput.scrollTop;
    }
  }, { passive: true });
  codeInput.addEventListener("paste", () => setTimeout(syncUI, 0));
}

if (langSel && codeInput) {
  langSel.addEventListener("change", () => {
    const k = getLangKey(langSel.value);
    if (SAMPLES[k]) codeInput.value = SAMPLES[k];
    clearConsole("Ready");
    syncUI();
  });
}

if (bgSel) bgSel.addEventListener("change", syncUI);
if (txtSel) txtSel.addEventListener("change", syncUI);


async function runPyodideFallback(code) {
  if (typeof window.loadPyodide !== "function") {
    await new Promise((resolve, reject) => {
      const sc = document.createElement("script");
      sc.src = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js";
      sc.onload = resolve;
      sc.onerror = () => reject(new Error("Pyodide CDN blocked"));
      document.head.appendChild(sc);
    });
  }
  if (!window.__cvPyodide) {
    window.__cvPyodide = await window.loadPyodide();
  }
  const py = window.__cvPyodide;
  py.runPython("import sys, io\n__buf = io.StringIO()\nsys.stdout = __buf\nsys.stderr = __buf");
  await py.runPythonAsync(code);
  return String(py.runPython("__buf.getvalue()") || "(no output)");
}

if (runBtn) {
  runBtn.onclick = async () => {
    const lang = getLangKey(langSel && langSel.value);
    const code = (codeInput && codeInput.value) || "";
    if (!code.trim()) return clearConsole("Empty code");

    runBtn.disabled = true;
    clearConsole("Running...");
    const t0 = performance.now();

    try {
      if (lang === "javascript" || lang === "typescript") {
        outputBox.classList.remove("is-error");
        outputBox.textContent = runLocalJs(code);
        if (runMeta) runMeta.textContent = Math.round(performance.now() - t0) + "ms • instant-local";
        return;
      }

      if (lang === "sql") {
        outputBox.classList.remove("is-error");
        outputBox.textContent = runLocalSql(code);
        if (runMeta) runMeta.textContent = Math.round(performance.now() - t0) + "ms • instant-sql";
        return;
      }

      if (lang === "python") {
        outputBox.classList.remove("is-error");
        outputBox.textContent = "Loading Pyodide runtime (first run takes a few seconds)...";
        const out = await runPyodideFallback(code);
        outputBox.textContent = out;
        if (runMeta) runMeta.textContent = Math.round(performance.now() - t0) + "ms • pyodide-browser";
        return;
      }

      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), 9000);
      const res = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ language: lang, code })
      });
      clearTimeout(id);
      const data = await res.json();

      if (res.ok && !data.stderr) {
        outputBox.classList.remove("is-error");
        outputBox.textContent = data.stdout || "(no output)";
        if (runMeta) runMeta.textContent = (data.elapsedMs || 0) + "ms • " + (data.compiler || "api");
      } else {
        outputBox.classList.add("is-error");
        outputBox.textContent = "ERROR:\n" + (data.stderr || "Runner failed");
        if (runMeta) runMeta.textContent = (data.elapsedMs || 0) + "ms • exit " + (data.exitCode ?? 1);
      }
    } catch (err) {
      outputBox.classList.add("is-error");
      outputBox.textContent = "ERROR:\n" + (err && err.message ? err.message : String(err));
      if (runMeta) runMeta.textContent = Math.round(performance.now() - t0) + "ms • error";
    } finally {
      runBtn.disabled = false;
    }
  };
}

if (logoutBtn) {
  logoutBtn.onclick = () => {
    localStorage.removeItem("cv_token");
    window.location.href = "/";
  };
}

syncUI();
