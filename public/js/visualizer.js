const codeEl = document.getElementById("vizCode");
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
let steps = [];
let stepIdx = -1;
let timer = null;
const MAX_STEPS = 120;

function syncGutter() {
  if (!codeEl || !gutterEl) return;
  const count = (codeEl.value || "").split("\n").length;
  gutterEl.textContent = Array.from({ length: count }, (_, i) => String(i + 1)).join("\n");
  gutterEl.scrollTop = codeEl.scrollTop;
}

function getIndent(line) {
  const m = line.match(/^(\s*)/);
  return m ? m[1].length : 0;
}

function parseRange(expr) {
  let m = expr.match(/range\(\s*(-?\d+)\s*,\s*(-?\d+)(?:\s*,\s*(-?\d+))?\s*\)/);
  if (m) {
    const start = Number(m[1]), end = Number(m[2]), step = m[3] ? Number(m[3]) : 1;
    if (step !== 0) {
      const vals = [];
      if (step > 0) for (let v = start; v < end && vals.length < 8; v += step) vals.push(v);
      else for (let v = start; v > end && vals.length < 8; v += step) vals.push(v);
      return vals;
    }
  }
  m = expr.match(/range\(\s*(-?\d+)\s*\)/);
  if (m) return Array.from({ length: Math.min(8, Math.max(0, Number(m[1]))) }, (_, i) => i);
  return null;
}

function buildSteps(srcLines) {
  const out = [];
  const vars = {};

  function walk(start, end) {
    let i = start;
    while (i < end && out.length < MAX_STEPS) {
      const raw = srcLines[i];
      const trimmed = raw.trim();
      if (!trimmed) { i += 1; continue; }

      const forPy = trimmed.match(/^for\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\s+(.+):\s*$/);
      if (forPy) {
        const varName = forPy[1];
        const baseIndent = getIndent(raw);
        let blockEnd = i + 1;
        while (blockEnd < end) {
          const t = srcLines[blockEnd].trim();
          if (t && getIndent(srcLines[blockEnd]) <= baseIndent) break;
          blockEnd += 1;
        }
        const vals = parseRange(forPy[2]) || [0, 1, 2];
        for (const v of vals) {
          if (out.length >= MAX_STEPS) break;
          vars[varName] = v;
          out.push({ lineIdx: i, text: "Loop " + varName + " = " + v });
          walk(i + 1, blockEnd);
        }
        i = blockEnd;
        continue;
      }

      const forJs = trimmed.match(/^(?:for|while)\s*\(/);
      if (forJs) {
        const baseIndent = getIndent(raw);
        let blockEnd = i + 1;
        while (blockEnd < end && getIndent(srcLines[blockEnd]) > baseIndent) blockEnd += 1;
        for (let iter = 0; iter < 3 && out.length < MAX_STEPS; iter++) {
          out.push({ lineIdx: i, text: "Loop iteration #" + (iter + 1) });
          walk(i + 1, blockEnd);
        }
        i = Math.max(i + 1, blockEnd);
        continue;
      }

      out.push({ lineIdx: i, text: "Exec: " + trimmed });
      i += 1;
    }
  }

  walk(0, srcLines.length);
  return out.length ? out : srcLines.map((l, idx) => ({ lineIdx: idx, text: l }));
}

function renderTrace(activeLineIdx) {
  if (!traceBox) return;
  traceBox.innerHTML = "";
  lines.forEach((line, idx) => {
    const row = document.createElement("div");
    const isActive = idx === activeLineIdx;
    const isDone = activeLineIdx >= 0 && idx < activeLineIdx && stepIdx >= steps.length - 1;
    row.className = "viz-line" + (isActive ? " active" : isDone ? " done" : "");
    const safe = line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    row.innerHTML = '<span class="ln">' + (idx + 1) + '</span><span>' + (safe || " ") + '</span>';
    traceBox.appendChild(row);
  });
  const activeEl = traceBox.querySelector(".viz-line.active");
  if (activeEl) activeEl.scrollIntoView({ block: "nearest" });
}

function loadTrace() {
  lines = (codeEl?.value || "").split("\n");
  steps = buildSteps(lines);
  stepIdx = -1;
  if (outBox) outBox.textContent = "Ready (" + steps.length + " steps)...";
  if (statusEl) statusEl.textContent = "Ready";
  renderTrace(-1);
}

function nextStep() {
  if (!steps.length) loadTrace();
  if (stepIdx + 1 >= steps.length) {
    if (timer) { clearInterval(timer); timer = null; }
    if (statusEl) statusEl.textContent = "Finished";
    return;
  }
  stepIdx += 1;
  const st = steps[stepIdx];
  renderTrace(st.lineIdx);
  if (statusEl) statusEl.textContent = "Step " + (stepIdx + 1) + "/" + steps.length + " • L" + (st.lineIdx + 1);
  if (outBox) {
    outBox.textContent = (stepIdx === 0 ? "" : outBox.textContent + "\n") + "[L" + (st.lineIdx + 1) + "] " + st.text;
    outBox.scrollTop = outBox.scrollHeight;
  }
}

function startAuto() {
  if (timer) { clearInterval(timer); timer = null; }
  loadTrace();
  if (badgeEl && langEl) badgeEl.textContent = langEl.value.toUpperCase();
  nextStep();
  timer = setInterval(() => {
    if (stepIdx + 1 >= steps.length) {
      clearInterval(timer);
      timer = null;
      if (statusEl) statusEl.textContent = "Finished";
      return;
    }
    nextStep();
  }, 500);
}

if (codeEl) {
  codeEl.addEventListener("input", () => { syncGutter(); loadTrace(); });
  codeEl.addEventListener("paste", () => setTimeout(() => { syncGutter(); loadTrace(); }, 0));
  codeEl.addEventListener("scroll", syncGutter, { passive: true });
}
if (langEl && badgeEl) {
  langEl.addEventListener("change", () => { badgeEl.textContent = langEl.value.toUpperCase(); });
}
if (vizBtn) vizBtn.onclick = startAuto;
if (stepBtn) stepBtn.onclick = nextStep;
if (resetBtn) resetBtn.onclick = () => { if (timer) { clearInterval(timer); timer = null; } loadTrace(); };

syncGutter();
loadTrace();
