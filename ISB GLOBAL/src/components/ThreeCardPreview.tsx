import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RotateCw } from 'lucide-react';
import { CardTierId } from '../types';
import { buildThreeCardGroup, detectSoftwareWebGL } from '../utils/threeCardBuilder';

interface ThreeCardPreviewProps {
  tier: CardTierId;
  holderName?: string;
  heightClass?: string;
}

export function ThreeCardPreview({
  tier,
  holderName = 'ISBANK MEMBER',
  heightClass = 'h-[300px]',
}: ThreeCardPreviewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [flipped, setFlipped] = useState(false);
  const flippedRef = useRef(flipped);
  flippedRef.current = flipped;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || 420;
    const height = container.clientHeight || 300;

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
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50);
    camera.position.set(0, 0.15, 5.1);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.1);
    keyLight.position.set(4, 5, 5);
    scene.add(keyLight);

    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.75);
    scene.add(hemi);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const built = buildThreeCardGroup(tier, holderName, maxAniso);
    scene.add(built.group);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 420;
      const h = container.clientHeight || 300;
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
      const targetAngle = flippedRef.current ? Math.PI : 0;
      built.group.rotation.y = THREE.MathUtils.damp(built.group.rotation.y, targetAngle, 7, dt);
      built.group.rotation.x = Math.sin(clock.elapsedTime * 0.9) * 0.06;

      controls.update();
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
      controls.dispose();
      built.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [tier, holderName]);

  return (
    <div className="relative rounded-xl border border-slate-800 bg-[#0B1018] overflow-hidden">
      <div
        ref={mountRef}
        className={`w-full ${heightClass} cursor-grab active:cursor-grabbing`}
        aria-label={`Interactive 3D view of ${tier} credit card`}
      />
      <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-800/80 bg-slate-950/70 text-xs text-slate-400">
        <span>Drag to rotate 360° in 3D</span>
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md border border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-500/60 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCw className="w-3.5 h-3.5" />
          {flipped ? 'View Front' : 'Flip to Back'}
        </button>
      </div>
    </div>
  );
}
