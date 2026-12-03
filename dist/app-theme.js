// Theme controls work before the catalogue is available.
import { $ } from './app-ui.js';
export function initializeTheme() {
  // Theme preferences stay independent of game saves and catalogue availability.
  const THEME_KEY = '11-0-0:theme',
    systemTheme = matchMedia('(prefers-color-scheme: dark)');
  let preferredTheme = null;
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') preferredTheme = saved;
  } catch {}
  function applyTheme() {
    const theme = preferredTheme || (systemTheme.matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
    $('#theme-toggle').setAttribute('aria-pressed', String(theme === 'dark'));
    $('#theme-toggle').title =
      `Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`;
    $('meta[name="theme-color"]').content = theme === 'dark' ? '#1c2830' : '#f7f0df';
  }
  applyTheme();
  systemTheme.addEventListener('change', () => {
    if (!preferredTheme) applyTheme();
  });
  $('#theme-toggle').addEventListener('click', () => {
    preferredTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    try {
      localStorage.setItem(THEME_KEY, preferredTheme);
    } catch {
      /* The choice still applies to this tab. */
    }
  });
  window.addEventListener('storage', (event) => {
    if (event.key !== THEME_KEY && event.key !== null) return;
    preferredTheme =
      event.newValue === 'light' || event.newValue === 'dark' ? event.newValue : null;
    applyTheme();
  });
}
