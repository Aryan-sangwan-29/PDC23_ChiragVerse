const box = document.getElementById("threeBox");
if (box && typeof THREE !== "undefined") {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, box.clientWidth / box.clientHeight, 0.1, 100);
  camera.position.z = 11;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(box.clientWidth, box.clientHeight);
  box.appendChild(renderer.domElement);

  const light = new THREE.PointLight(0x22d3ee, 2, 40);
  light.position.set(6, 6, 10);
  scene.add(light, new THREE.AmbientLight(0xffffff, 0.5));

  const group = new THREE.Group();
  scene.add(group);

  const build3D = (code) => {
    while (group.children.length) group.remove(group.children[0]);
    const tokens = code.split(/\s+/).filter(Boolean).slice(0, 14);
    const colors = [0x06b6d4, 0xa855f7, 0xf59e0b, 0x34d399];
    tokens.forEach((tok, i) => {
      const angle = (i / Math.max(1, tokens.length)) * Math.PI * 2;
      const geo = new THREE.OctahedronGeometry(0.45 + (tok.length % 3) * 0.15);
      const mat = new THREE.MeshStandardMaterial({
        color: colors[i % colors.length],
        metalness: 0.4,
        roughness: 0.25
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(Math.cos(angle) * 4.2, Math.sin(angle) * 2.6, Math.sin(angle * 2) * 1.4);
      group.add(mesh);
    });
  };

  build3D(document.getElementById("vizCode").value);
  document.getElementById("vizBtn").onclick = () => build3D(document.getElementById("vizCode").value);

  const animate = () => {
    requestAnimationFrame(animate);
    group.rotation.y += 0.008;
    group.rotation.x += 0.003;
    renderer.render(scene, camera);
  };
  animate();
}
