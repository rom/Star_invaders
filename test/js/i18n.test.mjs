// Every text the game shows must have a Swedish translation. Run with
// node --test. ROOT, SERVER_TEXT and the last tests are this game's own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
// Text the server sends and the client passes to t(): [file, pattern].
const SERVER_TEXT = [
  ['internal/api/server.go', /writeErr\(w, http\.\w+, "([^"]+)"/g],
  ['internal/api/server.go', /kind, text = "\w+", "([^"]+)"/g],
  ['internal/api/server.go', /detail = "([^"]+)"/g],
  ['internal/api/userlevels.go', /writeErr\(w, http\.\w+, "([^"]+)"/g],
  ['internal/api/userlevels.go', /"error": +"([^"]+)"/g],
  ['internal/hub/hub.go', /Name: \S+ Text: "([^"]+)"/g],
  ['internal/game/validate.go', /add\(\w+, [^,"]*"[^"]*", "([^"%]+)"\)|add\(false, field, "([^"%]+)"\)/g],
  ['internal/game/archetypes.go', /(?:Name|Codex|Blurb): +"([^"]+)"/g],
  ['internal/game/difficulty.go', /(?:Name|Blurb): +"([^"]+)"/g],
  ['internal/game/levels.go', /(?:Name|Tagline|Blurb): +"([^"]+)"/g],
];

const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const { default: sv } = await import(new URL('web/js/lang/sv.js', ROOT));
const { pickLang, setLang } = await import(new URL('web/js/i18n.js', ROOT));
const { TEMPLATES, feedText, serverText } = await import(new URL('web/js/servertext.js', ROOT));

const used = new Map(); // text -> file where it is used
const bad = [];
const files = readdirSync(new URL('web/js/', ROOT)).filter((f) => f.endsWith('.js') && f !== 'i18n.js');
for (const f of files) {
  const src = read('web/js/' + f);
  for (const m of src.matchAll(/\b(?:t|tr|N_)\(\s*'((?:[^'\\\n]|\\.)*)'/g)) used.set(m[1].replace(/\\(.)/g, '$1'), f);
  for (const m of src.matchAll(/\b(?:t|tr|N_)\(\s*["`].*/g)) bad.push(`${f}: ${m[0]}`);
}
for (const [f, re] of SERVER_TEXT) for (const m of read(f).matchAll(re)) used.set(m[1] || m[2], f);
// Names of settings, shown in the level editor's lists.
for (const m of read('internal/game/validate.go').matchAll(/^var \w+ = \[\]string\{([^}]*)\}/gm)) {
  for (const [, s] of m[1].matchAll(/"(\w+)"/g)) used.set(s, 'validate.go');
}
for (const m of read('internal/game/levels.go').matchAll(/Pattern\w+ += "(\w+)"/g)) used.set(m[1], 'levels.go');

// The pages, by the same rules as readPage() in i18n.js.
for (const page of ['web/index.html', 'web/editor.html']) {
  let html = read(page).replace(/^[^]*<body[^>]*>/, '').replace(/<!--[^]*?-->|<(script|noscript)\b[^]*?<\/\1>/g, '');
  html = html.replace(/<(\w+)[^>]*translate="no"[^>]*>[^]*?<\/\1>/g, '');
  html = html.replace(/<input[^>]*translate="no"[^>]*>/g, '');
  const addHtml = (s, entities = true) => {
    if (entities) s = s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&nbsp;/g, '\u00a0')
      .replace(/&larr;/g, '←').replace(/&rarr;/g, '→').replace(/&mdash;/g, '—').replace(/&middot;/g, '·').replace(/&times;/g, '×').replace(/&hellip;/g, '…').replace(/&amp;/g, '&');
    s = s.replace(/\s+/g, ' ').trim();
    if (/\p{L}{2}/u.test(s)) used.set(s, 'index.html');
  };
  for (const m of html.matchAll(/\s(?:aria-label|title|placeholder|alt)="([^"]*)"/g)) addHtml(m[1]);
  html = html.replace(/<(\w+)[^>]*\sdata-i18n\b[^>]*>([^]*?)<\/\1>/g, (_, tag, inner) => (addHtml(inner, false), ''));
  for (const s of html.split(/<[^>]*>/)) addHtml(s);
}

test('t() and N_() get plain single-quoted strings', () => assert.deepEqual(bad, []));

test('every text has a Swedish translation', () => {
  assert.ok(used.size > 50, 'found the texts');
  assert.deepEqual([...used].filter(([k]) => !sv[k]).map(([k, f]) => `${f}: ${k}`), []);
});

test('no translation is left over', () => {
  assert.deepEqual(Object.keys(sv).filter((k) => !used.has(k)), []);
});

test('translations keep placeholders and tags', () => {
  const marks = (s) => (s.match(/\{\w+\}|<[^>]+>/g) || []).sort();
  for (const [k, v] of Object.entries(sv)) assert.deepEqual(marks(v), marks(k), k);
});

test('language: saved choice, then browser, then English', () => {
  assert.equal(pickLang('en', ['sv-SE']), 'en');
  assert.equal(pickLang('', ['sv-SE', 'en']), 'sv');
  assert.equal(pickLang('', ['de-DE', 'sv']), 'sv');
  assert.equal(pickLang(undefined, ['fr']), 'en');
});

test('every message the server fills in has a template', () => {
  const shape = (s) => s.replace(/"?%[\d.]*[a-z]"?|\{\w+\}/g, '{}');
  const known = new Set(TEMPLATES.map(shape));
  const formats = [
    ...read('internal/game/validate.go').matchAll(/add\((?:true|false), [^\n]*?(?<!field\+)"([^"\n]*%(?:[^"\n])*)"/g),
    ...read('internal/api/userlevels.go').matchAll(/Sprintf\("([^"]+)"/g),
    ...read('internal/api/server.go').matchAll(/Sprintf\("([^"]*(?:cleared|destroyed|earned|kill chain|ceiling)[^"]*)"/g),
  ].map((m) => shape(m[1]));
  assert.ok(formats.length > 20, 'found the formats');
  assert.deepEqual(formats.filter((s) => !known.has(s)), []);
});

test('server messages are recognised with names and figures in them', () => {
  assert.equal(feedText('went down on level 3 with 1,234 points on super easy - rank #2'),
    'went down on level 3 with 1,234 points on super easy - rank #2');
  assert.equal(serverText('there is no archetype called "x"'), 'there is no archetype called "x"');
  globalThis.document = { documentElement: {}, body: { matches: () => true } };
  setLang('sv');
  assert.equal(feedText('went down on level 3 with 1,234 points on super easy - rank #2'),
    'stupade på bana 3 med 1\u00a0234 poäng (superlätt) - plats 2');
  assert.equal(feedText('destroyed The Warden on level 5'), 'förstörde Vaktaren på bana 5');
  assert.equal(serverText('Asteroid is not a boss, so it cannot use the boss pattern'),
    'Asteroid är ingen boss och kan inte använda bossmönstret');
  setLang('en');
});
