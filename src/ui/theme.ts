import type { ThemeMode } from '@/types/messages';

/** "System" follows Figma, which marks <html> with figma-dark when themeColors is on. */
export function resolveTheme(mode: ThemeMode, figmaDark: boolean): 'light' | 'dark' {
  return mode === 'system' ? (figmaDark ? 'dark' : 'light') : mode;
}

/** Apply `mode` now and keep following Figma's theme while it is "system". */
export function applyTheme(mode: ThemeMode): () => void {
  const root = document.documentElement;
  const apply = () => { root.dataset.theme = resolveTheme(mode, root.classList.contains('figma-dark')); };
  apply();
  const observer = new MutationObserver(apply);
  observer.observe(root, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}
