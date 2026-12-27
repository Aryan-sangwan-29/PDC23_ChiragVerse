const codeEl = document.getElementById("vizCode");
const syntaxEl = document.getElementById("vizSyntax");
const gutterEl = document.getElementById("vizGutter");
const langEl = document.getElementById("vizLang");
const badgeEl = document.getElementById("vizBadge");
const vizBtn = document.getElementById("vizBtn");
const stepBtn = document.getElementById("stepBtn");
const resetBtn = document.getElementById("resetBtn");
const statusEl = document.getElementById("vizStatus");
const traceBox = document.getElementById("traceBox");
const outBox = document.getElementById("vizOut");

let lines = [];
let current = -1;
let timer = null;

function syncEditor() {
  if (!codeEl) return;
  const val = codeEl.value || "";
  if (syntaxEl) syntaxEl.textContent = val;
  if (gutterEl) {
    const n = val.split("\n").length;
    gutterEl.innerHTML = Array.from({ length: n }, (_, i) => "<span>" + (i + 1) + "</span>").join("");
  }
}

function renderTrace() {
  if (!traceBox) return;
  traceBox.innerHTML = "";
  lines.forEach((line, idx) => {
    const row = document.createElement("div");
    row.className = "viz-line" + (idx === current ? " active" : idx < current ? " done" : "");
    const safe = line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    row.innerHTML = '<span class="ln">' + (idx + 1) + '</span><span>' + (safe || " ") + '</span>';
    traceBox.appendChild(row);
  });
}

function describeLine(line) {
  const t = line.trim();
  if (!t) return "Skipping empty line";
  if (/^(for|while)\b/.test(t)) return "Loop started: " + t;
  if (/^(def|function|int main|class)\b/.test(t)) return "Declared block: " + t;
  if (/(print\(|console\.log|cout|echo|puts)/.test(t)) return "Output statement: " + t;
  if (/return\b/.test(t)) return "Returning value: " + t;
  return "Executed: " + t;
}

function loadLines() {
  lines = (codeEl?.value || "").split("\n");
  current = -1;
  if (outBox) outBox.textContent = "Ready to trace " + lines.length + " line(s)...";
  if (statusEl) statusEl.textContent = "Ready";
  renderTrace();
}

function nextStep() {
  if (!lines.length) loadLines();
  if (current + 1 >= lines.length) {
    if (timer) { clearInterval(timer); timer = null; }
    if (statusEl) statusEl.textContent = "Finished";
    return;
  }
  current += 1;
  renderTrace();
  const msg = describeLine(lines[current]);
  if (statusEl) statusEl.textContent = "Line " + (current + 1) + " / " + lines.length;
  if (outBox) {
    outBox.textContent = (current === 0 ? "" : outBox.textContent + "\n") + "[Line " + (current + 1) + "] " + msg;
  }
}

function startAuto() {
  if (timer) { clearInterval(timer); timer = null; }
  loadLines();
  if (badgeEl && langEl) badgeEl.textContent = langEl.value.toUpperCase();
  nextStep();
  timer = setInterval(() => {
    if (current + 1 >= lines.length) {
      clearInterval(timer);
      timer = null;
      if (statusEl) statusEl.textContent = "Finished";
      return;
    }
    nextStep();
  }, 900);
}

if (codeEl) {
  codeEl.addEventListener("input", () => { syncEditor(); loadLines(); });
  codeEl.addEventListener("scroll", syncEditor);
}
if (langEl && badgeEl) {
  langEl.addEventListener("change", () => { badgeEl.textContent = langEl.value.toUpperCase(); });
}
if (vizBtn) vizBtn.onclick = startAuto;
if (stepBtn) stepBtn.onclick = nextStep;
if (resetBtn) resetBtn.onclick = () => { if (timer) { clearInterval(timer); timer = null; } loadLines(); };

syncEditor();
loadLines();
