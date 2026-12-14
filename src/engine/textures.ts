import * as THREE from 'three';

export interface ProceduralTexturePack {
  asphalt: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  terrain: THREE.CanvasTexture;
  facade: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  const applySettings = (tex: THREE.CanvasTexture, repeatX: number, repeatY: number, isColor = true) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = Math.min(8, maxAnisotropy);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  // 1. Asphalt Road Texture (128x128 lightweight)
  const asphaltCanvas = document.createElement('canvas');
  asphaltCanvas.width = 128;
  asphaltCanvas.height = 128;
  const aCtx = asphaltCanvas.getContext('2d')!;
  aCtx.fillStyle = '#1e2430';
  aCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 400; i++) {
    const v = 26 + ((i * 37) % 18);
    aCtx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
    aCtx.fillRect((i * 53) % 128, (i * 97) % 128, 2, 2);
  }
  // Subtle dashed center lane stripe
  aCtx.fillStyle = '#eab308';
  aCtx.fillRect(61, 8, 6, 44);
  aCtx.fillRect(61, 72, 6, 44);
  const asphalt = applySettings(new THREE.CanvasTexture(asphaltCanvas), 1, 18);

  // 2. Sidewalk Concrete Tiles (128x128)
  const sideCanvas = document.createElement('canvas');
  sideCanvas.width = 128;
  sideCanvas.height = 128;
  const sCtx = sideCanvas.getContext('2d')!;
  sCtx.fillStyle = '#475569';
  sCtx.fillRect(0, 0, 128, 128);
  sCtx.strokeStyle = '#334155';
  sCtx.lineWidth = 3;
  for (let x = 0; x <= 128; x += 64) {
    sCtx.beginPath();
    sCtx.moveTo(x, 0);
    sCtx.lineTo(x, 128);
    sCtx.stroke();
  }
  for (let y = 0; y <= 128; y += 64) {
    sCtx.beginPath();
    sCtx.moveTo(0, y);
    sCtx.lineTo(128, y);
    sCtx.stroke();
  }
  const sidewalk = applySettings(new THREE.CanvasTexture(sideCanvas), 12, 12);

  // 3. Terrain / Park Ground (128x128)
  const terrainCanvas = document.createElement('canvas');
  terrainCanvas.width = 128;
  terrainCanvas.height = 128;
  const tCtx = terrainCanvas.getContext('2d')!;
  tCtx.fillStyle = '#24352c';
  tCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 350; i++) {
    tCtx.fillStyle = i % 2 === 0 ? '#2b4034' : '#1e2c24';
    tCtx.fillRect((i * 41) % 128, (i * 83) % 128, 3, 3);
  }
  const terrain = applySettings(new THREE.CanvasTexture(terrainCanvas), 28, 28);

  // 4. Building Window Grid Facade (128x128)
  const facCanvas = document.createElement('canvas');
  facCanvas.width = 128;
  facCanvas.height = 128;
  const fCtx = facCanvas.getContext('2d')!;
  fCtx.fillStyle = '#d1d5db';
  fCtx.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const lit = (row * 3 + col * 5) % 4 === 0;
      fCtx.fillStyle = lit ? '#bae6fd' : '#1e293b';
      fCtx.fillRect(col * 32 + 6, row * 32 + 6, 20, 20);
    }
  }
  const facade = applySettings(new THREE.CanvasTexture(facCanvas), 2, 3);

  // 5. Radial Contact Shadow Disc (64x64)
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 64;
  shCanvas.height = 64;
  const shCtx = shCanvas.getContext('2d')!;
  const grad = shCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 64, 64);
  const contactShadow = new THREE.CanvasTexture(shCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  return {
    asphalt,
    sidewalk,
    terrain,
    facade,
    contactShadow,
    dispose: () => {
      asphalt.dispose();
      sidewalk.dispose();
      terrain.dispose();
      facade.dispose();
      contactShadow.dispose();
    },
  };
}
