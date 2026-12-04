'use strict';
// GameVault renderer. Sections: helpers, state, views, actions, edit mode, init.

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const ICONS = {
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.2l7.8-7.7 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  back: '<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>',
  library: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.2"/><circle cx="16" cy="8" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="8" cy="16" r="1.2"/><circle cx="16" cy="16" r="1.2"/>',
  pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>',
  next: '<polygon points="5 4 15 12 5 20 5 4"/><path d="M19 5v14"/>',
  prev: '<polygon points="19 20 9 12 19 4 19 20"/><path d="M5 19V5"/>'
};
const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" fill="${n === 'play' || n === 'pause' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[n]}</svg>`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const cssUrl = (u) => `url('${String(u).replace(/'/g, '%27').replace(/"/g, '%22')}')`;
const hue = (t) => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
const ago = (t) => {
  if (!t) return 'Never';
  const d = (Date.now() - t) / 1000;
  if (d < 60) return 'Just now';
  if (d < 3600) return Math.floor(d / 60) + ' min ago';
  if (d < 86400) return Math.floor(d / 3600) + ' h ago';
  return new Date(t).toLocaleDateString();
};
const hexToRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
function hslToRgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255));
}
const isVideo = (u) => /\.(mp4|webm|mov|m4v|ogv)(\?|$)/i.test(String(u));
const mediaEl = (u) => (isVideo(u) ? `<video src="${esc(u)}" autoplay loop muted playsinline></video>` : `<img src="${esc(u)}" alt="">`);
const toHex = (rgb) => '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const TAGLINES = ['Press start.', 'Ready player one.', 'Your next obsession is loading.', 'One more game won’t hurt.', 'Respawn point reached.', 'The backlog is calling.', 'Insert coin to continue.', 'Achievement unlocked: opened the launcher.'];
let tagline = pickOne(TAGLINES);

/* ---------- state ---------- */
const DEFAULTS = {
  games: [],
  collections: [],
  settings: {
    accent: '#6c5ce7', bg: '', bgDim: 0.7, animations: true, minimizeOnLaunch: false,
    layout: 'grid', cardSize: 180, sidebarWidth: 230, texts: [], images: [],
    accentMode: 'static', rgbSpeed: 5, borderMode: 'off', borderColor: '#6c5ce7', borderColor2: '#00d4ff',
    borderWidth: 3, cardRadius: 14, borderCards: true, borderWindow: false,
    sfxEnabled: true, sfxVolume: 0.5, customSounds: {},
    musicEnabled: false, musicVolume: 0.4, musicShuffle: false, musicPauseOnLaunch: true, musicTracks: []
  }
};
let state = structuredClone(DEFAULTS);
const ui = { page: 'library', prev: 'library', gameId: null, colId: null, query: '', edit: false };
const get = (id) => state.games.find((g) => g.id === id);
const colById = (id) => state.collections.find((c) => c.id === id);

let saveTimer;
function save(now) {
  clearTimeout(saveTimer);
  if (now) return vault.save(state);
  saveTimer = setTimeout(() => vault.save(state), 250);
}
window.addEventListener('beforeunload', () => vault.save(state));

function applySettings() {
  const s = state.settings, r = document.documentElement.style;
  if (!(s.accentMode === 'rainbow' && s.animations)) { // rainbow mode drives the accent itself
    r.setProperty('--accent', s.accent);
    r.setProperty('--accent-rgb', hexToRgb(s.accent).join(','));
  }
  r.setProperty('--bw', s.borderWidth + 'px'); r.setProperty('--cr', s.cardRadius + 'px');
  r.setProperty('--bcol', s.borderColor); r.setProperty('--bcol2', s.borderColor2);
  r.setProperty('--rgb-dur', 18 / s.rgbSpeed + 's');
  r.setProperty('--card-w', s.cardSize + 'px');
  r.setProperty('--side-w', s.sidebarWidth + 'px');
  const bgEl = $('#bg');
  if (bgEl.dataset.src !== s.bg) { // image, GIF or video background; only rebuilt when it changes
    bgEl.dataset.src = s.bg;
    bgEl.style.backgroundImage = s.bg && !isVideo(s.bg) ? cssUrl(s.bg) : 'none';
    bgEl.innerHTML = s.bg && isVideo(s.bg) ? mediaEl(s.bg) : '';
  }
  bgEl.querySelectorAll('video').forEach((v) => (s.animations ? v.play().catch(() => {}) : v.pause()));
  $('#bgDim').style.opacity = s.bg ? s.bgDim : 0;
  document.body.classList.toggle('no-anim', !s.animations);
  const cl = document.body.classList, on = s.borderMode !== 'off';
  cl.toggle('b-cards', on && s.borderCards); cl.toggle('b-window', on && s.borderWindow);
  ['solid', 'gradient', 'rainbow', 'pulse'].forEach((m) => cl.toggle('bm-' + m, s.borderMode === m));
  syncRgb(); syncAudio();
}

// Rainbow accent: slowly cycles the accent color (stops when animations are off)
let rgbTimer = null, hueNow = 0;
function syncRgb() {
  const want = state.settings.accentMode === 'rainbow' && state.settings.animations;
  if (want && !rgbTimer) {
    rgbTimer = setInterval(() => {
      hueNow = (hueNow + state.settings.rgbSpeed) % 360;
      const [r, g, b] = hslToRgb(hueNow, 0.8, 0.62), st = document.documentElement.style;
      st.setProperty('--accent', `rgb(${r},${g},${b})`); st.setProperty('--accent-rgb', `${r},${g},${b}`);
    }, 50);
  } else if (!want && rgbTimer) { clearInterval(rgbTimer); rgbTimer = null; }
}

/* ---------- views ---------- */
function coverArt(g) {
  return g.cover ? '' : `<div class="ph">${g.icon ? `<img src="${esc(g.icon)}">` : `<span>${esc(g.title.slice(0, 1).toUpperCase())}</span>`}</div>`;
}
const coverBg = (g) => (g.cover ? `background-image:${cssUrl(g.cover)}` : '');

function cardHtml(g, i) {
  return `<article class="card" data-act="open" data-id="${g.id}" style="--i:${Math.min(i, 24)}">
    <div class="cover" style="--h:${hue(g.title)};${coverBg(g)}">${coverArt(g)}
      <button class="fab fav ${g.favorite ? 'on' : ''}" data-act="fav" data-id="${g.id}" title="Favorite">${ic('heart')}</button>
      <button class="fab edit" data-act="edit" data-id="${g.id}" title="Edit game">${ic('edit')}</button>
      <button class="playfab" data-act="play" data-id="${g.id}" title="Play">${ic('play')}</button>
      <button class="qc" data-act="quickcover" data-id="${g.id}">Change cover</button>
    </div>
    <div class="meta"><h3>${esc(g.title)}</h3><small>${g.lastPlayed ? 'Played ' + ago(g.lastPlayed) : 'Not played yet'}</small></div>
    <div class="row-actions">
      <button class="btn sm primary" data-act="play" data-id="${g.id}">${ic('play')} Play</button>
      <button class="btn sm fav ${g.favorite ? 'on' : ''}" data-act="fav" data-id="${g.id}">${ic('heart')}</button>
      <button class="btn sm" data-act="edit" data-id="${g.id}">${ic('edit')}</button>
    </div>
  </article>`;
}

function overlayHtml() {
  const s = state.settings;
  const tools = (extra) => `<div class="ov-tools"><span class="ov-handle" title="Drag to move">✥</span>${extra}<button data-act="ov-del" title="Delete">${ic('x')}</button></div>`;
  return s.images.map((i) => `<div class="ov ov-img" data-ov="images" data-id="${i.id}" style="left:${i.x}px;top:${i.y}px;width:${i.w}px">
      ${mediaEl(i.src)}${tools('')}<span class="resize" title="Drag to resize"></span></div>`).join('')
    + s.texts.map((t) => `<div class="ov ov-text" data-ov="texts" data-id="${t.id}" style="left:${t.x}px;top:${t.y}px;font-size:${t.size}px;color:${t.color}">
      <div class="ov-txt" ${ui.edit ? 'contenteditable="true"' : ''} spellcheck="false">${esc(t.text)}</div>
      ${tools(`<button data-act="ov-smaller">A−</button><button data-act="ov-bigger">A+</button><input type="color" data-ovcolor value="${t.color}">`)}</div>`).join('');
}

function libraryView(pg) {
  const fav = pg === 'favorites', col = pg === 'collection', c = col && colById(ui.colId);
  const q = ui.query.trim().toLowerCase();
  const list = state.games.filter((g) => (!fav || g.favorite) && (!col || (g.collections || []).includes(ui.colId))
    && (!q || g.title.toLowerCase().includes(q)));
  let h = `<div class="page-head head-row"><div><h1>${col ? esc(c.name) : fav ? 'Favorites' : 'Library'}</h1>
    <p class="sub">${list.length} game${list.length === 1 ? '' : 's'}${q ? ` matching “${esc(ui.query)}”` : ''}</p>${pg === 'library' ? `<p class="tag" data-act="tagline" title="Click for another">${esc(tagline)}</p>` : ''}</div>
    ${col ? `<div class="row"><button class="btn sm" data-act="rename-col">${ic('edit')} Rename</button><button class="btn sm danger" data-act="delete-col">${ic('trash')} Delete</button></div>` : ''}</div>`;
  if (!list.length) {
    const none = state.games.length === 0;
    h += `<div class="empty"><div class="big">${ic(none ? 'plus' : q ? 'search' : fav ? 'heart' : col ? 'folder' : 'plus')}</div>
      <h2>${q ? 'No games match your search' : col ? 'This collection is empty' : fav ? 'No favorites yet' : 'Your library is empty'}</h2>
      <p>${q ? 'Try a different name.' : col ? 'Open a game’s Edit dialog to add it here, or add a new game while viewing this collection.' : fav ? 'Click the heart on a game to pin it here.' : 'Add a game’s .exe file to get started.'}</p>
      ${none || col ? `<button class="btn primary" data-act="add">${ic('plus')} Add Game</button>` : ''}</div>`;
  } else {
    h += `<div class="games layout-${state.settings.layout}">${list.map(cardHtml).join('')}</div>`;
  }
  return h + (pg === 'library' ? overlayHtml() : '');
}

function detailsView() {
  const g = get(ui.gameId), bg = g.background || g.cover;
  return `<div class="details" style="--h:${hue(g.title)}">
    ${g.background && isVideo(g.background) ? `<video class="d-bg" src="${esc(g.background)}" autoplay loop muted playsinline></video>`
      : `<div class="d-bg ${g.background ? '' : 'blur'}" style="${bg ? 'background-image:' + cssUrl(bg) : ''}"></div>`}<div class="d-fade"></div>
    <button class="btn back" data-act="back">${ic('back')} Back</button>
    <div class="d-body">
      <div class="d-cover" style="${coverBg(g)}">${coverArt(g)}</div>
      <div class="d-info">
        <h1>${esc(g.title)}</h1>
        <div class="stats"><div><b>${ago(g.lastPlayed)}</b>Last played</div><div><b>${g.playCount || 0}</b>Times launched</div><div><b>${new Date(g.addedAt).toLocaleDateString()}</b>Added</div></div>
        <p class="desc">${g.description ? esc(g.description) : 'No description yet. Choose Edit to add one.'}</p>
        <div class="d-actions">
          <button class="btn play-big" data-act="play" data-id="${g.id}">${ic('play')} Play</button>
          <button class="btn fav ${g.favorite ? 'on' : ''}" data-act="fav" data-id="${g.id}">${ic('heart')} ${g.favorite ? 'Favorited' : 'Favorite'}</button>
          <button class="btn" data-act="edit" data-id="${g.id}">${ic('edit')} Edit</button>
          <button class="btn" data-act="reveal" data-id="${g.id}">${ic('folder')} Show in folder</button>
          <button class="btn danger" data-act="remove" data-id="${g.id}">${ic('trash')} Remove</button>
        </div>
        <div class="path">${esc(g.exe)}</div>
      </div>
    </div></div>`;
}

function settingsView() {
  const s = state.settings;
  const sw = (key, on) => `<label class="switch"><input type="checkbox" data-set="${key}" ${on ? 'checked' : ''}><span></span></label>`;
  return `<div class="page-head"><h1>Settings</h1></div><div class="settings">
    <section class="set-card"><h3>Appearance</h3>
      <div class="row-set"><div><b>Accent color</b><small>Used for buttons, glows and highlights</small></div><input type="color" data-set="accent" value="${s.accent}"></div>
      <div class="row-set"><div><b>Launcher background</b><small>${s.bg ? 'Custom image in use' : 'Default'}</small></div>
        <div class="row"><button class="btn" data-act="pick-bg">Choose image or video</button><button class="btn ghost" data-act="clear-bg">Remove</button></div></div>
      <div class="row-set"><div><b>Animations</b><small>Turn off for instant transitions</small></div>${sw('animations', s.animations)}</div>
    </section>
    <section class="set-card"><h3>Launching</h3>
      <div class="row-set"><div><b>Minimize GameVault when a game starts</b></div>${sw('minimizeOnLaunch', s.minimizeOnLaunch)}</div>
    </section>
    <section class="set-card"><h3>Sound effects</h3>
      <div class="row-set"><div><b>Sound effects</b><small>Clicks, hovers, launching and more</small></div>${sw('sfxEnabled', s.sfxEnabled)}</div>
      <div class="row-set"><div><b>Volume</b></div><input type="range" min="0" max="1" step="0.05" data-set="sfxVolume" value="${s.sfxVolume}" style="width:180px"></div>
      ${SFX_EVENTS.map(([ev, label]) => `<div class="row-set"><div><b>${label}</b><small>${s.customSounds[ev] ? esc(s.customSounds[ev].name) : 'Built-in sound'}</small></div>
        <div class="row"><button class="btn sm" data-act="sfx-preview" data-ev="${ev}">Play</button><button class="btn sm" data-act="sfx-pick" data-ev="${ev}">Choose file</button>
        <button class="btn sm ghost" data-act="sfx-reset" data-ev="${ev}">Reset</button></div></div>`).join('')}
    </section>
    <section class="set-card"><h3>Background music</h3>
      <div class="row-set"><div><b>Play background music</b><small>Plays your songs in order while GameVault is open</small></div>${sw('musicEnabled', s.musicEnabled)}</div>
      <div class="row-set"><div><b>Volume</b></div><input type="range" min="0" max="1" step="0.05" data-set="musicVolume" value="${s.musicVolume}" style="width:180px"></div>
      <div class="row-set"><div><b>Shuffle</b></div>${sw('musicShuffle', s.musicShuffle)}</div>
      <div class="row-set"><div><b>Pause when a game starts</b><small>Resumes when you return to GameVault</small></div>${sw('musicPauseOnLaunch', s.musicPauseOnLaunch)}</div>
      <div class="tracks">${s.musicTracks.length ? s.musicTracks.map((t) => `<div class="track"><span class="nm">${esc(t.name)}</span><button class="mini" data-act="track-del" data-id="${t.id}" title="Remove">${ic('x')}</button></div>`).join('')
        : '<small class="muted">No songs yet. Add MP3, WAV, OGG, M4A or FLAC files.</small>'}</div>
      <div class="row"><button class="btn" data-act="add-tracks">${ic('plus')} Add songs</button></div>
    </section>
    <section class="set-card"><h3>Data</h3>
      <div><small class="muted">Your library and settings are saved here:</small><div id="dataPath"></div></div>
      <div class="row"><button class="btn danger" data-act="reset-look">Reset customization</button></div>
    </section></div>`;
}

function render(transition) {
  if (ui.page === 'details' && !get(ui.gameId)) ui.page = 'library';
  if (ui.page === 'collection' && !colById(ui.colId)) ui.page = 'library';
  const page = $('#page'), pg = ui.page, scroll = page.scrollTop, cur = pg === 'details' ? ui.prev : pg;
  $('#colList').innerHTML = state.collections.map((c) => `<button class="nav sub" data-act="nav-col" data-col="${c.id}" data-id="${c.id}">${ic('folder')}
    <span class="nm">${esc(c.name)}</span><span class="cnt">${state.games.filter((g) => (g.collections || []).includes(c.id)).length}</span></button>`).join('');
  document.querySelectorAll('.nav').forEach((b) => b.classList.toggle('active', b.dataset.col ? cur === 'collection' && b.dataset.col === ui.colId : b.dataset.page === cur));
  $('#count').textContent = `${state.games.length} game${state.games.length === 1 ? '' : 's'}`;
  page.className = 'page ' + pg;
  page.innerHTML = pg === 'details' ? detailsView() : pg === 'settings' ? settingsView() : libraryView(pg);
  if (transition) { page.scrollTop = 0; void page.offsetWidth; page.classList.add('enter'); } else page.scrollTop = scroll;
  if (!state.settings.animations) page.querySelectorAll('video').forEach((v) => v.pause());
  if (pg === 'settings') vault.dataPath().then((p) => { const el = $('#dataPath'); if (el) el.textContent = p; });
}
function go(page, gameId = null) { sfx(page === 'details' ? 'open' : 'navigate'); ui.page = page; ui.gameId = gameId; render(true); }

/* ---------- toasts and modals ---------- */
function toast(msg, type = 'ok') {
  if (type === 'error') sfx('error');
  const t = document.createElement('div');
  t.className = 'toast ' + type; t.textContent = msg; $('#toasts').append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 3500);
}
function openModal(html) {
  const root = $('#modalRoot');
  root.innerHTML = `<div class="backdrop"><div class="modal">${html}</div></div>`;
  const b = root.firstElementChild;
  b.addEventListener('mousedown', (e) => { if (e.target === b) closeModal(); });
  return b.firstElementChild;
}
function closeModal(now) {
  const root = $('#modalRoot'), b = root.firstElementChild;
  if (!b) return;
  if (now || !state.settings.animations) { root.innerHTML = ''; return; }
  b.classList.add('out');
  setTimeout(() => { if (b.isConnected) root.innerHTML = ''; }, 180);
}
function confirmModal(title, text, okLabel, onOk) {
  const m = openModal(`<h2>${title}</h2><p class="muted">${text}</p>
    <div class="modal-actions"><span class="spacer"></span><button class="btn" data-m="cancel">Cancel</button><button class="btn danger-fill" data-m="ok">${okLabel}</button></div>`);
  m.addEventListener('click', (e) => {
    const a = e.target.closest('[data-m]')?.dataset.m;
    if (a === 'cancel') closeModal();
    if (a === 'ok') { closeModal(); onOk(); }
  });
}

/* ---------- collections ---------- */
function collectionModal(id) {
  const c = id && colById(id);
  const m = openModal(`<h2>${c ? 'Rename collection' : 'New collection'}</h2>
    <div class="form"><label>Name<input type="text" id="f-col" maxlength="40" value="${esc(c ? c.name : '')}"></label></div>
    <div class="modal-actions"><span class="spacer"></span><button class="btn" data-m="cancel">Cancel</button><button class="btn primary" data-m="ok">${c ? 'Save' : 'Create'}</button></div>`);
  const input = $('#f-col', m);
  setTimeout(() => input.focus(), 40);
  const submit = () => {
    const name = input.value.trim();
    if (!name) return input.focus();
    if (c) c.name = name; else { const n = { id: uid(), name }; state.collections.push(n); ui.colId = n.id; }
    save(true); closeModal();
    if (c) render(); else go('collection');
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  m.addEventListener('click', (e) => {
    const a = e.target.closest('[data-m]')?.dataset.m;
    if (a === 'cancel') closeModal(); else if (a === 'ok') submit();
  });
}
function deleteCollection(id) {
  const c = colById(id);
  confirmModal(`Delete “${esc(c.name)}”?`, 'Your games stay in the library. Only the collection is removed.', 'Delete', () => {
    state.collections = state.collections.filter((x) => x.id !== id);
    state.games.forEach((g) => { g.collections = (g.collections || []).filter((x) => x !== id); });
    save(true); go('library'); toast('Collection deleted');
  });
}
function colChips(g) {
  if (!state.collections.length) return '<div><span class="lbl">Collections</span><p class="hint">None yet. Use + next to Collections in the sidebar to create one.</p></div>';
  return `<div><span class="lbl">Collections</span><div class="chips">${state.collections.map((c) =>
    `<label class="chip"><input type="checkbox" data-col value="${c.id}" ${(g.collections || []).includes(c.id) ? 'checked' : ''}> ${esc(c.name)}</label>`).join('')}</div></div>`;
}

/* ---------- game actions ---------- */
async function addGames() {
  const picked = await vault.pickExe(true);
  if (!picked.length) return;
  let added = 0;
  for (const p of picked) {
    if (state.games.some((g) => g.exe.toLowerCase() === p.exe.toLowerCase())) continue;
    state.games.push({ id: uid(), title: p.title, exe: p.exe, icon: p.icon, cover: '', background: '', description: '',
      favorite: false, collections: ui.page === 'collection' ? [ui.colId] : [], addedAt: Date.now(), lastPlayed: 0, playCount: 0 });
    added++;
  }
  save(true);
  if (['library', 'favorites', 'collection'].includes(ui.page)) render(); else go('library');
  if (added) sfx('add');
  toast(added ? `Added ${added} game${added > 1 ? 's' : ''}` : 'That game is already in your library', added ? 'ok' : 'error');
}

async function launchGame(id, btn) {
  const g = get(id), rc = btn?.getBoundingClientRect();
  btn?.classList.add('busy');
  const r = await vault.launch(g.exe, state.settings.minimizeOnLaunch);
  btn?.classList.remove('busy');
  if (!r.ok) return toast(r.error, 'error');
  g.lastPlayed = Date.now(); g.playCount = (g.playCount || 0) + 1;
  save(true); render(); toast(`Launching ${g.title}`);
  if (rc) confetti(rc.left + rc.width / 2, rc.top + rc.height / 2, 22);
  sfx('launch'); pauseForGame();
}

function removeGame(id) {
  const g = get(id);
  confirmModal(`Remove “${esc(g.title)}”?`, 'This only removes it from GameVault. Your game files are not touched.', 'Remove', () => {
    state.games = state.games.filter((x) => x.id !== id);
    save(true);
    if (ui.page === 'details') go(ui.prev || 'library'); else render();
    toast('Removed from library');
  });
}

function openEditModal(id) {
  const g = get(id);
  const d = { title: g.title, description: g.description, cover: g.cover, background: g.background, exe: g.exe };
  const m = openModal(`<h2>Edit game</h2><div class="form">
    <label>Title<input type="text" id="f-title" value="${esc(g.title)}"></label>
    <label>Description<textarea id="f-desc" rows="3">${esc(g.description)}</textarea></label>
    <div class="imgs">
      <div><span class="lbl">Cover art</span><div class="thumb c" id="p-cover"></div><div class="row"><button class="btn sm" data-m="pick-cover">Choose</button><button class="btn sm ghost" data-m="clr-cover">Reset</button></div></div>
      <div><span class="lbl">Background</span><div class="thumb b" id="p-bg"></div><div class="row"><button class="btn sm" data-m="pick-bg">Choose</button><button class="btn sm ghost" data-m="clr-bg">Reset</button></div></div>
    </div>
    ${colChips(g)}
    <label>Game file<div class="row"><input type="text" id="f-exe" readonly style="flex:1"><button class="btn sm" data-m="pick-exe">Change</button></div></label>
    <div class="modal-actions"><button class="btn danger" data-m="remove">${ic('trash')} Remove</button><span class="spacer"></span>
      <button class="btn" data-m="cancel">Cancel</button><button class="btn primary" data-m="save">Save changes</button></div></div>`);
  const paint = () => {
    $('#p-cover', m).style.backgroundImage = d.cover ? cssUrl(d.cover) : 'none';
    const pb = $('#p-bg', m), vid = d.background && isVideo(d.background);
    pb.style.backgroundImage = d.background && !vid ? cssUrl(d.background) : 'none';
    pb.innerHTML = vid ? `<video src="${esc(d.background)}" muted preload="metadata"></video>` : '';
    $('#f-exe', m).value = d.exe;
  };
  paint();
  m.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-m]')?.dataset.m;
    if (!a) return;
    if (a === 'cancel') closeModal();
    else if (a === 'pick-cover') { const u = await vault.pickImage(); if (u) { d.cover = u; paint(); } }
    else if (a === 'pick-bg') { const u = (await vault.pickMedia('visual'))[0]?.url; if (u) { d.background = u; paint(); } }
    else if (a === 'clr-cover') { d.cover = ''; paint(); }
    else if (a === 'clr-bg') { d.background = ''; paint(); }
    else if (a === 'pick-exe') { const r = await vault.pickExe(false); if (r[0]) { d.exe = r[0].exe; paint(); } }
    else if (a === 'remove') { closeModal(true); removeGame(id); }
    else if (a === 'save') {
      Object.assign(g, { title: $('#f-title', m).value.trim() || g.title, description: $('#f-desc', m).value.trim(),
        cover: d.cover, background: d.background, exe: d.exe,
        collections: [...m.querySelectorAll('[data-col]:checked')].map((x) => x.value) });
      save(true); closeModal(); render(); toast('Changes saved');
    }
  });
}

/* ---------- edit mode ---------- */
const SWATCHES = ['#6c5ce7', '#00b4d8', '#2ecc71', '#ff4d6d', '#ff9f1c', '#e056fd'];
function panelHtml() {
  const s = state.settings;
  return `<div class="ep-head"><h3>Edit Mode</h3><button class="btn ghost sm" data-act="edit-toggle" title="Close">${ic('x')}</button></div>
    <p class="hint">On the Library page, drag ✥ to move text and images, drag the dot to resize. Cards show a “Change cover” button.</p>
    <h4>Launcher background</h4>
    <div class="row"><button class="btn" data-act="pick-bg">Choose image or video</button><button class="btn ghost" data-act="clear-bg">Remove</button></div>
    <label class="slider">Background dimming<input type="range" min="0" max="0.95" step="0.05" data-set="bgDim" value="${s.bgDim}"></label>
    <h4>Accent color</h4>
    <div class="swatches">${SWATCHES.map((c) => `<button class="sw ${c === s.accent ? 'on' : ''}" style="background:${c}" data-act="accent" data-v="${c}"></button>`).join('')}
      <input type="color" data-set="accent" value="${s.accent}"></div>
    <h4>Library layout</h4>
    <div class="seg">${['grid', 'compact', 'list'].map((l) => `<button class="${s.layout === l ? 'on' : ''}" data-act="layout" data-v="${l}">${l[0].toUpperCase() + l.slice(1)}</button>`).join('')}</div>
    <label class="slider">Card size<input type="range" min="120" max="300" step="5" data-set="cardSize" value="${s.cardSize}"></label>
    <label class="slider">Sidebar width<input type="range" min="180" max="320" step="5" data-set="sidebarWidth" value="${s.sidebarWidth}"></label>
    <h4>Accent mode</h4>
    <div class="seg">${[['static', 'Static'], ['rainbow', 'Rainbow']].map(([v, l]) => `<button class="${s.accentMode === v ? 'on' : ''}" data-act="accentmode" data-v="${v}">${l}</button>`).join('')}</div>
    <h4>Border</h4>
    <div class="seg wrap">${[['off', 'Off'], ['solid', 'Solid'], ['gradient', 'Gradient'], ['rainbow', 'RGB'], ['pulse', 'Pulse']].map(([v, l]) => `<button class="${s.borderMode === v ? 'on' : ''}" data-act="bmode" data-v="${v}">${l}</button>`).join('')}</div>
    <div class="row" style="margin-top:10px"><label class="inl">Color <input type="color" data-set="borderColor" value="${s.borderColor}"></label><label class="inl">Second <input type="color" data-set="borderColor2" value="${s.borderColor2}"></label></div>
    <label class="slider">Border width<input type="range" min="1" max="8" step="1" data-set="borderWidth" value="${s.borderWidth}"></label>
    <label class="slider">Cover corner roundness<input type="range" min="0" max="28" step="1" data-set="cardRadius" value="${s.cardRadius}"></label>
    <label class="slider">RGB speed<input type="range" min="1" max="10" step="1" data-set="rgbSpeed" value="${s.rgbSpeed}"></label>
    <label class="chk"><input type="checkbox" data-set="borderCards" ${s.borderCards ? 'checked' : ''}> Border on game covers</label>
    <label class="chk"><input type="checkbox" data-set="borderWindow" ${s.borderWindow ? 'checked' : ''}> Border around the window</label>
    <h4>Just for fun</h4>
    <div class="row"><button class="btn" data-act="randomize">${ic('dice')} Randomize look</button><button class="btn" data-act="random">${ic('dice')} Surprise me</button></div>
    <h4>Add to Library page</h4>
    <div class="row"><button class="btn" data-act="add-text">${ic('plus')} Text</button><button class="btn" data-act="add-image">${ic('plus')} Image / video</button></div>`;
}
function toggleEdit() {
  ui.edit = !ui.edit;
  document.body.classList.toggle('editing', ui.edit);
  $('#editToggle').classList.toggle('active', ui.edit);
  $('#editPanel').classList.toggle('open', ui.edit);
  if (ui.edit) $('#editPanel').innerHTML = panelHtml();
  render();
}
const refreshPanel = () => { if (ui.edit) $('#editPanel').innerHTML = panelHtml(); };
function ovOf(el) {
  const ov = el.closest('.ov');
  return { ov, item: state.settings[ov.dataset.ov].find((x) => x.id === ov.dataset.id) };
}
function showLibrary() { if (ui.page !== 'library') { ui.page = 'library'; render(true); } }

/* ---------- sound effects and music ---------- */
const SFX_EVENTS = [['click', 'Button click'], ['hover', 'Hovering a game'], ['navigate', 'Changing pages'], ['open', 'Opening a game page'],
  ['launch', 'Launching a game'], ['favorite', 'Adding a favorite'], ['add', 'Adding a game'], ['error', 'Errors']];
let actx;
function blip(f0, f1, dur, type = 'sine', vol = 0.2, delay = 0) { // tiny synthesizer: no sound files needed
  actx = actx || new AudioContext();
  const t = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * state.settings.sfxVolume), t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur + 0.05);
}
const SYNTH = {
  click: () => blip(700, 420, 0.07, 'triangle', 0.25),
  hover: () => blip(1200, 1400, 0.035, 'sine', 0.08),
  navigate: () => blip(300, 700, 0.14, 'sine', 0.2),
  open: () => { blip(440, 440, 0.1, 'triangle', 0.22); blip(660, 880, 0.18, 'triangle', 0.22, 0.08); },
  launch: () => [330, 440, 554, 659, 880].forEach((f, i) => blip(f, f, 0.16, 'square', 0.12, i * 0.07)),
  favorite: () => { blip(880, 880, 0.1, 'sine', 0.25); blip(1320, 1320, 0.16, 'sine', 0.25, 0.09); },
  add: () => [523, 659, 784].forEach((f, i) => blip(f, f, 0.14, 'triangle', 0.22, i * 0.08)),
  error: () => { blip(180, 140, 0.14, 'sawtooth', 0.18); blip(180, 140, 0.14, 'sawtooth', 0.18, 0.18); }
};
function playSfx(name, force) {
  const s = state.settings;
  if (!force && !s.sfxEnabled) return;
  const c = s.customSounds[name];
  if (c) { const a = new Audio(c.url); a.volume = Math.min(1, s.sfxVolume); a.play().catch(() => {}); }
  else { try { SYNTH[name](); } catch {} }
}
const sfx = (n) => playSfx(n);

const music = new Audio();
let musicIdx = 0, userPaused = false, musicWanted = false, pausedByLaunch = false;
function playTrack(i) {
  const t = state.settings.musicTracks;
  if (!t.length) return;
  musicIdx = ((i % t.length) + t.length) % t.length;
  music.src = t[musicIdx].url; music.volume = state.settings.musicVolume; music.play().catch(() => {});
  updatePlayer();
}
function nextTrack(step) {
  const n = state.settings.musicTracks.length;
  if (!n) return;
  if (state.settings.musicShuffle && n > 1 && step > 0) { let r; do { r = Math.floor(Math.random() * n); } while (r === musicIdx); playTrack(r); }
  else playTrack(musicIdx + step);
}
music.addEventListener('ended', () => nextTrack(1));
music.addEventListener('play', () => updatePlayer());
music.addEventListener('pause', () => updatePlayer());
music.addEventListener('error', () => { if (music.getAttribute('src')) toast('Could not play that song. It may be damaged or unsupported.', 'error'); });
function syncAudio() {
  const s = state.settings, want = s.musicEnabled && s.musicTracks.length > 0;
  music.volume = s.musicVolume;
  if (!want) { music.pause(); musicWanted = false; }
  else {
    if (!musicWanted) { musicWanted = true; userPaused = false; }
    if (music.paused && !userPaused && !pausedByLaunch) { if (music.getAttribute('src')) music.play().catch(() => {}); else playTrack(musicIdx); }
  }
  updatePlayer();
}
function pauseForGame() { if (state.settings.musicPauseOnLaunch && !music.paused) { pausedByLaunch = true; music.pause(); } }
window.addEventListener('focus', () => {
  if (!pausedByLaunch) return;
  pausedByLaunch = false;
  if (musicWanted && !userPaused) music.play().catch(() => {});
});
function updatePlayer() {
  const s = state.settings, el = $('#player');
  if (!el) return;
  const on = s.musicEnabled && s.musicTracks.length > 0, t = s.musicTracks[musicIdx];
  el.classList.toggle('on', on);
  el.innerHTML = on ? `<div class="np"><span class="eq ${music.paused ? '' : 'live'}"><i></i><i></i><i></i></span><span class="nm">${esc(t ? t.name : '')}</span></div>
    <div class="player-ctl"><button class="mini" data-act="music-prev" title="Previous">${ic('prev')}</button>
    <button class="mini" data-act="music-toggle" title="${music.paused ? 'Play' : 'Pause'}">${ic(music.paused ? 'play' : 'pause')}</button>
    <button class="mini" data-act="music-next" title="Next">${ic('next')}</button></div>` : '';
}

/* ---------- fun stuff ---------- */
function confetti(x = innerWidth / 2, y = innerHeight / 2, n = 28) {
  if (!state.settings.animations) return;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i'), a = Math.random() * Math.PI * 2, d = 80 + Math.random() * 180;
    p.className = 'conf';
    p.style.cssText = `left:${x}px;top:${y}px;background:hsl(${Math.random() * 360} 90% 60%);--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d + 120}px;--rot:${Math.random() * 720 - 360}deg`;
    document.body.append(p); setTimeout(() => p.remove(), 1000);
  }
}

function randomizeLook() {
  const s = state.settings, h = Math.random() * 360;
  s.accent = toHex(hslToRgb(h, 0.75, 0.6));
  s.borderColor = s.accent;
  s.borderColor2 = toHex(hslToRgb((h + 60 + Math.random() * 180) % 360, 0.8, 0.6));
  s.borderMode = pickOne(['solid', 'gradient', 'rainbow', 'pulse']);
  s.borderWidth = 2 + Math.floor(Math.random() * 4);
  s.cardRadius = 4 + Math.floor(Math.random() * 22);
  applySettings(); save(); refreshPanel(); render();
  confetti(innerWidth / 2, innerHeight / 3, 20);
}

function randomPick() {
  if (!state.games.length) return toast('Add a game first, then let fate decide.', 'error');
  const m = openModal(`<h2>Tonight’s pick</h2>
    <div class="roll"><div class="cover roll-cover" id="rc"></div><h3 id="rt"></h3></div>
    <div class="modal-actions"><button class="btn" data-m="again">${ic('dice')} Roll again</button><span class="spacer"></span>
      <button class="btn" data-m="open">Details</button><button class="btn primary" data-m="play">${ic('play')} Play</button></div>`);
  let pick = null, timer;
  const show = (g) => {
    const rc = $('#rc', m);
    rc.style.cssText = `--h:${hue(g.title)};` + (g.cover ? 'background-image:' + cssUrl(g.cover) : '');
    rc.innerHTML = coverArt(g); $('#rt', m).textContent = g.title;
  };
  const roll = () => {
    clearInterval(timer); pick = null;
    const final = pickOne(state.games);
    if (!state.settings.animations || state.games.length === 1) { pick = final; show(final); return; }
    let n = 0;
    timer = setInterval(() => {
      if (!m.isConnected) return clearInterval(timer);
      if (++n >= 14) { clearInterval(timer); pick = final; show(final); confetti(innerWidth / 2, innerHeight / 2, 26); }
      else show(pickOne(state.games));
    }, 90);
  };
  roll();
  m.addEventListener('click', (e) => {
    const a = e.target.closest('[data-m]')?.dataset.m;
    if (a === 'again') roll();
    else if (pick && a === 'play') { closeModal(); launchGame(pick.id); }
    else if (pick && a === 'open') { closeModal(true); ui.prev = ui.page; go('details', pick.id); }
  });
}

const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
let konamiPos = 0;
function partyMode() {
  if (!state.settings.animations) return toast('Party mode needs animations turned on in Settings.', 'error');
  toast('Party mode unlocked!');
  document.body.classList.add('party');
  const t = setInterval(() => confetti(Math.random() * innerWidth, Math.random() * innerHeight * 0.6, 14), 450);
  setTimeout(() => { clearInterval(t); document.body.classList.remove('party'); }, 10000);
}

/* ---------- click actions ---------- */
const actions = {
  nav: (el) => go(el.dataset.page),
  open: (el) => { ui.prev = ui.page; go('details', el.dataset.id); },
  back: () => go(ui.prev || 'library'),
  'new-col': () => collectionModal(),
  'nav-col': (el) => { ui.colId = el.dataset.id; go('collection'); },
  'rename-col': () => collectionModal(ui.colId),
  'delete-col': () => deleteCollection(ui.colId),
  add: addGames,
  play: (el) => launchGame(el.dataset.id, el),
  fav: (el) => { const g = get(el.dataset.id); g.favorite = !g.favorite; if (g.favorite) sfx('favorite'); save(); render(); },
  edit: (el) => openEditModal(el.dataset.id),
  remove: (el) => removeGame(el.dataset.id),
  reveal: (el) => vault.reveal(get(el.dataset.id).exe),
  quickcover: async (el) => { const u = await vault.pickImage(); if (u) { get(el.dataset.id).cover = u; save(); render(); } },
  'edit-toggle': toggleEdit,
  random: randomPick,
  'sfx-preview': (el) => playSfx(el.dataset.ev, true),
  'sfx-pick': async (el) => {
    const f = (await vault.pickMedia('audio'))[0];
    if (!f) return;
    state.settings.customSounds[el.dataset.ev] = f; save(); render(); playSfx(el.dataset.ev, true);
  },
  'sfx-reset': (el) => { delete state.settings.customSounds[el.dataset.ev]; save(); render(); },
  'add-tracks': async () => {
    const files = await vault.pickMedia('audio', true);
    if (!files.length) return;
    state.settings.musicTracks.push(...files.map((f) => ({ id: uid(), url: f.url, name: f.name })));
    state.settings.musicEnabled = true; applySettings(); save(); render();
    toast(`Added ${files.length} song${files.length > 1 ? 's' : ''}`);
  },
  'track-del': (el) => {
    const t = state.settings.musicTracks, i = t.findIndex((x) => x.id === el.dataset.id), wasCurrent = i === musicIdx;
    t.splice(i, 1);
    if (i < musicIdx) musicIdx--;
    if (musicIdx >= t.length) musicIdx = 0;
    if (!t.length) { music.pause(); music.removeAttribute('src'); } else if (wasCurrent && !music.paused) playTrack(musicIdx);
    save(); render(); updatePlayer();
  },
  'music-toggle': () => {
    if (music.paused) { userPaused = false; pausedByLaunch = false; music.getAttribute('src') ? music.play().catch(() => {}) : playTrack(musicIdx); }
    else { userPaused = true; music.pause(); }
  },
  'music-next': () => { userPaused = false; nextTrack(1); },
  'music-prev': () => { userPaused = false; nextTrack(-1); },
  randomize: randomizeLook,
  tagline: () => { tagline = pickOne(TAGLINES.filter((t) => t !== tagline)); render(); },
  accentmode: (el) => { state.settings.accentMode = el.dataset.v; applySettings(); save(); refreshPanel(); },
  bmode: (el) => { state.settings.borderMode = el.dataset.v; applySettings(); save(); refreshPanel(); },
  'pick-bg': async () => { const u = (await vault.pickMedia('visual'))[0]?.url; if (u) { state.settings.bg = u; applySettings(); save(); if (ui.page === 'settings') render(); } },
  'clear-bg': () => { state.settings.bg = ''; applySettings(); save(); if (ui.page === 'settings') render(); },
  accent: (el) => { state.settings.accent = el.dataset.v; applySettings(); save(); refreshPanel(); },
  layout: (el) => { state.settings.layout = el.dataset.v; save(); render(); refreshPanel(); },
  'add-text': () => { state.settings.texts.push({ id: uid(), text: 'Your text', x: 40, y: 150, size: 28, color: '#ffffff' }); save(); showLibrary(); render(); },
  'add-image': async () => {
    const u = (await vault.pickMedia('visual'))[0]?.url;
    if (!u) return;
    state.settings.images.push({ id: uid(), src: u, x: 40, y: 150, w: 240 }); save(); showLibrary(); render();
  },
  'ov-del': (el) => { const { ov } = ovOf(el); const l = state.settings[ov.dataset.ov]; l.splice(l.findIndex((x) => x.id === ov.dataset.id), 1); save(); render(); },
  'ov-bigger': (el) => { const { ov, item } = ovOf(el); item.size = Math.min(160, item.size + 2); ov.style.fontSize = item.size + 'px'; save(); },
  'ov-smaller': (el) => { const { ov, item } = ovOf(el); item.size = Math.max(10, item.size - 2); ov.style.fontSize = item.size + 'px'; save(); },
  'reset-look': () => confirmModal('Reset customization?', 'This restores the accent color, background, layout, sizes, and removes custom text and images. Your games are kept.', 'Reset', () => {
    const keep = {};
    ['animations', 'minimizeOnLaunch', 'sfxEnabled', 'sfxVolume', 'customSounds', 'musicEnabled', 'musicVolume', 'musicShuffle', 'musicPauseOnLaunch', 'musicTracks']
      .forEach((k) => { keep[k] = state.settings[k]; });
    state.settings = { ...structuredClone(DEFAULTS.settings), ...keep };
    applySettings(); save(true); render(); refreshPanel(); toast('Customization reset');
  })
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && actions[el.dataset.act]) actions[el.dataset.act](el);
});

// Settings controls and custom text/colors
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.set) {
    state.settings[t.dataset.set] = t.type === 'range' ? Number(t.value) : t.type === 'checkbox' ? t.checked : t.value;
    applySettings(); save();
  } else if (t.dataset.ovcolor !== undefined) {
    const { ov, item } = ovOf(t); item.color = t.value; ov.style.color = t.value; save();
  } else if (t.classList.contains('ov-txt')) {
    ovOf(t).item.text = t.textContent; save();
  }
});

// Drag to move / resize custom items
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.btn');
  if (b && state.settings.animations) { // button ripple
    const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2, s = document.createElement('span');
    s.className = 'ripple';
    s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    b.append(s); setTimeout(() => s.remove(), 600);
  }
  const h = ui.edit && e.target.closest('.ov-handle, .resize');
  if (!h) return;
  const { ov, item } = ovOf(h), resizing = h.classList.contains('resize');
  const sx = e.clientX, sy = e.clientY, ox = item.x, oy = item.y, ow = item.w;
  ov.classList.add('dragging'); h.setPointerCapture(e.pointerId); e.preventDefault();
  const move = (ev) => {
    const dx = ev.clientX - sx, dy = ev.clientY - sy;
    if (resizing) { item.w = Math.max(40, ow + dx); ov.style.width = item.w + 'px'; }
    else { item.x = Math.max(0, ox + dx); item.y = Math.max(40, oy + dy); ov.style.left = item.x + 'px'; ov.style.top = item.y + 'px'; }
  };
  const up = () => { h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); ov.classList.remove('dragging'); save(); };
  h.addEventListener('pointermove', move); h.addEventListener('pointerup', up);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
  if (e.target.closest('input, textarea, [contenteditable]')) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  konamiPos = k === KONAMI[konamiPos] ? konamiPos + 1 : k === KONAMI[0] ? 1 : 0;
  if (konamiPos === KONAMI.length) { konamiPos = 0; partyMode(); }
});

// Sound hooks: clicks and hovering over game cards
document.addEventListener('click', (e) => {
  const t = e.target.closest('button, .card');
  if (t && !t.matches('.nav, .card, [data-act="back"], [data-act="fav"]')) sfx('click');
});
let hoverCard = null;
document.addEventListener('mouseover', (e) => {
  const c = e.target.closest('.card');
  if (c !== hoverCard) { hoverCard = c; if (c) sfx('hover'); }
});

/* ---------- init ---------- */
async function init() {
  const saved = await vault.load();
  if (saved) {
    state.games = saved.games || [];
    state.collections = saved.collections || [];
    state.settings = { ...DEFAULTS.settings, ...(saved.settings || {}) };
  }
  document.querySelectorAll('[data-icon]').forEach((b) => b.insertAdjacentHTML('afterbegin', ic(b.dataset.icon)));
  $('#searchIcon').innerHTML = ic('search');
  $('#search').addEventListener('input', (e) => {
    ui.query = e.target.value;
    if (['library', 'favorites', 'collection'].includes(ui.page)) render(); else go('library');
  });
  applySettings();
  render(true);
}
init();
