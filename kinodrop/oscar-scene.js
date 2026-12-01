import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import trophyFile from './assets/oscar/oscar_trophy.glb';

// Binary GLB is bundled locally: no model fetch or file:// module imports.
export async function createOscarScene(canvas, { exportMode = false, transparent = !exportMode } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: exportMode, powerPreference: 'high-performance' });
  renderer.setPixelRatio(exportMode ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .95;
  renderer.setClearColor(0x000000, transparent ? 0 : 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(31, 1, .1, 50);
  camera.position.set(0, 2.75, 10.5);
  camera.lookAt(0, 2.2, 0);

  // Broad reflection cards and a neutral fill keep polished gold out of black/white clipping.
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x747780);
  const softbox = (x, y, z, w, h, color, strength) => {
    const box = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }));
    box.position.set(x, y, z); box.lookAt(0, 2.4, 0); studio.add(box);
  };
  softbox(-4, 3.2, 4, 4, 8, '#fffaf2', 1.65);
  softbox(4, 3.5, 3, 3.5, 8, '#ffffff', 1.45);
  softbox(-2, 4.5, -3, 2.5, 6, '#e4e9f2', 1.3);
  softbox(0, 7, 0, 4, 3, '#ffffff', 1.3);
  softbox(0, 3, 5.3, 4.8, 6.8, '#e5e7ec', .8);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(studio, .03, .1, 30);
  scene.environment = environment.texture; pmrem.dispose();
  studio.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });

  const trophy = new THREE.Group(), platform = new THREE.Group(); scene.add(trophy, platform);
  let gltf;
  try { gltf = await new GLTFLoader().parseAsync(trophyFile.buffer, ''); }
  catch (error) { environment.dispose(); renderer.dispose(); throw error; }
  const model = gltf.scene; model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model), center = bounds.getCenter(new THREE.Vector3());
  const assetScale = 4.35 / bounds.getSize(new THREE.Vector3()).y;
  const loadedGeometries = new Set(), assetTextures = new Set();
  model.traverse(node => {
    if (!node.isMesh) return;
    loadedGeometries.add(node.geometry);
    const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld);
    geometry.translate(-center.x, -bounds.min.y, -center.z).scale(assetScale, assetScale, assetScale);
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    const isPlatform = materials.some(m => m.name === 'blinn2SG');
    materials.forEach(material => {
      Object.values(material).forEach(value => { if (value?.isTexture) assetTextures.add(value); });
      material.envMapIntensity = isPlatform ? .65 : 1;
      material.metalness = 1;
      material.roughness = isPlatform ? .34 : .29;
      material.metalnessMap = null; material.roughnessMap = null;
      if (!isPlatform) {
        // The legacy Blinn maps create mirror-like white patches and baked dark bands.
        // Keep sculpted detail; use one physically consistent, satin-polished gold surface.
        material.map = null; material.color.setHex(0xd8b369);
      }
      material.normalScale?.setScalar(isPlatform ? .35 : .22);
      material.side = THREE.FrontSide;
    });
    const mesh = new THREE.Mesh(geometry, node.material);
    (isPlatform ? platform : trophy).add(mesh);
  });
  loadedGeometries.forEach(geometry => geometry.dispose());
  canvas.dataset.model = 'oscar_trophy.glb';

  const spotlight = (intensity, x, y, z) => {
    const l = new THREE.SpotLight(0xf0f5ff, intensity, 28, Math.PI / 6, .9, 2);
    l.position.set(x, y, z); l.target.position.set(0, 2.1, 0); scene.add(l, l.target); return l;
  };
  const spots = [spotlight(90, -4.2, 7.2, 3.8), spotlight(80, 4.2, 7.2, 3.8),
    spotlight(65, -2.6, 7.4, -2), spotlight(65, 2.6, 7.4, -2),
    spotlight(45, -.9, 8, 2), spotlight(45, .9, 8, 2)];
  const edge = new THREE.DirectionalLight(0xf0f5ff, .35); edge.position.set(1, 4, -3); scene.add(edge);
  const fill = new THREE.HemisphereLight(0xf2f4fa, 0x777b83, .45); scene.add(fill);
  const white = new THREE.Color(0xf0f5ff), warmKey = new THREE.Color(0xffbb57), warmEdge = new THREE.Color(0xffdfa3);
  const setLighting = (warmth = 1) => {
    const t = THREE.MathUtils.clamp(warmth, 0, 1);
    spots.forEach(light => light.color.copy(white).lerp(warmKey, t));
    edge.color.copy(white).lerp(warmEdge, t);
    canvas.dataset.spotColor = '#' + spots[0].color.getHexString();
    canvas.dataset.spotlights = String(spots.length);
  };

  const shadowCanvas = document.createElement('canvas'); shadowCanvas.width = shadowCanvas.height = 128;
  const c = shadowCanvas.getContext('2d'), grad = c.createRadialGradient(64, 64, 3, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,.8)'); grad.addColorStop(.35, 'rgba(0,0,0,.5)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = grad; c.fillRect(0, 0, 128, 128);
  const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -.002; scene.add(shadow);
  const resize = (w = canvas.clientWidth, h = canvas.clientHeight) => {
    w = Math.max(1, w); h = Math.max(1, h); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const setPose = ({ yaw = 0, elevation = 0, tilt = 0, scale = 1 } = {}) => {
    // Negative yaw turns through the figure's right shoulder.
    trophy.rotation.set(0, yaw, tilt); trophy.position.y = elevation; trophy.scale.setScalar(scale);
    platform.scale.setScalar(scale); // Platform stays still while the figure lands and rotates.
    shadow.material.opacity = .82 + .18 * Math.max(0, 1 - elevation * .27);
    canvas.dataset.platformRotation = '0.00';
  };
  const render = () => renderer.render(scene, camera);
  const setParts = ({figure = true, pedestal = true} = {}) => {
    trophy.visible = figure;
    platform.visible = shadow.visible = pedestal;
  };
  const dispose = () => {
    const materials = new Set(), textures = new Set(assetTextures);
    scene.traverse(o => { if (o.isMesh) { o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => materials.add(m)); } });
    materials.forEach(m => { Object.values(m).forEach(v => { if (v?.isTexture) textures.add(v); }); m.dispose(); });
    textures.forEach(t => { t.source?.data?.close?.(); t.dispose(); });
    shadowTexture.dispose(); environment.dispose(); renderer.dispose();
  };
  resize(); setPose(); setLighting(0); render();
  return { resize, setPose, setLighting, setParts, render, dispose };
}
