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

const samples = {
  javascript: 'const title = "ChiragVerse";\nfunction greet(name) {\n  return "Hello " + name;\n}\nconsole.log(greet(title));',
  typescript: 'const msg: string = "Hello TypeScript";\nconsole.log(msg.toUpperCase());',
  sql: 'CREATE TABLE dev(id INT, name TEXT);\nINSERT INTO dev VALUES (1, "Chirag"), (2, "Aryan");\nSELECT * FROM dev;',
  python: 'def greet(name):\n    return f"Hello {name}"\n\nfor i in range(1, 4):\n    print(greet("Chirag"), i)',
  c: '#include <stdio.h>\nint main() {\n  printf("Hello C\\n");\n  return 0;\n}',
  cpp: '#include <iostream>\nint main() {\n  std::cout << "Hello C++" << std::endl;\n  return 0;\n}',
  java: 'public class Main {\n  public static void main(String[] args) {\n    System.out.println("Hello Java");\n  }\n}',
  go: 'package main\nimport "fmt"\nfunc main() {\n  fmt.Println("Hello Go")\n}',
  rust: 'fn main() {\n  println!("Hello Rust");\n}',
  php: '<?php\necho "Hello PHP\\n";\n?>',
  ruby: 'puts "Hello Ruby"'
};

const KW_SET = new Set([
  "const","let","var","function","return","if","else","for","while","def","class","import","from",
  "public","static","void","int","float","double","string","new","fn","package","SELECT","INSERT",
  "CREATE","TABLE","VALUES","FROM","WHERE"
]);

const escapeHtml = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function clearConsole(statusText = "Ready") {
  outputBox.classList.remove("is-error");
  outputBox.textContent = "Output will appear here...";
  if (runMeta) runMeta.textContent = statusText;
  if (fixBox) fixBox.hidden = true;
}

function highlightCode(text, baseColor) {
  const tokenRegex = /(\/\/[^\n]*|#[^\n]*|--[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b|[=+\-*/<>!&|?:;{}()[\]])/g;
  let out = "";
  let last = 0;
  let m;

  while ((m = tokenRegex.exec(text)) !== null) {
    if (m.index > last) {
      out += `<span style="color:${baseColor}">${escapeHtml(text.slice(last, m.index))}</span>`;
    }
    const tok = m[0];
    const nextChar = text[tokenRegex.lastIndex] || "";
    const esc = escapeHtml(tok);

    if (/^(\/\/|#|--)/.test(tok)) out += `<span class="tok-cmt">${esc}</span>`;
    else if (/^["'`]/.test(tok)) out += `<span class="tok-str">${esc}</span>`;
    else if (/^\d/.test(tok)) out += `<span class="tok-num">${esc}</span>`;
    else if (KW_SET.has(tok)) out += `<span class="tok-kw">${esc}</span>`;
    else if (/^[A-Za-z_]/.test(tok) && nextChar === "(") out += `<span class="tok-fn">${esc}</span>`;
    else if (/^[=+\-*/<>!&|?:;{}()[\]]/.test(tok)) out += `<span class="tok-op">${esc}</span>`;
    else out += `<span style="color:${baseColor}">${esc}</span>`;
    last = tokenRegex.lastIndex;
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
  const stripped = code
    .replace(/:\s*(string|number|boolean|any|void)\b/g, "")
    .replace(/interface\s+\w+\s*\{[\s\S]*?\}/g, "");
  const fn = new Function("console", stripped);
  fn(safeConsole);
  return logs.join("\n") || "(no output)";
}

function runLocalSql(sql) {
  const tables = {};
  const stmts = sql.split(";").map((s) => s.trim()).filter(Boolean);
  const out = [];
  for (const s of stmts) {
    const createM = s.match(/^CREATE TABLE\s+(?:IF NOT EXISTS\s+)?(\w+)\s*\((.+)\)$/i);
    if (createM) {
      const cols = createM[2].split(",").map((c) => c.trim().split(/\s+/)[0]);
      tables[createM[1]] = { cols, rows: [] };
      out.push(`Table ${createM[1]} ready`);
      continue;
    }
    const insM = s.match(/^INSERT INTO\s+(\w+)\s+VALUES\s+(.+)$/i);
    if (insM && tables[insM[1]]) {
      const tuples = [...insM[2].matchAll(/\(([^)]+)\)/g)];
      for (const t of tuples) {
        const vals = t[1].split(",").map((v) => v.trim().replace(/^["']|["']$/g, ""));
        tables[insM[1]].rows.push(vals);
      }
      out.push(`Inserted ${tuples.length} row(s)`);
      continue;
    }
    const selM = s.match(/^SELECT\s+\*\s+FROM\s+(\w+)$/i);
    if (selM && tables[selM[1]]) {
      const tbl = tables[selM[1]];
      out.push(tbl.cols.join(" | "));
      tbl.rows.forEach((r) => out.push(r.join(" | ")));
    }
  }
  return out.join("\n") || "OK";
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
      const stdout = runLocalJs(code);
      if (runMeta) runMeta.textContent = `${Math.round(performance.now() - t0)}ms • exit 0 • instant-local`;
      outputBox.textContent = stdout;
      return;
    }
    if (lang === "sql") {
      const stdout = runLocalSql(code);
      if (runMeta) runMeta.textContent = `${Math.round(performance.now() - t0)}ms • exit 0 • instant-sql`;
      outputBox.textContent = stdout;
      return;
    }

    const controller = new AbortController();
    const abortId = setTimeout(() => controller.abort(), 2500);
    const res = await fetch("/api/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({ language: lang, code })
    });
    clearTimeout(abortId);
    const data = await res.json();
    if (runMeta) runMeta.textContent = `${data.elapsedMs || 0}ms • exit ${data.exitCode ?? res.status}`;
    if (data.stderr) {
      outputBox.classList.add("is-error");
      outputBox.textContent = `ERROR:\n${data.stderr}`;
    } else {
      outputBox.textContent = data.stdout || "(no output)";
    }
  } catch (err) {
    outputBox.classList.add("is-error");
    if (runMeta) runMeta.textContent = "Timeout / Error";
    outputBox.textContent =
      err.name === "AbortError"
        ? "Cancelled after 2.5s (public compiler queue too slow). Use JS/TS/SQL instant mode or attach a dedicated RUNNER_API_URL."
        : err.message;
  } finally {
    runBtn.disabled = false;
  }
};

document.getElementById("logoutBtn").onclick = () => {
  localStorage.removeItem("cv_token");
  location.href = "/";
};
