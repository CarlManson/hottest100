import { lazy, type ComponentType } from 'react';

const RELOAD_KEY = 'fairest100_chunk_reload';

/**
 * React.lazy for a named export, with one recovery step: after a deploy, a page that was
 * already open asks for the old file names, which no longer exist. When that happens, reload
 * once to pick up the new build instead of showing a blank screen.
 */
export function lazyScreen<K extends string, M extends Record<K, ComponentType<object>>>(
  load: () => Promise<M>,
  name: K,
) {
  return lazy(async () => {
    try {
      const module = await load();
      try { sessionStorage.removeItem(RELOAD_KEY); } catch { /* storage blocked */ }
      return { default: module[name] };
    } catch (error) {
      let reloaded = false;
      try { reloaded = sessionStorage.getItem(RELOAD_KEY) === '1'; } catch { /* storage blocked */ }
      if (!reloaded) {
        try { sessionStorage.setItem(RELOAD_KEY, '1'); } catch { /* storage blocked */ }
        window.location.reload();
        return new Promise<never>(() => {});
      }
      throw error;
    }
  });
}
