const SAMPLES = {
  javascript: 'console.log("Hello ChiragVerse");\nconsole.log("Factorial 6 =", [1,2,3,4,5,6].reduce((a,b)=>a*b,1));',
  typescript: 'const msg: string = "Hello TypeScript";\nconsole.log(msg);',
  sql: 'SELECT "ChiragVerse" AS app, 720 AS factorial_6;',
  python: 'def fact(n):\n    return 1 if n <= 1 else n * fact(n - 1)\nprint("Factorial 6 =", fact(6))',
  c: '#include <stdio.h>\nint main(void){\n  printf("Hello C\\n");\n  return 0;\n}',
  cpp: '#include <iostream>\nusing namespace std;\nint main(){\n  cout << "Hello C++\\n";\n  return 0;\n}',
  php: '<?php\necho "Hello PHP\n";',
  ruby: 'puts "Hello Ruby"'
};
const codeInput = document.getElementById("codeInput");
const syntaxLayer = document.getElementById("syntaxLayer");
const lineGutter = document.getElementById("lineGutter");
const ideBody = document.getElementById("ideBody");
const ideLangBadge = document.getElementById("ideLangBadge");
const cursorPos = document.getElementById("cursorPos");
const bgSel = document.getElementById("bgThemeSel");
const txtSel = document.getElementById("txtThemeSel");
const langSel = document.getElementById("langSel");
const runBtn = document.getElementById("runBtn");
const outputBox = document.getElementById("outputBox");
const runMeta = document.getElementById("runMeta");
const fixBox = document.getElementById("fixBox");

let pyodideReady = null;

const samples = {
  javascript: 'const title = "ChiragVerse";\nfunction greet(name) {\n  return "Hello " + name;\n}\nconsole.log(greet(title));',
  typescript: 'const msg: string = "Hello TypeScript";\nconsole.log(msg.toUpperCase());',
  sql: 'CREATE TABLE dev(id INT, name TEXT);\nINSERT INTO dev VALUES (1, "Chirag"), (2, "Aryan");\nSELECT * FROM dev;',
  python: 'def fact(n):\n    return 1 if n <= 1 else n * fact(n - 1)\n\nprint("Factorial 6 =", fact(6))',
  c: '#include <stdio.h>\nint main() {\n  printf("Hello C\\n");\n  return 0;\n}',
  cpp: '#include <iostream>\nint main() {\n  std::cout << "Hello C++" << std::endl;\n  return 0;\n}',
Hello Java");\n  }\n}',
  php: '<?php\necho "Hello PHP\\n";\n?>',
  ruby: 'puts "Hello Ruby"'
};

const KW_SET = new Set([
  "const","let","var","function","return","if","else","for","while","def","class","import","from",
  "public","static","void","int","float","double","string","new","fn","package","SELECT","INSERT",
  "CREATE","TABLE","VALUES","FROM","WHERE"
]);

const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function clearConsole(statusText = "Ready") {
  outputBox.classList.remove("is-error");
  outputBox.textContent = "Output will appear here...";
  if (runMeta) runMeta.textContent = statusText;
  if (fixBox) fixBox.hidden = true;
}

function highlightCode(text, baseColor) {
  const re = /(\/\/[^\n]*|#[^\n]*|--[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b|[=+\-*/<>!&|?:;{}()[\]])/g;
  let out = "", last = 0, m;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out += `<span style="color:${baseColor}">${escapeHtml(text.slice(last, m.index))}</span>`;
    const tok = m[0], nextChar = text[re.lastIndex] || "", esc = escapeHtml(tok);
    if (/^(\/\/|#|--)/.test(tok)) out += `<span class="tok-cmt">${esc}</span>`;
    else if (/^["'`]/.test(tok)) out += `<span class="tok-str">${esc}</span>`;
    else if (/^\d/.test(tok)) out += `<span class="tok-num">${esc}</span>`;
    else if (KW_SET.has(tok)) out += `<span class="tok-kw">${esc}</span>`;
    else if (/^[A-Za-z_]/.test(tok) && nextChar === "(") out += `<span class="tok-fn">${esc}</span>`;
    else if (/^[=+\-*/<>!&|?:;{}()[\]]/.test(tok)) out += `<span class="tok-op">${esc}</span>`;
    else out += `<span style="color:${baseColor}">${esc}</span>`;
    last = re.lastIndex;
  }
  if (last < text.length) out += `<span style="color:${baseColor}">${escapeHtml(text.slice(last))}</span>`;
  return out;
}

function updateGutterAndHighlight() {
  const text = codeInput.value;
  const lines = text.split("\n");
  const activeIdx = text.slice(0, codeInput.selectionStart || 0).split("\n").length - 1;
  const pos = text.slice(0, codeInput.selectionStart || 0).split("\n");
  lineGutter.innerHTML = lines.map((_, i) => `<div class="${i === activeIdx ? "active-line" : ""}">${i + 1}</div>`).join("");
  syntaxLayer.innerHTML = highlightCode(text, txtSel.value);
  if (cursorPos) cursorPos.textContent = `Ln ${pos.length}, Col ${pos[pos.length - 1].length + 1}`;
  syntaxLayer.scrollTop = codeInput.scrollTop;
  syntaxLayer.scrollLeft = codeInput.scrollLeft;
  lineGutter.scrollTop = codeInput.scrollTop;
}

const applyEditor = () => {
  const bg = bgSel.value;
  const isLight = bg.toLowerCase() === "#f8fafc";
  ideBody.style.setProperty("--editor-bg", bg);
  ideBody.style.setProperty("--gutter-bg", isLight ? "#e2e8f0" : "#070b14");
  ideBody.style.setProperty("--gutter-fg", isLight ? "#475569" : "#64748b");
  codeInput.style.caretColor = isLight ? "#0f172a" : "#22d3ee";
  updateGutterAndHighlight();
};

function runLocalJs(code) {
  const logs = [];
  const safeConsole = { log: (...a) => logs.push(a.map((x) => (typeof x === "object" ? JSON.stringify(x) : String(x))).join(" ")) };
  const stripped = code.replace(/:\s*(string|number|boolean|any|void)\b/g, "").replace(/interface\s+\w+\s*\{[\s\S]*?\}/g, "");
  new Function("console", stripped)(safeConsole);
  return logs.join("\n") || "(no output)";
}

function runLocalSql(sql) {
  const tables = {};
  const out = [];
  for (const s of sql.split(";").map((x) => x.trim()).filter(Boolean)) {
    const c = s.match(/^CREATE TABLE\s+(?:IF NOT EXISTS\s+)?(\w+)\s*\((.+)\)$/i);
    if (c) { tables[c[1]] = { cols: c[2].split(",").map((x) => x.trim().split(/\s+/)[0]), rows: [] }; out.push(`Table ${c[1]} ready`); continue; }
    const ins = s.match(/^INSERT INTO\s+(\w+)\s+VALUES\s+(.+)$/i);
    if (ins && tables[ins[1]]) {
      const tuples = [...ins[2].matchAll(/\(([^)]+)\)/g)];
      tuples.forEach((t) => tables[ins[1]].rows.push(t[1].split(",").map((v) => v.trim().replace(/^["']|["']$/g, ""))));
      out.push(`Inserted ${tuples.length} row(s)`); continue;
    }
    const sel = s.match(/^SELECT\s+\*\s+FROM\s+(\w+)$/i);
    if (sel && tables[sel[1]]) {
      out.push(tables[sel[1]].cols.join(" | "));
      tables[sel[1]].rows.forEach((r) => out.push(r.join(" | ")));
    }
  }
  return out.join("\n") || "OK";
}

async function runPyodide(code) {
  if (typeof loadPyodide !== "function") throw new Error("Pyodide not loaded");
  if (!pyodideReady) pyodideReady = loadPyodide();
  const py = await pyodideReady;
  let captured = "";
  py.setStdout({ batched: (msg) => { captured += `${msg}\n`; } });
  py.setStderr({ batched: (msg) => { captured += `ERR: ${msg}\n`; } });
  await py.runPythonAsync(code);
  return captured.trim() || "(no output)";
}

bgSel.onchange = applyEditor;
txtSel.onchange = applyEditor;
langSel.onchange = (e) => {
  codeInput.value = samples[e.target.value] || "";
  if (ideLangBadge) ideLangBadge.textContent = e.target.value.toUpperCase();
  clearConsole("Ready");
  updateGutterAndHighlight();
};
codeInput.addEventListener("input", () => {
  if (!codeInput.value.trim()) clearConsole("Cleared");
  updateGutterAndHighlight();
});
codeInput.addEventListener("click", updateGutterAndHighlight);
codeInput.addEventListener("keyup", updateGutterAndHighlight);
codeInput.addEventListener("scroll", updateGutterAndHighlight);

if (!codeInput.value.trim()) codeInput.value = samples.javascript;
if (ideLangBadge) ideLangBadge.textContent = langSel.value.toUpperCase();
applyEditor();

runBtn.onclick = async () => {
  const lang = langSel.value;
  const code = codeInput.value;
  if (!code.trim()) return clearConsole("Empty code");

  runBtn.disabled = true;
  clearConsole("Running...");
  const t0 = performance.now();

  try {
    if (lang === "javascript" || lang === "typescript") {
      outputBox.textContent = runLocalJs(code);
      if (runMeta) runMeta.textContent = `${Math.round(performance.now() - t0)}ms • instant-local`;
      return;
    }
    if (lang === "sql") {
      outputBox.textContent = runLocalSql(code);
      if (runMeta) runMeta.textContent = `${Math.round(performance.now() - t0)}ms • instant-sql`;
      return;
    }

    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), 28000);
    const res = await fetch("/api/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({ language: lang, code })
    });
    clearTimeout(id);
    const data = await res.json();

    if (res.ok && !data.stderr) {
      outputBox.textContent = data.stdout || "(no output)";
      if (runMeta) runMeta.textContent = `${data.elapsedMs || 0}ms • ${data.compiler || "api"}`;
      return;
    }

    if (lang === "python") {
      const pyOut = await runPyodide(code);
      outputBox.textContent = pyOut;
      if (runMeta) runMeta.textContent = `${Math.round(performance.now() - t0)}ms • pyodide-wasm`;
      return;
    }

    outputBox.classList.add("is-error");
    outputBox.textContent = `ERROR:\n${data.stderr || "Runner failed"}`;
    if (runMeta) runMeta.textContent = `${data.elapsedMs || 0}ms • exit ${data.exitCode ?? 1}`;
  } catch (err) {
    if (lang === "python") {
      try {
        outputBox.textContent = await runPyodide(code);
        if (runMeta) runMeta.textContent = `${Math.round(performance.now() - t0)}ms • pyodide-wasm`;
        return;
      } catch (pyErr) {
        err = pyErr;
      }
    }
    outputBox.classList.add("is-error");
    outputBox.textContent = `ERROR:\n${err.message}`;
    if (runMeta) runMeta.textContent = "Failed";
  } finally {
    runBtn.disabled = false;
  }
};

document.getElementById("logoutBtn").onclick = () => {
  localStorage.removeItem("cv_token");
  location.href = "/";
};

// AUTO_DEMO_SEED
(function(){const el=document.getElementById("codeInput");const sel=document.getElementById("langSel");const map=typeof samples!=="undefined"?samples:(typeof SAMPLES!=="undefined"?SAMPLES:{});if(el&&!el.value.trim()){const k=(sel&&sel.value)||"javascript";el.value=map[k]||map.javascript||"console.log(\"Hello ChiragVerse\");";el.dispatchEvent(new Event("input",{bubbles:true}));}if(sel){sel.addEventListener("change",()=>{const v=map[sel.value];if(el&&v){el.value=v;el.dispatchEvent(new Event("input",{bubbles:true}));}});}})();

/* CV_THEME_SYNC */
(function () {
  const codeEl = document.getElementById("codeInput");
  const synEl = document.getElementById("syntaxLayer") || document.getElementById("vizSyntax");
  const gutterEl = document.getElementById("lineGutter") || document.getElementById("vizGutter");
  const ideBody = document.getElementById("ideBody") || document.querySelector(".ide-body");
  const bgSel = document.getElementById("bgThemeSel") || document.querySelector("select[id*='bg' i]");
  const codeSel = document.getElementById("codeThemeSel") || document.querySelector("select[id*='theme' i]:not(#bgThemeSel)");

  const BG_MAP = {
    obsidian: "#0b1020",
    midnight: "#090d16",
    slate: "#111827",
    navy: "#0f1e36",
    graphite: "#18181b",
    forest: "#0b1f1a",
    paper: "#f8fafc"
  };

  const CODE_MAP = {
    "mix-white": "#f8fafc",
    "cyan": "#22d3ee",
    "emerald": "#34d399",
    "amber": "#fbbf24",
    "rose": "#fb7185",
    "violet": "#c084fc",
    "dark": "#0f172a"
  };

  function pickColor(val, map, fallback) {
    if (!val) return fallback;
    const k = String(val).trim().toLowerCase().replace(/[^a-z0-9+-]+/g, "-");
    if (map[k]) return map[k];
    for (const [key, hex] of Object.entries(map)) {
      if (k.includes(key)) return hex;
    }
    return fallback;
  }

  function applyThemes() {
    const bgHex = pickColor(bgSel && bgSel.value, BG_MAP, "#0b1020");
    const fgHex = pickColor(codeSel && codeSel.value, CODE_MAP, "#e2e8f0");
    const isLight = bgHex === "#f8fafc";

    if (ideBody) {
      ideBody.style.setProperty("--editor-bg", bgHex);
      ideBody.style.setProperty("--gutter-bg", isLight ? "#e2e8f0" : "#070b14");
      ideBody.style.setProperty("--code-fg", isLight && fgHex === "#f8fafc" ? "#0f172a" : fgHex);
      ideBody.style.backgroundColor = bgHex;
    }
    if (codeEl) {
      const effectiveFg = isLight && fgHex === "#f8fafc" ? "#0f172a" : fgHex;
      codeEl.style.color = effectiveFg;
      codeEl.style.caretColor = isLight ? "#0f172a" : "#22d3ee";
      codeEl.classList.remove("is-overlay");
    }
    if (synEl) {
      synEl.textContent = (codeEl && codeEl.value) || "";
      synEl.style.color = fgHex;
    }
    if (gutterEl && codeEl) {
      const count = (codeEl.value || "").split("\n").length;
      gutterEl.innerHTML = Array.from({ length: count }, (_, i) => "<span>" + (i + 1) + "</span>").join("");
    }
  }

  if (codeEl) {
    const onChange = () => {
      if (synEl) synEl.textContent = codeEl.value;
      applyThemes();
    };
    codeEl.addEventListener("input", onChange);
    codeEl.addEventListener("paste", () => setTimeout(onChange, 0));
  }
  if (bgSel) bgSel.addEventListener("change", applyThemes);
  if (codeSel) codeSel.addEventListener("change", applyThemes);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applyThemes);
  } else {
    applyThemes();
  }
})();
