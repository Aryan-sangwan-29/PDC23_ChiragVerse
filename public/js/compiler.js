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

const samples = {
  javascript: 'const title = "ChiragVerse";\nfunction greet(name) {\n  return `Hello ${name}`;\n}\nconsole.log(greet(title));',
  python: 'def greet(name):\n    return f"Hello {name}"\n\nfor i in range(1, 4):\n    print(greet("Chirag"), i)',
  c: '#include <stdio.h>\nint main() {\n  int count = 3;\n  printf("Hello C %d\\n", count);\n  return 0;\n}',
  cpp: '#include <iostream>\nint main() {\n  std::cout << "Hello C++" << std::endl;\n  return 0;\n}',
  java: 'public class Main {\n  public static void main(String[] args) {\n    System.out.println("Hello Java");\n  }\n}',
  typescript: 'const msg: string = "Hello TypeScript";\nconsole.log(msg.toUpperCase());',
  go: 'package main\nimport "fmt"\nfunc main() {\n  fmt.Println("Hello Go")\n}',
  rust: 'fn main() {\n  let msg = "Hello Rust";\n  println!("{}", msg);\n}',
  php: '<?php\n$name = "ChiragVerse";\necho "Hello " . $name . "\\n";\n?>',
  ruby: 'def greet(name)\n  puts "Hello #{name}"\nend\ngreet("Ruby")',
  sql: 'CREATE TABLE IF NOT EXISTS dev(id INT, name TEXT);\nINSERT INTO dev VALUES (1, "Chirag");\nSELECT * FROM dev;'
};

const escapeHtml = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const KEYWORDS = /\b(const|let|var|function|return|if|else|for|while|def|class|import|from|public|static|void|int|float|double|string|new|fn|package|SELECT|INSERT|CREATE|TABLE|VALUES|FROM|WHERE)\b/g;

function highlightCode(text, baseColor) {
  const lines = text.split("\n");
  return lines
    .map((line) => {
      const escaped = escapeHtml(line);
      if (/^\s*(\/\/|#|--)/.test(line)) {
        return `<span class="tok-cmt">${escaped}</span>`;
      }
      return escaped
        .replace(/("[^"]*"|'[^']*'|`[^`]*`)/g, '<span class="tok-str">$1</span>')
        .replace(KEYWORDS, '<span class="tok-kw">$1</span>')
        .replace(/\b([A-Za-z_][A-Za-z0-9_]*)(?=\s*\()/g, '<span class="tok-fn">$1</span>')
        .replace(/\b(\d+(\.\d+)?)\b/g, '<span class="tok-num">$1</span>')
        .replace(/([=+\-*/<>!&|?:;{}()[\]])/g, '<span class="tok-op">$1</span>')
        .replace(/(^|>)(?![<])([^<]+)/g, (m, pre, body) => `${pre}<span style="color:${baseColor}">${body}</span>`);
    })
    .join("\n");
}

function getActiveLineIndex() {
  const before = codeInput.value.slice(0, codeInput.selectionStart || 0);
  return before.split("\n").length - 1;
}

function updateGutterAndHighlight() {
  const text = codeInput.value;
  const lines = text.split("\n");
  const activeIdx = getActiveLineIndex();
  const pos = codeInput.value.slice(0, codeInput.selectionStart || 0).split("\n");

  lineGutter.innerHTML = lines
    .map((_, i) => `<div class="${i === activeIdx ? "active-line" : ""}">${i + 1}</div>`)
    .join("");

  syntaxLayer.innerHTML = highlightCode(text, txtSel.value);
  if (cursorPos) {
    cursorPos.textContent = `Ln ${pos.length}, Col ${pos[pos.length - 1].length + 1}`;
  }
  syncScroll();
}

function syncScroll() {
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

bgSel.onchange = applyEditor;
txtSel.onchange = applyEditor;

langSel.onchange = (e) => {
  const lang = e.target.value;
  codeInput.value = samples[lang] || "";
  if (ideLangBadge) ideLangBadge.textContent = lang.toUpperCase();
  updateGutterAndHighlight();
};

codeInput.addEventListener("input", updateGutterAndHighlight);
codeInput.addEventListener("click", updateGutterAndHighlight);
codeInput.addEventListener("keyup", updateGutterAndHighlight);
codeInput.addEventListener("scroll", syncScroll);

codeInput.addEventListener("keydown", (e) => {
  if (e.key === "Tab") {
    e.preventDefault();
    const start = codeInput.selectionStart;
    const end = codeInput.selectionEnd;
    codeInput.value = `${codeInput.value.slice(0, start)}  ${codeInput.value.slice(end)}`;
    codeInput.selectionStart = codeInput.selectionEnd = start + 2;
    updateGutterAndHighlight();
  }
});

if (!codeInput.value.trim()) codeInput.value = samples.javascript;
if (ideLangBadge) ideLangBadge.textContent = langSel.value.toUpperCase();
applyEditor();

runBtn.onclick = async () => {
  runBtn.disabled = true;
  document.getElementById("runMeta").textContent = "Running...";
  document.getElementById("fixBox").hidden = true;
  outputBox.classList.remove("is-error");

  try {
    const headers = { "Content-Type": "application/json" };
    const token = localStorage.getItem("cv_token");
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch("/api/run", {
      method: "POST",
      headers,
      body: JSON.stringify({ language: langSel.value, code: codeInput.value })
    });
    const text = await res.text();
    let data = {};
    try { data = JSON.parse(text); } catch { data = { stderr: text || "Invalid JSON response" }; }

    document.getElementById("runMeta").textContent = `${data.elapsedMs || 0}ms • exit ${data.exitCode ?? res.status}`;
    if (data.stderr) {
      outputBox.classList.add("is-error");
      outputBox.textContent = `ERROR:\n${data.stderr}\n${data.stdout || ""}`;
    } else {
      outputBox.textContent = data.stdout || "(no output)";
    }

    if (data.fix) {
      document.getElementById("fixHint").textContent = data.fix.hint;
      document.getElementById("fixCode").textContent = data.fix.fixedCode;
      document.getElementById("fixBox").hidden = false;
    }
  } catch (err) {
    outputBox.classList.add("is-error");
    document.getElementById("runMeta").textContent = "Failed";
    outputBox.textContent = `Network error: ${err.message}`;
  } finally {
    runBtn.disabled = false;
  }
};

document.getElementById("logoutBtn").onclick = () => {
  localStorage.removeItem("cv_token");
  location.href = "/";
};
