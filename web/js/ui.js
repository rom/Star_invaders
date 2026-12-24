/**
 * DOM presentation layer: HUD, overlays and the side rail (leaderboard,
 * defence net, codex). The game engine never touches these nodes directly -
 * it calls into this class through its hooks.
 */

import { N_, t, locale, onLang } from './i18n.js';
import { feedText, serverText } from './servertext.js';

const $ = (id) => document.getElementById(id);

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

export const fmt = (n) => (n ?? 0).toLocaleString(locale());

const percent = (n) => t('{n}%', { n: n.toFixed(0) });

function timeAgo(iso) {
  const at = new Date(iso).getTime();
  if (!Number.isFinite(at)) return '';
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (s < 10) return t('now');
  if (s < 60) return t('{n}s', { n: s });
  if (s < 3600) return t('{n}m', { n: Math.floor(s / 60) });
  if (s < 86400) return t('{n}h', { n: Math.floor(s / 3600) });
  return t('{n}d', { n: Math.floor(s / 86400) });
}

export const waveCount = (n) => (n === 1 ? t('1 wave') : t('{n} waves', { n }));
export const playCount = (n) => (n === 1 ? t('1 play') : t('{n} plays', { n }));

function duration(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

/** The ready-made lines are sent in English; each player reads them in their own language. */
const QUICK_CHAT = [
  N_('Boss on level 12 is a wall.'),
  N_('Watch the phantoms, they cloak.'),
  N_('Good hunting, pilots.'),
];

export class UI {
  /** True on a device driven by a finger rather than a pointer. */
  static isTouch() {
    return window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  }

  constructor() {
    this.el = {
      hud: $('hud'),
      score: $('hudScore'),
      best: $('hudBest'),
      level: $('hudLevel'),
      levelName: $('hudLevelName'),
      waveFill: $('waveFill'),
      lives: $('hudLives'),
      powerups: $('hudPowerups'),
      combo: $('hudCombo'),
      bossBar: $('bossBar'),
      bossName: $('bossName'),
      bossFill: $('bossFill'),
      overlay: $('overlay'),
      toasts: $('toastStack'),
      board: $('board'),
      boardNote: $('boardNote'),
      roster: $('roster'),
      rosterCount: $('rosterCount'),
      feed: $('feed'),
      chat: $('chat'),
      levelList: $('levelList'),
      codex: $('codex'),
      codexPowerups: $('codexPowerups'),
      statOnline: $('statOnline'),
      statGames: $('statGames'),
      statKills: $('statKills'),
      statBest: $('statBest'),
      statWins: $('statWins'),
      touch: $('touch'),
      btnMute: $('btnMute'),
      btnFull: $('btnFull'),
    };
    this.lastHud = {};
    this.cleared = new Set();
    this.tierNames = {};
    /** What was drawn last, by method name, to draw it in another language. */
    this.drawn = new Map();
    this._bindTabs();
    onLang(() => {
      this.lastHud = {};
      for (const [method, args] of this.drawn) this[method](...args);
    });
  }

  _bindTabs() {
    const tabs = Array.from(document.querySelectorAll('.tab'));
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        tabs.forEach((other) => {
          const on = other === tab;
          other.classList.toggle('is-active', on);
          other.setAttribute('aria-selected', String(on));
        });
        document.querySelectorAll('.tab-panel').forEach((p) => {
          p.classList.toggle('is-active', p.id === `panel-${tab.dataset.tab}`);
        });
      });
    });
  }

  /* ------------------------------------------------------------------ HUD */

  renderHud(d) {
    this.drawn.set('renderHud', [d]);
    const e = this.el;
    if (d.score !== this.lastHud.score) e.score.textContent = fmt(d.score);
    if (d.best !== this.lastHud.best) e.best.textContent = fmt(d.best);
    if (d.level !== this.lastHud.level || d.levelCount !== this.lastHud.levelCount) {
      e.level.textContent = t('level {n} / {count}', { n: d.level, count: d.levelCount });
    }
    if (d.levelName !== this.lastHud.levelName) e.levelName.textContent = t(d.levelName || 'standby');

    const pct = d.total > 0 ? Math.max(0, Math.min(100, (d.remaining / d.total) * 100)) : 0;
    e.waveFill.style.width = `${pct}%`;

    if (d.lives !== this.lastHud.lives || d.bombs !== this.lastHud.bombs || d.shield !== this.lastHud.shield) {
      const icons = [];
      for (let i = 0; i < Math.max(0, Math.min(9, d.lives)); i++) icons.push('<span class="life-icon"></span>');
      if (d.lives > 9) icons.push(`<span class="hud-k">x${d.lives}</span>`);
      let extra = '';
      if (d.bombs > 0) extra += `<span class="pw" style="color:#b5179e">B x${d.bombs}</span>`;
      if (d.shield) extra += `<span class="pw" style="color:#4cc9f0">${t('shield')}</span>`;
      e.lives.innerHTML = icons.join('') + extra;
    }

    const key = d.powerups.map((p) => `${p.id}:${Math.ceil(p.remain)}`).join(',');
    if (key !== this.lastHud.pwKey) {
      e.powerups.innerHTML = d.powerups.map((p) => {
        const w = Math.max(0, Math.min(100, (p.remain / (p.duration || 15)) * 100));
        return `<span class="pw" style="color:${esc(p.color)}">${esc(p.glyph)}<span class="pw-bar"><i style="width:${w}%"></i></span></span>`;
      }).join('');
      this.lastHud.pwKey = key;
    }

    const mult = 1 + Math.min(7, Math.floor(d.combo / 3));
    e.combo.textContent = d.combo > 2 ? t('{n} chain x{mult}', { n: d.combo, mult }) : '';

    if (d.boss) {
      e.bossBar.hidden = false;
      e.bossName.textContent = t(d.boss.name);
      e.bossFill.style.width = `${Math.max(0, (d.boss.hp / d.boss.maxHp) * 100)}%`;
    } else if (!e.bossBar.hidden) {
      e.bossBar.hidden = true;
    }

    this.lastHud = { ...this.lastHud, ...d };
  }

  toast(text, kind = 'ok') {
    const node = document.createElement('div');
    node.className = `toast${kind === 'ok' ? '' : ` ${kind}`}`;
    node.textContent = text;
    this.el.toasts.appendChild(node);
    setTimeout(() => node.remove(), 2400);
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
  }

  /* -------------------------------------------------------------- overlay */

  hideOverlay() {
    this.el.overlay.classList.remove('show');
    this.el.overlay.innerHTML = '';
  }

  showOverlay(html) {
    this.el.overlay.innerHTML = `<div class="panel">${html}</div>`;
    this.el.overlay.classList.add('show');
    this.el.overlay.scrollTop = 0;
  }

  menu({ name, best, online, top, levelCount, canResume, difficulties, difficulty, bossLevels }) {
    const leaders = top.slice(0, 3).map((s, i) => `<span>#${i + 1} ${esc(s.name)} ${fmt(s.score)}</span>`).join('');
    const tiers = (difficulties || []).map((d) => `
      <button type="button" class="tier${d.id === difficulty ? ' on' : ''}" data-tier="${esc(d.id)}"
              title="${esc(t(d.blurb))}">${esc(t(d.name))}</button>`).join('');
    const chosen = (difficulties || []).find((d) => d.id === difficulty);
    this.showOverlay(`
      <h2>Star Invaders</h2>
      <p class="tagline">${t('{n} levels of aliens, armour and unidentified rocks.', { n: levelCount })}</p>
      <p>${t('Hold the line at the bottom of the screen. Every attacker in a level must be destroyed before the next one unlocks. Bosses wait on levels {levels}.', { levels: esc(bossLevels) })}</p>
      <div class="name-row">
        <label for="pilotName">${t('pilot')}</label>
        <input id="pilotName" maxlength="14" value="${esc(name)}" autocomplete="off" spellcheck="false">
      </div>
      <div class="tiers" role="group" aria-label="${t('Difficulty')}">${tiers}</div>
      <p class="hint tier-blurb">${esc(chosen ? t(chosen.blurb) : '')}</p>
      <div class="actions">
        <button class="btn primary" id="btnStart" type="button">${canResume ? t('New sortie') : t('Launch')}</button>
        <button class="btn ghost" id="btnPractice" type="button">${t('Level select')}</button>
        <button class="btn ghost" id="btnCommunity" type="button">${t('Community levels')}</button>
      </div>
      <p class="hint">${UI.isTouch()
        ? t('tap the pads beside the field, or drag the field to fly')
        : `<kbd>&larr;</kbd><kbd>&rarr;</kbd> ${t('move')} &middot; <kbd>${t('Space')}</kbd> ${t('fire')} &middot; <kbd>B</kbd> ${t('bomb')} &middot; <kbd>P</kbd> ${t('pause')} &middot; ${t('drag the screen to fly')}`}</p>
      ${best ? `<p class="hint">${t('your best: {score}', { score: fmt(best) })}</p>` : ''}
      ${leaders ? `<div class="roster-mini">${leaders}</div>` : ''}
      <p class="hint">${online === 1 ? t('1 pilot on the defence net') : t('{n} pilots on the defence net', { n: online })}</p>
    `);
    const input = $('pilotName');
    if (input) {
      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); $('btnStart')?.click(); }
      });
    }
  }

  levelSelect({ levels, unlocked, difficultyName }) {
    const items = levels.map((lv) => {
      const locked = lv.number > unlocked;
      return `<button class="btn ${locked ? 'ghost' : ''}" data-level="${lv.number}" ${locked ? 'disabled' : ''}
        type="button" style="justify-content:flex-start;text-align:left">
        ${String(lv.number).padStart(2, '0')} ${esc(t(lv.name))}${lv.boss ? ' *' : ''}
      </button>`;
    }).join('');
    this.showOverlay(`
      <h2>${t('Level select')}</h2>
      <p>${t('Levels unlock as you clear them. Scores from a mid-campaign start still count.')}${difficultyName ? ` ${t('Playing on <b>{tier}</b>.', { tier: esc(t(difficultyName)) })}` : ''}</p>
      <div class="actions" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));width:100%">${items}</div>
      <div class="actions"><button class="btn ghost" id="btnBackMenu" type="button">${t('Back')}</button></div>
    `);
  }

  community({ levels, total }) {
    const items = levels.length
      ? levels.map((e) => `<button class="btn" data-community="${esc(e.id)}" type="button"
          style="justify-content:flex-start;text-align:left">
          ${esc(e.level.name)}
          <small style="color:var(--ink-dim);display:block;font-size:0.72em">
            ${esc(e.author)} &middot; ${waveCount(e.level.waves.length)} &middot; ${playCount(e.plays)}
          </small>
        </button>`).join('')
      : '';
    this.showOverlay(`
      <h2>${t('Community levels')}</h2>
      <p>${total === 1 ? t('1 level built in the editor.') : total ? t('{n} levels built in the editor.', { n: fmt(total) }) : t('Nobody has published a level yet.')}
         ${t('Scores from these are not ranked, because the leaderboard is scored against the campaign.')}</p>
      ${items ? `<div class="actions" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));width:100%">${items}</div>` : ''}
      <div class="actions">
        <a class="btn primary" href="/editor.html">${t('Build one')}</a>
        <button class="btn ghost" id="btnBackMenu" type="button">${t('Back')}</button>
      </div>
    `);
  }

  customResult({ victory, levelName, author, score, kills, accuracy, duration: dur }) {
    this.showOverlay(`
      <h2 class="${victory ? 'win' : 'bad'}">${victory ? t('Level cleared') : t('Shot down')}</h2>
      <p class="tagline">${esc(levelName)}${author ? ` &middot; ${t('built by {name}', { name: esc(author) })}` : ''}</p>
      <dl class="scorecard">
        <div><dt>${t('score')}</dt><dd>${fmt(score)}</dd></div>
        <div><dt>${t('kills')}</dt><dd>${fmt(kills)}</dd></div>
        <div><dt>${t('accuracy')}</dt><dd>${percent(accuracy)}</dd></div>
        <div><dt>${t('time')}</dt><dd>${duration(dur)}</dd></div>
      </dl>
      <p class="hint">${t('community levels are not ranked on the leaderboard')}</p>
      <div class="actions">
        <button class="btn primary" id="btnRetry" type="button">${t('Run it again')}</button>
        <button class="btn ghost" id="btnMenu" type="button">${t('Main screen')}</button>
      </div>
    `);
  }

  intro({ level, number, levelCount, threats, lives, score }) {
    const list = threats.map((a) => `
      <span class="threat"><i style="background:${esc(a.color)}"></i>
      <b>${esc(t(a.name))}</b><em>${a.count ? `x${a.count}` : t('hazard')}</em></span>`).join('');
    this.showOverlay(`
      <span class="level-badge">${t('level {n} of {count}', { n: number, count: levelCount })}</span>
      <h2>${esc(t(level.name))}</h2>
      <p class="tagline">${esc(t(level.tagline))}</p>
      <div class="threat-list">${list}</div>
      <p class="hint">${t('hulls {n}', { n: lives })} &middot; ${t('score {n}', { n: fmt(score) })} &middot; ${t('stand by')}</p>
    `);
  }

  levelClear({ level, levelName, clearBonus, lifeBonus, perfect, score, isLast, countdown }) {
    this.showOverlay(`
      <span class="level-badge">${t('level {n} cleared', { n: level })}</span>
      <h2>${esc(t(levelName))}</h2>
      <dl class="scorecard">
        <div><dt>${t('clear bonus')}</dt><dd>${fmt(clearBonus)}</dd></div>
        <div><dt>${t('hull bonus')}</dt><dd>${fmt(lifeBonus)}</dd></div>
        ${perfect ? `<div><dt>${t('flawless')}</dt><dd>${fmt(perfect)}</dd></div>` : ''}
        <div><dt>${t('score')}</dt><dd>${fmt(score)}</dd></div>
      </dl>
      <div class="actions">
        <button class="btn primary" id="btnNext" type="button">${isLast ? t('Final assault') : t('Next level ({n})', { n: countdown })}</button>
      </div>
    `);
  }

  paused() {
    this.showOverlay(`
      <h2>${t('Paused')}</h2>
      <p>${t('The invasion is politely waiting.')}</p>
      <div class="actions">
        <button class="btn primary" id="btnResume" type="button">${t('Resume')}</button>
        <button class="btn ghost" id="btnAbandon" type="button">${t('Abandon sortie')}</button>
      </div>
      ${UI.isTouch() ? '' : `<p class="hint">${t('press <kbd>P</kbd> to resume')}</p>`}
    `);
  }

  gameEnd({ victory, reason, score, level, kills, accuracy, bestCombo, duration: dur, rank, submitState, levelName, difficultyName }) {
    const rankLine = submitState === 'pending'
      ? `<p class="hint">${t('reporting to the defence net…')}</p>`
      : submitState === 'ok'
        ? `<p class="tagline">${t('global rank #{rank}', { rank })}</p>`
        : `<p class="hint">${esc(serverText(submitState))}</p>`;
    this.showOverlay(`
      <h2 class="${victory ? 'win' : 'bad'}">${victory ? t('Campaign complete') : t('Game over')}</h2>
      <p class="tagline">${victory
        ? t('Twelve levels, one gunship. The void is quiet again.')
        : reason === 'overrun'
          ? t('The line was overrun on level {n} - {name}.', { n: level, name: esc(t(levelName)) })
          : t('Hull lost on level {n} - {name}.', { n: level, name: esc(t(levelName)) })}</p>
      <dl class="scorecard">
        <div><dt>${t('score')}</dt><dd>${fmt(score)}</dd></div>
        <div><dt>${t('level')}</dt><dd>${level}</dd></div>
        <div><dt>${t('kills')}</dt><dd>${fmt(kills)}</dd></div>
        <div><dt>${t('accuracy')}</dt><dd>${percent(accuracy)}</dd></div>
        <div><dt>${t('best chain')}</dt><dd>${bestCombo}</dd></div>
        <div><dt>${t('time')}</dt><dd>${duration(dur)}</dd></div>
        ${difficultyName ? `<div><dt>${t('difficulty')}</dt><dd class="small">${esc(t(difficultyName))}</dd></div>` : ''}
      </dl>
      ${rankLine}
      <div class="actions">
        <button class="btn primary" id="btnRetry" type="button">${t('Fly again')}</button>
        <button class="btn ghost" id="btnMenu" type="button">${t('Main screen')}</button>
      </div>
      ${UI.isTouch() ? '' : `<p class="hint">${t('press <kbd>Enter</kbd> to fly again')}</p>`}
    `);
  }

  /* ----------------------------------------------------------------- rail */

  /**
   * @param {object} s stats payload
   * @param {number|null} liveOnline authoritative count from the open stream;
   *   a REST stats snapshot can race the SSE handshake and report 0.
   */
  renderStats(s, liveOnline = null) {
    if (!s) return;
    this.drawn.set('renderStats', [s, liveOnline]);
    this.el.statOnline.textContent = fmt(liveOnline ?? s.online);
    this.el.statGames.textContent = fmt(s.gamesPlayed);
    this.el.statKills.textContent = fmt(s.totalKills);
    this.el.statBest.textContent = s.bestScore ? `${fmt(s.bestScore)}` : '0';
    this.el.statWins.textContent = fmt(s.victories);
    if (s.bestName) this.el.statBest.title = t('held by {name}', { name: s.bestName });
  }

  renderLeaderboard(scores, { myId = null, total = 0, offline = false } = {}) {
    this.drawn.set('renderLeaderboard', [scores, { myId, total, offline }]);
    if (!scores || scores.length === 0) {
      this.el.board.innerHTML = `<li class="board-empty">${offline
        ? t('leaderboard unreachable - playing offline')
        : t('no runs recorded yet. be the first.')}</li>`;
      this.el.boardNote.textContent = '';
      return;
    }
    this.el.board.innerHTML = scores.map((s, i) => `
      <li class="${s.id === myId ? 'me' : ''}">
        <span class="rk">${String(i + 1).padStart(2, '0')}</span>
        <span class="nm">${esc(s.name)}${s.victory ? ' <span class="won">*</span>' : ''}
          <small>${t('lv {n}', { n: s.level })}${s.difficulty && s.difficulty !== 'normal' ? ` &middot; <span class="tier-tag">${esc(t(this.tierNames[s.difficulty] || s.difficulty))}</span>` : ''} &middot; ${t('{n} kills', { n: fmt(s.kills) })} &middot; ${percent(s.accuracy)} &middot; ${timeAgo(s.createdAt)}</small>
        </span>
        <span class="sc">${fmt(s.score)}</span>
      </li>`).join('');
    this.el.boardNote.textContent =
      `${total === 1 ? t('1 run recorded.') : t('{n} runs recorded.', { n: fmt(total) })} ${t('* = campaign completed.')}`;
  }

  renderRoster(players, selfId) {
    this.drawn.set('renderRoster', [players, selfId]);
    this.el.rosterCount.textContent = String(players.length);
    if (players.length === 0) {
      this.el.roster.innerHTML = `<li class="muted">${t('nobody else is flying right now')}</li>`;
      return;
    }
    this.el.roster.innerHTML = players.slice(0, 40).map((p) => `
      <li class="${p.id === selfId ? 'self' : ''}">
        <span class="dot ${esc(p.status)}"></span>
        <span class="nm">${esc(p.name)}${p.id === selfId ? ` ${t('(you)')}` : ''}</span>
        ${p.level ? `<span class="lv">${t('lv{n}', { n: p.level })}</span>` : ''}
        <span class="sc">${fmt(p.score)}</span>
      </li>`).join('');
  }

  renderFeed(items) {
    this.drawn.set('renderFeed', [items]);
    if (!items || items.length === 0) {
      this.el.feed.innerHTML = `<li class="muted">${t('no traffic yet')}</li>`;
      return;
    }
    const recent = items.slice(-16).reverse();
    this.el.feed.innerHTML = recent.map((f) => `
      <li class="kind-${esc(f.kind)}">
        <span class="who">${esc(f.name)}</span> ${esc(feedText(f.text))}
        <span class="t">${timeAgo(f.at)}</span>
      </li>`).join('');
  }

  renderChat(items) {
    this.drawn.set('renderChat', [items]);
    const recent = (items || []).slice(-30);
    if (recent.length === 0) {
      this.el.chat.innerHTML = `<li class="muted">${t('channel is quiet')}</li>`;
      return;
    }
    this.el.chat.innerHTML = recent.map((c) => `
      <li><span class="who">${esc(c.name)}:</span> ${esc(QUICK_CHAT.includes(c.text) ? t(c.text) : c.text)} <span class="t">${timeAgo(c.at)}</span></li>
    `).join('');
    this.el.chat.scrollTop = this.el.chat.scrollHeight;
  }

  renderLevels(levels, currentLevel = 0) {
    this.drawn.set('renderLevels', [levels, currentLevel]);
    this.el.levelList.innerHTML = levels.map((lv) => `
      <li class="${lv.boss ? 'boss' : ''} ${this.cleared.has(lv.number) ? 'cleared' : ''} ${lv.number === currentLevel ? 'current' : ''}">
        <span class="n">${String(lv.number).padStart(2, '0')}</span>
        <span><b>${esc(t(lv.name))}</b><em>${esc(t(lv.tagline))}</em></span>
      </li>`).join('');
  }

  markCleared(n) {
    this.cleared.add(n);
  }

  renderCodex(campaign) {
    this.drawn.set('renderCodex', [campaign]);
    const order = ['alien', 'boss', 'object'];
    const list = Object.values(campaign.archetypes).sort((a, b) => {
      const d = order.indexOf(a.kind) - order.indexOf(b.kind);
      return d !== 0 ? d : a.score - b.score;
    });
    this.el.codex.innerHTML = list.map((a) => `
      <li>
        <i style="background:${esc(a.color)}"></i>
        <span><b>${esc(t(a.name))} <span class="hp">${t('{n} hp', { n: a.hp })} &middot; ${t('{n} pts', { n: fmt(a.score) })}${a.kind === 'object' ? ` &middot; ${t('hazard')}` : ''}${a.kind === 'boss' ? ` &middot; ${t('boss')}` : ''}</span></b>
        <em>${esc(t(a.codex))}</em></span>
      </li>`).join('');
    this.el.codexPowerups.innerHTML = campaign.powerups.map((p) => `
      <li>
        <i style="background:${esc(p.color)}"></i>
        <span><b>${esc(t(p.name))} <span class="hp">${p.duration ? t('{n}s', { n: p.duration }) : t('instant')}</span></b>
        <em>${esc(t(p.blurb))}</em></span>
      </li>`).join('');
  }

  setHudVisible(show) {
    this.el.hud.classList.toggle('is-idle', !show);
    this.el.hud.setAttribute('aria-hidden', show ? 'false' : 'true');
  }

  setMuted(muted) {
    this.drawn.set('setMuted', [muted]);
    const b = this.el.btnMute;
    b.setAttribute('aria-pressed', String(muted));
    b.querySelector('.lbl').textContent = muted ? t('muted') : t('sound on');
    b.querySelector('.ico').innerHTML = muted ? '&#128263;' : '&#9834;';
  }

  showTouch(show) {
    this.el.touch.hidden = !show;
  }
}
