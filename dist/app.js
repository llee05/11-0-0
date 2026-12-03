// Start the browser UI in the same order as catalogue and save initialization.
import { initializeTheme } from './app-theme.js';
import { loadCatalogue } from './app-catalogue.js';
import { initializeStorage } from './app-storage.js';
import { initializeOffline } from './app-offline.js';
import { registerEvents } from './app-events.js';
import { render, toast } from './app-ui.js';
import { ui } from './app-state.js';
initializeTheme();
await loadCatalogue();
initializeStorage();
initializeOffline();
registerEvents();
render();
if (ui.saveNotice || ui.historyNotice)
  toast([ui.saveNotice, ui.historyNotice].filter(Boolean).join(' '));
