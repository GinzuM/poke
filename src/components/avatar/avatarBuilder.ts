import * as THREE from 'three';
import { NormalizedAvatarConfig } from '@/types/database';
import { CLOTHES_DYE_HEX, HAIR_COLOR_HEX } from '@/lib/catalog';

export const CHAR_SCALE = 0.44;

export const HEAD = { y: 2.45, r: 0.78, sy: 0.94, sz: 0.95 };
export const BODY = {
  hipY: 0.6,
  hipX: 0.26,
  torsoY: 1.08,
  torsoR: 0.54,
  shoulderY: 1.5,
  shoulderX: 0.62,
  neckY: 1.76,
  collarY: 1.64,
  waistY: 0.86,
  armRestZ: 0.3,
};

// Cel shading de verdade (licao do sloemo01/diorama do Games-Repo: toon com
// paleta e contorno): so 3 degraus bem separados. Antes eram 4 degraus
// lavados (108..255) e o boneco parecia sombreado suave; agora o lado da
// sombra cai numa banda escura legivel e o lado da luz estoura no branco,
// que e o que se percebe num print de celular.
let sharedGradientMap: THREE.DataTexture | null = null;
function getGradientMap(): THREE.DataTexture {
  if (sharedGradientMap) return sharedGradientMap;
  const data = new Uint8Array([
    66, 66, 66, 255,
    148, 148, 148, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  sharedGradientMap = tex;
  return tex;
}

const sharedOutlineMat = new THREE.MeshBasicMaterial({
  color: 0x180a22,
  side: THREE.BackSide,
});

function toon(color: number | string, doubleSide = false): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({
    color,
    gradientMap: getGradientMap(),
  });
  if (doubleSide) mat.side = THREE.DoubleSide;
  return mat;
}

function basic(color: number | string, opacity?: number, doubleSide = false): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ color });
  if (opacity !== undefined) {
    mat.transparent = true;
    mat.opacity = opacity;
  }
  if (doubleSide) mat.side = THREE.DoubleSide;
  return mat;
}

function shadeOf(mat: THREE.MeshToonMaterial, factor: number): THREE.MeshToonMaterial {
  const m = mat.clone();
  m.color = mat.color.clone().multiplyScalar(factor);
  return m;
}

// Cor da peca: a variacao manda na cor final. Matiz e saturacao vem da
// bolinha escolhida e a luminosidade fica ANCORADA na cor escolhida (so uma
// fracao da variacao original entra, para sombra/detalhe continuarem legiveis).
// Assim Preto fica preto-carvao e Branco fica branco em qualquer peca, em vez
// de so trocar o matiz preservando a claridade original (preto num moletom
// claro virava roxo). Trim quase-branco/quase-preto (sola, gola, camisa) fica.
function applyDye(groups: THREE.Group[], dyeId: string, skip: THREE.Material[]) {
  if (!dyeId || dyeId === 'dye_original') return;
  const hex = CLOTHES_DYE_HEX[dyeId];
  if (!hex) return;
  const dye = new THREE.Color(hex);
  const dyeHsl = { h: 0, s: 0, l: 0 };
  dye.getHSL(dyeHsl);
  const seen = new Set<string>();
  groups.forEach((g) => {
    g.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((mat) => {
        if (!mat || mat === sharedOutlineMat || skip.includes(mat)) return;
        if (seen.has(mat.uuid)) return;
        seen.add(mat.uuid);
        const m = mat as THREE.MeshToonMaterial;
        if (!m.color) return;
        if ((m as any).map) {
          // Textura (ex.: xadrez da flanela): multiplica por uma versao da
          // cor escolhida clara o bastante para o desenho continuar visivel,
          // mas escura de verdade quando a variacao e Preto.
          const lift = dyeHsl.l < 0.2 ? 0.22 : dyeHsl.l > 0.9 ? 0 : 0.38;
          m.color.copy(dye).lerp(new THREE.Color(0xffffff), lift);
          return;
        }
        const hsl = { h: 0, s: 0, l: 0 };
        m.color.getHSL(hsl);
        // Trim neutro extremo (sola branca, gola, camisa do terno, detalhe
        // quase-preto) nao muda; neutro de meio-tom e a cor principal da
        // peca (ex.: calca cargo preta) e recebe a variacao normalmente.
        if (hsl.s < 0.12 && (hsl.l > 0.92 || hsl.l < 0.07)) return;
        const lightness = THREE.MathUtils.clamp(
          dyeHsl.l + (hsl.l - 0.5) * 0.28,
          0.04,
          0.97
        );
        const saturation =
          dyeHsl.s < 0.08 || dyeHsl.l < 0.2
            ? Math.min(dyeHsl.s, 0.16)
            : Math.min(1, dyeHsl.s * (0.88 + hsl.s * 0.25));
        m.color.setHSL(dyeHsl.h, saturation, lightness);
      });
    });
  });
}

// Contorno por casca invertida (backface escalada). O `grow` que cada
// builder pede e amplificado aqui num lugar so: a linha fica ~55% mais
// grossa em tudo (cabeca, roupa, cabelo, sapato) sem precisar retocar
// centenas de chamadas nem criar draw call novo -- e o mesmo mesh filho.
function outlined(mesh: THREE.Mesh, grow = 1.045): THREE.Mesh {
  const g = Math.min(1.13, 1 + (grow - 1) * 2.15);
  const o = new THREE.Mesh(mesh.geometry, sharedOutlineMat);
  o.scale.set(g, g, g);
  mesh.add(o);
  return mesh;
}

function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  outline: boolean | number = false
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  if (outline) outlined(m, outline === true ? 1.045 : outline);
  parent.add(m);
  return m;
}

function ball(
  parent: THREE.Object3D,
  r: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  sx = 1,
  sy = 1,
  sz = 1,
  outline: boolean | number = false
): THREE.Mesh {
  const m = addMesh(parent, new THREE.SphereGeometry(r, 22, 16), mat, x, y, z, outline);
  m.scale.set(sx, sy, sz);
  return m;
}

function capsule(
  parent: THREE.Object3D,
  r: number,
  len: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  outline: boolean | number = false
): THREE.Mesh {
  return addMesh(parent, new THREE.CapsuleGeometry(r, len, 8, 18), mat, x, y, z, outline);
}

function ring(
  parent: THREE.Object3D,
  radius: number,
  tube: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  outline: boolean | number = false
): THREE.Mesh {
  const m = addMesh(parent, new THREE.TorusGeometry(radius, tube, 10, 36), mat, x, y, z, outline);
  m.rotation.x = Math.PI / 2;
  return m;
}

function tubeBetween(
  parent: THREE.Object3D,
  a: THREE.Vector3,
  b: THREE.Vector3,
  r: number,
  mat: THREE.Material
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.001, dir.length());
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  parent.add(m);
  return m;
}

function seededRand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function starShape(points: number, outer: number, inner: number): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const ang = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(ang) * r;
    const y = Math.sin(ang) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function makeCanvasTexture(
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  w = 128,
  h = 128
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cnv = document.createElement('canvas');
  cnv.width = w;
  cnv.height = h;
  const ctx = cnv.getContext('2d');
  if (!ctx) return null;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(cnv);
  tex.needsUpdate = true;
  return tex;
}

/* ============================================================================
   SISTEMA DE CABELO (NO ESPACO LOCAL DE headG: centro da cabeca = y 0)
   ============================================================================ */
interface HairShellParams {
  front?: number;
  side?: number;
  back?: number;
  dropFront?: number;
  dropSide?: number;
  dropBack?: number;
  faceOpen?: number;
  flare?: number;
  scallop?: number;
  asym?: number;
  radiusScale?: number;
  rim?: number;
  shine?: boolean;
}

// Materiais de brilho do cabelo cacheados por cor: rebuild de cabelo (troca
// de cor) nao vaza material novo a cada vez.
const hairShineMatCache = new Map<string, THREE.MeshBasicMaterial>();
function hairShineMat(base: THREE.Color, opacity: number): THREE.MeshBasicMaterial {
  const c = base.clone().lerp(new THREE.Color(0xffffff), 0.45);
  const key = `${c.getHexString()}-${opacity}`;
  let m = hairShineMatCache.get(key);
  if (!m) {
    // DoubleSide: a malha da casca tem winding invertido (o hairMat tambem
    // e DoubleSide); com FrontSide a mecha seria culled vista de fora.
    m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
    hairShineMatCache.set(key, m);
  }
  return m;
}

function hairShell(params: HairShellParams, mat: THREE.Material): THREE.Group {
  const p = {
    front: 1.05,
    side: 1.6,
    back: 1.9,
    dropFront: 0,
    dropSide: 0,
    dropBack: 0,
    faceOpen: 0.85,
    flare: 0.97,
    scallop: 0,
    asym: 0,
    radiusScale: 1.048,
    rim: 0.045,
    shine: true,
    ...params,
  };

  const R = HEAD.r * p.radiusScale;
  const segPhi = 64;
  const sphereRows = 14;
  const skirtRows = 8;
  const rows = sphereRows + skirtRows;
  const pos: number[] = [];
  const idx: number[] = [];
  const edgePts: THREE.Vector3[] = [];

  function thetaMax(phi: number) {
    const c = Math.cos(phi);
    let t =
      p.side +
      (p.front - p.side) * Math.pow(Math.max(c, 0), 1.4) +
      (p.back - p.side) * Math.pow(Math.max(-c, 0), 1.4) +
      Math.sin(phi) * p.asym;
    if (p.scallop) t += Math.sin(phi * 7) * p.scallop * Math.max(c, 0);
    return t;
  }

  function dropAt(phi: number) {
    const c = Math.cos(phi);
    const d =
      p.dropSide +
      (p.dropFront - p.dropSide) * Math.pow(Math.max(c, 0), 1.5) +
      (p.dropBack - p.dropSide) * Math.pow(Math.max(-c, 0), 1.5);
    const fromFront = Math.abs(Math.atan2(Math.sin(phi), Math.cos(phi)));
    return d * smoothstep(p.faceOpen * 0.55, p.faceOpen, fromFront);
  }

  function spherePoint(theta: number, phi: number): [number, number, number] {
    return [
      R * Math.sin(theta) * Math.sin(phi),
      R * Math.cos(theta) * HEAD.sy,
      R * Math.sin(theta) * Math.cos(phi) * HEAD.sz,
    ];
  }

  for (let i = 0; i <= segPhi; i++) {
    const phi = (i / segPhi) * Math.PI * 2;
    const tm = thetaMax(phi);
    const drop = dropAt(phi);
    const edge = spherePoint(tm, phi);
    for (let j = 0; j <= rows; j++) {
      let pt: [number, number, number];
      if (j <= sphereRows) {
        pt = spherePoint(tm * (j / sphereRows), phi);
      } else {
        const t = (j - sphereRows) / skirtRows;
        const f = 1 + Math.sin(t * Math.PI) * 0.035 + (p.flare - 1) * t * t;
        pt = [edge[0] * f, edge[1] - drop * t, edge[2] * f];
      }
      pos.push(pt[0], pt[1], pt[2]);
      if (j === rows && i < segPhi) edgePts.push(new THREE.Vector3(pt[0], pt[1], pt[2]));
    }
  }

  for (let a = 0; a < segPhi; a++) {
    for (let b = 0; b < rows; b++) {
      const q0 = a * (rows + 1) + b;
      const q1 = q0 + rows + 1;
      idx.push(q0, q1, q0 + 1, q1, q1 + 1, q0 + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const g = new THREE.Group();
  const shell = new THREE.Mesh(geo, mat);
  shell.castShadow = true;
  // O cabelo era a maior massa do boneco SEM contorno: a casca invertida
  // escalada a partir do centro da cabeca desenha a silhueta escura dele
  // igual ao resto do corpo (1 draw call a mais por boneco).
  outlined(shell, 1.02);
  g.add(shell);

  if (p.rim > 0 && edgePts.length >= 3) {
    const curve = new THREE.CatmullRomCurve3(edgePts, true);
    const rim = new THREE.Mesh(new THREE.TubeGeometry(curve, 128, p.rim, 7, true), mat);
    rim.castShadow = true;
    g.add(rim);
  }

  // Mechas de brilho pintadas (faixa cel afunilada colada na casca, sem
  // flutuar): e o que separa "capacete fosco" de cabelo com volume. A cor
  // sai da cor atual do cabelo clareada, entao acompanha a cor global.
  const baseColor = (mat as THREE.MeshToonMaterial).color;
  if (p.shine && baseColor) {
    const streaks: [number, number, number, number, number][] = [
      // phiIni, phiFim, thetaCentro, meiaLargura, opacidade
      [-1.08, -0.32, 0.64, 0.24, 0.5],
      [0.28, 0.78, 0.54, 0.12, 0.32],
    ];
    streaks.forEach(([phi0, phi1, thetaC, halfW, opacity]) => {
      const cols = 14;
      const rowsS = 6;
      const sPos: number[] = [];
      const sIdx: number[] = [];
      for (let i = 0; i <= cols; i++) {
        const u = i / cols;
        const phi = phi0 + (phi1 - phi0) * u;
        const taper = Math.pow(Math.sin(u * Math.PI), 0.7);
        for (let j = 0; j <= rowsS; j++) {
          const v = (j / rowsS) * 2 - 1;
          const pt = spherePoint(thetaC + v * halfW * taper, phi);
          sPos.push(pt[0] * 1.018, pt[1] * 1.018, pt[2] * 1.018);
        }
      }
      for (let a = 0; a < cols; a++) {
        for (let b = 0; b < rowsS; b++) {
          const q0 = a * (rowsS + 1) + b;
          const q1 = q0 + rowsS + 1;
          sIdx.push(q0, q1, q0 + 1, q1, q1 + 1, q0 + 1);
        }
      }
      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
      sGeo.setIndex(sIdx);
      sGeo.computeVertexNormals();
      const streak = new THREE.Mesh(sGeo, hairShineMat(baseColor, opacity));
      g.add(streak);
    });
  }
  return g;
}

function hairVolume(
  mat: THREE.MeshToonMaterial,
  opts: { r?: number; y?: number; wedge?: number; thetaLen?: number; sy?: number; sz?: number; shade?: number }
): THREE.Mesh {
  const o = { r: 0.82, y: 0, wedge: 0.85, thetaLen: 2.2, sy: 1, sz: 0.96, shade: 0.93, ...opts };
  const geo = new THREE.SphereGeometry(
    o.r,
    36,
    24,
    Math.PI / 2 + o.wedge,
    Math.PI * 2 - o.wedge * 2,
    0,
    o.thetaLen
  );
  const volMat = shadeOf(mat, o.shade);
  volMat.side = THREE.DoubleSide;
  const m = new THREE.Mesh(geo, volMat);
  m.position.y = o.y;
  m.scale.set(1, o.sy, o.sz);
  m.castShadow = true;
  outlined(m, 1.03);
  return m;
}

interface HairCtx {
  group: THREE.Group;
  hairMat: THREE.MeshToonMaterial;
  skinMat: THREE.MeshToonMaterial;
}

function puffCluster(
  ctx: HairCtx,
  count: number,
  radius: number,
  frontTheta: number,
  sideTheta: number,
  puffMin: number,
  puffMax: number,
  seed: number
) {
  const rand = seededRand(seed);
  const geo = new THREE.SphereGeometry(1, 12, 10);
  for (let i = 0; i < count; i++) {
    const phi = rand() * Math.PI * 2;
    const maxTh = Math.cos(phi) > 0.3 ? frontTheta : sideTheta;
    const th = Math.acos(1 - rand() * (1 - Math.cos(maxTh)));
    const puff = addMesh(ctx.group, geo, ctx.hairMat, 0, 0, 0, 1.055);
    puff.scale.setScalar(puffMin + rand() * (puffMax - puffMin));
    puff.position.set(
      Math.sin(th) * Math.sin(phi) * radius,
      Math.cos(th) * radius * HEAD.sy,
      Math.sin(th) * Math.cos(phi) * radius * HEAD.sz
    );
  }
}

const HAIR_BUILDERS: Record<string, (ctx: HairCtx) => void> = {
  hair_default(ctx) {
    ctx.group.add(
      hairShell({ front: 1.08, side: 1.72, back: 1.95, dropSide: 0.14, dropBack: 0.3, scallop: 0.035 }, ctx.hairMat)
    );
  },
  hair_fringe(ctx) {
    HAIR_BUILDERS.hair_default(ctx);
  },
  hair_spiky(ctx) {
    ctx.group.add(hairShell({ front: 1.0, side: 1.42, back: 1.68 }, ctx.hairMat));
    const spikes: [number, number, number][] = [
      [0, 0.14, 0.62], [0.44, 0.1, 0.52], [-0.44, 0.1, 0.52],
      [0.24, -0.34, 0.52], [-0.24, -0.34, 0.52],
      [0.64, -0.26, 0.44], [-0.64, -0.26, 0.44],
      [0, -0.56, 0.48], [0.16, 0.5, 0.44], [-0.16, 0.5, 0.44],
    ];
    spikes.forEach(([sx, sz, h]) => {
      const dir = new THREE.Vector3(sx, 1, sz).normalize();
      const cone = addMesh(ctx.group, new THREE.ConeGeometry(0.21, h, 14), ctx.hairMat, 0, 0, 0, 1.05);
      cone.scale.set(1, 1, 0.72);
      cone.position
        .set(dir.x * HEAD.r * 0.9, dir.y * HEAD.r * HEAD.sy * 0.9, dir.z * HEAD.r * HEAD.sz * 0.9)
        .addScaledVector(dir, h * 0.34);
      cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    });
  },
  hair_bob(ctx) {
    ctx.group.add(hairVolume(ctx.hairMat, { r: 0.815, y: 0, wedge: 0.82, thetaLen: 2.28, sy: 1.0 }));
    ctx.group.add(
      hairShell(
        { front: 1.04, side: 1.6, back: 1.7, dropSide: 0.55, dropBack: 0.58, faceOpen: 0.85, flare: 0.93, scallop: 0.02, rim: 0.052 },
        ctx.hairMat
      )
    );
  },
  hair_mohawk(ctx) {
    ctx.group.add(hairShell({ front: 0.94, side: 1.34, back: 1.54 }, shadeOf(ctx.hairMat, 0.55)));
    for (let i = 0; i < 7; i++) {
      const a = -1.05 + i * 0.35;
      const hgt = 0.36 + 0.44 * Math.cos((a / 1.15) * (Math.PI / 2));
      const fin = addMesh(ctx.group, new THREE.ConeGeometry(0.24, hgt, 14), ctx.hairMat, 0, 0, 0, 1.05);
      fin.scale.set(0.36, 1, 1);
      const dir = new THREE.Vector3(0, Math.cos(a), Math.sin(a));
      fin.position
        .set(0, dir.y * HEAD.r * HEAD.sy * 0.94, dir.z * HEAD.r * HEAD.sz * 0.94)
        .addScaledVector(dir, hgt * 0.3);
      fin.rotation.x = a;
    }
  },
  hair_bun(ctx) {
    ctx.group.add(hairShell({ front: 0.96, side: 1.56, back: 1.86, dropSide: 0.1, dropBack: 0.26 }, ctx.hairMat));
    ball(ctx.group, 0.34, ctx.hairMat, 0, 0.78, -0.2, 1, 0.92, 1, 1.05);
    const tie = ring(ctx.group, 0.24, 0.055, toon(0xff6b7a), 0, 0.6, -0.16, 1.05);
    tie.rotation.x = Math.PI / 2 - 0.35;
    [-1, 1].forEach((s) => {
      const strand = capsule(ctx.group, 0.05, 0.3, ctx.hairMat, 0.54 * s, -0.3, 0.52, 1.05);
      strand.rotation.z = 0.12 * s;
    });
  },
  hair_curly(ctx) {
    ctx.group.add(hairShell({ front: 1.06, side: 1.58, back: 1.88, dropSide: 0.16, dropBack: 0.3 }, ctx.hairMat));
    puffCluster(ctx, 56, HEAD.r * 1.03, 1.12, 1.95, 0.15, 0.25, 12345);
  },
  hair_long(ctx) {
    ctx.group.add(hairVolume(ctx.hairMat, { r: 0.82, y: -0.12, wedge: 0.92, thetaLen: 2.32, sy: 1.42 }));
    ctx.group.add(
      hairShell(
        { front: 1.02, side: 1.58, back: 1.72, dropSide: 1.12, dropBack: 1.3, faceOpen: 0.95, flare: 1.0, scallop: 0.025, rim: 0.052 },
        ctx.hairMat
      )
    );
    for (let w = -2; w <= 2; w++) {
      ball(ctx.group, 0.2, ctx.hairMat, w * 0.3, 1.06 - HEAD.y + (Math.abs(w) % 2) * 0.08, -0.62, 1, 1, 1, 1.05);
    }
  },
  hair_wavy(ctx) {
    ctx.group.add(hairVolume(ctx.hairMat, { r: 0.82, y: -0.05, wedge: 0.88, thetaLen: 2.3, sy: 1.18 }));
    ctx.group.add(
      hairShell(
        { front: 1.06, side: 1.6, back: 1.72, dropSide: 0.78, dropBack: 0.9, faceOpen: 0.9, flare: 1.04, scallop: 0.04, rim: 0.052 },
        ctx.hairMat
      )
    );
    [-1, 1].forEach((s) => {
      ball(ctx.group, 0.21, ctx.hairMat, 0.8 * s, 1.62 - HEAD.y, 0.05, 0.8, 1, 1, 1.05);
      ball(ctx.group, 0.19, ctx.hairMat, 0.74 * s, 1.5 - HEAD.y, -0.38, 0.85, 1, 1, 1.05);
    });
  },
  hair_twin_tails(ctx) {
    ctx.group.add(hairShell({ front: 1.06, side: 1.62, back: 1.9, dropSide: 0.12, dropBack: 0.3, scallop: 0.035 }, ctx.hairMat));
    [-1, 1].forEach((s) => {
      const tail = capsule(ctx.group, 0.23, 0.52, ctx.hairMat, 0.86 * s, 2.02 - HEAD.y, -0.04, 1.05);
      tail.rotation.z = -0.16 * s;
      ball(ctx.group, 0.2, ctx.hairMat, 0.94 * s, 1.58 - HEAD.y, -0.04, 1, 1, 1, 1.05);
      ball(ctx.group, 0.13, toon(0xff6b7a), 0.74 * s, 2.6 - HEAD.y, 0, 1, 1, 1, 1.06);
    });
  },
  hair_ponytail(ctx) {
    ctx.group.add(hairShell({ front: 0.98, side: 1.5, back: 1.8, dropBack: 0.18 }, ctx.hairMat));
    const tie = ring(ctx.group, 0.17, 0.05, toon(0x5ec8ff), 0, 0.52, -0.58, 1.05);
    tie.rotation.x = Math.PI / 2 - 0.7;
    const seg1 = capsule(ctx.group, 0.24, 0.4, ctx.hairMat, 0, 2.62 - HEAD.y, -0.78, 1.05);
    seg1.rotation.x = 0.35;
    const seg2 = capsule(ctx.group, 0.21, 0.42, ctx.hairMat, 0, 2.08 - HEAD.y, -0.92, 1.05);
    seg2.rotation.x = 0.12;
    ball(ctx.group, 0.19, ctx.hairMat, 0, 1.66 - HEAD.y, -0.94, 1, 1.15, 1, 1.05);
  },
  hair_braids(ctx) {
    ctx.group.add(hairShell({ front: 1.04, side: 1.6, back: 1.9, dropSide: 0.14, dropBack: 0.3, scallop: 0.03 }, ctx.hairMat));
    [-1, 1].forEach((s) => {
      for (let i = 0; i < 6; i++) {
        const t = i / 5;
        ball(
          ctx.group,
          0.145 - t * 0.035,
          ctx.hairMat,
          (0.64 - t * 0.05 + (i % 2 ? 0.045 : -0.045)) * s,
          2.34 - HEAD.y - t * 0.78,
          0.4 + t * 0.1,
          1,
          0.92,
          1,
          1.06
        );
      }
      ball(ctx.group, 0.075, toon(0xffc94d), 0.58 * s, 1.5 - HEAD.y, 0.52, 1, 1, 1, 1.06);
    });
  },
  hair_space_buns(ctx) {
    ctx.group.add(hairShell({ front: 1.06, side: 1.64, back: 1.92, dropSide: 0.16, dropBack: 0.32, scallop: 0.035 }, ctx.hairMat));
    [-1, 1].forEach((s) => {
      ball(ctx.group, 0.3, ctx.hairMat, 0.56 * s, 0.6, -0.04, 1, 0.95, 1, 1.05);
      const tie = ring(ctx.group, 0.2, 0.045, toon(0x3fd9a4), 0.5 * s, 0.42, -0.02, 1.05);
      tie.rotation.z = 0.5 * s;
    });
  },
  hair_afro(ctx) {
    ctx.group.add(hairVolume(ctx.hairMat, { r: 0.97, y: 0.12, wedge: 0.98, thetaLen: 1.95, sy: 1.02, shade: 0.9 }));
    puffCluster(ctx, 60, 0.99, 0.95, 1.9, 0.17, 0.27, 4242);
  },
  hair_side_part(ctx) {
    ctx.group.add(hairShell({ front: 1.12, side: 1.66, back: 1.92, dropSide: 0.16, dropBack: 0.32, asym: 0.15 }, ctx.hairMat));
    const swoop = capsule(ctx.group, 0.16, 0.5, ctx.hairMat, 0.06, 0.42, 0.56, 1.05);
    swoop.scale.set(1, 1, 0.62);
    swoop.rotation.z = 1.25;
    swoop.rotation.y = -0.15;
  },
  hair_emo(ctx) {
    ctx.group.add(
      hairShell({ front: 1.14, side: 1.7, back: 1.98, dropSide: 0.34, dropBack: 0.5, faceOpen: 0.8, asym: 0.2, flare: 0.95 }, ctx.hairMat)
    );
    const fringe = capsule(ctx.group, 0.15, 0.62, ctx.hairMat, 0.1, 0.38, 0.6, 1.05);
    fringe.scale.set(1, 1, 0.55);
    fringe.rotation.z = 1.05;
  },
  hair_buzz(ctx) {
    ctx.group.add(hairShell({ front: 1.14, side: 1.46, back: 1.66, radiusScale: 1.018, rim: 0.018, shine: false }, shadeOf(ctx.hairMat, 0.72)));
  },
  hair_cap(ctx) {
    const capMat = toon(0xff6b7a, true);
    const dome = addMesh(ctx.group, new THREE.SphereGeometry(HEAD.r * 1.08, 32, 18, 0, Math.PI * 2, 0, 1.3), capMat, 0, 0, 0, 1.03);
    dome.scale.set(1, HEAD.sy, HEAD.sz);
    const band = ring(ctx.group, 0.8, 0.06, toon(0xd94a5c), 0, 0.23, 0, 1.04);
    band.scale.set(1, 0.95, 1);
    const brim = addMesh(ctx.group, new THREE.CylinderGeometry(0.44, 0.44, 0.06, 26), toon(0xff6b7a), 0, 0.3, -0.98, 1.04);
    brim.scale.set(0.92, 1, 1.25);
    brim.rotation.x = 0.22;
    ball(ctx.group, 0.09, toon(0xffc94d), 0, 0.8, 0, 1, 1, 1, 1.05);
    [-0.24, 0, 0.24].forEach((x) => {
      ball(ctx.group, 0.12, ctx.hairMat, x, 0.3, 0.66, 1, 0.75, 0.65, 1.05);
    });
  },
  hair_bald() {},
};

/* ============================================================================
   ACESSORIOS (Cabeca -> headGroup, Corpo -> bodyGroup)
   ============================================================================ */
interface AccCtx {
  headGroup: THREE.Group;
  bodyGroup: THREE.Group;
  hairMat: THREE.MeshToonMaterial;
  setHalo: (m: THREE.Mesh) => void;
}

function glassesFrame(parent: THREE.Group, lensMat: THREE.Material | null, lensR: number) {
  const frameMat = toon(0x2b2135);
  [-1, 1].forEach((s) => {
    addMesh(parent, new THREE.TorusGeometry(lensR, 0.035, 10, 28), frameMat, 0.27 * s, 0.03, 0.74, 1.04);
    if (lensMat) {
      const lens = addMesh(parent, new THREE.CircleGeometry(lensR - 0.01, 24), lensMat, 0.27 * s, 0.03, 0.735);
      lens.castShadow = false;
    }
    tubeBetween(
      parent,
      new THREE.Vector3(0.48 * s, 0.08, 0.72),
      new THREE.Vector3(0.76 * s, 0.02, -0.02),
      0.026,
      frameMat
    );
  });
  tubeBetween(parent, new THREE.Vector3(-0.07, 0.1, 0.75), new THREE.Vector3(0.07, 0.1, 0.75), 0.026, frameMat);
}

const ACCESSORY_BUILDERS: Record<string, (ctx: AccCtx) => void> = {
  acc_none() {},
  acc_headphones(ctx) {
    const g = ctx.headGroup;
    const bandMat = toon(0x3a2b52);
    addMesh(g, new THREE.TorusGeometry(0.9, 0.07, 12, 36, Math.PI), bandMat, 0, 0.02, -0.04, 1.04);
    const pad = addMesh(g, new THREE.TorusGeometry(0.9, 0.045, 10, 36, Math.PI * 0.5), toon(0xff6b7a), 0, 0.02, -0.04);
    pad.rotation.z = Math.PI * 0.25;
    [-1, 1].forEach((s) => {
      const cup = addMesh(g, new THREE.CylinderGeometry(0.27, 0.27, 0.16, 24), toon(0xff6b7a), 0.88 * s, -0.02, 0, 1.04);
      cup.rotation.z = Math.PI / 2;
      const cushion = addMesh(g, new THREE.TorusGeometry(0.2, 0.06, 10, 24), bandMat, 0.81 * s, -0.02, 0);
      cushion.rotation.y = Math.PI / 2;
      const glow = addMesh(g, new THREE.TorusGeometry(0.16, 0.03, 8, 24), basic(0x5ec8ff), 0.97 * s, -0.02, 0);
      glow.rotation.y = Math.PI / 2;
    });
    tubeBetween(g, new THREE.Vector3(0.88, -0.2, 0.05), new THREE.Vector3(0.44, -0.42, 0.52), 0.03, bandMat);
    ball(g, 0.06, toon(0xffc94d), 0.42, -0.43, 0.55, 1, 1, 1, 1.05);
  },
  acc_glasses(ctx) {
    glassesFrame(ctx.headGroup, basic(0xbfe9ff, 0.24, true), 0.21);
  },
  acc_sunglasses(ctx) {
    glassesFrame(ctx.headGroup, basic(0x1c1626, undefined, true), 0.22);
    [-1, 1].forEach((s) => {
      const shine = ball(ctx.headGroup, 0.05, basic(0xffffff, 0.85), 0.2 * s, 0.1, 0.76, 1.4, 0.6, 0.3);
      shine.rotation.z = -0.5 * s;
      shine.castShadow = false;
    });
  },
  acc_crown(ctx) {
    const crown = new THREE.Group();
    crown.position.set(0.06, 0.74, 0);
    crown.rotation.z = 0.12;
    ctx.headGroup.add(crown);
    const gold = toon(0xffc94d, true);
    addMesh(crown, new THREE.CylinderGeometry(0.37, 0.42, 0.3, 24, 1, true), gold, 0, 0, 0, 1.04);
    ring(crown, 0.42, 0.04, toon(0xffc94d), 0, -0.15, 0);
    const gems = [0xff6b7a, 0x5ec8ff, 0x3fd9a4, 0x8b5cf6, 0xff6b7a, 0x5ec8ff];
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      addMesh(crown, new THREE.ConeGeometry(0.11, 0.3, 12), toon(0xffc94d), Math.sin(ang) * 0.37, 0.28, Math.cos(ang) * 0.37, 1.05);
      ball(crown, 0.055, basic(gems[i]), Math.sin(ang) * 0.43, -0.02, Math.cos(ang) * 0.43);
    }
  },
  acc_halo(ctx) {
    const halo = addMesh(ctx.headGroup, new THREE.TorusGeometry(0.42, 0.05, 12, 36), basic(0xffe08a), 0, 1.08, 0);
    halo.rotation.x = Math.PI / 2 - 0.16;
    ctx.setHalo(halo);
  },
  acc_cat_ears(ctx) {
    [-1, 1].forEach((s) => {
      const ear = addMesh(ctx.headGroup, new THREE.ConeGeometry(0.26, 0.48, 16), ctx.hairMat, 0.47 * s, 0.76, -0.02, 1.05);
      ear.scale.set(1, 1, 0.55);
      ear.rotation.z = -0.32 * s;
      const inner = addMesh(ctx.headGroup, new THREE.ConeGeometry(0.15, 0.3, 14), toon(0xffa8c0), 0.47 * s, 0.72, 0.1);
      inner.scale.set(1, 1, 0.4);
      inner.rotation.z = -0.32 * s;
    });
  },
  acc_horns(ctx) {
    [-1, 1].forEach((s) => {
      const horn = addMesh(ctx.headGroup, new THREE.ConeGeometry(0.14, 0.56, 16), toon(0xf0e2cc), 0.56 * s, 0.7, -0.04, 1.05);
      horn.rotation.z = -0.52 * s;
      horn.rotation.x = -0.15;
      ball(ctx.headGroup, 0.15, toon(0xd9c4a3), 0.47 * s, 0.55, -0.02, 1, 1, 1, 1.05);
    });
  },
  acc_party_hat(ctx) {
    const hat = new THREE.Group();
    hat.position.set(0.1, 0.66, 0);
    hat.rotation.z = 0.16;
    ctx.headGroup.add(hat);
    const tex = makeCanvasTexture((c) => {
      const cols = ['#ff6b7a', '#ffc94d', '#3fd9a4', '#5ec8ff'];
      for (let i = 0; i < 8; i++) {
        c.fillStyle = cols[i % cols.length];
        c.fillRect(i * 16, 0, 16, 128);
      }
    });
    const mat = new THREE.MeshToonMaterial({ map: tex || undefined, color: tex ? 0xffffff : 0xff6b7a, gradientMap: getGradientMap() });
    addMesh(hat, new THREE.ConeGeometry(0.36, 0.8, 24), mat, 0, 0.34, 0, 1.04);
    ring(hat, 0.36, 0.045, toon(0xffffff), 0, -0.05, 0, 1.04);
    ball(hat, 0.12, toon(0xffffff), 0, 0.8, 0, 1, 1, 1, 1.05);
  },
  acc_bow(ctx) {
    const bow = new THREE.Group();
    bow.position.set(0.5, 0.56, 0.34);
    bow.rotation.set(-0.2, 0.45, 0.15);
    ctx.headGroup.add(bow);
    const pink = toon(0xff7eb6);
    [-1, 1].forEach((s) => {
      const wing = addMesh(bow, new THREE.ConeGeometry(0.17, 0.36, 14), pink, 0.2 * s, 0, 0, 1.05);
      wing.scale.set(1, 1, 0.5);
      wing.rotation.z = (-Math.PI / 2) * s + 0.25 * s;
    });
    ball(bow, 0.1, toon(0xff5c9e), 0, 0, 0.03, 1, 1, 0.8, 1.05);
  },
  acc_flower(ctx) {
    const flower = new THREE.Group();
    flower.position.set(-0.58, 0.44, 0.48);
    flower.rotation.set(-0.3, -0.6, 0);
    ctx.headGroup.add(flower);
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      ball(flower, 0.1, toon(0xffa8c0), Math.cos(ang) * 0.13, Math.sin(ang) * 0.13, 0, 1, 1, 0.45, 1.05);
    }
    ball(flower, 0.085, toon(0xffc94d), 0, 0, 0.04, 1, 1, 0.7, 1.05);
  },
  acc_star_clip(ctx) {
    const star = addMesh(
      ctx.headGroup,
      new THREE.ExtrudeGeometry(starShape(5, 0.17, 0.075), { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015 }),
      toon(0xffc94d),
      0.54,
      0.3,
      0.56,
      1.04
    );
    star.rotation.set(-0.25, 0.55, 0.2);
  },
  acc_beanie(ctx) {
    const knit = toon(0x3fd9a4, true);
    const dome = addMesh(ctx.headGroup, new THREE.SphereGeometry(HEAD.r * 1.1, 32, 18, 0, Math.PI * 2, 0, 1.34), knit, 0, 0, 0, 1.03);
    dome.scale.set(1, HEAD.sy, HEAD.sz);
    const band = ring(ctx.headGroup, 0.82, 0.1, toon(0x2bb98a), 0, 0.2, 0, 1.04);
    band.scale.set(1, 0.95, 1);
    ball(ctx.headGroup, 0.17, toon(0xffffff), 0, 0.86, 0, 1, 1, 1, 1.05);
  },
  acc_wizard_hat(ctx) {
    const hat = new THREE.Group();
    hat.position.set(0, 0.6, 0);
    hat.rotation.z = 0.07;
    ctx.headGroup.add(hat);
    const purple = toon(0x5b3a9e);
    const brim = addMesh(hat, new THREE.CylinderGeometry(0.64, 0.68, 0.07, 28), purple, 0, 0, 0, 1.03);
    brim.scale.set(1, 1, 0.95);
    const cone = addMesh(hat, new THREE.ConeGeometry(0.44, 1.0, 24), purple, 0, 0.5, 0, 1.04);
    cone.rotation.z = 0.1;
    ball(hat, 0.11, purple, 0.16, 1.02, 0, 1, 1.3, 1, 1.05);
    [[0.2, 0.35, 0.36], [-0.26, 0.55, 0.28], [0.05, 0.72, 0.3]].forEach(([x, y, z]) => {
      ball(hat, 0.055, basic(0xffc94d), x, y, z);
    });
    ring(hat, 0.45, 0.05, toon(0xffc94d), 0, 0.08, 0, 1.04);
  },
  acc_antenna(ctx) {
    [-1, 1].forEach((s) => {
      tubeBetween(ctx.headGroup, new THREE.Vector3(0.28 * s, 0.62, 0), new THREE.Vector3(0.5 * s, 1.12, 0), 0.032, toon(0x8b5cf6));
      ball(ctx.headGroup, 0.11, basic(0x3fd9a4), 0.52 * s, 1.18, 0, 1, 1, 1, 1.05);
    });
  },
  acc_scarf(ctx) {
    const g = ctx.bodyGroup;
    const red = toon(0xd94a5c);
    const wrap = ring(g, 0.34, 0.125, red, 0, 1.76, 0, 1.04);
    wrap.rotation.x = Math.PI / 2 - 0.12;
    const tail = ball(g, 0.2, red, 0.24, 1.38, 0.42, 0.85, 1.45, 0.4, 1.04);
    tail.rotation.z = 0.1;
    [1.26, 1.14].forEach((y) => {
      ball(g, 0.16, toon(0xffc94d), 0.26, y, 0.45, 0.92, 0.3, 0.42);
    });
  },
  acc_backpack(ctx) {
    const g = ctx.bodyGroup;
    ball(g, 0.5, toon(0xff8c42), 0, 1.14, -0.56, 0.88, 1.08, 0.52, 1.04);
    ball(g, 0.3, toon(0xe06f28), 0, 0.98, -0.8, 0.9, 0.85, 0.4, 1.04);
    ball(g, 0.42, toon(0xffc94d), 0, 1.52, -0.62, 0.92, 0.5, 0.5, 1.04);
    [-1, 1].forEach((s) => {
      tubeBetween(g, new THREE.Vector3(0.34 * s, 1.56, -0.42), new THREE.Vector3(0.4 * s, 1.52, 0.3), 0.052, toon(0xe06f28));
      tubeBetween(g, new THREE.Vector3(0.4 * s, 1.52, 0.3), new THREE.Vector3(0.44 * s, 1.08, 0.44), 0.052, toon(0xe06f28));
    });
  },
  acc_wings(ctx) {
    const g = ctx.bodyGroup;
    const feather = toon(0xbfe9ff);
    [-1, 1].forEach((s) => {
      for (let i = 0; i < 3; i++) {
        const f = ball(g, 0.34 - i * 0.05, feather, (0.42 + i * 0.16) * s, 1.52 - i * 0.14, -0.44 - i * 0.03, 1.25, 0.55, 0.22, 1.04);
        f.rotation.z = (0.55 - i * 0.28) * s;
        f.rotation.y = -0.35 * s;
      }
    });
  },
};

/* ============================================================================
   PARTE SUPERIOR (18 TOPS)
   ============================================================================ */
interface TopCtx {
  torso: THREE.Group;
  sleeveL: THREE.Group;
  sleeveR: THREE.Group;
}

function garmentTorso(ctx: TopCtx, color: number, hemColor?: number) {
  const t = capsule(ctx.torso, BODY.torsoR, 0.3, toon(color), 0, BODY.torsoY, 0, 1.04);
  t.scale.set(1, 1, 0.84);
  const hem = ring(ctx.torso, 0.5, 0.058, toon(hemColor ?? color), 0, 0.76, 0, 1.04);
  hem.scale.set(1, 0.84, 1);
  return t;
}

function garmentCollar(ctx: TopCtx, color: number) {
  const c = ring(ctx.torso, 0.25, 0.072, toon(color), 0, BODY.collarY, 0.02, 1.05);
  c.rotation.x = Math.PI / 2 - 0.22;
  return c;
}

// Ombreira compartilhada: cobre a articulacao do ombro (pivo do braco).
// A capsula de pele do braco sobe ~0.09 acima do pivo e o torso da roupa
// termina na altura do ombro, entao sem esta esfera a pele vazava por cima
// da manga (principalmente manga longa, cujo topo fica abaixo do pivo).
// Como ela vive no grupo da manga (filho do braco), acompanha qualquer pose.
function garmentShoulderCap(arm: THREE.Group, mat: THREE.Material, r = 0.24) {
  ball(arm, r, mat, 0, -0.02, 0, 1, 0.95, 1, 1.05);
}

function garmentSleeves(
  ctx: TopCtx,
  type: 'none' | 'strap' | 'short' | 'long' | 'puff',
  color: number,
  cuffColor?: number
) {
  if (type === 'none') return;
  [ctx.sleeveL, ctx.sleeveR].forEach((arm) => {
    if (type === 'strap') {
      // Regata: alca sobre o ombro, braco de fora sem corte feio na juncao.
      ball(arm, 0.215, toon(color), 0, 0.01, 0, 0.92, 0.72, 1, 1.05);
    } else if (type === 'short') {
      garmentShoulderCap(arm, toon(color), 0.238);
      capsule(arm, 0.225, 0.13, toon(color), 0, -0.15, 0, 1.05);
      ring(arm, 0.2, 0.05, toon(cuffColor ?? color), 0, -0.3, 0, 1.05);
    } else if (type === 'long') {
      garmentShoulderCap(arm, toon(color));
      capsule(arm, 0.2, 0.42, toon(color), 0, -0.36, 0, 1.05);
      ring(arm, 0.168, 0.05, toon(cuffColor ?? color), 0, -0.6, 0, 1.05);
    } else if (type === 'puff') {
      // Manga bufante ja e a propria ombreira: maior e mais alta para
      // cobrir a articulacao sem deixar pele aparecendo por cima.
      ball(arm, 0.29, toon(color), 0, -0.11, 0, 1, 0.94, 1, 1.05);
      ring(arm, 0.18, 0.05, toon(cuffColor ?? color), 0, -0.33, 0, 1.05);
    }
  });
}

const TOP_BUILDERS: Record<string, (ctx: TopCtx) => void> = {
  top_tshirt(ctx) {
    garmentTorso(ctx, 0x2ec4b6, 0x23a396);
    garmentCollar(ctx, 0xffc94d);
    garmentSleeves(ctx, 'short', 0x2ec4b6, 0xffc94d);
    ball(ctx.torso, 0.125, toon(0xffc94d), 0.24, 1.32, 0.43, 1, 0.85, 0.36, 1.05);
  },
  top_tank(ctx) {
    garmentTorso(ctx, 0xf8fafc, 0xd8dee9);
    garmentCollar(ctx, 0xff6b7a);
    garmentSleeves(ctx, 'strap', 0xf8fafc);
    const stripe = ring(ctx.torso, 0.548, 0.068, toon(0xff6b7a), 0, 1.24, 0);
    stripe.scale.set(1, 0.84, 1);
    const stripe2 = ring(ctx.torso, 0.548, 0.032, toon(0x3b82f6), 0, 1.13, 0);
    stripe2.scale.set(1, 0.84, 1);
  },
  top_polo(ctx) {
    garmentTorso(ctx, 0x2d4a8a, 0x20376b);
    garmentCollar(ctx, 0xf8fafc);
    garmentSleeves(ctx, 'short', 0x2d4a8a, 0xf8fafc);
    addMesh(ctx.torso, new THREE.BoxGeometry(0.11, 0.3, 0.04), toon(0xf8fafc), 0, 1.44, 0.44);
    ball(ctx.torso, 0.028, toon(0x2d4a8a), 0, 1.5, 0.47);
    ball(ctx.torso, 0.028, toon(0x2d4a8a), 0, 1.38, 0.47);
  },
  top_hoodie(ctx) {
    garmentTorso(ctx, 0xffb84d, 0xf29b38);
    garmentSleeves(ctx, 'long', 0xffb84d, 0xf29b38);
    const hood = addMesh(ctx.torso, new THREE.TorusGeometry(0.33, 0.135, 12, 26), toon(0xf29b38), 0, 1.7, -0.16, 1.04);
    hood.rotation.x = Math.PI / 2 - 0.55;
    ball(ctx.torso, 0.29, toon(0xf29b38), 0, 0.88, 0.37, 1.15, 0.7, 0.42, 1.04);
    [-1, 1].forEach((s) => {
      tubeBetween(ctx.torso, new THREE.Vector3(0.11 * s, 1.58, 0.41), new THREE.Vector3(0.13 * s, 1.32, 0.47), 0.024, toon(0xffffff));
      ball(ctx.torso, 0.042, toon(0xffffff), 0.13 * s, 1.3, 0.48);
    });
  },
  top_hoodie_dark(ctx) {
    garmentTorso(ctx, 0x6d28d9, 0x4c1d95);
    garmentSleeves(ctx, 'long', 0x5b21b6, 0x18181b);
    const hood = addMesh(ctx.torso, new THREE.TorusGeometry(0.33, 0.135, 12, 26), toon(0x18181b), 0, 1.7, -0.16, 1.04);
    hood.rotation.x = Math.PI / 2 - 0.55;
    ball(ctx.torso, 0.29, toon(0x4c1d95), 0, 0.88, 0.37, 1.15, 0.7, 0.42, 1.04);
    [-1, 1].forEach((s) => {
      tubeBetween(ctx.torso, new THREE.Vector3(0.11 * s, 1.58, 0.41), new THREE.Vector3(0.13 * s, 1.32, 0.47), 0.024, toon(0xc4b5fd));
    });
  },
  top_denim(ctx) {
    garmentTorso(ctx, 0xffffff, 0xe8e2d4);
    garmentCollar(ctx, 0x3a5a8c);
    garmentSleeves(ctx, 'long', 0x3a5a8c, 0x2e4a73);
    [-1, 1].forEach((s) => {
      const panel = ball(ctx.torso, 0.515, toon(0x3a5a8c), 0.34 * s, 1.1, 0.12, 0.62, 1.0, 0.78, 1.03);
      panel.rotation.y = -0.35 * s;
      const lapel = addMesh(ctx.torso, new THREE.BoxGeometry(0.17, 0.42, 0.045), toon(0x2e4a73), 0.27 * s, 1.44, 0.41, 1.04);
      lapel.rotation.z = 0.4 * s;
      lapel.rotation.y = -0.3 * s;
      ball(ctx.torso, 0.038, toon(0xffc94d), 0.3 * s, 1.08, 0.47);
      ball(ctx.torso, 0.038, toon(0xffc94d), 0.32 * s, 0.88, 0.45);
    });
  },
  top_bomber(ctx) {
    garmentTorso(ctx, 0x10b981, 0xfbbf24);
    garmentCollar(ctx, 0xfbbf24);
    garmentSleeves(ctx, 'long', 0xfbbf24, 0x10b981);
    addMesh(ctx.torso, new THREE.BoxGeometry(0.06, 0.72, 0.04), toon(0xf8fafc), 0, 1.15, 0.45);
    ball(ctx.torso, 0.11, toon(0xff6b7a), -0.22, 1.32, 0.44, 1, 1, 0.32, 1.05);
  },
  top_flannel(ctx) {
    const tex = makeCanvasTexture((c) => {
      c.fillStyle = '#b91c1c';
      c.fillRect(0, 0, 128, 128);
      c.fillStyle = '#1f1215';
      for (let i = 0; i < 128; i += 32) {
        c.fillRect(i, 0, 12, 128);
        c.fillRect(0, i, 128, 12);
      }
      c.fillStyle = '#fbbf24';
      for (let i = 6; i < 128; i += 32) {
        c.fillRect(i, 0, 2, 128);
        c.fillRect(0, i, 128, 2);
      }
    });
    const plaid = new THREE.MeshToonMaterial({ map: tex || undefined, color: tex ? 0xffffff : 0xb91c1c, gradientMap: getGradientMap() });
    const t = capsule(ctx.torso, BODY.torsoR, 0.3, plaid, 0, BODY.torsoY, 0, 1.04);
    t.scale.set(1, 1, 0.84);
    garmentCollar(ctx, 0x7f1d1d);
    [ctx.sleeveL, ctx.sleeveR].forEach((arm) => {
      garmentShoulderCap(arm, plaid);
      capsule(arm, 0.2, 0.42, plaid, 0, -0.36, 0, 1.05);
      ring(arm, 0.168, 0.05, toon(0x1f1215), 0, -0.6, 0, 1.05);
    });
    addMesh(ctx.torso, new THREE.BoxGeometry(0.18, 0.72, 0.045), toon(0xf8fafc), 0, 1.15, 0.45);
  },
  top_dress(ctx) {
    garmentTorso(ctx, 0xff7eb6, 0xff5c9e);
    garmentCollar(ctx, 0xffffff);
    garmentSleeves(ctx, 'puff', 0xff7eb6, 0xffffff);
    const sash = ring(ctx.torso, 0.51, 0.055, toon(0xffc94d), 0, 0.96, 0, 1.04);
    sash.scale.set(1, 0.84, 1);
    [-1, 1].forEach((s) => {
      const wing = addMesh(ctx.torso, new THREE.ConeGeometry(0.11, 0.24, 14), toon(0xffc94d), 0.14 * s, 0.96, 0.46, 1.05);
      wing.scale.set(1, 1, 0.5);
      wing.rotation.z = (-Math.PI / 2) * s;
    });
    ball(ctx.torso, 0.07, toon(0xf2a93b), 0, 0.96, 0.48, 1, 1, 0.8, 1.05);
  },
  top_overalls(ctx) {
    garmentTorso(ctx, 0xffd23f, 0xf2b93b);
    garmentCollar(ctx, 0xffffff);
    garmentSleeves(ctx, 'short', 0xffd23f, 0xffffff);
    ball(ctx.torso, 0.34, toon(0x3a5a8c), 0, 1.08, 0.34, 1.05, 1.05, 0.5, 1.04);
    [-1, 1].forEach((s) => {
      tubeBetween(ctx.torso, new THREE.Vector3(0.22 * s, 1.36, 0.42), new THREE.Vector3(0.26 * s, 1.66, 0.18), 0.068, toon(0x3a5a8c));
      ball(ctx.torso, 0.048, toon(0xffc94d), 0.22 * s, 1.38, 0.5);
    });
    ball(ctx.torso, 0.14, toon(0x2e4a73), 0, 1.06, 0.5, 1.1, 0.9, 0.35, 1.05);
  },
  top_sport(ctx) {
    garmentTorso(ctx, 0xff6b4a, 0xe0522f);
    garmentCollar(ctx, 0xffffff);
    garmentSleeves(ctx, 'short', 0xff6b4a, 0xffffff);
    const tex = makeCanvasTexture((c) => {
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(64, 64, 58, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#e0522f';
      c.font = '800 74px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('7', 64, 68);
    });
    const badge = addMesh(
      ctx.torso,
      new THREE.CircleGeometry(0.19, 24),
      new THREE.MeshBasicMaterial({ map: tex || undefined, color: 0xffffff, transparent: true }),
      0,
      1.24,
      0.47
    );
    badge.rotation.x = -0.08;
  },
  top_sweater(ctx) {
    garmentTorso(ctx, 0x8b5cf6, 0x7443d9);
    const col = ring(ctx.torso, 0.26, 0.085, toon(0x7443d9), 0, 1.65, 0.02, 1.05);
    col.rotation.x = Math.PI / 2 - 0.2;
    garmentSleeves(ctx, 'long', 0x8b5cf6, 0x7443d9);
    const stripe = ring(ctx.torso, 0.545, 0.072, toon(0xffc94d), 0, 1.2, 0, 1.03);
    stripe.scale.set(1, 0.84, 1);
  },
  top_pajama(ctx) {
    garmentTorso(ctx, 0xa8d8ff, 0x8cc4f5);
    garmentCollar(ctx, 0xffffff);
    garmentSleeves(ctx, 'long', 0xa8d8ff, 0xffffff);
    [1.42, 1.24, 1.06].forEach((y) => {
      ball(ctx.torso, 0.038, toon(0xffffff), 0, y, 0.465);
    });
    ball(ctx.torso, 0.13, toon(0xffc94d), -0.24, 1.34, 0.425, 1, 1, 0.35, 1.05);
    ball(ctx.torso, 0.105, toon(0xa8d8ff), -0.18, 1.38, 0.445, 1, 1, 0.35);
  },
  top_cyber(ctx) {
    garmentTorso(ctx, 0x23233d, 0x17172a);
    garmentSleeves(ctx, 'long', 0x23233d, 0x3fd9ff);
    [1.3, 1.16].forEach((y) => {
      const line = ring(ctx.torso, 0.545, 0.028, basic(0x3fd9ff), 0, y, 0);
      line.scale.set(1, 0.84, 1);
    });
    const core = addMesh(ctx.torso, new THREE.CylinderGeometry(0.11, 0.11, 0.05, 18), basic(0x3fd9ff), 0, 1.46, 0.445);
    core.rotation.x = Math.PI / 2 - 0.15;
    addMesh(ctx.torso, new THREE.CylinderGeometry(0.28, 0.34, 0.2, 20, 1, true), toon(0x17172a, true), 0, 1.7, 0);
  },
  top_suit(ctx) {
    garmentTorso(ctx, 0x2b3555, 0x232b45);
    garmentSleeves(ctx, 'long', 0x2b3555, 0xffffff);
    const shape = new THREE.Shape();
    shape.moveTo(-0.21, 0.3);
    shape.lineTo(0.21, 0.3);
    shape.lineTo(0, -0.34);
    shape.closePath();
    const shirt = addMesh(ctx.torso, new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false }), toon(0xffffff), 0, 1.36, 0.41);
    shirt.rotation.x = -0.1;
    const tie = addMesh(ctx.torso, new THREE.BoxGeometry(0.11, 0.44, 0.045), toon(0xc22e4a), 0, 1.3, 0.48, 1.04);
    tie.rotation.x = -0.08;
    addMesh(ctx.torso, new THREE.BoxGeometry(0.13, 0.11, 0.05), toon(0xa32440), 0, 1.57, 0.47, 1.04);
    [-1, 1].forEach((s) => {
      const lapel = addMesh(ctx.torso, new THREE.BoxGeometry(0.16, 0.48, 0.04), toon(0x1f2742), 0.27 * s, 1.42, 0.41, 1.04);
      lapel.rotation.z = 0.42 * s;
      lapel.rotation.y = -0.35 * s;
    });
  },
  top_crimson(ctx) {
    const cape = capsule(ctx.torso, 0.5, 0.68, toon(0x7d1228), 0, 1.02, -0.46, 1.03);
    cape.scale.set(1.25, 1, 0.32);
    cape.rotation.x = 0.1;
    garmentTorso(ctx, 0xb81f3d, 0x96182f);
    garmentSleeves(ctx, 'long', 0xb81f3d, 0xffc94d);
    const belt = ring(ctx.torso, 0.525, 0.055, toon(0xffc94d), 0, 0.86, 0, 1.04);
    belt.scale.set(1, 0.84, 1);
    addMesh(ctx.torso, new THREE.BoxGeometry(0.16, 0.13, 0.05), toon(0xf2a93b), 0, 0.86, 0.47, 1.05);
    addMesh(ctx.torso, new THREE.CylinderGeometry(0.36, 0.27, 0.26, 20, 1, true), toon(0x7d1228, true), 0, 1.76, -0.04);
    ball(ctx.torso, 0.07, basic(0x5ec8ff), 0, 1.56, 0.465);
  },
  top_astronaut(ctx) {
    garmentTorso(ctx, 0xf2f0f5, 0xd8d2e4);
    garmentSleeves(ctx, 'long', 0xf2f0f5, 0xff6b7a);
    const col = ring(ctx.torso, 0.3, 0.08, toon(0xc9c2da), 0, 1.66, 0.02, 1.05);
    col.rotation.x = Math.PI / 2 - 0.2;
    ball(ctx.torso, 0.3, toon(0xd8d2e4), 0, 1.3, 0.36, 1.1, 0.95, 0.5, 1.04);
    [[-0.13, 1.38, 0xff6b7a], [0.02, 1.38, 0x3fd9a4], [0.17, 1.38, 0x5ec8ff], [-0.08, 1.2, 0xffc94d], [0.1, 1.2, 0x8b5cf6]].forEach(
      ([x, y, c]) => ball(ctx.torso, 0.044, basic(c), x, y, 0.53)
    );
    ball(ctx.torso, 0.42, toon(0xd8d2e4), 0, 1.18, -0.5, 0.95, 1.15, 0.55, 1.04);
    ball(ctx.torso, 0.16, toon(0xff6b7a), 0, 1.5, -0.68, 1, 0.6, 0.5, 1.04);
  },
  top_kimono(ctx) {
    garmentTorso(ctx, 0x3b1764, 0xf472b6);
    garmentSleeves(ctx, 'puff', 0x4c1d95, 0xf472b6);
    const lLapel = addMesh(ctx.torso, new THREE.BoxGeometry(0.11, 0.56, 0.045), toon(0xf472b6), -0.14, 1.38, 0.44, 1.04);
    lLapel.rotation.z = -0.34;
    const rLapel = addMesh(ctx.torso, new THREE.BoxGeometry(0.11, 0.56, 0.045), toon(0x22d3ee), 0.14, 1.38, 0.45, 1.04);
    rLapel.rotation.z = 0.34;
    const obi = ring(ctx.torso, 0.53, 0.095, toon(0xf472b6), 0, 0.94, 0, 1.04);
    obi.scale.set(1, 0.84, 1);
    const obiBand = ring(ctx.torso, 0.55, 0.032, toon(0xffc94d), 0, 0.94, 0);
    obiBand.scale.set(1, 0.84, 1);
  },
};

/* ============================================================================
   PARTE INFERIOR (13 BOTTOMS)
   ============================================================================ */
interface BottomCtx {
  hips: THREE.Group;
  pantL: THREE.Group;
  pantR: THREE.Group;
}

function buildPantsLegs(ctx: BottomCtx, color: number, cuffColor?: number, cargoPockets = false, neonStripe?: number) {
  ball(ctx.hips, 0.47, toon(color), 0, 0.64, 0, 1.05, 0.75, 0.88, 1.04);
  [
    { leg: ctx.pantL, s: -1 },
    { leg: ctx.pantR, s: 1 },
  ].forEach(({ leg, s }) => {
    capsule(leg, 0.222, 0.14, toon(color), 0, -0.22, 0, 1.05);
    ring(leg, 0.195, 0.048, toon(cuffColor ?? color), 0, -0.4, 0, 1.05);
    if (cargoPockets) {
      addMesh(leg, new THREE.BoxGeometry(0.1, 0.18, 0.18), toon(cuffColor ?? color), 0.21 * s, -0.2, 0.02, 1.05);
    }
    if (neonStripe !== undefined) {
      addMesh(leg, new THREE.BoxGeometry(0.04, 0.3, 0.06), basic(neonStripe), 0.22 * s, -0.22, 0.04);
    }
  });
}

function buildShortsLegs(ctx: BottomCtx, color: number, accent?: number, cargoPockets = false, neonStripe?: number) {
  ball(ctx.hips, 0.47, toon(color), 0, 0.64, 0, 1.05, 0.75, 0.88, 1.04);
  [
    { leg: ctx.pantL, s: -1 },
    { leg: ctx.pantR, s: 1 },
  ].forEach(({ leg, s }) => {
    ball(leg, 0.245, toon(color), 0, -0.09, 0, 1, 0.94, 1, 1.05);
    ring(leg, 0.21, 0.048, toon(accent ?? color), 0, -0.26, 0, 1.05);
    if (cargoPockets) {
      addMesh(leg, new THREE.BoxGeometry(0.09, 0.14, 0.16), toon(accent ?? color), 0.23 * s, -0.1, 0.02, 1.05);
    }
    if (neonStripe !== undefined) {
      addMesh(leg, new THREE.BoxGeometry(0.04, 0.2, 0.06), basic(neonStripe), 0.24 * s, -0.1, 0.03);
    }
  });
}

function buildSkirt(ctx: BottomCtx, color: number, accent: number, length = 0.54, bottomR = 0.72, pleated = false) {
  ball(ctx.hips, 0.46, toon(color), 0, 0.64, 0, 1.04, 0.74, 0.86, 1.04);
  const skirt = addMesh(
    ctx.hips,
    new THREE.CylinderGeometry(0.45, bottomR, length, pleated ? 16 : 30, 1, true),
    toon(color, true),
    0,
    0.92 - length / 2,
    0,
    1.03
  );
  skirt.scale.set(1, 1, 0.86);
  const hem = ring(ctx.hips, bottomR, 0.052, toon(accent), 0, 0.92 - length, 0, 1.04);
  hem.scale.set(1, 0.86, 1);
  const waist = ring(ctx.hips, 0.47, 0.06, toon(accent), 0, 0.92, 0, 1.04);
  waist.scale.set(1, 0.86, 1);
}

const BOTTOM_BUILDERS: Record<string, (ctx: BottomCtx) => void> = {
  bottom_jeans(ctx) { buildPantsLegs(ctx, 0x3a5a8c, 0x2c456e); },
  bottom_shorts(ctx) { buildShortsLegs(ctx, 0x374151, 0x1f2937); },
  bottom_skirt(ctx) { buildSkirt(ctx, 0xf472b6, 0xfbcfe8, 0.5, 0.69); },
  bottom_sweatpants(ctx) { buildPantsLegs(ctx, 0x4b4a68, 0x37364f); },
  bottom_cargo(ctx) { buildPantsLegs(ctx, 0x1f242d, 0x11141a, true); },
  bottom_cargo_shorts(ctx) { buildShortsLegs(ctx, 0x6b705c, 0x4f5342, true); },
  bottom_sport_shorts(ctx) { buildShortsLegs(ctx, 0x1e2038, 0xff6b4a, false, 0xff6b4a); },
  bottom_pleated_skirt(ctx) { buildSkirt(ctx, 0x312e81, 0xfbbf24, 0.52, 0.72, true); },
  bottom_dress_skirt(ctx) { buildSkirt(ctx, 0xff7eb6, 0xffffff, 0.62, 0.78, false); },
  bottom_cyber_pants(ctx) { buildPantsLegs(ctx, 0x18182b, 0x3fd9ff, false, 0x3fd9ff); },
  bottom_suit_pants(ctx) { buildPantsLegs(ctx, 0x232b45, 0x192036); },
  bottom_crimson_pants(ctx) { buildPantsLegs(ctx, 0x4a1220, 0xffc94d); },
  bottom_astro_pants(ctx) { buildPantsLegs(ctx, 0xe4e0ee, 0xff6b7a, true); },
};

/* ============================================================================
   SAPATOS (9 MODELOS)
   ============================================================================ */
interface ShoeCtx {
  group: THREE.Group;
  side: number;
  skinMat: THREE.MeshToonMaterial;
}

function shoeSole(ctx: ShoeCtx, color: number, thick = 0.055) {
  const sole = ball(ctx.group, 0.26, toon(color), 0, -0.6 + thick, 0.1, 0.82, (thick / 0.26) * 1.6, 1.28, 1.04);
  // Faixa da entressola: uma camada mais escura levemente mais larga na
  // parte baixa da sola, para o sapato ler como "sola + cabedal" e nao uma
  // bolota so. Segue a cor por peca junto com o resto do sapato.
  ball(ctx.group, 0.265, shadeOf(toon(color), 0.68), 0, -0.6 + thick * 0.6, 0.1, 0.84, (thick / 0.26) * 0.9, 1.3);
  return sole;
}

function sneakerBody(ctx: ShoeCtx, color: number, accent: number) {
  shoeSole(ctx, 0xf5f2ea, 0.07);
  ball(ctx.group, 0.25, toon(color), 0, -0.46, 0.08, 0.78, 0.56, 1.16, 1.05);
  ball(ctx.group, 0.2, toon(0xffffff), 0, -0.49, 0.3, 0.8, 0.5, 0.7, 1.05);
  [0.2, 0.1, 0.0].forEach((z, i) => {
    const lace = addMesh(ctx.group, new THREE.BoxGeometry(0.2, 0.03, 0.055), toon(accent), 0, -0.345 - i * 0.012, z, 1.04);
    lace.rotation.x = -0.35;
  });
  // Faixa lateral na cor do cadarco: o tenis ganha desenho de perfil, que e
  // como ele aparece na maioria das poses da sala.
  ball(ctx.group, 0.16, toon(accent), 0.165 * ctx.side, -0.47, 0.0, 0.3, 0.42, 1.45);
}

function skinFoot(ctx: ShoeCtx) {
  ball(ctx.group, 0.23, ctx.skinMat, 0, -0.5, 0.12, 0.78, 0.48, 1.2, 1.05);
}

const SHOE_BUILDERS: Record<string, (ctx: ShoeCtx) => void> = {
  shoe_sneakers(ctx) { sneakerBody(ctx, 0xff6b7a, 0xffffff); },
  shoe_high_tops(ctx) {
    sneakerBody(ctx, 0xdc2626, 0xffffff);
    addMesh(ctx.group, new THREE.CylinderGeometry(0.238, 0.25, 0.24, 20), toon(0xb91c1c), 0, -0.34, 0.02, 1.04);
    ring(ctx.group, 0.238, 0.034, toon(0xffffff), 0, -0.23, 0.02, 1.05);
  },
  shoe_boots(ctx) {
    shoeSole(ctx, 0x3a2a20, 0.08);
    ball(ctx.group, 0.25, toon(0x8a5632), 0, -0.45, 0.1, 0.8, 0.58, 1.18, 1.05);
    addMesh(ctx.group, new THREE.CylinderGeometry(0.242, 0.255, 0.34, 20), toon(0x9c6538), 0, -0.31, 0, 1.04);
    ring(ctx.group, 0.246, 0.038, toon(0x6b4226), 0, -0.16, 0, 1.05);
    ring(ctx.group, 0.26, 0.034, toon(0x6b4226), 0, -0.4, 0.02, 1.04);
    ball(ctx.group, 0.048, toon(0xffc94d), 0.24 * ctx.side, -0.4, 0.06, 1, 1, 1, 1.05);
  },
  shoe_sandals(ctx) {
    shoeSole(ctx, 0xd9a05b, 0.05);
    skinFoot(ctx);
    const strap = addMesh(ctx.group, new THREE.TorusGeometry(0.19, 0.045, 10, 22, Math.PI), toon(0xb81f3d), 0, -0.5, 0.2, 1.05);
    strap.rotation.y = Math.PI / 2;
    ring(ctx.group, 0.2, 0.04, toon(0xb81f3d), 0, -0.4, 0, 1.05);
    ball(ctx.group, 0.058, toon(0xffc94d), 0, -0.38, 0.2, 1, 1, 1, 1.05);
  },
  shoe_flip_flops(ctx) {
    shoeSole(ctx, 0x3fd9a4, 0.045);
    skinFoot(ctx);
    tubeBetween(ctx.group, new THREE.Vector3(0, -0.52, 0.32), new THREE.Vector3(0.16, -0.5, 0.05), 0.032, toon(0x2bb98a));
    tubeBetween(ctx.group, new THREE.Vector3(0, -0.52, 0.32), new THREE.Vector3(-0.16, -0.5, 0.05), 0.032, toon(0x2bb98a));
    ball(ctx.group, 0.045, toon(0x2bb98a), 0, -0.5, 0.33);
  },
  shoe_dress(ctx) {
    shoeSole(ctx, 0x2b1a20, 0.04);
    ball(ctx.group, 0.25, toon(0x3a2a20), 0, -0.47, 0.08, 0.74, 0.5, 1.22, 1.05);
    const toe = addMesh(ctx.group, new THREE.ConeGeometry(0.16, 0.3, 16), toon(0x3a2a20), 0, -0.5, 0.42, 1.05);
    toe.scale.set(0.95, 1, 0.55);
    toe.rotation.x = Math.PI / 2;
    addMesh(ctx.group, new THREE.BoxGeometry(0.2, 0.12, 0.14), toon(0x2b1a20), 0, -0.55, -0.14, 1.04);
    ball(ctx.group, 0.06, basic(0xffffff, 0.7), -0.06, -0.4, 0.22, 1.3, 0.5, 0.6);
  },
  shoe_slippers(ctx) {
    shoeSole(ctx, 0xffd9e8, 0.06);
    ball(ctx.group, 0.27, toon(0xffa8c0), 0, -0.44, 0.1, 0.88, 0.62, 1.22, 1.05);
    ball(ctx.group, 0.11, toon(0xffffff), 0, -0.32, 0.3, 1, 1, 1, 1.05);
    [-1, 1].forEach((s) => {
      const ear = addMesh(ctx.group, new THREE.ConeGeometry(0.07, 0.18, 12), toon(0xffa8c0), 0.11 * s, -0.3, 0.16, 1.05);
      ear.rotation.z = -0.3 * s;
    });
  },
  shoe_roller(ctx) {
    ball(ctx.group, 0.25, toon(0x8b5cf6), 0, -0.38, 0.08, 0.8, 0.62, 1.16, 1.05);
    addMesh(ctx.group, new THREE.CylinderGeometry(0.238, 0.25, 0.22, 20), toon(0x7443d9), 0, -0.26, 0, 1.04);
    addMesh(ctx.group, new THREE.BoxGeometry(0.24, 0.05, 0.52), toon(0x3a2b52), 0, -0.5, 0.1, 1.04);
    [-0.13, 0.13].forEach((x) => {
      [-0.08, 0.28].forEach((z) => {
        const wheel = addMesh(ctx.group, new THREE.CylinderGeometry(0.075, 0.075, 0.06, 16), toon(0xffc94d), x, -0.565, z, 1.05);
        wheel.rotation.z = Math.PI / 2;
      });
    });
  },
  shoe_barefoot(ctx) {
    skinFoot(ctx);
    [-0.11, 0, 0.11].forEach((x, i) => {
      ball(ctx.group, 0.055 - Math.abs(i - 1) * 0.01, ctx.skinMat, x, -0.545, 0.38, 1, 0.8, 1, 1.06);
    });
  },
};

/* ============================================================================
   CONSTRUTOR DO PERSONAGEM + DISPOSE
   ============================================================================ */
export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  headG: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  eyes: THREE.Group[];
  brows: THREE.Mesh[];
  mouth: THREE.Mesh;
  heart: THREE.Mesh;
  starFx: THREE.Mesh;
  hammer: THREE.Group;
  bonkStars: THREE.Group;
  tears: THREE.Mesh[];
  getHalo: () => THREE.Mesh | null;
  applyConfig: (cfg: NormalizedAvatarConfig) => void;
  dispose: () => void;
}

function disposeGroupChildren(g: THREE.Group) {
  while (g.children.length > 0) {
    const child = g.children[0];
    child.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) {
        const mesh = node as THREE.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          if (m && m !== sharedOutlineMat) {
            const anyM = m as any;
            if (anyM.map && anyM.map.isCanvasTexture) anyM.map.dispose();
          }
        });
      }
    });
    g.remove(child);
  }
}

export function buildCharacterRig(initialCfg: NormalizedAvatarConfig): CharacterRig {
  const root = new THREE.Group();
  root.scale.setScalar(CHAR_SCALE);

  // Sombra de contato barata (textura radial): ancora o boneco no chao em
  // qualquer cena sem shadow map pesado. Fica no root, nao balanca com o idle.
  {
    const cnv = document.createElement('canvas');
    cnv.width = cnv.height = 128;
    const ctx = cnv.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(8,4,20,0.55)');
    grad.addColorStop(0.65, 'rgba(8,4,20,0.28)');
    grad.addColorStop(1, 'rgba(8,4,20,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(cnv);
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 2.5),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    shadow.renderOrder = -1;
    root.add(shadow);
  }

  const body = new THREE.Group();
  root.add(body);

  const skinMat = toon(initialCfg.skin);
  const hairMat = toon(HAIR_COLOR_HEX[initialCfg.hairColor] || '#2e2733', true);
  const darkMat = toon(0x2b2135);
  const whiteMat = toon(0xffffff);

  const torsoBase = capsule(body, 0.495, 0.3, skinMat, 0, BODY.torsoY, 0, 1.04);
  torsoBase.scale.set(1.2, 0.8, 0.95);
  ball(body, 0.47, skinMat, 0, 0.62, 0, 1.12, 0.72, 0.92, 1.04);
  addMesh(body, new THREE.CylinderGeometry(0.17, 0.19, 0.32, 16), skinMat, 0, BODY.neckY, 0);

  function makeLeg(side: number) {
    const g = new THREE.Group();
    g.position.set(BODY.hipX * side, 0.44, 0);
    g.scale.set(1.28, 0.76, 1.28);
    capsule(g, 0.188, 0.26, skinMat, 0, -0.26, 0, 1.05);
    const pant = new THREE.Group();
    const shoe = new THREE.Group();
    g.add(pant);
    g.add(shoe);
    body.add(g);
    return { group: g, pant, shoe, side };
  }
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  function makeArm(side: number) {
    const g = new THREE.Group();
    g.position.set(BODY.shoulderX * side, BODY.shoulderY, 0);
    capsule(g, 0.172, 0.16, skinMat, 0, -0.16, 0, 1.05);
    capsule(g, 0.142, 0.2, skinMat, 0, -0.46, 0, 1.05);
    ball(g, 0.168, skinMat, 0, -0.72, 0, 0.92, 1.05, 0.92, 1.05);
    // Dedinhos + polegar: a mao deixa de ser uma bolota e vira patinha
    // chibi. Sem contorno proprio para nao virar borrao escuro no print;
    // a banda cel separa os volumes. Polegar do lado de dentro do corpo.
    [-0.075, 0, 0.075].forEach((fx) => {
      const finger = addMesh(g, new THREE.SphereGeometry(0.054, 12, 10), skinMat, fx, -0.885, 0.055);
      finger.scale.set(1, 1.15, 1);
    });
    const thumb = addMesh(g, new THREE.SphereGeometry(0.06, 12, 10), skinMat, -0.14 * side, -0.75, 0.07);
    thumb.scale.set(0.85, 1.2, 0.85);
    thumb.rotation.z = 0.5 * side;
    const sleeve = new THREE.Group();
    g.add(sleeve);
    g.scale.set(1.3, 0.74, 1.3);
    g.rotation.z = BODY.armRestZ * side;
    body.add(g);
    return { group: g, sleeve, side };
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);

  const headG = new THREE.Group();
  headG.position.y = 2.3; // cabecao chibi senta no tronco, sem pescoco aparente
  // Cabecao chibi: escalar o grupo inteiro cresce cabeca, rosto, cabelo e
  // acessorio de cabeca juntos, entao nenhum cosmetico desalinha -- so a
  // proporcao fica mais fofa (cabeca ~5% maior em relacao ao corpo).
  headG.scale.setScalar(1.3);
  body.add(headG);
  ball(headG, HEAD.r, skinMat, 0, 0, 0, 1, HEAD.sy, HEAD.sz, 1.035);

  [-1, 1].forEach((s) => {
    ball(headG, 0.155, skinMat, 0.725 * s, -0.03, 0, 0.5, 0.85, 0.75, 1.06);
    // Parte interna rosada: a orelha deixa de ser uma bolota de pele.
    const innerEar = addMesh(headG, new THREE.SphereGeometry(0.1, 14, 10), toon(0xe88ca0), 0.775 * s, -0.03, 0.02);
    innerEar.scale.set(0.35, 0.72, 0.55);
  });

  const eyes: THREE.Group[] = [];
  const brows: THREE.Mesh[] = [];
  [-1, 1].forEach((s) => {
    const eye = new THREE.Group();
    eye.position.set(0.28 * s, 0.02, 0.66);
    eye.scale.setScalar(1.22);
    // Delineado: uma elipse escura atras do branco, so a borda aparece e o
    // olho ganha o contorno desenhado de personagem 2D.
    ball(eye, 0.185, darkMat, 0, 0, -0.02, 0.95, 1.3, 0.4);
    ball(eye, 0.172, whiteMat, 0, 0, 0, 0.92, 1.24, 0.48);
    // Iris castanha + pupila: antes era uma bola preta unica e o olho
    // parecia um botao; agora tem profundidade e o brilho duplo le de longe.
    ball(eye, 0.108, toon(0x6b3a1e), 0, -0.012, 0.042, 0.9, 1.26, 0.42);
    ball(eye, 0.058, basic(0x140a10), 0, -0.012, 0.068, 0.9, 1.3, 0.4);
    const shine1 = ball(eye, 0.042, basic(0xffffff), -0.038, 0.062, 0.088);
    shine1.castShadow = false;
    const shine2 = ball(eye, 0.022, basic(0xffffff), 0.045, -0.062, 0.088);
    shine2.castShadow = false;
    const lash = addMesh(eye, new THREE.TorusGeometry(0.155, 0.03, 8, 18, Math.PI * 0.95), darkMat, 0, 0.05, 0.05);
    lash.rotation.z = Math.PI * 0.03;
    // Dois cilios no canto externo, apontando pra fora e pra cima.
    [
      [0.145, 0.13, 0.95],
      [0.17, 0.045, 1.25],
    ].forEach(([lx, ly, tilt]) => {
      const cilium = capsule(eye, 0.015, 0.07, darkMat, lx * s, ly, 0.045);
      cilium.rotation.z = -tilt * s;
    });
    headG.add(eye);
    eyes.push(eye);

    const brow = capsule(headG, 0.037, 0.15, darkMat, 0.28 * s, 0.315, 0.625);
    brow.rotation.z = Math.PI / 2 - 0.18 * s;
    brow.rotation.y = 0.3 * s;
    brows.push(brow);

    const cheek = ball(headG, 0.15, basic(0xff8fab, 0.85), 0.46 * s, -0.19, 0.565, 1.18, 0.74, 0.4);
    cheek.rotation.y = 0.55 * s;
    cheek.castShadow = false;
  });

  ball(headG, 0.05, skinMat, 0, -0.105, 0.73, 0.82, 0.72, 0.72);
  const mouth = addMesh(headG, new THREE.TorusGeometry(0.13, 0.036, 8, 18, Math.PI * 0.85), toon(0x9e3d52), 0, -0.21, 0.69);
  mouth.rotation.z = Math.PI * 1.075;
  mouth.rotation.x = -0.12;

  const fx = new THREE.Group();
  body.add(fx);

  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, -0.32);
  heartShape.bezierCurveTo(-0.55, 0.05, -0.38, 0.48, 0, 0.24);
  heartShape.bezierCurveTo(0.38, 0.48, 0.55, 0.05, 0, -0.32);
  const heart = addMesh(
    fx,
    new THREE.ExtrudeGeometry(heartShape, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03 }),
    toon(0xff5c7a),
    0,
    3.62,
    0.25,
    1.04
  );
  heart.visible = false;

  const starFx = addMesh(
    fx,
    new THREE.ExtrudeGeometry(starShape(5, 0.24, 0.11), { depth: 0.07, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 }),
    toon(0xffc94d),
    0.62,
    3.3,
    0.3,
    1.04
  );
  starFx.visible = false;

  // Martelao cartoon do Bonk!: pivot no fim do cabo, cabeca cilindrica grande.
  // Fica invisivel e so aparece na animacao poke_bonk_hammer / group_bonk.
  const hammer = new THREE.Group();
  {
    const handle = capsule(hammer, 0.085, 0.85, toon(0xb5763a), 0, 0.55, 0, 1.05);
    handle.rotation.z = 0.0;
    ball(hammer, 0.11, toon(0x8a5632), 0, 0.02, 0, 1, 1, 1, 1.05);
    const head = addMesh(
      hammer,
      new THREE.CylinderGeometry(0.42, 0.42, 0.95, 24),
      toon(0xff4757),
      0,
      1.28,
      0,
      1.04
    );
    head.rotation.z = Math.PI / 2;
    [-0.47, 0.47].forEach((x) => {
      const cap = addMesh(
        hammer,
        new THREE.CylinderGeometry(0.44, 0.44, 0.12, 24),
        toon(0xffc94d),
        x,
        1.28,
        0,
        1.04
      );
      cap.rotation.z = Math.PI / 2;
    });
    const band = addMesh(
      hammer,
      new THREE.CylinderGeometry(0.435, 0.435, 0.2, 24),
      toon(0xffffff),
      0,
      1.28,
      0,
      1.03
    );
    band.rotation.z = Math.PI / 2;
  }
  hammer.visible = false;
  fx.add(hammer);

  // Estrelinhas que giram ao redor da cabeca do alvo amassado
  const bonkStars = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const st = addMesh(
      bonkStars,
      new THREE.ExtrudeGeometry(starShape(5, 0.16, 0.075), {
        depth: 0.05,
        bevelEnabled: true,
        bevelSize: 0.015,
        bevelThickness: 0.015,
      }),
      toon(0xffc94d),
      0,
      0,
      0,
      1.05
    );
    st.name = `bonkStar${i}`;
  }
  bonkStars.visible = false;
  fx.add(bonkStars);

  const tears = [-1, 1].map((s) => {
    const tear = addMesh(fx, new THREE.ConeGeometry(0.06, 0.16, 10), basic(0x5ec8ff, 0.9), 0.3 * s, HEAD.y - 0.15, 0.72);
    tear.rotation.x = Math.PI;
    tear.visible = false;
    return tear;
  });

  // Cabelos e acessorios de cabeca ficam dentro de headG para acompanhar toda inclinacao
  const hairGroup = new THREE.Group();
  headG.add(hairGroup);
  const headAccGroup = new THREE.Group();
  headG.add(headAccGroup);
  const bodyAccGroup = new THREE.Group();
  body.add(bodyAccGroup);
  const topGroup = new THREE.Group();
  body.add(topGroup);
  const bottomGroup = new THREE.Group();
  body.add(bottomGroup);

  let haloRef: THREE.Mesh | null = null;
  const loaded: Partial<NormalizedAvatarConfig> = {};

  function rebuildHair(hairId: string) {
    disposeGroupChildren(hairGroup);
    (HAIR_BUILDERS[hairId] || HAIR_BUILDERS.hair_default)({ group: hairGroup, hairMat, skinMat });
  }

  function rebuildAccessory(accId: string) {
    disposeGroupChildren(headAccGroup);
    disposeGroupChildren(bodyAccGroup);
    haloRef = null;
    (ACCESSORY_BUILDERS[accId] || ACCESSORY_BUILDERS.acc_none)({
      headGroup: headAccGroup,
      bodyGroup: bodyAccGroup,
      hairMat,
      setHalo: (m) => { haloRef = m; },
    });
  }

  function rebuildTop(topId: string, dyeId: string) {
    disposeGroupChildren(topGroup);
    disposeGroupChildren(armL.sleeve);
    disposeGroupChildren(armR.sleeve);
    (TOP_BUILDERS[topId] || TOP_BUILDERS.top_tshirt)({ torso: topGroup, sleeveL: armL.sleeve, sleeveR: armR.sleeve });
    applyDye([topGroup, armL.sleeve, armR.sleeve], dyeId, [skinMat, hairMat]);
  }

  function rebuildBottom(bottomId: string, dyeId: string) {
    disposeGroupChildren(bottomGroup);
    disposeGroupChildren(legL.pant);
    disposeGroupChildren(legR.pant);
    (BOTTOM_BUILDERS[bottomId] || BOTTOM_BUILDERS.bottom_jeans)({ hips: bottomGroup, pantL: legL.pant, pantR: legR.pant });
    applyDye([bottomGroup, legL.pant, legR.pant], dyeId, [skinMat, hairMat]);
  }

  function rebuildShoes(shoeId: string, dyeId: string) {
    disposeGroupChildren(legL.shoe);
    disposeGroupChildren(legR.shoe);
    const fn = SHOE_BUILDERS[shoeId] || SHOE_BUILDERS.shoe_sneakers;
    fn({ group: legL.shoe, side: -1, skinMat });
    fn({ group: legR.shoe, side: 1, skinMat });
    applyDye([legL.shoe, legR.shoe], dyeId, [skinMat, hairMat]);
  }

  function applyConfig(cfg: NormalizedAvatarConfig) {
    if (loaded.skin !== cfg.skin) {
      skinMat.color.set(cfg.skin);
      loaded.skin = cfg.skin;
    }

    const hairColorChanged = loaded.hairColor !== cfg.hairColor;
    if (hairColorChanged) {
      hairMat.color.set(HAIR_COLOR_HEX[cfg.hairColor] || '#2e2733');
      loaded.hairColor = cfg.hairColor;
    }

    if (loaded.hair !== cfg.hair || hairColorChanged) {
      rebuildHair(cfg.hair);
      loaded.hair = cfg.hair;
    }

    if (loaded.accessory !== cfg.accessory || hairColorChanged) {
      rebuildAccessory(cfg.accessory);
      loaded.accessory = cfg.accessory;
    }

    if (loaded.top !== cfg.top || loaded.topColor !== cfg.topColor) {
      rebuildTop(cfg.top, cfg.topColor);
      loaded.top = cfg.top;
      loaded.topColor = cfg.topColor;
    }

    if (loaded.bottom !== cfg.bottom || loaded.bottomColor !== cfg.bottomColor) {
      rebuildBottom(cfg.bottom, cfg.bottomColor);
      loaded.bottom = cfg.bottom;
      loaded.bottomColor = cfg.bottomColor;
    }

    if (loaded.shoes !== cfg.shoes || loaded.shoesColor !== cfg.shoesColor) {
      rebuildShoes(cfg.shoes, cfg.shoesColor);
      loaded.shoes = cfg.shoes;
      loaded.shoesColor = cfg.shoesColor;
    }

    loaded.mood = cfg.mood;
  }

  applyConfig(initialCfg);

  return {
    root,
    body,
    headG,
    armL: armL.group,
    armR: armR.group,
    legL: legL.group,
    legR: legR.group,
    eyes,
    brows,
    mouth,
    heart,
    starFx,
    hammer,
    bonkStars,
    tears,
    getHalo: () => haloRef,
    applyConfig,
    dispose: () => {
      disposeGroupChildren(hairGroup);
      disposeGroupChildren(headAccGroup);
      disposeGroupChildren(bodyAccGroup);
      disposeGroupChildren(topGroup);
      disposeGroupChildren(bottomGroup);
      disposeGroupChildren(armL.sleeve);
      disposeGroupChildren(armR.sleeve);
      disposeGroupChildren(legL.pant);
      disposeGroupChildren(legR.pant);
      disposeGroupChildren(legL.shoe);
      disposeGroupChildren(legR.shoe);
      root.traverse((n) => {
        if ((n as THREE.Mesh).isMesh) (n as THREE.Mesh).geometry?.dispose();
      });
      skinMat.dispose();
      hairMat.dispose();
      darkMat.dispose();
      whiteMat.dispose();
    },
  };
}

/* ============================================================================
   ENGINE DE ANIMACAO (IDLE + HUMORES + 11 SOLO + 14 POKES 2P + 6 GRUPO 2+)
   ============================================================================ */
export function updateCharacterPose(
  rig: CharacterRig,
  t: number,
  phase: number,
  mood: string,
  pokeAnimation: string | null,
  pokeRole: 'sender' | 'target' | 'group',
  animElapsed: number,
  groupIndex = 0
) {
  // 1. Reset pose idle (vivo: respiracao com squash, troca de peso lenta,
  // cabeca olhando ao redor de vez em quando, bracos defasados)
  const breathe = Math.sin(t * 2.1 + phase) * 0.02;
  const weight = Math.sin(t * 0.55 + phase * 1.7);
  rig.body.position.set(weight * 0.045, Math.abs(Math.sin(t * 2.1 + phase)) * 0.018, 0);
  rig.body.scale.set(1 - breathe * 0.45, 1 + breathe, 1 - breathe * 0.3);
  rig.body.rotation.set(0, weight * 0.05, weight * 0.022);

  const lookCycle = (t * 0.16 + phase) % 1;
  const lookYaw = lookCycle < 0.62 ? 0 : Math.sin((lookCycle - 0.62) / 0.38 * Math.PI) * 0.34 * (Math.floor(t * 0.16 + phase) % 2 === 0 ? 1 : -1);
  rig.headG.rotation.set(
    Math.sin(t * 0.9 + phase) * 0.035,
    lookYaw + Math.sin(t * 0.7 + phase) * 0.04,
    Math.sin(t * 1.1 + phase) * 0.05 - weight * 0.03
  );
  rig.headG.position.set(0, HEAD.y + Math.sin(t * 2.1 + phase) * 0.024, 0);

  rig.armL.rotation.set(
    Math.sin(t * 1.6 + phase) * 0.07,
    0,
    -BODY.armRestZ + Math.sin(t * 2.1 + phase) * 0.05
  );
  rig.armR.rotation.set(
    -Math.sin(t * 1.6 + phase) * 0.07,
    0,
    BODY.armRestZ - Math.sin(t * 2.1 + phase) * 0.05
  );
  rig.legL.rotation.set(0, 0, 0);
  rig.legR.rotation.set(0, 0, 0);

  rig.mouth.scale.set(1, 1, 1);
  rig.mouth.rotation.z = Math.PI * 1.075;
  rig.brows[0].rotation.z = Math.PI / 2 + 0.18;
  rig.brows[1].rotation.z = Math.PI / 2 - 0.18;
  rig.heart.visible = false;
  rig.starFx.visible = false;
  rig.hammer.visible = false;
  rig.bonkStars.visible = false;
  rig.tears.forEach((tear) => {
    tear.visible = false;
  });

  // Piscar suave e irregular (as vezes pisca duas vezes seguidas)
  const blinkPeriod = 3.1 + Math.sin(phase * 7.3) * 0.9;
  const blinkCycle = (t + phase * 2.7) % blinkPeriod;
  const blinkPhase = blinkCycle < 0.16 ? blinkCycle / 0.16 : blinkCycle > 0.34 && blinkCycle < 0.5 && Math.sin(phase * 3.1) > 0.25 ? (blinkCycle - 0.34) / 0.16 : -1;
  const eyeScale = blinkPhase >= 0 ? 1 - Math.sin(blinkPhase * Math.PI) * 0.88 : 1;
  rig.eyes.forEach((e) => {
    e.scale.y = eyeScale;
  });

  const halo = rig.getHalo();
  if (halo) {
    halo.position.y = 1.08 + Math.sin(t * 2.4 + phase) * 0.06;
  }

  // 2. Humores (Idle)
  if (!pokeAnimation) {
    if (mood === 'mood_hype') {
      const hop = Math.abs(Math.sin(t * 5.6 + phase));
      rig.body.position.y = hop * 0.22;
      rig.armL.rotation.z = -BODY.armRestZ - 1.9 - Math.sin(t * 11 + phase) * 0.2;
      rig.armR.rotation.z = BODY.armRestZ + 1.9 + Math.sin(t * 11 + phase) * 0.2;
      rig.mouth.scale.set(1.25, 1.35, 1);
    } else if (mood === 'mood_angry') {
      rig.brows[0].rotation.z = Math.PI / 2 - 0.36;
      rig.brows[1].rotation.z = Math.PI / 2 + 0.36;
      rig.mouth.scale.set(0.95, -0.8, 1);
      rig.body.rotation.x = 0.06;
      rig.armL.rotation.set(-0.35, 0, -BODY.armRestZ - 0.18);
      rig.armR.rotation.set(-0.35, 0, BODY.armRestZ + 0.18);
    } else if (mood === 'mood_cool') {
      rig.brows[0].rotation.z = Math.PI / 2 + 0.05;
      rig.brows[1].rotation.z = Math.PI / 2 - 0.26;
      rig.headG.rotation.z = 0.09;
      rig.body.rotation.z = -0.04;
      rig.mouth.scale.set(0.85, 0.7, 1);
    } else if (mood === 'mood_love') {
      rig.headG.rotation.z = Math.sin(t * 3.0 + phase) * 0.12;
      rig.body.position.y = Math.sin(t * 3.0 + phase) * 0.06;
      rig.armL.rotation.set(-0.48, 0, -BODY.armRestZ + 0.15);
      rig.armR.rotation.set(-0.48, 0, BODY.armRestZ - 0.15);
      rig.heart.visible = true;
      rig.heart.position.set(0, 3.6 + Math.sin(t * 3.5) * 0.07, 0.2);
      const hs = 0.55 + Math.sin(t * 5) * 0.07;
      rig.heart.scale.set(hs, hs, hs);
    } else if (mood === 'mood_sleepy') {
      // Sonolento: cabeca pesando e caindo, olhos quase fechados, bocejo lento
      const nod = Math.sin(t * 0.9 + phase);
      rig.headG.rotation.x = 0.22 + Math.max(0, nod) * 0.18;
      rig.headG.rotation.z = Math.sin(t * 0.45 + phase) * 0.08;
      rig.body.rotation.z = Math.sin(t * 0.9 + phase) * 0.03;
      rig.eyes.forEach((e) => { e.scale.y = 0.22; });
      rig.brows[0].rotation.z = Math.PI / 2 + 0.3;
      rig.brows[1].rotation.z = Math.PI / 2 - 0.3;
      const yawn = Math.max(0, Math.sin(t * 0.9 + phase - 1.2));
      rig.mouth.scale.set(0.7, 0.6 + yawn * 1.5, 1);
      rig.armL.rotation.z = -BODY.armRestZ + 0.12;
      rig.armR.rotation.z = BODY.armRestZ - 0.12;
    } else if (mood === 'mood_zombie') {
      // Zumbi: bracos esticados pra frente, arrastando e balancando a cabeca
      rig.armL.rotation.set(-1.35 + Math.sin(t * 2.2 + phase) * 0.08, 0, -0.12);
      rig.armR.rotation.set(-1.35 - Math.sin(t * 2.2 + phase) * 0.08, 0, 0.12);
      rig.headG.rotation.z = 0.28 + Math.sin(t * 1.4 + phase) * 0.06;
      rig.headG.rotation.x = 0.12;
      rig.body.rotation.z = Math.sin(t * 1.8 + phase) * 0.07;
      rig.body.position.y = Math.abs(Math.sin(t * 1.8 + phase)) * 0.03;
      rig.legL.rotation.x = Math.sin(t * 1.8 + phase) * 0.18;
      rig.legR.rotation.x = -Math.sin(t * 1.8 + phase) * 0.18;
      rig.eyes.forEach((e) => { e.scale.y = 0.55; });
      rig.mouth.scale.set(0.8, -0.5, 1);
    } else if (mood === 'mood_robot') {
      // Robo: movimentos travados em degraus, cabeca girando em angulos retos
      const step = Math.floor((t + phase) * 2.2);
      const frac = ((t + phase) * 2.2) % 1;
      const snap = frac < 0.18 ? frac / 0.18 : 1;
      const angles = [0, 0.5, 0, -0.5];
      const from = angles[((step % 4) + 4) % 4];
      const to = angles[(((step + 1) % 4) + 4) % 4];
      rig.headG.rotation.y = from + (to - from) * snap;
      rig.headG.rotation.z = 0;
      const armStep = Math.floor((t + phase) * 2.2 + 1) % 2;
      rig.armL.rotation.set(armStep ? -0.9 : -0.15, 0, -BODY.armRestZ - 0.25);
      rig.armR.rotation.set(armStep ? -0.15 : -0.9, 0, BODY.armRestZ + 0.25);
      rig.body.position.y = Math.abs(Math.sin((t + phase) * Math.PI * 2.2)) * 0.015;
      rig.mouth.scale.set(0.55, 0.35, 1);
      rig.brows[0].rotation.z = Math.PI / 2;
      rig.brows[1].rotation.z = Math.PI / 2;
    } else if (mood === 'mood_shy') {
      // Timido: cabeca baixa, maos juntas na frente, balancinho envergonhado
      rig.headG.rotation.x = 0.3;
      rig.headG.rotation.z = Math.sin(t * 2.4 + phase) * 0.05;
      rig.body.rotation.y = Math.sin(t * 1.2 + phase) * 0.14;
      rig.armL.rotation.set(-0.55, 0, -BODY.armRestZ + 0.55);
      rig.armR.rotation.set(-0.55, 0, BODY.armRestZ - 0.55);
      rig.eyes.forEach((e) => { e.scale.y = 0.7; });
      rig.brows[0].rotation.z = Math.PI / 2 + 0.42;
      rig.brows[1].rotation.z = Math.PI / 2 - 0.42;
      rig.mouth.scale.set(0.55, 0.55, 1);
    } else if (mood === 'mood_evil') {
      // Diabinho: esfregando as maos, sorriso malvado, inclinado pra frente
      rig.body.rotation.x = 0.1;
      rig.headG.rotation.x = -0.08;
      const rub = Math.sin(t * 9 + phase) * 0.16;
      rig.armL.rotation.set(-0.75 + rub, 0, -BODY.armRestZ + 0.62);
      rig.armR.rotation.set(-0.75 - rub, 0, BODY.armRestZ - 0.62);
      rig.brows[0].rotation.z = Math.PI / 2 - 0.45;
      rig.brows[1].rotation.z = Math.PI / 2 + 0.45;
      rig.eyes.forEach((e) => { e.scale.y = 0.62; });
      rig.mouth.scale.set(1.35, 0.95, 1);
      rig.body.position.y = Math.abs(Math.sin(t * 4.5 + phase)) * 0.035;
    } else if (mood === 'mood_party') {
      // Festeiro: dancinha continua com bracos alternando pro alto
      const beat = Math.sin(t * 6.2 + phase);
      rig.body.position.y = Math.abs(Math.sin(t * 6.2 + phase)) * 0.14;
      rig.body.rotation.z = beat * 0.1;
      rig.headG.rotation.z = -beat * 0.14;
      rig.armL.rotation.z = -BODY.armRestZ - 2.1 + Math.max(0, beat) * 0.7;
      rig.armR.rotation.z = BODY.armRestZ + 2.1 - Math.max(0, -beat) * 0.7;
      rig.legL.rotation.x = Math.max(0, beat) * 0.35;
      rig.legR.rotation.x = Math.max(0, -beat) * 0.35;
      rig.mouth.scale.set(1.3, 1.45, 1);
      rig.starFx.visible = true;
      rig.starFx.position.set(Math.sin(t * 3.1 + phase) * 0.55, 3.55 + Math.abs(Math.sin(t * 6.2 + phase)) * 0.16, 0.2);
      rig.starFx.scale.setScalar(0.5 + Math.abs(beat) * 0.2);
      rig.starFx.rotation.z = t * 4;
    } else if (mood === 'mood_zen') {
      // Zen: flutuando devagar, bracos abertos, respiracao profunda
      const float = Math.sin(t * 1.15 + phase);
      rig.body.position.y = 0.16 + float * 0.07;
      rig.armL.rotation.set(-0.25, 0, -BODY.armRestZ - 0.85);
      rig.armR.rotation.set(-0.25, 0, BODY.armRestZ + 0.85);
      rig.legL.rotation.x = -0.5;
      rig.legR.rotation.x = -0.5;
      rig.headG.rotation.x = -0.06;
      rig.headG.rotation.z = Math.sin(t * 0.6 + phase) * 0.03;
      rig.eyes.forEach((e) => { e.scale.y = 0.16; });
      rig.brows[0].rotation.z = Math.PI / 2 + 0.28;
      rig.brows[1].rotation.z = Math.PI / 2 - 0.28;
      rig.mouth.scale.set(0.7, 0.6, 1);
    } else if (mood === 'mood_dizzy') {
      // Tonto: cambaleando em circulo com estrelinha girando na cabeca
      rig.body.rotation.z = Math.sin(t * 2.6 + phase) * 0.16;
      rig.body.rotation.x = Math.cos(t * 2.6 + phase) * 0.08;
      rig.headG.rotation.z = Math.sin(t * 3.4 + phase) * 0.22;
      rig.armL.rotation.z = -BODY.armRestZ - 0.7 + Math.sin(t * 5.2 + phase) * 0.35;
      rig.armR.rotation.z = BODY.armRestZ + 0.7 - Math.sin(t * 5.2 + phase) * 0.35;
      rig.eyes.forEach((e) => { e.scale.y = 0.45; });
      rig.mouth.scale.set(0.75, -0.45, 1);
      rig.starFx.visible = true;
      rig.starFx.position.set(Math.cos(t * 4.2 + phase) * 0.5, 3.5, 0.2 + Math.sin(t * 4.2 + phase) * 0.25);
      rig.starFx.scale.setScalar(0.55);
      rig.starFx.rotation.z = t * 7;
    }
    return;
  }

  const e = animElapsed;

  // Bonk!: martelao cai na cabeca, alvo amassa com estrelinhas girando e
  // depois volta com elasticidade. delay escalona os alvos no coletivo.
  const applyBonkTarget = (delay: number) => {
    const local = e - delay;
    if (local < 0) {
      // esperando a vez: bracinhos pra cima de susto
      rig.armL.rotation.z = -BODY.armRestZ - 1.6;
      rig.armR.rotation.z = BODY.armRestZ + 1.6;
      rig.eyes.forEach((eye) => { eye.scale.y = 1.15; });
      return;
    }
    const cycle = local % 2.2;
    const raise = Math.min(cycle / 0.45, 1);
    const slam = cycle < 0.45 ? 0 : Math.min((cycle - 0.45) / 0.17, 1);
    const slamEase = slam * slam;
    const hold = cycle >= 0.62 && cycle < 1.55 ? 1 : 0;
    const recover =
      cycle < 1.55 ? 0 : Math.min((cycle - 1.55) / 0.65, 1);
    // squash: entra rapido no impacto, segura amassado, volta com overshoot
    let squash = 0;
    if (cycle >= 0.62 && cycle < 1.55) squash = 1;
    else if (cycle >= 1.55) {
      const r = recover;
      squash = Math.max(0, (1 - r) * Math.cos(r * Math.PI * 1.6));
    }
    const sy = 1 - squash * 0.3;
    rig.body.scale.set(1 + squash * 0.24, sy, 1 + squash * 0.24);
    rig.headG.rotation.z = Math.sin(e * 16) * squash * 0.1;
    rig.armL.rotation.z = -BODY.armRestZ - squash * 1.5;
    rig.armR.rotation.z = BODY.armRestZ + squash * 1.5;
    rig.eyes.forEach((eye) => { eye.scale.y = 1 - squash * 0.65; });
    rig.mouth.scale.set(1 + squash * 0.3, 1 - squash * 0.55, 1);

    // martelo: surge erguido, desce no impacto e some depois de bater
    const hammerGone = cycle > 1.05;
    rig.hammer.visible = !hammerGone;
    if (!hammerGone) {
      const pop = 0.6 + 0.4 * Math.min(raise * 2, 1);
      const lift = cycle > 0.8 ? (cycle - 0.8) / 0.25 : 0;
      rig.hammer.scale.setScalar(pop * (1 - lift * 0.7));
      rig.hammer.position.set(0.95, 2.55 + lift * 0.7, 0.15);
      rig.hammer.rotation.z = -0.35 + raise * 0.15 + slamEase * 1.2 - lift * 0.5;
      rig.hammer.rotation.x = 0.12;
    }

    // estrelinhas girando ao redor da cabeca enquanto esta amassado
    if (hold || (cycle >= 1.55 && squash > 0.25)) {
      rig.bonkStars.visible = true;
      rig.bonkStars.children.forEach((st, i) => {
        const ang = e * 5.2 + (i * Math.PI * 2) / 3;
        st.position.set(
          Math.cos(ang) * 0.88,
          3.02 + Math.sin(e * 7 + i * 2.1) * 0.1,
          0.25 + Math.sin(ang) * 0.42
        );
        st.rotation.z = e * 9 + i;
        const sc = 0.85 + Math.sin(e * 8 + i * 2) * 0.2;
        st.scale.setScalar(sc);
      });
    }
  };

  const applyBonkSender = () => {
    // quem mandou aponta e ri
    const bounce = Math.abs(Math.sin(e * 7));
    rig.body.position.y = bounce * 0.14;
    rig.body.rotation.x = -0.12;
    rig.headG.rotation.x = -0.22 + Math.sin(e * 13) * 0.05;
    rig.armR.rotation.set(-1.35, 0, BODY.armRestZ - 0.15);
    rig.armL.rotation.set(-0.7, 0, -BODY.armRestZ + 0.4);
    rig.eyes.forEach((eye) => { eye.scale.y = 0.35; });
    rig.mouth.scale.set(1.35, 1.8, 1);
  };

  // =========================================================================
  // 3A. EMOTES EM GRUPO (2+ / SALA INTEIRA)
  // =========================================================================
  if (pokeAnimation === 'group_bonk') {
    // Multi-alvo: todos os outros jogadores tomam o martelao, escalonado
    // pelo groupIndex. Quem disparou vem como 'sender' e fica rindo.
    if (pokeRole === 'sender') applyBonkSender();
    else applyBonkTarget(groupIndex * 0.18);
    return;
  }

  if (pokeAnimation === 'group_ola') {
    // Onda sincronizada passando jogador por jogador conforme groupIndex
    const delay = groupIndex * 0.22;
    const cycle = (e - delay + 2.4) % 1.4;
    const wave = cycle < 0.7 ? Math.sin((cycle / 0.7) * Math.PI) : 0;
    rig.body.position.y = wave * 0.55;
    rig.armL.rotation.z = -BODY.armRestZ - wave * 2.45;
    rig.armR.rotation.z = BODY.armRestZ + wave * 2.45;
    rig.headG.rotation.x = -wave * 0.2;
    rig.mouth.scale.set(1 + wave * 0.3, 1 + wave * 0.5, 1);
    return;
  }

  if (pokeAnimation === 'group_party') {
    const beat = e * 6.5 + (groupIndex % 2) * 0.6;
    const hop = Math.abs(Math.sin(beat));
    rig.body.position.y = hop * 0.42;
    rig.body.rotation.z = Math.sin(beat) * 0.15;
    rig.armL.rotation.z = -BODY.armRestZ - 2.2 - Math.sin(beat) * 0.35;
    rig.armR.rotation.z = BODY.armRestZ + 2.2 + Math.sin(beat) * 0.35;
    rig.legL.rotation.x = Math.sin(beat) * 0.3;
    rig.legR.rotation.x = -Math.sin(beat) * 0.3;
    rig.mouth.scale.set(1.3, 1.5, 1);
    if (groupIndex % 2 === 0) {
      rig.starFx.visible = true;
      rig.starFx.position.set(0, 3.6 + hop * 0.18, 0.2);
      rig.starFx.scale.setScalar(0.65 + hop * 0.25);
      rig.starFx.rotation.z = e * 6;
    } else {
      rig.heart.visible = true;
      rig.heart.position.set(0, 3.6 + hop * 0.18, 0.2);
      rig.heart.scale.setScalar(0.65 + hop * 0.2);
    }
    return;
  }

  if (pokeAnimation === 'group_conga') {
    const beat = e * 5.8;
    const sway = Math.sin(beat);
    rig.body.position.x = sway * 0.24;
    rig.body.position.y = Math.abs(Math.cos(beat)) * 0.22;
    rig.body.rotation.z = sway * 0.16;
    rig.headG.rotation.z = -sway * 0.14;
    rig.armL.rotation.set(-0.9 + sway * 0.3, 0, -BODY.armRestZ + 0.3);
    rig.armR.rotation.set(-0.9 - sway * 0.3, 0, BODY.armRestZ - 0.3);
    rig.legL.rotation.x = Math.sin(beat) * 0.48;
    rig.legR.rotation.x = -Math.sin(beat) * 0.48;
    return;
  }

  if (pokeAnimation === 'group_spin_sync') {
    const p = (e % 1.25) / 1.25;
    rig.body.rotation.y = (1 - Math.pow(1 - p, 3)) * Math.PI * 2;
    rig.body.position.y = Math.sin(p * Math.PI) * 0.36;
    rig.armL.rotation.z = -BODY.armRestZ - Math.sin(p * Math.PI) * 1.9;
    rig.armR.rotation.z = BODY.armRestZ + Math.sin(p * Math.PI) * 1.9;
    rig.starFx.visible = Math.sin(p * Math.PI) > 0.5;
    rig.starFx.position.set(0, 3.65, 0.2);
    rig.starFx.rotation.z = e * 9;
    return;
  }

  if (pokeAnimation === 'group_bow') {
    const p = Math.sin(Math.min((e % 2.2) / 1.8, 1) * Math.PI);
    rig.body.rotation.x = p * 0.46;
    rig.headG.rotation.x = p * 0.24;
    rig.armL.rotation.set(-0.35 * p, 0, -BODY.armRestZ - 0.45 * p);
    rig.armR.rotation.set(-0.35 * p, 0, BODY.armRestZ + 0.45 * p);
    return;
  }

  if (pokeAnimation === 'group_cheer') {
    const alt = groupIndex % 2 === 0 ? 0 : Math.PI;
    const beat = e * 7.2 + alt;
    const up = Math.max(0, Math.sin(beat));
    rig.body.position.y = up * 0.38;
    rig.armL.rotation.z = -BODY.armRestZ - 2.35;
    rig.armR.rotation.z = BODY.armRestZ + 2.35;
    rig.armL.rotation.x = Math.sin(beat * 2) * 0.28;
    rig.armR.rotation.x = -Math.sin(beat * 2) * 0.28;
    rig.mouth.scale.set(1.25, 1.4, 1);
    return;
  }

  // =========================================================================
  // 3B. POKES EM DUPLA (14 INTERACOES 2P) + EMOTES SOLO (11)
  // =========================================================================
  if (pokeAnimation === 'emote_wave' || pokeAnimation === 'poke_wave') {
    rig.armR.rotation.z = BODY.armRestZ + 2.35;
    rig.armR.rotation.x = Math.sin(e * 11) * 0.45;
    rig.headG.rotation.z = 0.14;
    rig.body.position.y = Math.abs(Math.sin(e * 5.5)) * 0.08;
  } else if (pokeAnimation === 'poke_highfive') {
    const cycle = (e % 1.3) / 1.3;
    const clap = Math.sin(cycle * Math.PI);
    rig.body.position.y = clap * 0.52;
    rig.body.position.x = pokeRole === 'sender' ? clap * 0.32 : -clap * 0.32;
    if (pokeRole === 'sender') {
      rig.armR.rotation.set(-0.45 * clap, 0, BODY.armRestZ + clap * 2.4);
    } else {
      rig.armL.rotation.set(-0.45 * clap, 0, -BODY.armRestZ - clap * 2.4);
    }
    rig.mouth.scale.set(1.25, 1.4, 1);
    if (clap > 0.72 && pokeRole === 'sender') {
      rig.starFx.visible = true;
      rig.starFx.position.set(0.75, 2.7, 0.35);
      rig.starFx.scale.setScalar(0.9 * clap);
      rig.starFx.rotation.z = e * 10;
    }
  } else if (pokeAnimation === 'poke_fistbump') {
    const cycle = (e % 1.2) / 1.2;
    const hit = Math.sin(cycle * Math.PI);
    rig.body.position.x = pokeRole === 'sender' ? hit * 0.26 : -hit * 0.26;
    if (pokeRole === 'sender') {
      rig.armR.rotation.set(-1.35 * hit, 0, BODY.armRestZ + 0.35 * hit);
    } else {
      rig.armL.rotation.set(-1.35 * hit, 0, -BODY.armRestZ - 0.35 * hit);
    }
    rig.headG.rotation.x = 0.12 * hit;
    if (hit > 0.8 && pokeRole === 'sender') {
      rig.starFx.visible = true;
      rig.starFx.position.set(0.65, 1.75, 0.55);
      rig.starFx.scale.setScalar(0.75);
      rig.starFx.rotation.z = e * 12;
    }
  } else if (pokeAnimation === 'poke_slap') {
    const cycle = e % 1.35;
    const windup = Math.min(cycle / 0.35, 1);
    const slap = cycle < 0.42 ? 0 : Math.min((cycle - 0.42) / 0.12, 1);
    const rec = cycle < 0.9 ? 0 : Math.min((cycle - 0.9) / 0.4, 1);
    const impact = slap * (1 - rec);
    if (pokeRole === 'sender') {
      rig.body.rotation.y = (windup * -0.55 + slap * 1.15) * (1 - rec);
      rig.armR.rotation.set(-1.1 * (1 - rec), 0, BODY.armRestZ + 1.35 * (1 - rec));
      rig.body.position.x = 0.28 * impact;
    } else {
      rig.headG.rotation.y = impact * 0.85;
      rig.headG.rotation.z = -impact * 0.32;
      rig.body.position.x = impact * 0.35;
      rig.eyes.forEach((eye) => { eye.scale.y = 1 - impact * 0.7; });
      if (cycle > 0.46 && cycle < 1.15) {
        rig.starFx.visible = true;
        rig.starFx.position.set(0.1, 3.25, 0.35);
        rig.starFx.scale.setScalar(0.85);
        rig.starFx.rotation.z = e * 11;
      }
    }
  } else if (pokeAnimation === 'poke_kiss') {
    const lean = Math.sin(Math.min((e % 2.2) / 2.0, 1) * Math.PI);
    if (pokeRole === 'sender') {
      rig.body.position.x = 0.36 * lean;
      rig.body.rotation.z = -0.18 * lean;
      rig.headG.rotation.z = -0.14 * lean;
      rig.mouth.scale.set(0.55, 1.35, 1);
    } else {
      rig.body.position.x = -0.12 * lean;
      rig.body.rotation.z = 0.12 * lean;
      rig.headG.rotation.z = 0.15 * lean;
      rig.eyes.forEach((eye) => { eye.scale.y = 1 - lean * 0.55; });
      rig.heart.visible = lean > 0.35;
      rig.heart.position.set(0, 3.6 + lean * 0.28, 0.3);
      rig.heart.scale.setScalar(0.85 * lean);
    }
  } else if (pokeAnimation === 'poke_tickle') {
    const wiggle = Math.sin(e * 18);
    if (pokeRole === 'sender') {
      rig.body.position.x = 0.3;
      rig.armL.rotation.set(-1.35 + wiggle * 0.25, 0, -BODY.armRestZ + 0.4);
      rig.armR.rotation.set(-1.35 - wiggle * 0.25, 0, BODY.armRestZ - 0.4);
    } else {
      rig.body.rotation.z = wiggle * 0.16;
      rig.body.position.y = Math.abs(Math.sin(e * 12)) * 0.12;
      rig.headG.rotation.x = -0.25;
      rig.armL.rotation.set(-0.6, 0, -BODY.armRestZ + 0.35);
      rig.armR.rotation.set(-0.6, 0, BODY.armRestZ - 0.35);
      rig.eyes.forEach((eye) => { eye.scale.y = 0.3; });
      rig.mouth.scale.set(1.35, 1.8, 1);
    }
  } else if (pokeAnimation === 'poke_scare') {
    const cycle = e % 1.6;
    const boo = cycle < 0.35 ? cycle / 0.35 : cycle < 1.1 ? 1 : Math.max(0, 1 - (cycle - 1.1) / 0.45);
    if (pokeRole === 'sender') {
      rig.body.position.x = 0.28 * boo;
      rig.body.rotation.x = 0.22 * boo;
      rig.armL.rotation.set(-1.1 * boo, 0, -BODY.armRestZ - 1.5 * boo);
      rig.armR.rotation.set(-1.1 * boo, 0, BODY.armRestZ + 1.5 * boo);
      rig.brows[0].rotation.z = Math.PI / 2 - 0.35 * boo;
      rig.brows[1].rotation.z = Math.PI / 2 + 0.35 * boo;
      rig.mouth.scale.set(1.35, 1.6, 1);
    } else {
      const jump = cycle > 0.25 && cycle < 1.15 ? Math.sin(((cycle - 0.25) / 0.9) * Math.PI) : 0;
      rig.body.position.y = jump * 0.72;
      rig.body.position.x = jump * 0.38;
      rig.armL.rotation.z = -BODY.armRestZ - jump * 2.4;
      rig.armR.rotation.z = BODY.armRestZ + jump * 2.4;
      rig.legL.rotation.x = -jump * 0.5;
      rig.legR.rotation.x = -jump * 0.5;
      rig.mouth.scale.set(0.8, 1.75, 1);
    }
  } else if (pokeAnimation === 'poke_push') {
    const cycle = e % 1.35;
    const shove = cycle < 0.4 ? cycle / 0.4 : cycle < 0.95 ? 1 : Math.max(0, 1 - (cycle - 0.95) / 0.35);
    if (pokeRole === 'sender') {
      rig.body.position.x = 0.34 * shove;
      rig.body.rotation.x = 0.2 * shove;
      rig.armL.rotation.set(-1.45 * shove, 0, -BODY.armRestZ + 0.2);
      rig.armR.rotation.set(-1.45 * shove, 0, BODY.armRestZ - 0.2);
    } else {
      rig.body.position.x = shove * 0.62;
      rig.body.rotation.z = -shove * 0.34;
      rig.armL.rotation.z = -BODY.armRestZ - shove * 1.4;
      rig.armR.rotation.z = BODY.armRestZ + shove * 1.4;
    }
  } else if (pokeAnimation === 'poke_duel') {
    // Duelo anime: encarada de longe, avanco rapido, choque de golpes no
    // meio com faisca e recuo. Os corpos NUNCA se atravessam: o avanco
    // maximo e pequeno e a maior parte do ciclo e com distancia.
    const dir = pokeRole === 'sender' ? 1 : -1;
    const cycle = e % 2.4;
    const stare = Math.min(cycle / 0.9, 1); // encarada, agachando
    const dash = cycle < 0.9 ? 0 : Math.min((cycle - 0.9) / 0.22, 1);
    const dashEase = dash * dash;
    const recoil = cycle < 1.45 ? 0 : Math.min((cycle - 1.45) / 0.5, 1);
    const clash = dashEase * (1 - recoil);
    const tremble = cycle < 0.9 ? Math.sin(e * 30) * 0.012 * stare : 0;
    rig.body.position.x = dir * (-0.24 + dashEase * 0.36 - recoil * 0.3) + tremble;
    rig.body.position.y = Math.sin(Math.min(dash, 1) * Math.PI) * 0.3 + clash * 0.08;
    rig.body.rotation.y = dir * (0.32 * stare + clash * 0.25);
    rig.body.rotation.z = -dir * (stare * 0.06 + clash * 0.16);
    rig.body.rotation.x = stare * 0.1 - clash * 0.06;
    rig.headG.rotation.y = dir * 0.18 * stare;
    rig.headG.rotation.x = 0.14 * stare - clash * 0.1;
    rig.brows[0].rotation.z = Math.PI / 2 - 0.42;
    rig.brows[1].rotation.z = Math.PI / 2 + 0.42;
    rig.eyes.forEach((eye) => { eye.scale.y = 0.72; });
    rig.mouth.scale.set(1.1, 0.65, 1);
    // Golpe espelhado: remetente ataca com o braco direito, alvo com o
    // esquerdo, os dois apontando para o centro do choque.
    const windup = stare * (1 - dash);
    if (pokeRole === 'sender') {
      rig.armR.rotation.set(-0.4 - clash * 1.15, 0, BODY.armRestZ + windup * 1.7 + clash * 0.35);
      rig.armL.rotation.set(-0.5 * stare, 0, -BODY.armRestZ - windup * 0.5 - clash * 0.9);
    } else {
      rig.armL.rotation.set(-0.4 - clash * 1.15, 0, -BODY.armRestZ - windup * 1.7 - clash * 0.35);
      rig.armR.rotation.set(-0.5 * stare, 0, BODY.armRestZ + windup * 0.5 + clash * 0.9);
    }
    rig.legL.rotation.x = -0.35 * stare + clash * 0.45;
    rig.legR.rotation.x = 0.35 * stare - clash * 0.45;
    // Faisca do choque bem no meio entre os dois, so no impacto.
    if (clash > 0.55 && pokeRole === 'sender') {
      rig.starFx.visible = true;
      rig.starFx.position.set(0.95, 2.05, 0.45);
      rig.starFx.scale.setScalar(0.7 + clash * 0.75);
      rig.starFx.rotation.z = e * 16;
    }
  } else if (pokeAnimation === 'poke_dance_duo') {
    const beat = e * 6.4;
    const mirror = pokeRole === 'sender' ? 1 : -1;
    rig.body.position.y = Math.abs(Math.sin(beat)) * 0.24;
    rig.body.rotation.z = Math.sin(beat) * 0.16 * mirror;
    rig.headG.rotation.z = Math.sin(beat) * 0.14 * mirror;
    rig.armL.rotation.z = -2.35 + Math.sin(beat) * 0.5;
    rig.armR.rotation.z = 2.35 - Math.sin(beat) * 0.5;
    rig.legL.rotation.x = Math.sin(beat) * 0.4;
    rig.legR.rotation.x = -Math.sin(beat) * 0.4;
  } else if (pokeAnimation === 'emote_bye') {
    rig.armR.rotation.z = BODY.armRestZ + 2.2;
    rig.armR.rotation.x = Math.sin(e * 6.5) * 0.55;
    rig.body.rotation.z = Math.sin(e * 3.2) * 0.08;
    rig.headG.rotation.z = -0.12 + Math.sin(e * 3.2) * 0.06;
  } else if (pokeAnimation === 'emote_jump') {
    const p = (e % 1.05) / 1.05;
    rig.body.position.y = Math.sin(p * Math.PI) * 0.9;
    const squash =
      p < 0.18
        ? 1 - Math.sin((p / 0.18) * Math.PI) * 0.15
        : p > 0.82
        ? 1 - Math.sin(((p - 0.82) / 0.18) * Math.PI) * 0.15
        : 1 + Math.sin(((p - 0.18) / 0.64) * Math.PI) * 0.07;
    rig.body.scale.set(1 + (1 - squash) * 0.65, squash, 1 + (1 - squash) * 0.65);
    rig.armL.rotation.z = -BODY.armRestZ - Math.sin(p * Math.PI) * 2.1;
    rig.armR.rotation.z = BODY.armRestZ + Math.sin(p * Math.PI) * 2.1;
    rig.legL.rotation.x = Math.sin(p * Math.PI) * 0.48;
    rig.legR.rotation.x = -Math.sin(p * Math.PI) * 0.35;
  } else if (pokeAnimation === 'emote_spin') {
    const p = (e % 1.3) / 1.3;
    rig.body.rotation.y = (1 - Math.pow(1 - p, 3)) * Math.PI * 2;
    rig.body.position.y = Math.sin(p * Math.PI) * 0.25;
    rig.armL.rotation.z = -BODY.armRestZ - Math.sin(p * Math.PI) * 1.5;
    rig.armR.rotation.z = BODY.armRestZ + Math.sin(p * Math.PI) * 1.5;
  } else if (pokeAnimation === 'emote_dance') {
    const beat = e * 6.2;
    rig.body.position.y = Math.abs(Math.sin(beat)) * 0.18;
    rig.body.rotation.z = Math.sin(beat) * 0.14;
    rig.body.rotation.y = Math.sin(e * 1.6) * 0.45;
    rig.headG.rotation.z = Math.sin(beat) * 0.15;
    rig.armL.rotation.z = -2.45 + Math.sin(beat) * 0.55;
    rig.armR.rotation.z = 2.45 - Math.sin(beat + Math.PI) * 0.55;
    rig.armL.rotation.x = Math.cos(beat) * 0.4;
    rig.armR.rotation.x = Math.cos(beat + Math.PI) * 0.4;
    rig.legL.rotation.x = Math.sin(beat) * 0.35;
    rig.legR.rotation.x = Math.sin(beat + Math.PI) * 0.35;
  } else if (pokeAnimation === 'emote_hug' || pokeAnimation === 'poke_hug') {
    const sway = Math.sin(e * 4.5) * 0.14;
    rig.body.position.x = pokeRole === 'sender' ? 0.2 + sway * 0.5 : -0.2 - sway * 0.5;
    rig.armL.rotation.set(-1.35, 0, -BODY.armRestZ + 0.52);
    rig.armR.rotation.set(-1.35, 0, BODY.armRestZ - 0.52);
    rig.body.rotation.x = 0.14;
    rig.headG.rotation.z = pokeRole === 'sender' ? 0.1 : -0.1;
    if (pokeRole === 'sender') {
      rig.heart.visible = true;
      rig.heart.position.set(0.35, 3.35 + Math.sin(e * 4) * 0.08, 0.4);
      const hs = 0.72 * (1 + Math.sin(e * 6) * 0.1);
      rig.heart.scale.set(hs, hs, hs);
    }
  } else if (pokeAnimation === 'poke_bonk_hammer') {
    if (pokeRole === 'sender') applyBonkSender();
    else applyBonkTarget(0);
  } else if (pokeAnimation === 'emote_bonk' || pokeAnimation === 'poke_bonk') {
    const cycle = e % 1.45;
    const raise = Math.min(cycle / 0.42, 1);
    const chop = cycle < 0.52 ? 0 : Math.min((cycle - 0.52) / 0.12, 1);
    const recover = cycle < 0.96 ? 0 : Math.min((cycle - 0.96) / 0.42, 1);
    const impact = chop * (1 - recover);

    if (pokeRole === 'sender') {
      const armUp = raise * (1 - recover);
      rig.body.position.x = 0.18 * impact;
      rig.armR.rotation.z = BODY.armRestZ + armUp * (2.5 - chop * 1.25);
      rig.armR.rotation.x = -impact * 0.95;
    } else {
      rig.headG.rotation.x = impact * 0.28;
      rig.headG.rotation.z = Math.sin(e * 24) * impact * 0.22;
      rig.body.scale.set(1 + impact * 0.12, 1 - impact * 0.14, 1 + impact * 0.12);
      rig.armL.rotation.z = -BODY.armRestZ - impact * 1.1;
      rig.armR.rotation.z = BODY.armRestZ + impact * 1.1;
      if (cycle > 0.58 && cycle < 1.28) {
        rig.starFx.visible = true;
        rig.starFx.position.set(0.4, 3.3, 0.3);
        rig.starFx.scale.setScalar(0.5 + Math.sin(((cycle - 0.58) / 0.7) * Math.PI) * 0.85);
        rig.starFx.rotation.z = e * 8;
      }
    }
  } else if (pokeAnimation === 'emote_kick' || pokeAnimation === 'poke_kick') {
    const cycle = (e % 1.2) / 1.2;
    const air = Math.sin(Math.min(cycle * 1.15, 1) * Math.PI);
    if (pokeRole === 'sender') {
      rig.body.position.y = air * 0.62;
      rig.body.rotation.x = -air * 0.32;
      rig.legR.rotation.x = -air * 1.65;
      rig.legL.rotation.x = air * 0.55;
      rig.armL.rotation.z = -BODY.armRestZ - air * 1.9;
      rig.armR.rotation.z = BODY.armRestZ + air * 0.7;
      rig.armR.rotation.x = -air * 0.9;
    } else {
      rig.body.position.x = air * 0.65;
      rig.body.position.y = air * 0.55;
      rig.body.rotation.z = -air * 0.55;
      rig.armL.rotation.z = -BODY.armRestZ - air * 2.1;
      rig.armR.rotation.z = BODY.armRestZ + air * 2.1;
      if (air > 0.45) {
        rig.starFx.visible = true;
        rig.starFx.position.set(0.2, 3.3, 0.3);
        rig.starFx.scale.setScalar(0.85 * air);
        rig.starFx.rotation.z = e * 9;
      }
    }
  } else if (pokeAnimation === 'emote_celebrate' || pokeAnimation === 'emote_gg') {
    const hop = Math.abs(Math.sin(e * 7));
    rig.body.position.y = hop * 0.32;
    rig.armL.rotation.z = -BODY.armRestZ - (2.4 + Math.sin(e * 14) * 0.22);
    rig.armR.rotation.z = BODY.armRestZ + (2.4 - Math.sin(e * 14) * 0.22);
    rig.headG.rotation.x = -0.16;
    rig.legL.rotation.x = Math.sin(e * 7) * 0.3;
    rig.legR.rotation.x = -Math.sin(e * 7) * 0.3;
    rig.mouth.scale.set(1.3, 1.5, 1);
  } else if (pokeAnimation === 'emote_taunt') {
    rig.body.position.y = Math.abs(Math.sin(e * 8)) * 0.24;
    rig.headG.rotation.z = Math.sin(e * 8) * 0.16;
    rig.armL.rotation.set(-0.7, 0, -BODY.armRestZ - 0.85);
    rig.armR.rotation.set(-0.7, 0, BODY.armRestZ + 0.85);
    rig.brows[0].rotation.z = Math.PI / 2 - 0.28;
    rig.brows[1].rotation.z = Math.PI / 2 + 0.28;
  } else if (pokeAnimation === 'emote_laugh') {
    rig.body.rotation.x = -0.16 + Math.sin(e * 13) * 0.05;
    rig.headG.rotation.x = -0.28 + Math.sin(e * 13) * 0.06;
    rig.armL.rotation.set(-0.7, 0, -BODY.armRestZ + 0.35);
    rig.armR.rotation.set(-0.7, 0, BODY.armRestZ - 0.35);
    rig.body.position.y = Math.abs(Math.sin(e * 13)) * 0.08;
    rig.eyes.forEach((eye) => {
      eye.scale.y = 0.32;
    });
    rig.mouth.scale.set(1.35, 1.8, 1);
  } else if (pokeAnimation === 'emote_cry') {
    rig.headG.rotation.x = 0.32;
    rig.body.rotation.x = 0.12;
    const wipe = Math.sin(e * 7);
    rig.armL.rotation.set(-2.15, 0, -BODY.armRestZ + 0.5 + wipe * 0.18);
    rig.armR.rotation.set(-2.15, 0, BODY.armRestZ - 0.5 + wipe * 0.18);
    rig.body.rotation.z = Math.sin(e * 3.5) * 0.04;
    rig.eyes.forEach((eye) => {
      eye.scale.y = 0.55;
    });
    rig.mouth.scale.set(1, -0.8, 1);
    rig.tears.forEach((tear, i) => {
      tear.visible = true;
      const fall = (e * 1.4 + i * 0.5) % 1;
      tear.position.y = HEAD.y - 0.18 - fall * 0.85;
      tear.scale.setScalar(0.7 + fall * 0.6);
    });
  } else if (pokeAnimation === 'emote_heart' || pokeAnimation === 'poke_heart') {
    rig.armL.rotation.set(-0.35, 0, -BODY.armRestZ - 2.35);
    rig.armR.rotation.set(-0.35, 0, BODY.armRestZ + 2.35);
    rig.headG.rotation.z = Math.sin(e * 3) * 0.08;
    rig.body.position.y = Math.abs(Math.sin(e * 4.5)) * 0.12;
    rig.heart.visible = true;
    rig.heart.position.set(0, 3.66 + Math.sin(e * 4) * 0.06, 0.25);
    const hs = 0.92 * (1 + Math.sin(e * 7) * 0.1);
    rig.heart.scale.set(hs, hs, hs);
    rig.eyes.forEach((eye) => {
      eye.scale.y = 0.65;
    });
  }
}
