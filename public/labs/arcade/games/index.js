// The arcade's games. Rules are light and load up front; views load behind the splash.
import * as chess from './chess/rules.js';
import * as four from './four/rules.js';
import * as tower from './tower/rules.js';
import * as hold from './hold/rules.js';

export const RULES = { chess, four, tower, hold };
export const ORDER = ['tower', 'hold', 'chess', 'four'];
export const meta = (id) => RULES[id].meta;
export const loadView = (id) => import(`./${id}/view.js`);
