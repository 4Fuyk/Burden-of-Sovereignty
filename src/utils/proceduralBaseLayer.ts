/**
 * Prosedürel taban harita katmanı: ArcGIS/OSM gibi resim karolarının yerine geçer.
 * Karolar canvas ile çizilir (koyu mavi deniz + turkuaz sığ su + iklime göre renkli, gölgelendirilmiş arazi).
 * Zoom performans optimizasyonlu: tüm harita görünümleri arasında paylaşılan tekil LRU önbellek,
 * updateWhenZooming=false ile titremesiz zoom ölçekleme ve 6ms kare bütçesi.
 */
import { getRingLods, drawBaseTile, hasLandInTile, RingLODs } from './baseTile';

const singletonClasses = new Map<string, any>();

export function createProceduralBaseClass(L: any, landUrl = '/world_admin0_50m.geojson') {
  if (singletonClasses.has(landUrl)) {
    return singletonClasses.get(landUrl);
  }

  type Job = { t: HTMLCanvasElement; c: any; dark: boolean; layer: any; cancelled?: boolean };
  let lods: RingLODs | null = null;
  const queue: Job[] = [], waiting: Job[] = [], layers = new Set<any>();
  let pumping = false;
  const cache = new Map<string, HTMLCanvasElement>(), CACHE_MAX = 420;
  const isDark = () => document.documentElement.classList.contains('dark');
  const pump = () => { if (!pumping) { pumping = true; requestAnimationFrame(run); } };

  function touchCache(key: string, canvas: HTMLCanvasElement) {
    cache.delete(key);
    cache.set(key, canvas);
    if (cache.size > CACHE_MAX) {
      cache.delete(cache.keys().next().value as string);
    }
  }

  function paintFallbackFromCache(t: HTMLCanvasElement, c: any, dark: boolean): boolean {
    const ctx = t.getContext('2d');
    if (!ctx) return false;
    const dFlag = dark ? 1 : 0;

    // 1. Zooming in: upscale quadrant from nearest cached ancestor tile
    for (let dz = 1; dz <= 4 && c.z - dz >= 0; dz++) {
      const pz = c.z - dz;
      const px = Math.floor(c.x / (1 << dz));
      const py = Math.floor(c.y / (1 << dz));
      const pKey = `${pz}/${px}/${py}/${dFlag}`;
      const parent = cache.get(pKey);
      if (parent) {
        const sub = 256 / (1 << dz);
        const sx = (c.x - px * (1 << dz)) * sub;
        const sy = (c.y - py * (1 << dz)) * sub;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(parent, sx, sy, sub, sub, 0, 0, 256, 256);
        return true;
      }
    }

    // 2. Zooming out: compose from cached child quadrants if available
    const cz = c.z + 1;
    let matchedChild = false;
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const child = cache.get(`${cz}/${c.x * 2 + dx}/${c.y * 2 + dy}/${dFlag}`);
        if (child) {
          if (!matchedChild) {
            ctx.fillStyle = dark ? '#0e2842' : '#18426a';
            ctx.fillRect(0, 0, 256, 256);
            matchedChild = true;
          }
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(child, 0, 0, 256, 256, dx * 128, dy * 128, 128, 128);
        }
      }
    }
    return matchedChild;
  }

  function run() {
    const t0 = performance.now();
    let drawn = 0;
    while (queue.length && drawn < 2 && performance.now() - t0 < 5) {
      const job = queue.pop()!;
      if (job.cancelled) continue;
      if (lods) {
        drawBaseTile(job.t, job.c, lods, job.dark);
        touchCache(`${job.c.z}/${job.c.x}/${job.c.y}/${job.dark ? 1 : 0}`, job.t);
        drawn++;
      }
    }
    pumping = false;
    if (queue.length) pump();
  }

  getRingLods(landUrl)
    .then((loaded) => {
      lods = loaded;
      queue.push(...waiting.splice(0));
      pump();
    })
    .catch(console.error);

  const Base = L.GridLayer.extend({
    options: {
      updateWhenZooming: false,
      updateWhenIdle: true,
      keepBuffer: 1,
      noWrap: true,
      bounds: [[-85, -180], [85, 180]],
      maxNativeZoom: 12,
      maxZoom: 18,
    },
    initialize(options: any) {
      L.GridLayer.prototype.initialize.call(this, {
        updateWhenZooming: false,
        updateWhenIdle: true,
        keepBuffer: 1,
        noWrap: true,
        bounds: [[-85, -180], [85, 180]],
        maxNativeZoom: 12,
        maxZoom: 18,
        ...options,
      });
      layers.add(this);
      this.on('tileunload', (e: any) => { if (e.tile?.__job) e.tile.__job.cancelled = true; });
      this.on('remove', () => layers.delete(this));
      this.on('add', () => layers.add(this));
    },
    createTile(c: any, done: any) {
      const dark = this.options._dark ?? isDark();
      const key = `${c.z}/${c.x}/${c.y}/${dark ? 1 : 0}`;
      const hit = cache.get(key);
      if (hit) {
        touchCache(key, hit);
        if (!hit.isConnected) {
          hit.classList.add('procedural-base-tile');
          done(null, hit);
          return hit;
        }
        const copy = document.createElement('canvas');
        copy.width = copy.height = 256;
        copy.className = 'procedural-base-tile';
        copy.getContext('2d')!.drawImage(hit, 0, 0);
        done(null, copy);
        return copy;
      }

      const t = document.createElement('canvas');
      t.width = t.height = 256;
      t.className = 'procedural-base-tile';

      // Fast-path pure ocean tiles synchronously so they never wait in queue
      if (lods && !hasLandInTile(c, lods)) {
        drawBaseTile(t, c, lods, dark);
        touchCache(key, t);
        done(null, t);
        return t;
      }

      // Immediately populate canvas with cached parent/child or base sea before handing to Leaflet
      const hadFallback = paintFallbackFromCache(t, c, dark);
      if (!hadFallback) {
        const ctx = t.getContext('2d')!;
        ctx.fillStyle = dark ? '#0b223f' : '#0c2a4e';
        ctx.fillRect(0, 0, 256, 256);
      }

      // Mark tile ready immediately so Leaflet never fades/hides it during zoom swaps,
      // then refine full procedural terrain in-place on the same canvas.
      done(null, t);

      const job: Job = { t, c, dark, layer: this };
      (t as any).__job = job;
      if (lods) {
        queue.push(job);
        pump();
      } else {
        waiting.push(job);
      }
      return t;
    }
  });

  // <html class="dark"> değişince tüm aktif harita katmanlarını tek gözlemciden yeniden çiz
  new MutationObserver(() => layers.forEach(l => l._map && l.redraw()))
    .observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  singletonClasses.set(landUrl, Base);
  return Base;
}

export function attachProceduralBaseLayer(L: any, map: any, landUrl = '/world_admin0_50m.geojson', options: any = {}) {
  const Base = createProceduralBaseClass(L, landUrl);
  return new Base({
    noWrap: true,
    bounds: [[-85, -180], [85, 180]],
    updateWhenZooming: false,
    updateWhenIdle: true,
    keepBuffer: 1,
    ...options,
  }).addTo(map);
}
