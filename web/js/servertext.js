/**
 * The server writes its messages in English with names and figures filled
 * in. This finds the sentence behind a message, to show it in the player's
 * language. A test compares the list with the Go source.
 */

import { N_, t, locale } from './i18n.js';

export const TEMPLATES = [
  // Activity feed.
  N_('went down on level {level} with {score} points'),
  N_('finished the campaign on level {level} with {score} points'),
  N_('cleared level {level} - {name}'),
  N_('destroyed {name} on level {level}'),
  N_('earned an extra hull at {score} points'),
  N_('hit an {n}x kill chain on level {level}'),
  N_('published a level: {name}'),
  // Score submission.
  N_('score {score} exceeds the ceiling of {max} for levels {from}-{to} on {tier}'),
  // Level checks.
  N_('{id} is not a track the audio engine has; pick one of {list}'),
  N_('{id} is not a known backdrop'),
  N_('{n} waves exceeds the limit of {max}'),
  N_('there is no archetype called {id}'),
  N_('{id} is not a spawn pattern; use one of {list}'),
  N_('count {n} is outside 1..{max}'),
  N_('{name} is not a boss, so it cannot use the boss pattern'),
  N_('{rows} rows x {cols} cols holds {n}, fewer than the count of {count}; the rest will not spawn'),
  N_('{id} is not an edge; use one of {list}'),
  N_('{name} is a boss and needs the boss pattern'),
  N_('{name} is a drifting object; it is usually a hazard rather than a wave'),
  N_('spawning at {y} of the field puts this wave almost on the player'),
  N_('a level can only have one boss, this one has {n}'),
  N_('{name} must be destroyed to clear a level, so it cannot trickle in as a hazard'),
  N_('{n} hazard kinds exceeds the limit of {max}'),
  N_('{n} attackers plus {hazards} concurrent hazards is over the budget of {max}'),
];

const PATTERNS = TEMPLATES.map((text) => [text, new RegExp(`^${
  text.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, '(?<$1>.+)')}$`)]);

const value = (s) => (/^\d[\d,]*$/.test(s) ? Number(s.replace(/,/g, '')).toLocaleString(locale())
  : /^\d+\.\d+$/.test(s) ? Number(s).toLocaleString(locale()) : t(s));

export function serverText(text) {
  for (const [template, re] of PATTERNS) {
    const m = re.exec(text);
    if (m) return t(template, Object.fromEntries(Object.entries(m.groups).map(([k, v]) => [k, value(v)])));
  }
  return t(text);
}

/** A feed line; the end of a run may add the difficulty and the rank. */
export function feedText(text) {
  const m = /^(.* points)(?: on (\D+?))?(?: - rank #(\d+))?$/.exec(text);
  if (!m) return serverText(text);
  let out = serverText(m[1]);
  if (m[2]) out += ` ${t('on {tier}', { tier: t(m[2][0].toUpperCase() + m[2].slice(1)).toLowerCase() })}`;
  if (m[3]) out += ` - ${t('rank #{rank}', { rank: m[3] })}`;
  return out;
}
