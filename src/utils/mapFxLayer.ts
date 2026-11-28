/**
 * TerrainWaterLayer (HOI4 tarzı deniz + gerçek iklime göre hafif bulutlar)
 * ----------------------------------------------------------------------
 *  - Deniz: akan, yumuşak dalga/ışıltı; düşük çözünürlükte hesaplanıp büyütülür. Uzakta hafif, yakında tam görünür.
 *    Kara maskesiyle kesilir, kıyıda köpük çizgisi vardır.
 *  - Bulutlar: iklim verisine göre seyrek, yavaş sürüklenen, gölgeli kümeler; çok yakın zoomda kaybolur.
 *  - Zoom optimizasyonu: zoom animasyonu ve ardışık tekerlek adımlarında senkron Path2D maske
 *    inşasını geciktirip mevcut deniz/köpük dokusunu ölçekli korur; 3 kademeli LOD kullanır.
 */
import L from 'leaflet';
import { hash, sm, fbm } from './terrainModel';
import { getRingLods, RingLODs } from './baseTile';
import { cloudCover } from './cloudClimate';
import { fxRegister, fxPerf, bindZoomAnim } from './fxScheduler';

export interface TerrainWaterOptions {
  landUrl?: string;
  /** Dalgaların belirmeye başladığı / tam yoğunluğa ulaştığı zoom aralığı */
  waveMin?: number;
  waveFull?: number;
  darkMode?: boolean;
  clouds?: boolean;
}

/* 256x256 tekrarlı değer gürültüsü dokusu (su hareketi için) */
const NT = new Float32Array(65536);
for (let i = 0; i < 65536; i++) NT[i] = hash(i & 255, i >> 8, 99);
function tex(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8;
  const a = NT[y0 | x0], b = NT[y0 | x1], c = NT[y1 | x0], d = NT[y1 | x1];
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const PAD = 0.25, MS = 0.45;   // kara maskesi: sıkı kenar payı, hızlı yarı çözünürlük
const CLOUD_VARIANTS = 3;
const CLOUD_MAX_SPRITES = 110;
const CW = 160, CH = 104;

/** Çok oktavlı FBM ile gerçekçi kümülüs / sirüs bulut dokusu üretir (tek seferlik ön-pişirme). */
function bakeCloudSprite(variant: number, dark: boolean): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = CW;
  cv.height = CH;
  const ctx = cv.getContext('2d');
  if (!ctx) return cv;

  const img = ctx.createImageData(CW, CH);
  const d = img.data;

  // Sunlit core & cool underside tones
  const topR = dark ? 214 : 255, topG = dark ? 228 : 255, topB = dark ? 246 : 255;
  const botR = dark ? 142 : 196, botG = dark ? 164 : 210, botB = dark ? 194 : 228;
  const shR = dark ? 8 : 16, shG = dark ? 16 : 30, shB = dark ? 32 : 52;

  const densityAt = (nx: number, ny: number): number => {
    if (variant === 0) {
      // Broken fair-weather cumulus cluster (multi-lobed silhouette + ragged edges)
      const e1 = Math.max(0, 1 - ((nx * 1.15) ** 2 + (ny * 1.45) ** 2));
      const e2 = Math.max(0, 1 - (((nx + 0.34) * 1.65) ** 2 + ((ny - 0.1) * 1.95) ** 2)) * 0.85;
      const e3 = Math.max(0, 1 - (((nx - 0.32) * 1.75) ** 2 + ((ny - 0.08) * 1.9) ** 2)) * 0.8;
      const base = Math.max(e1, e2, e3);
      if (base <= 0.01) return 0;
      const turb = fbm(nx * 5.2 + 11.4, ny * 6.4 + 3.7, 0.18, 71);
      return sm(0.28, 0.78, base * 0.82 + (turb - 0.42) * 0.65);
    }
    if (variant === 1) {
      // Asymmetric billowing cumulus puff with airy wisps
      const e1 = Math.max(0, 1 - (((nx - 0.04) * 1.2) ** 2 + ((ny + 0.06) * 1.45) ** 2));
      const e2 = Math.max(0, 1 - (((nx + 0.28) * 1.6) ** 2 + ((ny - 0.12) * 1.8) ** 2)) * 0.82;
      const e3 = Math.max(0, 1 - (((nx - 0.36) * 2.0) ** 2 + ((ny - 0.16) * 2.1) ** 2)) * 0.7;
      const base = Math.max(e1, e2, e3);
      if (base <= 0.01) return 0;
      const turb = fbm(nx * 6.0 + 23.1, ny * 7.2 + 9.4, 0.18, 77);
      return sm(0.32, 0.82, base * 0.78 + (turb - 0.44) * 0.7);
    }
    // High-altitude wispy cirrus streaks sheared along wind axis
    const sx = nx + ny * 0.45;
    const sy = ny * 1.15;
    const env = Math.max(0, 1 - ((sx * 1.02) ** 2 + (sy * 1.85) ** 2));
    if (env <= 0.01) return 0;
    const streak = fbm(sx * 4.2 + 5.2, sy * 13.5 + 1.8, 0.16, 83) * 0.65
      + fbm(sx * 8.5 + 14.0, sy * 24.0 + 6.1, 0.16, 89) * 0.35;
    return sm(0.34, 0.86, env * 0.76 + (streak - 0.48) * 0.62) * 0.78;
  };

  for (let py = 0; py < CH; py++) {
    const ny = (py / (CH - 1)) * 2 - 1;
    for (let px = 0; px < CW; px++) {
      const nx = (px / (CW - 1)) * 2 - 1;
      const dens = densityAt(nx, ny);
      const o = (py * CW + px) * 4;

      if (dens > 0.01) {
        const sun = Math.min(1, Math.max(0, 0.62 - ny * 0.38 - nx * 0.14));
        d[o] = botR + (topR - botR) * sun;
        d[o + 1] = botG + (topG - botG) * sun;
        d[o + 2] = botB + (topB - botB) * sun;
        d[o + 3] = Math.min(255, Math.round(dens * 235));
      } else if (variant !== 2) {
        // Subtle displaced drop shadow beneath cumulus cores only
        const sd = densityAt(nx - 0.09, ny - 0.13);
        if (sd > 0.08) {
          d[o] = shR;
          d[o + 1] = shG;
          d[o + 2] = shB;
          d[o + 3] = Math.round(sd * 56);
        }
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  return cv;
}

export class TerrainWaterLayer extends L.Layer {
  private opts: Required<TerrainWaterOptions>;
  private map: any = null;
  private water: HTMLCanvasElement | null = null;
  private cloud: HTMLCanvasElement | null = null;
  private wc!: CanvasRenderingContext2D;
  private cc!: CanvasRenderingContext2D;
  private low = document.createElement('canvas');
  private lowCtx = this.low.getContext('2d')!;
  private img: ImageData | null = null;
  private cell = 0;
  private mask = document.createElement('canvas');
  private foam = document.createElement('canvas');
  private mRect = { x: 0, y: 0, w: 0, h: 0 };
  private mZoom = -1;
  private lods: RingLODs | null = null;
  private puffsDay: HTMLCanvasElement[] = [];
  private puffsNight: HTMLCanvasElement[] = [];
  private buf = new Float32Array(5 * CLOUD_MAX_SPRITES);
  private frame = 0;
  private lastKey = '';
  private waterOn = false;
  private cloudOn = false;
  private unreg: (() => void) | null = null;
  private unzoom: (() => void) | null = null;
  private isZooming = false;
  private lastZoomEndAt = 0;
  private maskReadyAt = 0;
  private onZoomStart = () => { this.isZooming = true; };
  private onZoomEnd = () => { this.isZooming = false; this.lastZoomEndAt = performance.now(); };

  constructor(options: TerrainWaterOptions = {}) {
    super();
    this.opts = {
      landUrl: '/world_admin0_50m.geojson',
      waveMin: 4.5,
      waveFull: 6.8,
      darkMode: false,
      clouds: true,
      ...options,
    } as Required<TerrainWaterOptions>;
    for (let v = 0; v < CLOUD_VARIANTS; v++) {
      this.puffsDay.push(bakeCloudSprite(v, false));
      this.puffsNight.push(bakeCloudSprite(v, true));
    }
  }

  setDarkMode(dark: boolean) { this.opts.darkMode = dark; }
  setClouds(on: boolean) { this.opts.clouds = on; }

  onAdd(map: any): this {
    this.map = map;
    const mk = (name: string, z: string) => {
      const pane = map.getPane(name) || map.createPane(name);
      pane.style.zIndex = z; pane.style.pointerEvents = 'none';
      const c = document.createElement('canvas');
      c.className = 'leaflet-zoom-animated';
      c.style.position = 'absolute'; c.style.pointerEvents = 'none';
      pane.appendChild(c);
      return c;
    };
    this.water = mk('fxWaterPane', '250');   // taban harita üstü, ülke poligonları altı
    this.cloud = mk('fxCloudPane', '440');   // ülke poligonları ve gece katmanı üstü, işaretçiler altı
    this.wc = this.water.getContext('2d')!;
    this.cc = this.cloud.getContext('2d')!;
    getRingLods(this.opts.landUrl).then(l => { this.lods = l; this.mZoom = -1; }).catch(console.error);
    map.on('zoomstart', this.onZoomStart);
    map.on('zoomend', this.onZoomEnd);
    this.unzoom = bindZoomAnim(L, map, () => [this.water, this.cloud]);
    this.unreg = fxRegister(this.tick);
    return this;
  }

  onRemove(): this {
    if (this.map) {
      this.map.off('zoomstart', this.onZoomStart);
      this.map.off('zoomend', this.onZoomEnd);
    }
    this.unreg?.(); this.unzoom?.();
    this.water?.remove(); this.cloud?.remove();
    this.water = this.cloud = null; this.map = null;
    return this;
  }

  private ensureSize(size: { x: number; y: number }) {
    const w = this.water!, c = this.cloud!;
    if (w.width !== size.x || w.height !== size.y) {
      w.width = size.x; w.height = size.y; w.style.width = size.x + 'px'; w.style.height = size.y + 'px';
      c.width = Math.ceil(size.x * 0.5); c.height = Math.ceil(size.y * 0.5);
      c.style.width = size.x + 'px'; c.style.height = size.y + 'px';
      this.mZoom = -1; this.cell = 0;
    }
    const cell = Math.round(Math.max(6, size.x / 240) * fxPerf.cellMul);
    if (cell !== this.cell) {
      this.cell = cell;
      this.low.width = Math.ceil(size.x / cell); this.low.height = Math.ceil(size.y / cell);
      this.img = this.lowCtx.createImageData(this.low.width, this.low.height);
    }
  }

  /** Kara maskesi ve kıyı köpüğü: görünür alanın etrafında zoom yerleşince 50m kıyı LOD ile çizilir. */
  private buildMask(tl: { x: number; y: number }, size: { x: number; y: number }, zoom: number) {
    if (!this.lods) return;
    const rings = zoom <= 5 ? this.lods.low : zoom <= 8 ? this.lods.mid : this.lods.full;
    const S = 256 * Math.pow(2, zoom), po = this.map.getPixelOrigin();
    const x0 = tl.x - PAD * size.x, y0 = tl.y - PAD * size.y, w = size.x * (1 + 2 * PAD), h = size.y * (1 + 2 * PAD);
    const u0 = (po.x + x0) / S, u1 = (po.x + x0 + w) / S, v0 = (po.y + y0) / S, v1 = (po.y + y0 + h) / S;
    const path = new Path2D();
    for (const r of rings) {
      if (r.mxu < u0 || r.mnu > u1 || r.mxv < v0 || r.mnv > v1) continue;
      let lx = -1e9, ly = -1e9;
      for (let i = 0; i < r.u.length; i++) {
        const x = ((r.u[i] * S - po.x) - x0) * MS, y = ((r.v[i] * S - po.y) - y0) * MS;
        if (i && i < r.u.length - 1 && Math.abs(x - lx) + Math.abs(y - ly) < 0.75) continue;
        i ? path.lineTo(x, y) : path.moveTo(x, y); lx = x; ly = y;
      }
      path.closePath();
    }
    const mw = Math.ceil(w * MS), mh = Math.ceil(h * MS);
    this.mask.width = this.foam.width = mw; this.mask.height = this.foam.height = mh;
    const mc = this.mask.getContext('2d')!, fc = this.foam.getContext('2d')!;
    mc.fillStyle = '#000'; mc.fill(path);
    fc.lineJoin = 'round'; fc.strokeStyle = '#fff'; fc.lineWidth = 5 * MS; fc.stroke(path);
    fc.globalCompositeOperation = 'destination-out'; fc.fill(path);
    this.mRect = { x: x0, y: y0, w, h }; this.mZoom = zoom;
    this.maskReadyAt = performance.now();
  }

  private needMask(tl: { x: number; y: number }, size: { x: number; y: number }, zoom: number) {
    const r = this.mRect, m = 0.1 * size.x;
    return this.mZoom !== zoom || tl.x < r.x + m || tl.y < r.y + m || tl.x + size.x > r.x + r.w - m || tl.y + size.y > r.y + r.h - m;
  }

  /** Yakın deniz dalgaları (zoom 4.5+): hafif akıntı kırışmaları ve ince kıyı köpüğü. */
  private drawWater(t: number, A: number, tl: { x: number; y: number }, size: { x: number; y: number }) {
    const img = this.img!, d = img.data, lw = this.low.width, lh = this.low.height, cell = this.cell;
    const po = this.map.getPixelOrigin(), ox = po.x + tl.x, oy = po.y + tl.y;
    let k = 0;
    for (let j = 0; j < lh; j++) {
      const wy = oy + j * cell;
      for (let i = 0; i < lw; i++, k += 4) {
        const wx = ox + i * cell;
        const a1 = wx * 0.0105 + wy * 0.0034 + t * 0.23, b1 = wy * 0.0105 - wx * 0.0034 + t * 0.10;
        const a2 = wx * 0.0160 - wy * 0.0230 - t * 0.30, b2 = wy * 0.0160 + wx * 0.0230 + t * 0.20;
        const a3 = wx * 0.0300 + wy * 0.0420 + t * 0.50, b3 = wy * 0.0300 - wx * 0.0420 - t * 0.35;
        const n1 = tex(a1, b1), n2 = tex(a2, b2), n3 = tex(a3, b3);
        const dv = (n1 * 0.5 + n2 * 0.32 + n3 * 0.18 - 0.5) * 2;
        let a: number, r: number, g: number, b: number;
        if (dv > 0) { a = dv * 85 * A; r = 205; g = 232; b = 248; } else { a = -dv * 120 * A; r = 4; g = 26; b = 54; }
        const gl = (n2 * 0.4 + n3 * 0.6 - 0.68) * 3.6;
        if (gl > 0 && gl * 70 * A > a) { a = gl * 70 * A; r = 238; g = 249; b = 255; }
        const rp = Math.sin((wx * 0.7 + wy * 0.45) * 0.075 - t * 1.9 + n1 * 7.5);
        const hl = (rp - 0.85) * 5.2 * (0.35 + 0.65 * n2) * 55 * A;
        if (hl > a) { a = hl; r = 232; g = 246; b = 255; }
        d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = a;
      }
    }
    this.lowCtx.putImageData(img, 0, 0);
    const wc = this.wc;
    wc.globalCompositeOperation = 'source-over'; wc.globalAlpha = 1;
    wc.clearRect(0, 0, size.x, size.y);
    wc.imageSmoothingEnabled = true;
    wc.drawImage(this.low, 0, 0, lw * cell, lh * cell);
    const r = this.mRect, dx = r.x - tl.x, dy = r.y - tl.y;
    wc.globalCompositeOperation = 'destination-out';
    wc.drawImage(this.mask, dx, dy, r.w, r.h);
    wc.globalCompositeOperation = 'source-over';
    wc.globalAlpha = A * (0.32 + 0.08 * Math.sin(t * 1.3));
    wc.drawImage(this.foam, dx, dy, r.w, r.h);
    wc.globalAlpha = 1;
  }

  /** Gerçekçi seyrek bulutlar: hem kara hem deniz üzerinde hafif, yavaşça sürüklenen kümülüs/sirüs oluşumları. */
  private drawClouds(t: number, C: number, tl: { x: number; y: number }, size: { x: number; y: number }, zoom: number) {
    const cc = this.cc, cv = this.cloud!;
    const dark = document.documentElement.classList.contains('dark') || this.opts.darkMode;
    cc.setTransform(1, 0, 0, 1, 0, 0); cc.clearRect(0, 0, cv.width, cv.height); cc.setTransform(0.5, 0, 0, 0.5, 0, 0);
    const S = 256 * Math.pow(2, zoom), po = this.map.getPixelOrigin(), ox = po.x + tl.x, oy = po.y + tl.y;
    const cs = 0.036, drift = t * 0.00004, amp = C * (dark ? 0.16 : 0.22), PMAX = 0.13;
    const nowD = new Date(), doy = Math.floor((+nowD - Date.UTC(nowD.getUTCFullYear(), 0, 0)) / 86400000);
    const i0 = Math.floor((ox / S - drift) / cs) - 1, i1 = Math.floor(((ox + size.x) / S - drift) / cs) + 1;
    const j0 = Math.floor(oy / S / cs) - 1, j1 = Math.floor((oy + size.y) / S / cs) + 1;
    let n = 0;
    const buf = this.buf;
    for (let j = j0; j <= j1 && n < CLOUD_MAX_SPRITES; j++) {
      for (let i = i0; i <= i1 && n < CLOUD_MAX_SPRITES; i++) {
        const th = hash(i, j, 50) / PMAX;
        if (th > 1) continue;
        const cu = (i + hash(i, j, 51)) * cs + drift, cvv = (j + hash(i, j, 52)) * cs;
        const lon = cu * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * cvv))) * 180 / Math.PI;
        const cf = cloudCover(lon, lat, doy), q = Math.max(0, 0.22 * cf * cf - 0.02) / PMAX;
        const fade = Math.min(1, Math.max(0, (q - th) / 0.18));
        if (fade <= 0) continue;
        const sz = 0.8 + 0.45 * cf;
        for (let k = 0; k < 2 && n < CLOUD_MAX_SPRITES; k++) {
          const r = Math.min(110, Math.max(16, (0.55 + hash(i, j, 80 + k) * 0.55) * cs * 0.28 * S * sz * (1 + 0.03 * Math.sin(t * 0.25 + k))));
          const x = (cu + (hash(i, j, 60 + k) - 0.5) * cs * 0.85) * S - ox;
          const y = (cvv + (hash(i, j, 70 + k) - 0.5) * cs * 0.34) * S - oy;
          if (x < -r * 1.4 || x > size.x + r * 1.4 || y < -r || y > size.y + r) continue;
          const b = n * 5;
          buf[b] = x;
          buf[b + 1] = y;
          buf[b + 2] = r;
          buf[b + 3] = amp * fade * (0.62 + 0.38 * hash(i, j, 90 + k));
          buf[b + 4] = Math.min(CLOUD_VARIANTS - 1, Math.floor(hash(i + k, j, 95) * CLOUD_VARIANTS));
          n++;
        }
      }
    }
    const sprites = dark ? this.puffsNight : this.puffsDay;
    for (let p = 0; p < n; p++) {
      const b = p * 5;
      const r = buf[b + 2];
      const variant = buf[b + 4] | 0;
      const sp = sprites[variant];
      const wScale = variant === 2 ? 3.2 : 2.55;
      const hScale = variant === 2 ? 1.85 : 1.72;
      const dw = r * wScale, dh = r * hScale;
      cc.globalAlpha = buf[b + 3];
      cc.drawImage(sp, buf[b] - dw * 0.5, buf[b + 1] - dh * 0.5, dw, dh);
    }
    cc.globalAlpha = 1;
  }

  private tick = (now: number) => {
    const map = this.map;
    if (!map || !this.water || !this.cloud) return;
    if (map._animatingZoom) return;
    const size = map.getSize(), zoom = map.getZoom();
    const tl = map.containerPointToLayerPoint([0, 0]);
    L.DomUtil.setPosition(this.water, tl); L.DomUtil.setPosition(this.cloud, tl);
    this.ensureSize(size);
    const t = now / 1000;
    const A = sm(this.opts.waveMin, this.opts.waveFull, zoom) * 0.42;
    const C = !this.opts.clouds ? 0 : sm(1.2, 2.4, zoom) * (1 - sm(8.5, 10.5, zoom));
    const key = `${tl.x}|${tl.y}|${zoom}|${this.cell}`, moved = key !== this.lastKey;
    this.lastKey = key; this.frame++;
    const draw = moved || this.frame % fxPerf.idleEvery === 0;

    if (A <= 0.005) {
      if (this.waterOn) {
        this.wc.clearRect(0, 0, size.x, size.y);
        this.waterOn = false;
      }
    } else if (this.lods && !this.isZooming) {
      const need = this.needMask(tl, size, zoom);
      if (need) {
        const settled = now - this.lastZoomEndAt >= 120;
        if (settled) {
          this.buildMask(tl, size, zoom);
        } else if (this.waterOn && this.mZoom !== zoom) {
          this.wc.clearRect(0, 0, size.x, size.y);
          this.waterOn = false;
        }
      }
      if (!need || this.mZoom === zoom) {
        const maskFade = Math.min(1, Math.max(0.15, (now - this.maskReadyAt) / 180));
        if (draw || !this.waterOn || maskFade < 1) this.drawWater(t, A * maskFade, tl, size);
        this.waterOn = true;
      }
    }

    if (C > 0) {
      if (draw || !this.cloudOn) this.drawClouds(t, C, tl, size, zoom);
      this.cloudOn = true;
    } else if (this.cloudOn) {
      this.cc.setTransform(1, 0, 0, 1, 0, 0);
      this.cc.clearRect(0, 0, this.cloud.width, this.cloud.height);
      this.cloudOn = false;
    }
  };
}
