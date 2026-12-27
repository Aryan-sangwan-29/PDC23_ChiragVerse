function initViz() {
const box = document.getElementById("threeBox");
const codeEl = document.getElementById("vizCode");
const syntaxEl = document.getElementById("vizSyntax");
const gutterEl = document.getElementById("vizGutter");
const langEl = document.getElementById("vizLang");
const badgeEl = document.getElementById("vizBadge");
const btnEl = document.getElementById("vizBtn");

const escapeHtml = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function syncVizEditor() {
  if (!codeEl || !syntaxEl || !gutterEl) return;
  const text = codeEl.value || "";
  const lines = text.split("\n");
  gutterEl.innerHTML = lines.map((_, i) => `<div>${i + 1}</div>`).join("");
  syntaxEl.innerHTML = text
    .split("\n")
    .map((line) => `<span style="color:#38bdf8">${escapeHtml(line)}</span>`)
    .join("\n");
  syntaxEl.scrollTop = codeEl.scrollTop;
  syntaxEl.scrollLeft = codeEl.scrollLeft;
  gutterEl.scrollTop = codeEl.scrollTop;
}

if (codeEl) {
  codeEl.addEventListener("input", syncVizEditor);
  codeEl.addEventListener("scroll", syncVizEditor);
  syncVizEditor();
}
if (langEl && badgeEl) {
  langEl.onchange = () => {
    badgeEl.textContent = langEl.value.toUpperCase();
  };
}

if (box) {
  if (typeof THREE === "undefined") {
    box.innerHTML = `<div style="padding:24px;color:#94a3b8">Three.js CDN could not load. Check network or ad-blocker.</div>`;
  } else {
    const scene = new THREE.Scene();
    const width = Math.max(320, box.clientWidth || 800);
    const height = Math.max(320, box.clientHeight || 540);
    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 100);
    camera.position.z = 11;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    box.innerHTML = "";
    box.appendChild(renderer.domElement);

    const light = new THREE.PointLight(0x22d3ee, 2.5, 45);
    light.position.set(6, 6, 10);
    scene.add(light, new THREE.AmbientLight(0xffffff, 0.65));

    const group = new THREE.Group();
      let pulseUntil = 0;
    scene.add(group);

    const build3D = (code) => {
      while (group.children.length) group.remove(group.children[0]);
      const tokens = (code || "code").split(/\s+/).filter(Boolean).slice(0, 16);
      const colors = [0x06b6d4, 0xa855f7, 0xf59e0b, 0x34d399];
      tokens.forEach((tok, i) => {
        const angle = (i / Math.max(1, tokens.length)) * Math.PI * 2;
        const geo = new THREE.OctahedronGeometry(0.45 + (tok.length % 3) * 0.15);
        const mat = new THREE.MeshStandardMaterial({
          color: colors[i % colors.length],
          metalness: 0.35,
          roughness: 0.25
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(Math.cos(angle) * 4.4, Math.sin(angle) * 2.7, Math.sin(angle * 2) * 1.6);
        group.add(mesh);
      });
    };

    const resize = () => {
      const w = Math.max(320, box.clientWidth || width);
      const h = Math.max(320, box.clientHeight || height);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    new ResizeObserver(resize).observe(box);

    build3D(codeEl?.value || "");
    if (btnEl) {
      btnEl.onclick = () => {
        syncVizEditor();
        build3D(codeEl?.value || "");
      };
    }

    const animate = () => {
      requestAnimationFrame(animate);
      group.rotation.y += 0.008;
      group.rotation.x += 0.003;
        if (performance.now() < pulseUntil) {
          group.scale.lerp(new THREE.Vector3(1.18, 1.18, 1.18), 0.25);
        } else {
          group.scale.lerp(new THREE.Vector3(1, 1, 1), 0.12);
        }
      renderer.render(scene, camera);
    };
    animate();
  }
}

}
let vizTries = 0;
function retryViz() {
  if (typeof THREE !== "undefined") return initViz();
  if (++vizTries < 25) setTimeout(retryViz, 200);
}
window.addEventListener("DOMContentLoaded", retryViz);
