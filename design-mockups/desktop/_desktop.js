// Shared shell for the desktop mockups: icon sprite, sidebar, queue/lyrics panel,
// player bar and the mockup toolbar. Each page only holds its <main class="page">.
// <html data-active="home|library|downloads|settings|films|series|music|docs">.
(function () {
  const SPRITE = `<svg width="0" height="0" style="position:absolute">
  <symbol id="i-home" viewBox="0 0 24 24"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></symbol>
  <symbol id="i-library" viewBox="0 0 24 24"><rect width="8" height="18" x="3" y="3" rx="1"/><path d="M7 3v18"/><path d="M20.4 18.9c.2.5-.1 1.1-.6 1.3l-1.9.7c-.5.2-1.1-.1-1.3-.6L11.1 5.1c-.2-.5.1-1.1.6-1.3l1.9-.7c.5-.2 1.1.1 1.3.6Z"/></symbol>
  <symbol id="i-download" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></symbol>
  <symbol id="i-settings" viewBox="0 0 24 24"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></symbol>
  <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></symbol>
  <symbol id="i-panel" viewBox="0 0 24 24"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/></symbol>
  <symbol id="i-film" viewBox="0 0 24 24"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18"/><path d="M3 7.5h4"/><path d="M3 12h18"/><path d="M3 16.5h4"/><path d="M17 3v18"/><path d="M17 7.5h4"/><path d="M17 16.5h4"/></symbol>
  <symbol id="i-tv" viewBox="0 0 24 24"><rect width="20" height="15" x="2" y="7" rx="2"/><polyline points="17 2 12 7 7 2"/></symbol>
  <symbol id="i-music" viewBox="0 0 24 24"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></symbol>
  <symbol id="i-video" viewBox="0 0 24 24"><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/></symbol>
  <symbol id="i-shuffle" viewBox="0 0 24 24"><path d="m18 14 4 4-4 4"/><path d="m18 2 4 4-4 4"/><path d="M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-8.6a4 4 0 0 1 3.3-1.7H22"/><path d="M2 6h1.972a4 4 0 0 1 3.6 2.2"/><path d="M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45"/></symbol>
  <symbol id="i-prev" viewBox="0 0 24 24"><polygon points="19 20 9 12 19 4 19 20"/><line x1="5" x2="5" y1="19" y2="5"/></symbol>
  <symbol id="i-next" viewBox="0 0 24 24"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" x2="19" y1="5" y2="19"/></symbol>
  <symbol id="i-pause" viewBox="0 0 24 24"><rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/></symbol>
  <symbol id="i-repeat" viewBox="0 0 24 24"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></symbol>
  <symbol id="i-lyrics" viewBox="0 0 24 24"><path d="m11 7.601-5.994 8.19a1 1 0 0 0 .1 1.298l.817.818a1 1 0 0 0 1.314.087L15.09 12"/><path d="M16.5 21.174C15.5 20.5 14.372 20 13 20c-2.058 0-3.928 2.356-6 2-2.072-.356-2.775-3.369-1.5-4.5"/><circle cx="16" cy="7" r="5"/></symbol>
  <symbol id="i-queue" viewBox="0 0 24 24"><path d="M21 15V6"/><path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/></symbol>
  <symbol id="i-cast" viewBox="0 0 24 24"><path d="M2 8V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"/><path d="M2 12a9 9 0 0 1 8 8"/><path d="M2 16a5 5 0 0 1 4 4"/><line x1="2" x2="2.01" y1="20" y2="20"/></symbol>
  <symbol id="i-moon" viewBox="0 0 24 24"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></symbol>
  <symbol id="i-volume" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></symbol>
  <symbol id="i-heart" viewBox="0 0 24 24"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></symbol>
  <symbol id="i-x" viewBox="0 0 24 24"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></symbol>
  <symbol id="i-play" viewBox="0 0 24 24"><polygon points="6 3 20 12 6 21 6 3"/></symbol>
  <symbol id="i-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></symbol>
  <symbol id="i-refresh" viewBox="0 0 24 24"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></symbol>
  <symbol id="i-left" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></symbol>
  <symbol id="i-right" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></symbol>
  <symbol id="i-arrow-right" viewBox="0 0 24 24"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></symbol>
  <symbol id="i-check" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></symbol>
  <symbol id="i-eye-off" viewBox="0 0 24 24"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/></symbol>
  <symbol id="i-down" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></symbol>
  <symbol id="i-sort-desc" viewBox="0 0 24 24"><path d="m3 16 4 4 4-4"/><path d="M7 20V4"/><path d="M11 4h10"/><path d="M11 8h7"/><path d="M11 12h4"/></symbol>
  <symbol id="i-sort-asc" viewBox="0 0 24 24"><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/><path d="M11 12h4"/><path d="M11 16h7"/><path d="M11 20h10"/></symbol>
  <symbol id="i-grid" viewBox="0 0 24 24"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></symbol>
  <symbol id="i-list" viewBox="0 0 24 24"><path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/></symbol>
  <symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></symbol>
  <symbol id="i-tag" viewBox="0 0 24 24"><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/></symbol>
</svg>`;

  const nav = (id, icon, label) =>
    `<a href="#" data-nav="${id}" title="${label}"><svg class="i"><use href="#i-${icon}"/></svg><span class="lbl">${label}</span></a>`;

  const SIDE = `
  <aside class="side">
    <div class="brand">
      <b><i></i><span>Vela</span></b>
      <button class="icon-btn" id="toggleSide" aria-label="Réduire la barre"><svg class="i"><use href="#i-panel"/></svg></button>
    </div>
    <div class="search" title="Rechercher (Ctrl+K)"><svg class="i"><use href="#i-search"/></svg><span>Rechercher</span><kbd>Ctrl K</kbd></div>
    <nav class="nav">
      ${nav('home', 'home', 'Accueil')}${nav('library', 'library', 'Bibliothèque')}${nav('downloads', 'download', 'Téléchargements')}${nav('settings', 'settings', 'Réglages')}
    </nav>
    <hr>
    <div class="group">Mes bibliothèques</div>
    <nav class="nav libs">
      ${nav('films', 'film', 'Films')}${nav('series', 'tv', 'Séries')}${nav('music', 'music', 'Musique')}${nav('docs', 'video', 'Documentaires')}
    </nav>
  </aside>`;

  const PANEL = `
  <aside class="panel" aria-label="File d'attente et paroles">
    <div class="panel-head">
      <div class="seg" data-attr="panel"><button data-v="queue">File d'attente</button><button data-v="lyrics">Paroles</button></div>
      <button class="icon-btn" data-close aria-label="Fermer le panneau"><svg class="i"><use href="#i-x"/></svg></button>
    </div>
    <div class="panel-body">
      <div class="queue">
        <div class="group">En cours</div>
        <div class="row now"><div class="c" style="background:linear-gradient(135deg,#ff8a5c,#7b2ff7)"></div><div class="tx"><div class="tt">Nightcall</div><div class="ss">Kavinsky · OutRun</div></div><span class="d">4:18</span></div>
        <div class="group">Suivant</div>
        <div id="queueList"></div>
      </div>
      <div class="lyrics">
        <p class="past">I'm giving you a night call</p><p class="past">To tell you how I feel</p>
        <p class="cur">I want to drive you through the night</p><p>Down the hills</p>
        <p>I'm gonna tell you something</p><p>You don't want to hear</p>
        <p>I'm gonna show you where it's dark</p><p>But have no fear</p>
      </div>
    </div>
  </aside>`;

  const BAR = `
  <footer class="bar">
    <div class="now-playing">
      <div class="cover" title="Ouvrir le lecteur plein écran" style="background:linear-gradient(135deg,#ff8a5c,#7b2ff7)"></div>
      <div class="tx"><div class="tt">Nightcall</div><div class="ss"><a href="#">Kavinsky</a> · <a href="#">OutRun</a></div></div>
      <button class="icon-btn liked" aria-label="Je n'aime plus" aria-pressed="true"><svg class="i fill"><use href="#i-heart"/></svg></button>
    </div>
    <div class="transport">
      <div class="buttons">
        <button class="icon-btn" aria-label="Aléatoire"><svg class="i"><use href="#i-shuffle"/></svg></button>
        <button class="icon-btn" aria-label="Précédent"><svg class="i fill"><use href="#i-prev"/></svg></button>
        <button class="play" aria-label="Pause"><svg class="i fill"><use href="#i-pause"/></svg></button>
        <button class="icon-btn" aria-label="Suivant"><svg class="i fill"><use href="#i-next"/></svg></button>
        <button class="icon-btn" aria-pressed="true" aria-label="Répéter"><svg class="i"><use href="#i-repeat"/></svg></button>
      </div>
      <div class="progress"><span>1:42</span><div class="track"><div class="fill" style="width:40%"></div><div class="knob" style="left:40%"></div></div><span>4:18</span></div>
    </div>
    <div class="extras">
      <button class="icon-btn" data-toggle="lyrics" aria-label="Paroles" title="Paroles"><svg class="i"><use href="#i-lyrics"/></svg></button>
      <button class="icon-btn" data-toggle="queue" aria-label="File d'attente" title="File d'attente"><svg class="i"><use href="#i-queue"/></svg></button>
      <button class="icon-btn" aria-label="Cast" title="Cast / AirPlay"><svg class="i"><use href="#i-cast"/></svg></button>
      <button class="icon-btn" aria-label="Minuteur de sommeil" title="Minuteur de sommeil"><svg class="i"><use href="#i-moon"/></svg></button>
      <div class="volume">
        <button class="icon-btn" aria-label="Couper le son"><svg class="i"><use href="#i-volume"/></svg></button>
        <div class="track"><div class="fill" style="width:70%"></div><div class="knob" style="left:70%"></div></div>
      </div>
    </div>
  </footer>`;

  const MOCK = `
  <div class="mock" aria-label="Contrôles de la maquette">
    <span class="w" id="w">—</span>
    <span>Thème</span><div class="g" data-attr="theme"><button data-v="dark">Sombre</button><button data-v="light">Clair</button></div>
    <span>Barre</span><div class="g" data-attr="side"><button data-v="auto">Auto</button><button data-v="wide">Large</button><button data-v="icons">Icônes</button></div>
    <span>Panneau</span><div class="g" data-attr="panel"><button data-v="none">Fermé</button><button data-v="queue">File</button><button data-v="lyrics">Paroles</button></div>
    <button class="x" id="hide" title="Masquer (H pour réafficher)">✕</button>
  </div>`;

  // Placeholder artwork: the media are the only color, as in the app.
  const hue = i => (i * 47 + 200) % 360;
  window.art = i => `linear-gradient(160deg, hsl(${hue(i)} 55% 42%), hsl(${(hue(i) + 40) % 360} 60% 14%))`;
  window.backdrop = i => `radial-gradient(ellipse at 70% 35%, hsl(${hue(i)} 70% 55% / .9), transparent 55%),
    radial-gradient(ellipse at 30% 80%, hsl(${(hue(i) + 60) % 360} 60% 35% / .8), transparent 60%),
    linear-gradient(160deg, hsl(${hue(i)} 45% 22%), hsl(${(hue(i) + 40) % 360} 50% 8%))`;

  const root = document.documentElement;
  const app = document.getElementById('app');
  document.body.insertAdjacentHTML('afterbegin', SPRITE + MOCK);
  app.insertAdjacentHTML('afterbegin', SIDE);
  app.insertAdjacentHTML('beforeend', PANEL + BAR);
  const active = root.dataset.active;
  document.querySelectorAll(`[data-nav="${active}"]`).forEach(a => a.setAttribute('aria-current', 'page'));

  const tracks = [['Odd Look','Kavinsky','4:12'],['Protovision','Kavinsky','3:58'],['Rampage','Kavinsky','3:41'],['A Real Hero','College','4:28'],['Under Your Spell','Desire','4:59'],['Tick of the Clock','Chromatics','4:49'],['Turbo Killer','Carpenter Brut','3:56'],['Roller Mobster','Carpenter Brut','4:32'],['Resonance','HOME','3:32']];
  document.getElementById('queueList').innerHTML = tracks.map(([t, a, d], i) =>
    `<div class="row"><div class="c" style="background:${art(i + 7)}"></div><div class="tx"><div class="tt">${t}</div><div class="ss">${a}</div></div><span class="d">${d}</span></div>`).join('');

  function sync() {
    document.querySelectorAll('[data-attr]').forEach(g => g.querySelectorAll('button').forEach(b => {
      const on = root.dataset[g.dataset.attr] === b.dataset.v;
      b.dataset.on = on; b.setAttribute('aria-pressed', on);
    }));
    document.querySelectorAll('[data-toggle]').forEach(b => b.setAttribute('aria-pressed', root.dataset.panel === b.dataset.toggle));
    const collapsed = root.dataset.side === 'icons' || (root.dataset.side === 'auto' && innerWidth < 1440);
    app.classList.toggle('collapsed', collapsed);
    document.getElementById('toggleSide').title = collapsed ? 'Agrandir la barre' : 'Réduire la barre';
    document.getElementById('w').textContent = innerWidth + ' px';
    document.dispatchEvent(new Event('mock:sync'));
  }
  window.mockSync = sync;
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-attr] button');
    if (b) { root.dataset[b.parentElement.dataset.attr] = b.dataset.v; sync(); return; }
    const t = e.target.closest('[data-toggle]');
    if (t) { root.dataset.panel = root.dataset.panel === t.dataset.toggle ? 'none' : t.dataset.toggle; sync(); return; }
    if (e.target.closest('[data-close]')) { root.dataset.panel = 'none'; sync(); return; }
    if (e.target.closest('#toggleSide')) { root.dataset.side = app.classList.contains('collapsed') ? 'wide' : 'icons'; sync(); return; }
    if (e.target.closest('#hide')) document.querySelector('.mock').hidden = true;
  });
  addEventListener('keydown', e => { if (e.key === 'h' || e.key === 'H') document.querySelector('.mock').hidden = false; });
  addEventListener('resize', sync);
  sync();
})();
