const codeInput = document.getElementById("codeInput");
const bgSel = document.getElementById("bgThemeSel");
const txtSel = document.getElementById("txtThemeSel");
const langSel = document.getElementById("langSel");
const runBtn = document.getElementById("runBtn");

const samples = {
  javascript: 'console.log("Hello ChiragVerse JS");',
  python: 'print("Hello ChiragVerse Python")',
  c: '#include <stdio.h>\nint main(){ printf("Hello C\\n"); return 0; }',
  cpp: '#include <iostream>\nint main(){ std::cout << "Hello C++\\n"; }',
  java: 'public class Main { public static void main(String[] a){ System.out.println("Hello Java"); } }',
  typescript: 'const msg: string = "Hello TS"; console.log(msg);',
  go: 'package main\nimport "fmt"\nfunc main(){ fmt.Println("Hello Go") }',
  rust: 'fn main(){ println!("Hello Rust"); }',
  php: '<?php echo "Hello PHP\\n"; ?>',
  ruby: 'puts "Hello Ruby"',
  sql: 'CREATE TABLE t(x TEXT); INSERT INTO t VALUES("Hello SQLite"); SELECT x FROM t;'
};

const applyEditor = () => {
  codeInput.style.background = bgSel.value;
  codeInput.style.color = txtSel.value;
};
bgSel.onchange = applyEditor;
txtSel.onchange = applyEditor;
applyEditor();

langSel.onchange = (e) => {
  codeInput.value = samples[e.target.value] || "";
};

runBtn.onclick = async () => {
  runBtn.disabled = true;
  document.getElementById("runMeta").textContent = "Running...";
  document.getElementById("fixBox").hidden = true;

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
    document.getElementById("outputBox").textContent = data.stderr
      ? `ERROR:\n${data.stderr}\n${data.stdout || ""}`
      : data.stdout || "(no output)";

    if (data.fix) {
      document.getElementById("fixHint").textContent = data.fix.hint;
      document.getElementById("fixCode").textContent = data.fix.fixedCode;
      document.getElementById("fixBox").hidden = false;
    }
  } catch (err) {
    document.getElementById("runMeta").textContent = "Failed";
    document.getElementById("outputBox").textContent = `Network error: ${err.message}`;
  } finally {
    runBtn.disabled = false;
  }
};

document.getElementById("logoutBtn").onclick = () => {
  localStorage.removeItem("cv_token");
  location.href = "/";
};
