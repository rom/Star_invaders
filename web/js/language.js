/**
 * Starts the language choice on both pages, the game and the level editor:
 * the player's saved choice, else the browser's language, else English.
 */

import { pickLang, setLang } from './i18n.js';
import { mountFlags, showFlags } from './flags.js';

const KEY = 'starinvaders.lang';
let wanted = true;

// The flags are fixed in the corner, over the top bar. Once the page has
// scrolled something else is there, so they step aside.
const update = () => showFlags(wanted && window.scrollY < 8);

export function startLanguage() {
  let saved = '';
  try { saved = localStorage.getItem(KEY); } catch { /* private mode */ }
  setLang(pickLang(saved));
  mountFlags((code) => {
    try { localStorage.setItem(KEY, code); } catch { /* private mode */ }
    // Give the keyboard back to the game after a choice made with a key.
    if (document.activeElement?.closest('#lang-flags')) document.activeElement.blur();
  });
  window.addEventListener('scroll', update, { passive: true });
  // Only what is inside the full screen element is shown there.
  document.addEventListener('fullscreenchange', () => {
    (document.fullscreenElement || document.body).append(document.getElementById('lang-flags'));
  });
}

/** Shows the flags on menus and result screens, hides them in play. */
export function wantFlags(on) {
  wanted = on;
  update();
}
