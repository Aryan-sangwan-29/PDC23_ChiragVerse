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
let steps = [];
let stepIdx = -1;
let timer = null;
const MAX_STEPS = 80;

function syncEditor() {
  if (!codeEl) return;
  const val = codeEl.value || "";
  if (syntaxEl) syntaxEl.textContent = val;
  if (gutterEl) {
    const n = val.split("\n").length;
    gutterEl.innerHTML = Array.from({ length: n  }, (_, i) => "<span>" + (i + 1) + "</span>").join("\n");
  }
}

function getIndent(line) {
  const m = line.match(/^(\s*)/);
  return m ? m[1].length : 0;
}

function parseRange(header) {
  let m = header.match(/range\(\s*(-?\d+)\s*,\s*(-?\d+)(?:\s*,\s*(-?\d+))?\s*\)/);
  if (m) {
    const start = Number(m[1]);
    const end = Number(m[2]);
    const step = m[3] ? Number(m[3]) : 1;
    if (step !== 0) {
      const vals = [];
      if (step > 0) for (let v = start; v < end && vals.length < 12; v += step) vals.push(v);
      else for (let v = start; v > end && vals.length < 12; v += step) vals.push(v);
      return vals;
    }
  }
  m = header.match(/range\(\s*(-?\d+)\s*\)/);
  if (m) {
    const n = Math.min(12, Math.max(0, Number(m[1])));
    return Array.from({ length: n }, (_, i) => i);
  }
  return null;
}

function formatExpr(expr, vars) {
  let out = expr.trim();
  for (const [k, v] of Object.entries(vars)) {
    out = out.replace(new RegExp("\\b" + k + "\\b", "g"), String(v));
  }
  out = out.replace(/([0-9]+)\s*\*\s*([0-9]+)/g, (_, a, b) => String(Number(a) * Number(b)));
  return out;
}

function buildSteps(srcLines) {
  const out = [];
  const vars = {};

  function walk(start, end, depth) {
    let i = start;
    while (i < end && out.length < MAX_STEPS) {
      const raw = srcLines[i];
      const trimmed = raw.trim();
      if (!trimmed) {
        i += 1;
        continue;
      }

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
        for (const val of vals) {
          if (out.length >= MAX_STEPS) break;
          vars[varName] = val;
          out.push({
            lineIdx: i,
            text: "Loop iteration: " + varName + " = " + val + " (" + trimmed + ")"
          });
          walk(i + 1, blockEnd, depth + 1);
          if (out.length >= MAX_STEPS) break;
        }
        i = blockEnd;
        continue;
      }

      const assign = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/);
      if (assign && !trimmed.includes("==")) {
        const rhs = formatExpr(assign[2], vars);
        if (/^[0-9\s+\-*/().]+$/.test(rhs)) {
          try { vars[assign[1]] = Function('"use strict";return (' + rhs + ')')(); } catch {}
        }
      }

      let note = "Executed: " + trimmed;
      if (/^(def|function|int main|class)\b/.test(trimmed)) {
        note = "Defined block: " + trimmed;
      } else if (/print\(|console\.log|cout|echo|puts/.test(trimmed)) {
        const inner = trimmed.replace(/^.*?(?:print|console\.log|cout|echo|puts)\s*\(?|[,;)]+$/g, "");
        note = "Output -> " + formatExpr(inner, vars);
      } else if (/^return\b/.test(trimmed)) {
        note = "Return -> " + formatExpr(trimmed.replace(/^return\b/, ""), vars);
      }

      out.push({ lineIdx: i, text: note });
      i += 1;
    }
  }

  walk(0, srcLines.length, 0);
  if (!out.length) {
    srcLines.forEach((line, idx) => out.push({ lineIdx: idx, text: "Line " + (idx + 1) }));
  }
  return out;
}

function renderTrace(activeLineIdx) {
  if (!traceBox) return;
  traceBox.innerHTML = "";
  lines.forEach((line, idx) => {
    const row = document.createElement("div");
    const isActive = idx === activeLineIdx;
    const isDone = activeLineIdx >= 0 && idx < activeLineIdx && stepIdx >= lines.length;
    row.className = "viz-line" + (isActive ? " active" : isDone ? " done" : "");
    const safe = line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    row.innerHTML = '<span class="ln">' + (idx + 1) + '</span><span>' + (safe || " ") + '</span>';
    traceBox.appendChild(row);
  });
}

function loadTrace() {
  lines = (codeEl?.value || "").split("\n");
  steps = buildSteps(lines);
  stepIdx = -1;
  if (outBox) outBox.textContent = "Ready (" + steps.length + " trace step(s) including loops)...";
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
  if (statusEl) statusEl.textContent = "Step " + (stepIdx + 1) + "/" + steps.length + " • Line " + (st.lineIdx + 1);
  if (outBox) {
    const prefix = stepIdx === 0 ? "" : outBox.textContent + "\n";
    outBox.textContent = prefix + "[L" + (st.lineIdx + 1) + "] " + st.text;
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
  }, 650);
}

if (codeEl) {
  codeEl.addEventListener("input", () => { syncEditor(); loadTrace(); });
  codeEl.addEventListener("scroll", syncEditor);
}
if (langEl && badgeEl) {
  langEl.addEventListener("change", () => { badgeEl.textContent = langEl.value.toUpperCase(); });
}
if (vizBtn) vizBtn.onclick = startAuto;
if (stepBtn) stepBtn.onclick = nextStep;
if (resetBtn) resetBtn.onclick = () => { if (timer) { clearInterval(timer); timer = null; } loadTrace(); };

syncEditor();
loadTrace();
