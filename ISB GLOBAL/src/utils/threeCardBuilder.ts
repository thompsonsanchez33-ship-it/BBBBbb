import * as THREE from 'three';
import { CardTierId } from '../types';

export function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface TierVisual {
  bgStart: string;
  bgEnd: string;
  accent: string;
  textPrimary: string;
  textMuted: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  bin: string;
}

const TIER_VISUALS: Record<CardTierId, TierVisual> = {
  'Obsidian Metal': {
    bgStart: '#0f141e',
    bgEnd: '#1c2434',
    accent: '#f59e0b',
    textPrimary: '#f8fafc',
    textMuted: '#94a3b8',
    metalness: 0.92,
    roughness: 0.24,
    clearcoat: 0.8,
    bin: '5412  8840  3109  4428',
  },
  'Sovereign Gold': {
    bgStart: '#7c5c1f',
    bgEnd: '#c89b3c',
    accent: '#fef3c7',
    textPrimary: '#fffbeb',
    textMuted: '#fde68a',
    metalness: 0.95,
    roughness: 0.2,
    clearcoat: 0.9,
    bin: '4916  7204  9182  6601',
  },
  EuroPlatinum: {
    bgStart: '#475569',
    bgEnd: '#94a3b8',
    accent: '#0f172a',
    textPrimary: '#0f172a',
    textMuted: '#334155',
    metalness: 0.88,
    roughness: 0.26,
    clearcoat: 0.7,
    bin: '4532  6018  5432  9012',
  },
  'Emerald Virtual': {
    bgStart: '#064e3b',
    bgEnd: '#047857',
    accent: '#6ee7b7',
    textPrimary: '#ecfdf5',
    textMuted: '#a7f3d0',
    metalness: 0.65,
    roughness: 0.16,
    clearcoat: 1.0,
    bin: '5289  4410  7732  1190',
  },
};

function createCardFaceTexture(
  tier: CardTierId,
  side: 'front' | 'back',
  holderName: string,
  maxAniso: number
): THREE.CanvasTexture {
  const vis = TIER_VISUALS[tier];
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 646;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, vis.bgStart);
  grad.addColorStop(1, vis.bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle brushed metal micro-lines
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 1;
  for (let y = 0; y < canvas.height; y += 4) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Subtle geometric arc motif
  ctx.strokeStyle = vis.accent;
  ctx.globalAlpha = 0.18;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(880, 140, 260, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(880, 140, 180, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  if (side === 'front') {
    // Bank emblem + wordmark
    ctx.strokeStyle = vis.accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(64, 54, 44, 44);
    ctx.fillStyle = vis.accent;
    ctx.fillRect(76, 66, 20, 20);

    ctx.fillStyle = vis.textPrimary;
    ctx.font = 'bold 34px Outfit, sans-serif';
    ctx.fillText('ISBANK GLOBAL', 128, 88);

    ctx.fillStyle = vis.textMuted;
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(tier.toUpperCase(), 64, 134);

    // Contactless symbol on right
    ctx.strokeStyle = vis.textMuted;
    ctx.lineWidth = 4;
    for (let r = 14; r <= 34; r += 10) {
      ctx.beginPath();
      ctx.arc(920, 82, r, -0.7, 0.7);
      ctx.stroke();
    }

    // Card Number
    ctx.fillStyle = vis.textPrimary;
    ctx.font = '600 44px "JetBrains Mono", monospace';
    ctx.fillText(vis.bin, 64, 430);

    // Expiry & Holder
    ctx.fillStyle = vis.textMuted;
    ctx.font = '500 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('VALID THRU', 64, 504);
    ctx.fillText('CARDHOLDER', 280, 504);

    ctx.fillStyle = vis.textPrimary;
    ctx.font = '600 26px "JetBrains Mono", monospace';
    ctx.fillText('09/30', 64, 540);
    ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText((holderName || 'GLOBAL MEMBER').toUpperCase().slice(0, 22), 280, 540);

    // Dual-circle network mark
    ctx.fillStyle = vis.accent;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(890, 526, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = vis.textPrimary;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.arc(926, 526, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else {
    // Magnetic Stripe
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 74, canvas.width, 96);

    // Authorized Signature Strip + CVV box
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(64, 240, 620, 72);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(700, 240, 140, 72);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'italic 24px serif';
    ctx.fillText(holderName || 'Authorized Signatory', 84, 285);
    ctx.font = 'bold 28px "JetBrains Mono", monospace';
    ctx.fillText('842', 742, 286);

    ctx.fillStyle = vis.textMuted;
    ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('ISSUED BY ISBANK GLOBAL · SWIFT: ISBGPLPWXXX', 64, 410);
    ctx.fillText('Warsaw · Frankfurt am Main · New Orleans · +90 533 879 81 54', 64, 446);
    ctx.fillText('support@isbglobal.online', 64, 482);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function buildThreeCardGroup(
  tier: CardTierId,
  holderName: string,
  maxAniso: number
): { group: THREE.Group; dispose: () => void } {
  const vis = TIER_VISUALS[tier];
  const group = new THREE.Group();

  const w = 3.4;
  const h = 2.14;
  const r = 0.16;

  // Rounded card silhouette via ExtrudeGeometry
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 + r, -h / 2);
  shape.lineTo(w / 2 - r, -h / 2);
  shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  shape.lineTo(w / 2, h / 2 - r);
  shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  shape.lineTo(-w / 2 + r, h / 2);
  shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  shape.lineTo(-w / 2, -h / 2 + r);
  shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);

  const coreGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 3,
  });
  coreGeo.center();

  const coreMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(vis.bgStart),
    metalness: vis.metalness,
    roughness: vis.roughness,
    clearcoat: vis.clearcoat,
    clearcoatRoughness: 0.15,
  });

  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.castShadow = true;
  coreMesh.receiveShadow = true;
  group.add(coreMesh);

  // Front face plate
  const frontTex = createCardFaceTexture(tier, 'front', holderName, maxAniso);
  const faceGeo = new THREE.PlaneGeometry(w - 0.04, h - 0.04);
  const frontMat = new THREE.MeshPhysicalMaterial({
    map: frontTex,
    metalness: vis.metalness * 0.75,
    roughness: vis.roughness + 0.06,
    clearcoat: vis.clearcoat,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const frontPlane = new THREE.Mesh(faceGeo, frontMat);
  frontPlane.position.z = 0.041;
  group.add(frontPlane);

  // Back face plate
  const backTex = createCardFaceTexture(tier, 'back', holderName, maxAniso);
  const backMat = new THREE.MeshPhysicalMaterial({
    map: backTex,
    metalness: vis.metalness * 0.75,
    roughness: vis.roughness + 0.06,
    clearcoat: vis.clearcoat,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const backPlane = new THREE.Mesh(faceGeo, backMat);
  backPlane.position.z = -0.041;
  backPlane.rotation.y = Math.PI;
  group.add(backPlane);

  // 3D Raised Brushed Gold EMV Chip (secondary mechanical detail)
  const chipGeo = new THREE.BoxGeometry(0.44, 0.34, 0.018);
  const chipMat = new THREE.MeshPhysicalMaterial({
    color: 0xe5b84b,
    metalness: 0.96,
    roughness: 0.18,
    clearcoat: 0.5,
  });
  const chipMesh = new THREE.Mesh(chipGeo, chipMat);
  chipMesh.position.set(-1.12, 0.16, 0.046);
  group.add(chipMesh);

  // Subtle metallic bevel frame accent
  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(vis.accent),
    metalness: 0.95,
    roughness: 0.22,
  });
  const rimBarGeo = new THREE.BoxGeometry(w * 0.82, 0.014, 0.01);
  const rimBar = new THREE.Mesh(rimBarGeo, rimMat);
  rimBar.position.set(0, -h / 2 + 0.05, 0.043);
  group.add(rimBar);

  const dispose = () => {
    coreGeo.dispose();
    coreMat.dispose();
    faceGeo.dispose();
    frontTex.dispose();
    frontMat.dispose();
    backTex.dispose();
    backMat.dispose();
    chipGeo.dispose();
    chipMat.dispose();
    rimBarGeo.dispose();
    rimMat.dispose();
  };

  return { group, dispose };
}
