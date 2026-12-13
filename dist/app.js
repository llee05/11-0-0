// Start the browser UI in the same order as catalogue and save initialization.
import {copy} from './content.js';
import { initializeTheme } from './app-theme.js';
import { loadCatalogue } from './app-catalogue.js';
import { initializeStorage } from './app-storage.js';
import { initializeOffline } from './app-offline.js';
import { registerEvents } from './app-events.js';
import { render, toast } from './app-ui.js';
import { ui } from './app-state.js';
import { openDailyLink } from './app-replay.js';
initializeTheme();
await loadCatalogue();
initializeStorage();
initializeOffline();
registerEvents();
const careerButton = document.createElement('button');
careerButton.className = 'nav-item';
careerButton.dataset.action = 'career';
careerButton.textContent = copy.replay.career;
document.querySelector('[data-action="history"]').after(careerButton);
render();
openDailyLink();
if (ui.saveNotice || ui.historyNotice || ui.careerNotice)
  toast([ui.saveNotice, ui.historyNotice, ui.careerNotice].filter(Boolean).join(' '));
