const codeEl = document.getElementById("vizCode");
const syntaxEl = document.getElementById("vizSyntax");
const gutterEl = document.getElementById("vizGutter");
const langEl = document.getElementById("vizLang");
const badgeEl = document.getElementById("vizBadge");
const btnEl = document.getElementById("vizBtn");
const box = document.getElementById("threeBox");

function syncVizEditor() {
  if (!codeEl) return;
  const val = codeEl.value || "";
  if (syntaxEl) syntaxEl.textContent = val;
  if (gutterEl) {
    const lines = val.split("\n").length;
    gutterEl.innerHTML = Array.from({ length: lines }, (_, i) => "<span>" + (i + 1) + "</span>").join("");
  }
}

function startVisualizer() {
  syncVizEditor();
  if (!box) return;
  const w = Math.max(320, box.clientWidth || 800);
  const h = Math.max(320, box.clientHeight || 540);

  if (typeof THREE !== "undefined") {
    box.innerHTML = "";
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, w / h, 0.1, 100);
    camera.position.z = 11;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(w, h);
    box.appendChild(renderer.domElement);

    const light = new THREE.PointLight(0x22d3ee, 2.5, 45);
    light.position.set(6, 6, 10);
    scene.add(light, new THREE.AmbientLight(0xffffff, 0.7));

    const group = new THREE.Group();
    scene.add(group);
    let pulseUntil = 0;

    const build3D = (code) => {
      while (group.children.length) group.remove(group.children[0]);
      const tokens = (code || "code").split(/\s+/).filter(Boolean).slice(0, 16);
      const colors = [0x06b6d4, 0xa855f7, 0xf59e0b, 0x34d399];
      tokens.forEach((tok, i) => {
        const angle = (i / Math.max(1, tokens.length)) * Math.PI * 2;
        const geo = new THREE.OctahedronGeometry(0.45 + (tok.length % 3) * 0.15);
        const mat = new THREE.MeshStandardMaterial({ color: colors[i % colors.length], metalness: 0.35, roughness: 0.25 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(Math.cos(angle) * 4.4, Math.sin(angle) * 2.7, Math.sin(angle * 2) * 1.6);
        group.add(mesh);
      });
    };

    build3D(codeEl?.value || "");
    if (btnEl) {
      btnEl.onclick = () => {
        syncVizEditor();
        build3D(codeEl?.value || "");
        if (badgeEl && langEl) badgeEl.textContent = langEl.value.toUpperCase();
        group.scale.set(1.25, 1.25, 1.25);
        pulseUntil = performance.now() + 700;
      };
    }

    const animate = () => {
      requestAnimationFrame(animate);
      group.rotation.y += 0.009;
      group.rotation.x += 0.003;
      if (performance.now() < pulseUntil) group.scale.lerp(new THREE.Vector3(1.2, 1.2, 1.2), 0.25);
      else group.scale.lerp(new THREE.Vector3(1, 1, 1), 0.12);
      renderer.render(scene, camera);
    };
    animate();
    return;
  }

  // Fallback 2D canvas if WebGL/CDN is blocked
  box.innerHTML = "";
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  box.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  let t = 0;
  const draw = () => {
    t += 0.03;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const tokens = (codeEl?.value || "code").split(/\s+/).filter(Boolean).slice(0, 14);
    tokens.forEach((tok, i) => {
      const a = (i / Math.max(1, tokens.length)) * Math.PI * 2 + t;
      const x = canvas.width / 2 + Math.cos(a) * 160;
      const y = canvas.height / 2 + Math.sin(a) * 110;
      ctx.beginPath();
      ctx.arc(x, y, 14 + (tok.length % 10), 0, Math.PI * 2);
      ctx.fillStyle = ["#22d3ee", "#a855f7", "#f59e0b", "#34d399"][i % 4];
      ctx.fill();
    });
    requestAnimationFrame(draw);
  };
  draw();
  if (btnEl) {
    btnEl.onclick = () => {
      syncVizEditor();
      if (badgeEl && langEl) badgeEl.textContent = langEl.value.toUpperCase();
    };
  }
}

if (codeEl) {
  codeEl.addEventListener("input", syncVizEditor);
  codeEl.addEventListener("scroll", syncVizEditor);
}
window.addEventListener("load", () => setTimeout(startVisualizer, 250));
