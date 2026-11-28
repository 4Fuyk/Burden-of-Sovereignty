/**
 * Taban harita karosu çizimi (HOI4 tarzı): koyu mavi deniz, kıyıda sığ su, karada
 * iklime göre renklenen ve gölgelendirilen arazi (ova, orman, dağ, çöl, kar).
 * Zoom performans optimizasyonlu: 3 kademeli kıyı LOD, saf deniz hızlı yolu, ortak scratch canvas.
 */
import { biomeInto, fbm, heightInto, shade, sm, RGB } from './terrainModel';

export type Ring = { u: Float64Array; v: Float64Array; mnu: number; mxu: number; mnv: number; mxv: number };
export type RingLODs = { low: Ring[]; mid: Ring[]; full: Ring[] };

const merc = (lat: number) => {
  const s = Math.sin(lat * Math.PI / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};

function simplifyMercRing(r: Ring, tol: number): Ring | null {
  const len = r.u.length;
  if (len < 3) return null;
  if (Math.max(r.mxu - r.mnu, r.mxv - r.mnv) < tol * 0.75) return null;
  const ku: number[] = [r.u[0]];
  const kv: number[] = [r.v[0]];
  let lu = r.u[0], lv = r.v[0];
  for (let i = 1; i < len - 1; i++) {
    const du = Math.abs(r.u[i] - lu);
    const dv = Math.abs(r.v[i] - lv);
    if (du + dv >= tol) {
      ku.push(r.u[i]);
      kv.push(r.v[i]);
      lu = r.u[i];
      lv = r.v[i];
    }
  }
  ku.push(r.u[len - 1]);
  kv.push(r.v[len - 1]);
  if (ku.length < 3) return null;
  return {
    u: Float64Array.from(ku),
    v: Float64Array.from(kv),
    mnu: r.mnu,
    mxu: r.mxu,
    mnv: r.mnv,
    mxv: r.mxv,
  };
}

const lodCache = new Map<string, Promise<RingLODs>>();
const ringCache = new Map<string, Promise<Ring[]>>();

/** 3 kademeli kıyı halkası LOD'larını bir kez yükler ve paylaşır. */
export function getRingLods(url: string): Promise<RingLODs> {
  const inline = (window as any).PTP_LAND;
  const key = inline ? 'inline' : url;
  if (!lodCache.has(key)) {
    const src = inline ? Promise.resolve(inline) : fetch(url).then(r => r.json());
    lodCache.set(
      key,
      src.then((geo) => {
        const full = buildRings(geo);
        const low: Ring[] = [];
        const mid: Ring[] = [];
        for (const r of full) {
          const rm = simplifyMercRing(r, 0.00012);
          if (rm) mid.push(rm);
          const rl = simplifyMercRing(r, 0.00048);
          if (rl) low.push(rl);
        }
        return { low, mid, full };
      })
    );
  }
  return lodCache.get(key)!;
}

/** Kara halkalarını bir kez yükler ve paylaşır (taban harita + efekt katmanı). */
export function getRings(url: string): Promise<Ring[]> {
  if (!ringCache.has(url)) {
    ringCache.set(url, getRingLods(url).then(l => l.full));
  }
  return ringCache.get(url)!;
}

export function buildRings(geo: any): Ring[] {
  const rings: Ring[] = [];
  const add = (ring: number[][]) => {
    const u = new Float64Array(ring.length), v = new Float64Array(ring.length);
    let mnu = 9, mxu = -9, mnv = 9, mxv = -9;
    ring.forEach(([lo, la], i) => {
      u[i] = (lo + 180) / 360; v[i] = merc(Math.max(-85, Math.min(85, la)));
      if (u[i] < mnu) mnu = u[i]; if (u[i] > mxu) mxu = u[i];
      if (v[i] < mnv) mnv = v[i]; if (v[i] > mxv) mxv = v[i];
    });
    rings.push({ u, v, mnu, mxu, mnv, mxv });
  };
  for (const f of geo.features) {
    const g = f.geometry; if (!g) continue;
    if (g.type === 'Polygon') add(g.coordinates[0]);
    else if (g.type === 'MultiPolygon') g.coordinates.forEach((p: number[][][]) => add(p[0]));
  }
  return rings;
}

const COL = new Float64Array(3);
let lmCanvas: HTMLCanvasElement | null = null;
let lmCtx: CanvasRenderingContext2D | null = null;
function getLmCtx() {
  if (!lmCanvas) {
    lmCanvas = document.createElement('canvas');
    lmCanvas.width = lmCanvas.height = 64;
    lmCtx = lmCanvas.getContext('2d', { willReadFrequently: true })!;
  }
  return lmCtx!;
}

/** 64x64 kaba kara maskesi (1 hücre genişletilmiş): denizde arazi hesabı atlanır, kıyı karolarında süre yarıya iner. */
function coarseLand(path: Path2D): Uint8Array {
  const ctx = getLmCtx();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, 64, 64);
  ctx.setTransform(0.25, 0, 0, 0.25, 0, 0); ctx.fillStyle = '#000'; ctx.fill(path); ctx.setTransform(1, 0, 0, 1, 0, 0);
  const d = ctx.getImageData(0, 0, 64, 64).data, m = new Uint8Array(4096), out = new Uint8Array(4096);
  for (let i = 0; i < 4096; i++) m[i] = d[i * 4 + 3] > 0 ? 1 : 0;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    let any = 0;
    for (let dy = -1; dy <= 1 && !any; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < 64 && yy < 64 && m[yy * 64 + xx]) { any = 1; break; }
    }
    out[y * 64 + x] = any;
  }
  return out;
}

const SEA1: RGB = [11, 38, 74], SEA2: RGB = [28, 92, 148], SHALLOW = '56,196,214';
const toLat = (v: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180 / Math.PI;

/* Tekrar kullanılan scratch canvas'lar (karo başına DOM alloc yok) */
const SN = 42;
let seaCanvas: HTMLCanvasElement | null = null;
let seaCtx: CanvasRenderingContext2D | null = null;
let seaImg: ImageData | null = null;
function getSeaScratch() {
  if (!seaCanvas) {
    seaCanvas = document.createElement('canvas');
    seaCanvas.width = seaCanvas.height = SN;
    seaCtx = seaCanvas.getContext('2d')!;
    seaImg = seaCtx.createImageData(SN, SN);
  }
  return { seaCanvas, seaCtx: seaCtx!, seaImg: seaImg! };
}

let landCanvas: HTMLCanvasElement | null = null;
let landCtx: CanvasRenderingContext2D | null = null;
const landImgs = new Map<number, ImageData>();
function getLandScratch(N: number) {
  if (!landCanvas) {
    landCanvas = document.createElement('canvas');
    landCtx = landCanvas.getContext('2d')!;
  }
  if (landCanvas.width !== N || landCanvas.height !== N) {
    landCanvas.width = landCanvas.height = N;
  }
  let im = landImgs.get(N);
  if (!im) {
    im = landCtx!.createImageData(N, N);
    landImgs.set(N, im);
  }
  return { landCanvas, landCtx: landCtx!, img: im };
}

const SHALLOW_STEPS: [number, number][] = [
  [86, 0.08],
  [54, 0.13],
  [28, 0.17],
  [10, 0.22],
];

export function hasLandInTile(
  c: { x: number; y: number; z: number },
  ringsOrLods: Ring[] | RingLODs
): boolean {
  const n = Math.pow(2, c.z), S = n * 256;
  const m = 90 / S, u0 = c.x / n - m, u1 = (c.x + 1) / n + m, v0 = c.y / n - m, v1 = (c.y + 1) / n + m;
  const rings = Array.isArray(ringsOrLods)
    ? ringsOrLods
    : (c.z <= 4 ? ringsOrLods.low : c.z <= 7 ? ringsOrLods.mid : ringsOrLods.full);
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i];
    if (!(r.mxu < u0 || r.mnu > u1 || r.mxv < v0 || r.mnv > v1)) return true;
  }
  return false;
}

export function drawBaseTile(
  t: HTMLCanvasElement,
  c: { x: number; y: number; z: number },
  ringsOrLods: Ring[] | RingLODs,
  dark: boolean
) {
  const x = t.getContext('2d')!;
  const n = Math.pow(2, c.z), S = n * 256, ox = c.x * 256, oy = c.y * 256, pxDeg = 360 / S;
  const m = 90 / S, u0 = c.x / n - m, u1 = (c.x + 1) / n + m, v0 = c.y / n - m, v1 = (c.y + 1) / n + m;
  const lonAt = (px: number) => (ox + px) / S * 360 - 180;
  const latAt = (py: number) => toLat((oy + py) / S);

  const rings = Array.isArray(ringsOrLods)
    ? ringsOrLods
    : (c.z <= 4 ? ringsOrLods.low : c.z <= 7 ? ringsOrLods.mid : ringsOrLods.full);

  /* Deniz: hafif akıntı lekeleri (kenarlarda 1 örnek taşma, karo dikişi olmasın) */
  const { seaCanvas: sc, seaCtx: sCtx, seaImg: sImg } = getSeaScratch();
  const sp = 256 / 40;
  for (let j = 0; j < SN; j++) {
    const la = latAt((j - 0.5) * sp);
    for (let i = 0; i < SN; i++) {
      const k = sm(0.3, 0.7, fbm(lonAt((i - 0.5) * sp), la, pxDeg * sp * 2, 21)), o = (j * SN + i) * 4;
      sImg.data[o] = SEA1[0] + (SEA2[0] - SEA1[0]) * k;
      sImg.data[o + 1] = SEA1[1] + (SEA2[1] - SEA1[1]) * k;
      sImg.data[o + 2] = SEA1[2] + (SEA2[2] - SEA1[2]) * k;
      sImg.data[o + 3] = 255;
    }
  }
  sCtx.putImageData(sImg, 0, 0);
  x.imageSmoothingEnabled = true;
  x.drawImage(sc, -sp, -sp, SN * sp, SN * sp);

  /* Kara yolu: saf deniz karosunda alt hesaplama hemen atlanır */
  const path = new Path2D(), halo = new Path2D();
  let any = false;
  for (let rIdx = 0; rIdx < rings.length; rIdx++) {
    const r = rings[rIdx];
    if (r.mxu < u0 || r.mnu > u1 || r.mxv < v0 || r.mnv > v1) continue;
    any = true;
    let lx = -1e9, ly = -1e9;
    const rp = new Path2D();
    for (let i = 0; i < r.u.length; i++) {
      const px = r.u[i] * S - ox, py = r.v[i] * S - oy;
      if (i && i < r.u.length - 1 && Math.abs(px - lx) + Math.abs(py - ly) < 0.65) continue;
      i ? rp.lineTo(px, py) : rp.moveTo(px, py);
      lx = px; ly = py;
    }
    rp.closePath();
    path.addPath(rp);
    if (Math.max(r.mxu - r.mnu, r.mxv - r.mnv) * S >= 14) halo.addPath(rp);
  }

  if (any) {
    /* Kıyıdan açığa doğru turkuazdan koyu maviye derinlik gradyanı (4 kademeli hızlı çizim) */
    x.lineJoin = 'round';
    const ws = 1 + 0.45 * Math.max(0, c.z - 5);
    for (let s = 0; s < SHALLOW_STEPS.length; s++) {
      const [w, alpha] = SHALLOW_STEPS[s];
      x.strokeStyle = `rgba(${SHALLOW},${alpha})`;
      x.lineWidth = w * ws;
      x.stroke(halo);
    }

    /* Arazi: zoom seviyesine göre uyarlanmış örnekleme, kuzeybatı ışıklı gölgelendirme */
    const N = c.z <= 3 ? 72 : c.z <= 6 ? 96 : 112;
    const step = 256 / N, G = N + 1;
    const lons = new Float64Array(G), lats = new Float64Array(G);
    for (let i = 0; i < G; i++) { lons[i] = lonAt(i * step); lats[i] = latAt(i * step); }
    const need = coarseLand(path), cm = 64 / N;
    const H = new Float32Array(G * G), Nn = new Float32Array(G * G);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      if (!need[Math.min(63, (j * cm) | 0) * 64 + Math.min(63, (i * cm) | 0)]) { Nn[j * G + i] = 0.5; continue; }
      heightInto(H, Nn, j * G + i, lons[i], lats[j], pxDeg * step);
    }
    const relief = 0.3 + 0.7 * sm(2.5, 5.5, c.z);
    const { landCanvas: lc, landCtx: lCtx, img } = getLandScratch(N);
    img.data.fill(0);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (!need[Math.min(63, (j * cm) | 0) * 64 + Math.min(63, (i * cm) | 0)]) continue;
      const k = j * G + i, h = H[k];
      const sx = (H[k + 1] - h) / (lons[i + 1] - lons[i]);
      const sy = (h - H[k + G]) / (lats[j] - lats[j + 1]);
      biomeInto(COL, lons[i], lats[j], h, Nn[k]);
      const f = shade(sx, sy, relief), o = (j * N + i) * 4;
      img.data[o] = COL[0] * f;
      img.data[o + 1] = COL[1] * f;
      img.data[o + 2] = COL[2] * f;
      img.data[o + 3] = 255;
    }
    lCtx.putImageData(img, 0, 0);
    x.save(); x.clip(path); x.drawImage(lc, 0, 0, 256, 256); x.restore();
    /* Komşu ülke sınırlarındaki ince çatlakları arazi dokusuyla kapat */
    const pat = x.createPattern(lc, 'no-repeat');
    if (pat) { pat.setTransform(new DOMMatrix().scale(256 / N)); x.strokeStyle = pat; x.lineWidth = 1.6; x.stroke(path); }
  }

  if (dark) { x.fillStyle = 'rgba(5,12,26,0.26)'; x.fillRect(0, 0, 256, 256); }
}
