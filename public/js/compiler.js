const codeInput = document.getElementById("codeInput");
const bgSel = document.getElementById("bgThemeSel");
const txtSel = document.getElementById("txtThemeSel");
const langSel = document.getElementById("langSel");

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
  sql: 'SELECT "Hello SQLite" AS message;'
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

document.getElementById("runBtn").onclick = async () => {
  document.getElementById("runMeta").textContent = "Running...";
  document.getElementById("fixBox").hidden = true;
  const res = await fetch("/api/run", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${localStorage.getItem("cv_token") || ""}`
    },
    body: JSON.stringify({ language: langSel.value, code: codeInput.value })
  });
  const data = await res.json();
  document.getElementById("runMeta").textContent = `${data.elapsedMs || 0}ms • exit ${data.exitCode ?? 0}`;
  document.getElementById("outputBox").textContent = data.stderr
    ? `ERROR:\n${data.stderr}\n${data.stdout || ""}`
    : data.stdout || "(no output)";
  if (data.fix) {
    document.getElementById("fixHint").textContent = data.fix.hint;
    document.getElementById("fixCode").textContent = data.fix.fixedCode;
    document.getElementById("fixBox").hidden = false;
  }
};

document.getElementById("logoutBtn").onclick = () => {
  localStorage.removeItem("cv_token");
  location.href = "/";
};
