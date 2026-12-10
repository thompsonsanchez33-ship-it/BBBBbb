import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { buildThreeCardGroup, detectSoftwareWebGL } from '../utils/threeCardBuilder';

export function ThreeVaultHero() {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || 640;
    const height = container.clientHeight || 480;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0.35, 7.6);

    // Warm/cool studio rig
    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    keyLight.position.set(5, 6, 6);
    keyLight.castShadow = !isSoftwareGl;
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0x60a5fa, 0x0f172a, 0.75);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0xf59e0b, 1.4);
    rimLight.position.set(-5, -2, -4);
    scene.add(rimLight);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xffffff, 4, 4, 2);
      softbox.position.set(0, 4, 4);
      softbox.lookAt(0, 0, 0);
      scene.add(softbox);
    }

    // Composite 3D Vault Sculpture Group
    const vaultRig = new THREE.Group();
    scene.add(vaultRig);

    // Central faceted vault core (icosahedron + outer equatorial ring + meridian ring)
    const coreGeo = new THREE.IcosahedronGeometry(0.95, 1);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      metalness: 0.9,
      roughness: 0.15,
      clearcoat: 1.0,
      flatShading: true,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    vaultRig.add(coreMesh);

    const wireGeo = new THREE.IcosahedronGeometry(1.02, 1);
    const wireMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      wireframe: true,
      metalness: 0.95,
      roughness: 0.2,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    vaultRig.add(wireMesh);

    const ringGeo1 = new THREE.TorusGeometry(2.15, 0.025, 16, 96);
    const ringMatGold = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      metalness: 0.96,
      roughness: 0.18,
    });
    const ring1 = new THREE.Mesh(ringGeo1, ringMatGold);
    ring1.rotation.x = Math.PI / 3;
    vaultRig.add(ring1);

    const ringGeo2 = new THREE.TorusGeometry(2.65, 0.018, 16, 96);
    const ringMatSteel = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.92,
      roughness: 0.25,
    });
    const ring2 = new THREE.Mesh(ringGeo2, ringMatSteel);
    ring2.rotation.y = Math.PI / 4;
    ring2.rotation.x = -Math.PI / 5;
    vaultRig.add(ring2);

    // 3 Floating 3D Metallic Payment Cards
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const card1 = buildThreeCardGroup('Obsidian Metal', 'PRIVATE WEALTH', maxAniso);
    card1.group.scale.setScalar(0.68);
    card1.group.position.set(1.55, 0.55, 1.35);
    card1.group.rotation.set(-0.18, -0.45, 0.08);
    vaultRig.add(card1.group);

    const card2 = buildThreeCardGroup('Sovereign Gold', 'WARSAW · FRANKFURT', maxAniso);
    card2.group.scale.setScalar(0.62);
    card2.group.position.set(-1.65, -0.35, 1.1);
    card2.group.rotation.set(0.15, 0.52, -0.1);
    vaultRig.add(card2.group);

    const card3 = buildThreeCardGroup('Emerald Virtual', 'CRYPTO RESERVE', maxAniso);
    card3.group.scale.setScalar(0.56);
    card3.group.position.set(-0.2, 1.4, -0.8);
    card3.group.rotation.set(0.25, 0.15, 0.06);
    vaultRig.add(card3.group);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pointer parallax state
    const targetRot = { x: 0, y: 0 };
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      targetRot.y = nx * 0.28;
      targetRot.x = -ny * 0.18;
    };
    container.addEventListener('pointermove', onPointerMove);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 480;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      coreMesh.rotation.y += dt * 0.25;
      wireMesh.rotation.y -= dt * 0.18;
      ring1.rotation.z += dt * 0.22;
      ring2.rotation.z -= dt * 0.15;

      card1.group.position.y = 0.55 + Math.sin(t * 1.1) * 0.08;
      card2.group.position.y = -0.35 + Math.cos(t * 0.95) * 0.08;
      card3.group.position.y = 1.4 + Math.sin(t * 1.3 + 1.2) * 0.07;

      vaultRig.rotation.y = THREE.MathUtils.damp(vaultRig.rotation.y, targetRot.y, 4, dt);
      vaultRig.rotation.x = THREE.MathUtils.damp(vaultRig.rotation.x, targetRot.x, 4, dt);

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      container.removeEventListener('pointermove', onPointerMove);
      coreGeo.dispose();
      coreMat.dispose();
      wireGeo.dispose();
      wireMat.dispose();
      ringGeo1.dispose();
      ringGeo2.dispose();
      ringMatGold.dispose();
      ringMatSteel.dispose();
      card1.dispose();
      card2.dispose();
      card3.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="w-full h-full min-h-[380px] lg:min-h-[500px] cursor-grab active:cursor-grabbing"
      aria-label="Interactive 3D Isbank Global banking vault and metallic cards"
    />
  );
}
