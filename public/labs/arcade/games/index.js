// The arcade's games. Rules are light and load up front; views load behind the splash.
import * as chess from './chess/rules.js';
import * as four from './four/rules.js';
import * as tower from './tower/rules.js';
import * as hold from './hold/rules.js';
import * as shields from './shields/rules.js';

export const RULES = { shields, tower, hold, chess, four };
export const ORDER = ['shields', 'tower', 'hold', 'chess', 'four'];
export const meta = (id) => RULES[id].meta;
/** A dropped request on mobile data must not cost someone the arcade: try again, past any cached failure. */
export async function loadView(id) {
  for (let i = 0; ; i++) {
    try { return await import(`./${id}/view.js${i ? `?r=${i}` : ''}`); }
    catch (e) { if (i >= 3) throw e; console.warn('retrying', id, e.message); await new Promise((r) => setTimeout(r, 500 * (i + 1))); }
  }
}
