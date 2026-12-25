// Result card dialog: preview, PNG download, Web Share and copy text.
// Cards are drawn locally from a completed report; nothing is uploaded.
import { copy } from './content.js';
import { ui } from './app-state.js';
import { $, modal, toast } from './app-ui.js';
import { esc } from './app-markup.js';
import { snapshotRun } from './run-history.js';
import { resultCard, resultCardSvg, resultCardText, CARD_WIDTH, CARD_HEIGHT } from './result-card.js';

// The dialog keeps the card it shows; archived runs also keep their report ID.
let current = null;

// Fonts are embedded as data URLs because an SVG drawn as an image cannot load
// external files. The offline worker already caches these files.
const FONTS = [
  ['Card Sans', 400, 'fonts/BarlowSemiCondensed-Regular.ttf'],
  ['Card Sans', 600, 'fonts/BarlowSemiCondensed-SemiBold.ttf'],
  ['Card Sans', 700, 'fonts/BarlowSemiCondensed-Bold.ttf'],
  ['Card Symbols', 400, 'fonts/ScorebookSymbols.ttf'],
  ['Card Flags', 400, 'fonts/NotoFlags.ttf', 'U+1F1E6-1F1FF'],
];
let fontCss = null;
function embeddedFonts() {
  fontCss ??= Promise.all(FONTS.map(async ([family, weight, path, range]) => {
    const blob = await (await fetch(new URL(path, document.baseURI))).blob();
    const url = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).replace(/^data:[^;,]*/, 'data:font/ttf'));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    return `@font-face{font-family:'${family}';font-weight:${weight};src:url(${url}) format('truetype')${range ? `;unicode-range:${range}` : ''}}`;
  })).then(faces => faces.join('')).catch(error => { fontCss = null; throw error; });
  return fontCss;
}

// An SVG image can decode before its embedded fonts, and text stays invisible
// until they load. Redraw until the pixels stop changing, within a time limit.
async function settledDraw(image, context) {
  let previous = null, stable = 0;
  for (let attempt = 0; attempt < 30 && stable < 2; attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, 150));
    context.clearRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
    context.drawImage(image, 0, 0);
    const pixels = new Uint32Array(context.getImageData(0, 0, CARD_WIDTH, CARD_HEIGHT).data.buffer);
    let hash = 2166136261;
    for (let i = 0; i < pixels.length; i += 3) hash = Math.imul(hash ^ pixels[i], 16777619);
    stable = attempt >= 2 && hash === previous ? stable + 1 : 0;
    previous = hash;
  }
}

export async function cardImage(card) {
  const svg = resultCardSvg(card, {fontCss: await embeddedFonts()});
  const url = URL.createObjectURL(new Blob([svg], {type: 'image/svg+xml'}));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = CARD_WIDTH;
    canvas.height = CARD_HEIGHT;
    await settledDraw(image, canvas.getContext('2d', {willReadFrequently: true}));
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Canvas export failed.');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const shareLink = () => `${location.origin}${location.pathname}`;
const cardFile = (blob, card) => new File([blob], copy.resultCard.filename(card.identity.seed), {type: 'image/png'});
function canShareFiles() {
  try {
    return !!navigator.canShare?.({files: [new File([''], 'card.png', {type: 'image/png'})]});
  } catch {
    return false;
  }
}

function status(message) {
  const node = $('#result-card-status');
  if (node) node.textContent = message;
}

function busy(value) {
  for (const button of document.querySelectorAll('.result-card-actions button')) button.disabled = value;
  if (value) status(copy.resultCard.working);
}

export function resultCardDialog(runId) {
  const run = runId ? ui.bestRuns.find(r => r.id === runId) : snapshotRun(ui.state);
  if (!run) return;
  const card = resultCard(run), text = copy.resultCard;
  current = {card, runId: runId ?? null};
  modal(
    `<div class="result-card-dialog">` +
      (runId ? `<button class="text-button" data-action="run-details" data-id="${esc(runId)}">${text.back}</button>` : '') +
      `<h2 id="dialog-title">${text.title}</h2><p class="dialog-lead">${text.help}</p>` +
      `<figure class="result-card-preview">${resultCardSvg(card)}</figure>` +
      `<div class="result-card-actions"><button class="primary-button" data-action="card-download">${text.download} <span aria-hidden="true">↓</span></button>` +
      (canShareFiles() ? `<button class="secondary-button" data-action="card-share">${text.share} <span aria-hidden="true">↗</span></button>` : '') +
      `<button class="secondary-button" data-action="card-copy">${text.copy}</button></div>` +
      `<p id="result-card-status" class="planning-note" role="status" aria-live="polite"></p>` +
      `<button class="text-button" data-action="close">${text.close}</button></div>`,
    true,
  );
}

export async function downloadCard() {
  if (!current) return;
  busy(true);
  try {
    const blob = await cardImage(current.card), url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), {href: url, download: copy.resultCard.filename(current.card.identity.seed)});
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status(copy.resultCard.downloaded);
  } catch {
    status(copy.resultCard.failed);
  } finally {
    busy(false);
  }
}

export async function shareCard() {
  if (!current) return;
  busy(true);
  try {
    const file = cardFile(await cardImage(current.card), current.card);
    await navigator.share({files: [file], title: copy.resultCard.heading, text: resultCardText(current.card, shareLink())});
    status(copy.resultCard.shared);
  } catch (error) {
    // Closing the share sheet is not an error worth reporting.
    status(error?.name === 'AbortError' ? '' : copy.resultCard.shareFailed);
  } finally {
    busy(false);
  }
}

export async function copyCardText() {
  if (!current) return;
  const value = resultCardText(current.card, shareLink());
  try {
    await navigator.clipboard.writeText(value);
    status(copy.actions.copied);
    toast(copy.actions.copied);
  } catch {
    if (!$('.result-card-dialog .share-text')) $('#result-card-status').insertAdjacentHTML('afterend',
      `<textarea class="share-text" readonly aria-label="${copy.actions.resultToCopy}">${esc(value)}</textarea>`);
    $('.result-card-dialog .share-text').select();
  }
}
