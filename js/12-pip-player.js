  /* ─────────────────────────────────────────────────────
     DOCUMENT PiP — live interactive HTML overlay
     Mirrors Spotify's approach: actual DOM in floating window
  ───────────────────────────────────────────────────── */
  const DPIP = {
    win: null,       // the PiP window object
    doc: null,       // its document
    interval: null,  // update ticker
    state: {
      track: null, isPlaying: false,
      pct: 0, progressMs: 0,
      artists: '', artUrl: '',
    },
  };

  /* Called every second from SP polling */
  function dpipSync(track, isPlaying, pct, progressMs, artists, artUrl) {
    DPIP.state = { track, isPlaying, pct, progressMs, artists, artUrl };
    if (DPIP.win && !DPIP.win.closed) dpipUpdate();
    // Update MediaSession for OS media keys
    _dpipMediaSession(track, artists, artUrl);
  }

  /* Inject fresh styles into the PiP window document */
  function dpipStyles(doc) {
    const s = doc.createElement('style');
    s.textContent = `
      *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0 }
      :root {
        --g: #1DB954; --bg: #0a0a0a; --bg2: #111;
        --text: #f0f0f0; --muted: #555; --border: #1a1a1a;
        --gold: #f5a623; --mono: monospace;
      }
      html, body {
        width: 100%; height: 100%; min-height: 100%;
        background: var(--bg); color: var(--text);
        font-family: system-ui, -apple-system, sans-serif;
        overflow: hidden; user-select: none;
        -webkit-font-smoothing: antialiased;
      }
      /* ensure pip-root always fills window */
      #pip-root { min-height: 100vh }
      #pip-root {
        width: 100%; height: 100%;
        display: flex; flex-direction: column;
        position: relative; overflow: hidden;
      }
      /* ── blurred art bg ── */
      #pip-bg {
        position: absolute; inset: 0; z-index: 0;
        background-size: cover; background-position: center;
        filter: blur(28px) brightness(0.3) saturate(1.4);
        transform: scale(1.1);
        transition: background-image .6s;
      }
      #pip-overlay {
        position: absolute; inset: 0; z-index: 1;
        background: rgba(8,8,8,0.72);
      }
      /* ── content on top of bg ── */
      #pip-content {
        position: relative; z-index: 2;
        width: 100%; height: 100%;
        display: flex; flex-direction: column;
        padding: 0;
      }

      /* ════ LARGE layout (width > 340px) ════ */
      .pip-large { display: flex; flex-direction: column; height: 100% }
      .pip-large .pip-art-row {
        display: flex; align-items: center; gap: 16px;
        padding: 16px 16px 8px; flex: 1; min-height: 0;
      }
      .pip-large .pip-art-wrap {
        flex-shrink: 0; border-radius: 10px; overflow: hidden;
        border: 2px solid var(--g);
        width: clamp(100px, 32%, 180px);
        aspect-ratio: 1 / 1;
        box-shadow: 0 8px 32px rgba(29,185,84,.3);
      }
      .pip-large .pip-art-wrap img {
        width: 100%; height: 100%; object-fit: cover; display: block;
      }
      .pip-large .pip-art-ph {
        width: 100%; height: 100%;
        display: flex; align-items: center; justify-content: center;
        font-size: 2rem; background: var(--bg2); color: var(--muted);
      }
      .pip-large .pip-meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px }
      .pip-large .pip-track {
        font-size: clamp(16px, 4.5vw, 26px); font-weight: 800;
        color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        letter-spacing: -0.01em;
      }
      .pip-large .pip-artist {
        font-size: clamp(12px, 3vw, 16px); color: var(--muted);
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        margin-top: 2px;
      }
      .pip-large .pip-stats {
        display: flex; gap: 8px; margin-top: 4px; flex-wrap: wrap;
      }
      .pip-stat-chip {
        background: rgba(255,255,255,.05); border: 1px solid var(--border);
        border-radius: 4px; padding: 4px 10px;
        font-family: var(--mono); font-size: 11px;
      }
      .pip-stat-chip span { color: var(--g); font-weight: 700; margin-left: 4px; font-size: 13px; }
      .pip-stat-chip.gold span { color: var(--gold) }
      .pip-large .pip-bottom { padding: 0 16px 14px; display: flex; flex-direction: column; gap: 6px }

      /* ════ MINI layout (width <= 340px) ════ */
      .pip-mini { display: flex; flex-direction: column; height: 100%; justify-content: space-between }
      .pip-mini .pip-mini-head {
        display: flex; align-items: center; gap: 10px;
        padding: 10px 12px 6px;
      }
      .pip-mini .pip-mini-art {
        width: 50px; height: 50px; border-radius: 7px;
        overflow: hidden; flex-shrink: 0;
        border: 2px solid var(--g);
        box-shadow: 0 4px 16px rgba(29,185,84,.2);
      }
      .pip-mini .pip-mini-art img { width: 100%; height: 100%; object-fit: cover; display: block }
      .pip-mini .pip-mini-art-ph { width: 100%; height: 100%; background: var(--bg2); display: flex; align-items: center; justify-content: center; font-size: 1.2rem }
      .pip-mini .pip-mini-meta { flex: 1; min-width: 0 }
      .pip-mini .pip-mini-track { font-size: 13px; font-weight: 700; color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; letter-spacing: -0.01em; }
      .pip-mini .pip-mini-artist { font-size: 11px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 2px }
      .pip-mini .pip-mini-bottom { padding: 0 10px 10px; display: flex; flex-direction: column; gap: 5px }

      /* ── progress bar ── */
      .pip-prog-wrap { position: relative }
      .pip-prog-track {
        height: 4px; background: rgba(255,255,255,.12);
        border-radius: 4px; cursor: pointer; position: relative;
        transition: height .12s;
      }
      .pip-prog-track:hover { height: 6px }
      .pip-prog-fill {
        height: 100%; background: var(--g);
        border-radius: 3px; pointer-events: none;
        transition: width .5s linear;
      }
      .pip-prog-dot {
        width: 10px; height: 10px; background: #fff;
        border-radius: 50%; position: absolute;
        top: 50%; transform: translate(-50%, -50%);
        pointer-events: none;
        box-shadow: 0 0 0 2px var(--g);
        opacity: 0; transition: opacity .12s;
      }
      .pip-prog-track:hover .pip-prog-dot { opacity: 1 }
      .pip-prog-times {
        display: flex; justify-content: space-between;
        font-family: var(--mono); font-size: 11px; color: var(--muted);
        margin-top: 5px;
      }
      /* ── controls ── */
      .pip-controls {
        display: flex; align-items: center; justify-content: center;
        gap: 6px;
      }
      .pip-btn {
        background: none; border: none; cursor: pointer;
        display: flex; align-items: center; justify-content: center;
        border-radius: 50%; transition: opacity .12s, transform .1s;
        color: rgba(255,255,255,.65); flex-shrink: 0;
      }
      .pip-btn:hover { opacity: 1 !important; transform: scale(1.08) }
      .pip-btn:active { transform: scale(.94) }
      .pip-btn svg { display: block }
      .pip-btn-play {
        background: #fff; color: #000;
        border-radius: 50%;
        box-shadow: 0 4px 16px rgba(0,0,0,.4);
      }
      .pip-btn-play:hover { background: var(--g) !important; color: #fff }
      /* playing badge */
      .pip-playing-badge {
        display: flex; align-items: center; gap: 6px;
        font-family: var(--mono); font-size: 11px; color: var(--g); letter-spacing: .12em;
      }
      .pip-eq { display: flex; align-items: flex-end; gap: 1.5px; height: 10px }
      .pip-eq-bar {
        width: 2.5px; background: var(--g); border-radius: 1px;
        animation: pip-eq-anim 0.8s ease-in-out infinite alternate;
      }
      .pip-eq-bar:nth-child(1) { height: 4px; animation-delay: 0s }
      .pip-eq-bar:nth-child(2) { height: 8px; animation-delay: .15s }
      .pip-eq-bar:nth-child(3) { height: 5px; animation-delay: .3s }
      .pip-eq-bar:nth-child(4) { height: 10px; animation-delay: .1s }
      @keyframes pip-eq-anim { from { transform: scaleY(.3) } to { transform: scaleY(1) } }
      .pip-eq-static .pip-eq-bar { animation: none; transform: scaleY(.4) }
      /* hashtags */
      .pip-tags { display: flex; gap: 4px; flex-wrap: wrap }
      .pip-tag {
        font-family: var(--mono); font-size: 10px; padding: 3px 8px;
        border-radius: 3px; letter-spacing: .06em;
        background: rgba(29,185,84,.1); color: var(--g); border: 1px solid rgba(29,185,84,.2);
      }
      .pip-tag.gold { background: rgba(245,166,35,.1); color: var(--gold); border-color: rgba(245,166,35,.2) }
      /* scrollbar */
      ::-webkit-scrollbar { width: 2px }
      ::-webkit-scrollbar-thumb { background: var(--border) }
    `;
    doc.head.appendChild(s);
  }

  /* Build stats chips from uploaded data */
  function _dpipStats(track, artists) {
    const allData = typeof S !== 'undefined' ? S : [];
    if (!allData.length || !track) return { plays: null, mins: null, rank: null, tags: [] };
    const tn = cleanText(track.name || '').toLowerCase();
    const an = cleanText(artists || '').toLowerCase().split(',')[0].trim();
    const matches = allData.filter(x =>
      (x.track||'').toLowerCase() === tn &&
      (x.artist||'').toLowerCase().includes(an.split(' ')[0])
    );
    const durMs = track.duration_ms || 180000;
    const mins = matches.length > 0
      ? Math.round(matches.reduce((a,x) => a+(x.ms||durMs), 0) / 60000) : 0;
    const tc = {};
    allData.forEach(x => { const k=(x.track||'').toLowerCase()+'|||'+(x.artist||'').toLowerCase(); tc[k]=(tc[k]||0)+1; });
    const sorted = Object.entries(tc).sort((a,b)=>b[1]-a[1]);
    const myIdx = sorted.findIndex(([k])=>k.startsWith(tn+'|||'+an.split(' ')[0]));
    const rank = myIdx >= 0 ? myIdx + 1 : null;
    // tags
    const tags = [];
    const h = new Date().getHours();
    if (h >= 22 || h < 4) tags.push({ text: 'LATE NIGHT', gold: false });
    if (matches.length > 20) tags.push({ text: 'HEAVY ROTATION', gold: false });
    if (rank && rank <= 10) tags.push({ text: 'TOP 10', gold: true });
    if (matches.length > 50) tags.push({ text: 'TOP 50', gold: true });
    return { plays: matches.length, mins, rank, tags };
  }

  /* Render full PiP window content — called on every update */
  function dpipUpdate() {
    if (!DPIP.win || DPIP.win.closed) return;
    const doc = DPIP.doc;
    if (!doc || !doc.getElementById('pip-main')) return; // DOM not ready yet
    const { track, isPlaying, pct, progressMs, artists, artUrl } = DPIP.state;
    // BUG 2 FIX: nothing playing — show idle state instead of crashing
    if (!track) {
      const root = doc.getElementById('pip-main');
      if (root) root.innerHTML = `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:8px;opacity:.45;"><div style="font-size:1.4rem">&#9835;</div><div style="font-family:monospace;font-size:11px;color:#666;letter-spacing:.1em">NOTHING PLAYING</div></div>`;
      return;
    }
    const W = DPIP.win.innerWidth;
    const H = DPIP.win.innerHeight;
    const isTiny = W <= 240 || H <= 130;   // track name + buttons only
    const isMini = !isTiny && (W <= 340);   // compact: art + name + controls + bar
    const stats = _dpipStats(track, artists);
    const elapsed = typeof msToMMSS === 'function' ? msToMMSS(progressMs) : '0:00';
    const durMs = track?.duration_ms || 0;
    const duration = typeof msToMMSS === 'function' ? msToMMSS(durMs) : '0:00';
    const artSrc = artUrl || '';
    const trackName = track?.name || 'Nothing playing';
    const artistName = artists || '—';

    // Update blurred bg
    const bg = doc.getElementById('pip-bg');
    if (bg) bg.style.backgroundImage = artSrc ? `url('${artSrc}')` : '';

    const payload = { trackName, artistName, artSrc, isPlaying, pct, elapsed, duration, durMs, stats, W, H };
    if (isTiny) {
      _dpipRenderTiny(doc, payload);
    } else if (isMini) {
      _dpipRenderMini(doc, payload);
    } else {
      _dpipRenderLarge(doc, payload);
    }
  }

  /* ── LARGE: full player with art, stats, eq bars ── */
  function _dpipRenderLarge(doc, { trackName, artistName, artSrc, isPlaying, pct, elapsed, duration, durMs, stats }) {
    const root = doc.getElementById('pip-main');
    if (!root) return;
    const artHTML = artSrc
      ? `<img src="${artSrc}" alt="" style="width:100%;height:100%;object-fit:cover;display:block;">`
      : `<div class="pip-art-ph">&#9835;</div>`;
    const statsHTML = [
      stats.plays !== null ? `<div class="pip-stat-chip">PLAYS<span>${stats.plays}</span></div>` : '',
      stats.mins  !== null ? `<div class="pip-stat-chip">MIN<span>${stats.mins}</span></div>`   : '',
      stats.rank  !== null ? `<div class="pip-stat-chip gold">RANK<span>#${stats.rank}</span></div>` : '',
    ].filter(Boolean).join('');
    const tagsHTML = stats.tags.map(t => `<span class="pip-tag${t.gold?' gold':''}">${t.text}</span>`).join('');
    const eqClass = isPlaying ? 'pip-eq' : 'pip-eq pip-eq-static';
    root.innerHTML = `
      <div class="pip-large">
        <div class="pip-art-row">
          <div class="pip-art-wrap">${artHTML}</div>
          <div class="pip-meta">
            <div class="pip-track" title="${trackName}">${trackName}</div>
            <div class="pip-artist">${artistName}</div>
            ${statsHTML ? `<div class="pip-stats">${statsHTML}</div>` : ''}
            ${tagsHTML  ? `<div class="pip-tags" style="margin-top:6px">${tagsHTML}</div>` : ''}
          </div>
        </div>
        <div class="pip-bottom">
          <div class="pip-playing-badge">
            <div class="${eqClass}">
              <div class="pip-eq-bar"></div><div class="pip-eq-bar"></div>
              <div class="pip-eq-bar"></div><div class="pip-eq-bar"></div>
            </div>
            ${isPlaying ? 'PLAYING' : 'PAUSED'}
          </div>
          <div class="pip-prog-wrap">
            <div class="pip-prog-track" id="pip-prog" data-dur="${durMs}">
              <div class="pip-prog-fill" style="width:${pct}%"></div>
              <div class="pip-prog-dot" style="left:${pct}%"></div>
            </div>
            <div class="pip-prog-times"><span>${elapsed}</span><span>${duration}</span></div>
          </div>
          <div class="pip-controls">
            <button class="pip-btn" style="opacity:.55;width:38px;height:38px;" onclick="_cmd('previous')" title="Previous">
              <svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor"><path d="M3 3h2v10H3zm2.5 5l7-5v10z"/></svg>
            </button>
            <button class="pip-btn pip-btn-play" style="width:52px;height:52px;" onclick="_cmd('playpause')">
              ${isPlaying
                ? `<svg width="22" height="22" viewBox="0 0 18 18" fill="currentColor"><rect x="3" y="2" width="4" height="14" rx="1.5"/><rect x="11" y="2" width="4" height="14" rx="1.5"/></svg>`
                : `<svg width="22" height="22" viewBox="0 0 18 18" fill="currentColor"><path d="M4 2l12 7-12 7z"/></svg>`}
            </button>
            <button class="pip-btn" style="opacity:.55;width:38px;height:38px;" onclick="_cmd('next')" title="Next">
              <svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor"><path d="M13 3h-2v10h2zm-2.5 5l-7-5v10z"/></svg>
            </button>
          </div>
        </div>
      </div>`;
    const prog = doc.getElementById('pip-prog');
    if (prog) prog.onclick = e => {
      const r = prog.getBoundingClientRect();
      _seek(Math.floor(((e.clientX - r.left) / r.width) * parseInt(prog.dataset.dur || 0)));
    };
  }

  /* ── MINI: compact — art thumb + name + bar + buttons ── */
  function _dpipRenderMini(doc, { trackName, artistName, artSrc, isPlaying, pct, elapsed, duration, durMs }) {
    const root = doc.getElementById('pip-main');
    if (!root) return;
    const artHTML = artSrc
      ? `<img src="${artSrc}" alt="" style="width:100%;height:100%;object-fit:cover;display:block;">`
      : `<div class="pip-mini-art-ph">&#9835;</div>`;
    root.innerHTML = `
      <div class="pip-mini">
        <div class="pip-mini-head">
          <div class="pip-mini-art">${artHTML}</div>
          <div class="pip-mini-meta">
            <div class="pip-mini-track" title="${trackName}">${trackName}</div>
            <div class="pip-mini-artist">${artistName}</div>
          </div>
        </div>
        <div class="pip-mini-bottom">
          <div class="pip-prog-wrap">
            <div class="pip-prog-track" id="pip-prog" data-dur="${durMs}">
              <div class="pip-prog-fill" style="width:${pct}%"></div>
              <div class="pip-prog-dot" style="left:${pct}%"></div>
            </div>
            <div class="pip-prog-times"><span>${elapsed}</span><span>${duration}</span></div>
          </div>
          <div class="pip-controls" style="gap:6px">
            <button class="pip-btn" style="opacity:.55;width:34px;height:34px;" onclick="_cmd('previous')">
              <svg width="17" height="17" viewBox="0 0 16 16" fill="currentColor"><path d="M3 3h2v10H3zm2.5 5l7-5v10z"/></svg>
            </button>
            <button class="pip-btn pip-btn-play" style="width:44px;height:44px;" onclick="_cmd('playpause')">
              ${isPlaying
                ? `<svg width="19" height="19" viewBox="0 0 18 18" fill="currentColor"><rect x="3" y="2" width="4" height="14" rx="1.5"/><rect x="11" y="2" width="4" height="14" rx="1.5"/></svg>`
                : `<svg width="19" height="19" viewBox="0 0 18 18" fill="currentColor"><path d="M4 2l12 7-12 7z"/></svg>`}
            </button>
            <button class="pip-btn" style="opacity:.55;width:34px;height:34px;" onclick="_cmd('next')">
              <svg width="17" height="17" viewBox="0 0 16 16" fill="currentColor"><path d="M13 3h-2v10h2zm-2.5 5l-7-5v10z"/></svg>
            </button>
          </div>
        </div>
      </div>`;
    const prog = doc.getElementById('pip-prog');
    if (prog) prog.onclick = e => {
      const r = prog.getBoundingClientRect();
      _seek(Math.floor(((e.clientX - r.left) / r.width) * parseInt(prog.dataset.dur || 0)));
    };
  }

  /* ── TINY: ultra-minimal — track name + 3 buttons only ── */
  function _dpipRenderTiny(doc, { trackName, isPlaying }) {
    const root = doc.getElementById('pip-main');
    if (!root) return;
    root.innerHTML = `
      <div style="width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:8px 14px;">
        <div style="font-size:14px;font-weight:700;color:#f0f0f0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;text-align:center;line-height:1.3;" title="${trackName}">${trackName}</div>
        <div style="display:flex;align-items:center;gap:12px;">
          <button class="pip-btn" style="opacity:.55;width:34px;height:34px;" onclick="_cmd('previous')" title="Previous">
            <svg width="19" height="19" viewBox="0 0 16 16" fill="currentColor"><path d="M3 3h2v10H3zm2.5 5l7-5v10z"/></svg>
          </button>
          <button class="pip-btn pip-btn-play" style="width:46px;height:46px;" onclick="_cmd('playpause')">
            ${isPlaying
              ? `<svg width="20" height="20" viewBox="0 0 18 18" fill="currentColor"><rect x="3" y="2" width="4" height="14" rx="1.5"/><rect x="11" y="2" width="4" height="14" rx="1.5"/></svg>`
              : `<svg width="20" height="20" viewBox="0 0 18 18" fill="currentColor"><path d="M4 2l12 7-12 7z"/></svg>`}
          </button>
          <button class="pip-btn" style="opacity:.55;width:34px;height:34px;" onclick="_cmd('next')" title="Next">
            <svg width="19" height="19" viewBox="0 0 16 16" fill="currentColor"><path d="M13 3h-2v10h2zm-2.5 5l-7-5v10z"/></svg>
          </button>
        </div>
      </div>`;
  }


  /* Commands called from PiP window back into parent page */
  function _dpipCmd(cmd) { if (typeof spPlayerCmd === 'function') spPlayerCmd(cmd); }
  async function _dpipSeek(ms) {
    if (typeof ensureToken !== 'function' || !await ensureToken()) return;
    await fetch('https://api.spotify.com/v1/me/player/seek?position_ms=' + ms, {
      method: 'PUT', headers: { Authorization: 'Bearer ' + SP.accessToken }
    });
    SP.progressMs = ms; SP.progressTimestamp = performance.now();
  }

  /* MediaSession for OS media keys + lock screen */
  function _dpipMediaSession(track, artists, artUrl) {
    if (!('mediaSession' in navigator) || !track) return;
    const art = artUrl ? [{ src: artUrl, sizes: '640x640', type: 'image/jpeg' }] : [];
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.name || '', artist: artists || '',
      album: track.album?.name || '', artwork: art,
    });
    navigator.mediaSession.setActionHandler('previoustrack', () => _dpipCmd('previous'));
    navigator.mediaSession.setActionHandler('nexttrack',     () => _dpipCmd('next'));
    navigator.mediaSession.setActionHandler('play',          () => _dpipCmd('playpause'));
    navigator.mediaSession.setActionHandler('pause',         () => _dpipCmd('playpause'));
  }

  /* Open the Document PiP window */
  async function triggerPiP() {
    const btn = document.getElementById('npc-pip-btn');

    // Close if already open
    if (DPIP.win && !DPIP.win.closed) {
      DPIP.win.close();
      return;
    }

    // Check API availability
    if (!('documentPictureInPicture' in window)) {
      alert('Document Picture-in-Picture requires Chrome 116+ or Edge 116+.\n\nUpdate your browser or enable it via chrome://flags → Document Picture-in-Picture API.');
      return;
    }

    try {
      DPIP.win = await window.documentPictureInPicture.requestWindow({
        width: 360,
        height: 240,
        disallowReturnToOpener: false,
      });
      DPIP.doc = DPIP.win.document;

      // ── Inject styles ──
      dpipStyles(DPIP.doc);

      // ── Build skeleton HTML ──
      DPIP.doc.body.innerHTML = `
        <div id="pip-root">
          <div id="pip-bg"></div>
          <div id="pip-overlay"></div>
          <div id="pip-content">
            <div id="pip-main" style="width:100%;height:100%;"></div>
          </div>
        </div>`;

      // ── BUG 1 FIX: assign _cmd/_seek BEFORE dpipUpdate() so the initial
      //    render's onclick handlers already resolve correctly.
      //    Document PiP windows have no window.opener — direct property
      //    assignment on the PiP window object is the correct pattern.
      DPIP.win._cmd  = (c)  => { try { _dpipCmd(c);  } catch(e) {} };
      DPIP.win._seek = (ms) => { try { _dpipSeek(ms); } catch(e) {} };

      // Update button
      if (btn) { btn.textContent = '⧉ CLOSE PiP'; btn.style.color = '#1DB954'; }

      // Initial render
      dpipUpdate();

      // Re-render on resize (mini ↔ large layout switch)
      DPIP.win.addEventListener('resize', () => dpipUpdate());

      // BUG 5 FIX: single 500ms ticker that advances local progress AND
      // re-renders — the outer 1-second SP poller calls dpipSync() which
      // already calls dpipUpdate(), so we only need the local ticker for
      // smooth progress-bar interpolation between SP polls.
      DPIP.interval = setInterval(() => {
        if (!DPIP.win || DPIP.win.closed) {
          clearInterval(DPIP.interval); // BUG 6 FIX: always clear on guard hit
          DPIP.interval = null;
          return;
        }
        const st = DPIP.state;
        if (st.isPlaying && st.track) {
          st.progressMs = Math.min(st.progressMs + 500, st.track.duration_ms || 999999);
          st.pct = Math.min(100, (st.progressMs / (st.track.duration_ms || 1)) * 100);
          dpipUpdate(); // only re-render when playing to reduce unnecessary work
        }
      }, 500);

      // Cleanup on PiP close
      DPIP.win.addEventListener('pagehide', () => {
        clearInterval(DPIP.interval);
        DPIP.interval = null;
        DPIP.win = null; DPIP.doc = null;
        if (btn) { btn.textContent = '⧉ POP OUT'; btn.style.color = ''; }
      });

    } catch(err) {
      console.warn('Document PiP error:', err);
      if (err.name === 'NotAllowedError') {
        alert('PiP was blocked.\n\nClick the POP OUT button directly (not programmatically).');
      } else {
        alert('PiP failed: ' + err.message);
      }
    }
  }

  /* SP polling → sync PiP + sidebar */
  setInterval(() => {
    if (typeof SP === 'undefined' || !SP._currentTrackData) return;
    const track     = SP._currentTrackData;
    const isPlaying = SP.isPlaying || false;
    const prog      = SP.progressMs || 0;
    const dur       = SP.trackDuration || track.duration_ms || 1;
    const pct       = Math.min(100, (prog / dur) * 100);
    const artists   = (track.artists || []).map(a => a.name).join(', ');
    const art       = track.album?.images?.[0]?.url || null;

    dpipSync(track, isPlaying, pct, prog, artists, art);
  }, 1000);

  /* Hook npc-stats-wrap → sidebar enhancements */
  (() => {
    const wrap = document.getElementById('npc-stats-wrap');
    if (!wrap) return;
    const obs = new MutationObserver(() => {
      if (typeof SP !== 'undefined' && SP?._currentTrackData) {
        if (typeof npcRenderEnhancements === 'function') npcRenderEnhancements();
      }
    });
    obs.observe(wrap, { attributes: true, attributeFilter: ['style'] });
  })();
