/**
 * createFxMap: L.map yerine kullanılır. Haritaya (1) vektör katmanı için geniş kenar payı,
 * (2) prosedürel HOI4 tarzı deniz/arazi tabanı, (3) akan deniz + bulut katmanı,
 * (4) gece/gündüz katmanı ekler. Oyundaki tüm harita ekranlarında aynı deniz ve efektler çalışır;
 * gece/gündüz düğmesi ('ptp-daynight' olayı) hepsini birlikte açıp kapatır.
 */
import { TerrainWaterLayer } from './mapFxLayer';
import { DayNightLayer } from './dayNightLayer';
import { attachProceduralBaseLayer } from './proceduralBaseLayer';

export function dayNightPreference(): boolean {
  try { return localStorage.getItem('ptp_daynight') !== '0'; } catch (e) { return true; }
}

export function createFxMap(L: any, el: any, opts: any = {}): any {
  const o = { ...opts };
  const useProcedural = o.proceduralBase !== false;
  delete o.proceduralBase;
  if (!o.renderer) {
    o.renderer = o.preferCanvas ? L.canvas({ padding: 0.25 }) : L.svg({ padding: 0.35 });
  }
  const map = L.map(el, o);
  if (useProcedural) {
    attachProceduralBaseLayer(L, map);
  }
  new TerrainWaterLayer({ darkMode: document.documentElement.classList.contains('dark') }).addTo(map);
  const night = new DayNightLayer({ enabled: dayNightPreference() }).addTo(map);
  const onToggle = (e: any) => night.setEnabled(!!e.detail);
  window.addEventListener('ptp-daynight', onToggle);
  map.on('unload', () => window.removeEventListener('ptp-daynight', onToggle));
  return map;
}
