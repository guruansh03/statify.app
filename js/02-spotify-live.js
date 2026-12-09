    /* ── PKCE helpers ── */
    function generateCodeVerifier(len = 96) {
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
      let v = ''; const arr = new Uint8Array(len);
      crypto.getRandomValues(arr);
      arr.forEach(b => v += chars[b % chars.length]);
      return v;
    }
    async function generateCodeChallenge(verifier) {
      const data = new TextEncoder().encode(verifier);
      const digest = await crypto.subtle.digest('SHA-256', data);
      return btoa(String.fromCharCode(...new Uint8Array(digest)))
        .replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
    }

    /* ── State ── */
    const SP = {
      SCOPES: 'user-read-currently-playing user-read-recently-played user-modify-playback-state user-read-playback-state user-library-read user-library-modify playlist-read-private playlist-read-collaborative',
      clientId: null, accessToken: null, tokenExpiry: 0, pollTimer: null,
      /* Real-time progress tracking */
      trackDuration: 0, progressMs: 0, progressTimestamp: 0, isPlaying: false,
      rafId: null, floatHidden: false, _lastCmd: 'next', _currentTrackId: null,
      livePanelCollapsed: false
    };

    /* ── RAF-based real-time progress ticker ── */
    function startProgressTicker() {
      cancelAnimationFrame(SP.rafId);
      function tick() {
        if (!SP.isPlaying) return;
        const elapsed = SP.progressMs + (performance.now() - SP.progressTimestamp);
        const capped = Math.min(elapsed, SP.trackDuration);
        const pct = SP.trackDuration ? (capped / SP.trackDuration) * 100 : 0;
        /* Update inline panel */
        const fill = document.getElementById('np-fill-inline');
        if (fill) fill.style.width = pct + '%';
        const el = document.getElementById('np-elapsed-inline');
        if (el) el.textContent = msToMMSS(capped);
        /* Update float/bar */
        const ffill = document.getElementById('npb-fill');
        if (ffill) ffill.style.width = pct + '%';
        const fe = document.getElementById('npb-elapsed');
        if (fe) fe.textContent = msToMMSS(capped);
        /* Update ctx panel */
        const cfill = document.getElementById('npc-fill');
        if (cfill) cfill.style.width = pct + '%';
        const ce = document.getElementById('npc-elapsed');
        if (ce) ce.textContent = msToMMSS(capped);
        // Waveform sync animation (6.5)
        const wbars = document.querySelectorAll('.wb');
        if (wbars.length && SP.trackDuration) {
          const beatPhase = (capped / SP.trackDuration) * wbars.length;
          wbars.forEach((bar, i) => {
            const dist = Math.abs(i - beatPhase);
            const scale = Math.max(0.15, 1 - dist * 0.4);
            bar.style.transform = `scaleY(${0.2 + scale * 0.8})`;
          });
        }
        SP.rafId = requestAnimationFrame(tick);
      }
      SP.rafId = requestAnimationFrame(tick);
    }

    /* ── Init ── */
    function initSpotifyLive() {
      updateSpotifyBtn();
      try {
        const cid = localStorage.getItem('sp_client_id');
        if (cid) SP.clientId = cid;
        const tok = localStorage.getItem('sp_access_token');
        const exp = parseInt(localStorage.getItem('sp_token_expiry') || '0');
        if (tok && exp > Date.now()) {
          SP.accessToken = tok; SP.tokenExpiry = exp;
          onSpotifyConnected();
        }
      } catch(e) {}
      handleOAuthCallback();
    }

    function updateSpotifyBtn() {
      const btn = document.getElementById('spotifyConnectBtn');
      if (!btn) return;
      const isYTMode = document.body.classList.contains('yt-theme');
      btn.style.display = isYTMode ? 'none' : 'flex';
      if (SP.accessToken && SP.tokenExpiry > Date.now()) {
        btn.classList.add('connected');
        document.getElementById('spotifyBtnIcon').textContent = '🟢';
        document.getElementById('spotifyBtnLabel').textContent = 'Live';
        btn.title = 'Spotify connected';
        btn.onclick = () => { fetchNowPlaying(); fetchRecentTracks(); };
      } else {
        btn.classList.remove('connected');
        document.getElementById('spotifyBtnIcon').textContent = '🔗';
        document.getElementById('spotifyBtnLabel').textContent = 'Login';
        btn.title = 'Connect Spotify';
        btn.onclick = spotifyLogin;
      }
    }

    /* ── Show modal ── */
    function spotifyLogin() {
      if (SP.accessToken && SP.tokenExpiry > Date.now()) {
        fetchNowPlaying(); fetchRecentTracks(); return;
      }
      const modal = document.getElementById('spotify-modal');
      modal.classList.add('show');
      if (SP.clientId) document.getElementById('spm-client-id').value = SP.clientId;
      document.getElementById('spm-redirect-uri').textContent = window.location.origin + window.location.pathname;
    }
    function closeSpotifyModal() { document.getElementById('spotify-modal').classList.remove('show'); }

    /* ── PKCE flow ── */
    async function spotifyAuthorize() {
      const cid = document.getElementById('spm-client-id').value.trim();
      const errEl = document.getElementById('spm-error');
      if (!cid) { errEl.textContent = 'Please enter your Client ID.'; errEl.classList.add('show'); return; }
      errEl.classList.remove('show');
      SP.clientId = cid;
      try { localStorage.setItem('sp_client_id', cid); } catch(e) {}
      const verifier = generateCodeVerifier();
      const challenge = await generateCodeChallenge(verifier);
      const state = Math.random().toString(36).slice(2);
      try { sessionStorage.setItem('sp_verifier', verifier); sessionStorage.setItem('sp_state', state); } catch(e) {}
      const redirectUri = window.location.origin + window.location.pathname;
      const params = new URLSearchParams({ client_id: cid, response_type: 'code', redirect_uri: redirectUri, scope: SP.SCOPES, state, code_challenge_method: 'S256', code_challenge: challenge });
      window.location.href = 'https://accounts.spotify.com/authorize?' + params.toString();
    }

    /* ── Handle OAuth callback ── */
    async function handleOAuthCallback() {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code'), state = params.get('state');
      if (!code) return;
      window.history.replaceState({}, '', window.location.origin + window.location.pathname);
      let verifier, savedState;
      try { verifier = sessionStorage.getItem('sp_verifier'); savedState = sessionStorage.getItem('sp_state'); sessionStorage.removeItem('sp_verifier'); sessionStorage.removeItem('sp_state'); } catch(e) {}
      if (!verifier) return;
      if (state !== savedState) { alert('Spotify auth state mismatch. Try again.'); return; }
      const cid = SP.clientId || (localStorage.getItem('sp_client_id') || '');
      if (!cid) return;
      try {
        const redirectUri = window.location.origin + window.location.pathname;
        const res = await fetch('https://accounts.spotify.com/api/token', {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, client_id: cid, code_verifier: verifier })
        });
        const data = await res.json();
        if (data.access_token) {
          SP.accessToken = data.access_token;
          SP.tokenExpiry = Date.now() + (data.expires_in - 60) * 1000;
          try { localStorage.setItem('sp_access_token', SP.accessToken); localStorage.setItem('sp_token_expiry', SP.tokenExpiry.toString()); if (data.refresh_token) localStorage.setItem('sp_refresh_token', data.refresh_token); } catch(e) {}
          onSpotifyConnected();
        } else { alert('Spotify auth failed: ' + (data.error_description || data.error || 'Unknown')); }
      } catch(e) { alert('Token exchange error: ' + e.message); }
    }

    /* ── Token refresh ── */
    async function refreshSpotifyToken() {
      const cid = SP.clientId || localStorage.getItem('sp_client_id');
      let rt; try { rt = localStorage.getItem('sp_refresh_token'); } catch(e) {}
      if (!rt || !cid) return false;
      try {
        const res = await fetch('https://accounts.spotify.com/api/token', {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: rt, client_id: cid })
        });
        const data = await res.json();
        if (data.access_token) {
          SP.accessToken = data.access_token;
          SP.tokenExpiry = Date.now() + (data.expires_in - 60) * 1000;
          try { localStorage.setItem('sp_access_token', SP.accessToken); localStorage.setItem('sp_token_expiry', SP.tokenExpiry.toString()); if (data.refresh_token) localStorage.setItem('sp_refresh_token', data.refresh_token); } catch(e) {}
          return true;
        }
      } catch(e) {}
      return false;
    }
    async function ensureToken() {
      if (SP.accessToken && SP.tokenExpiry > Date.now()) return true;
      return await refreshSpotifyToken();
    }

    /* ── Connected ── */
    function onSpotifyConnected() {
      updateSpotifyBtn();
      const dash = document.getElementById('dashboard');
      if (dash && dash.style.display !== 'none') {
        document.getElementById('live-panel').classList.add('visible');
      }
      fetchNowPlaying();
      fetchRecentTracks();
      clearInterval(SP.pollTimer);
      SP.pollTimer = setInterval(fetchNowPlaying, 15000);
    }

    /* ── Observe dashboard visibility ── */
    const _dashObs = new MutationObserver(() => {
      const dash = document.getElementById('dashboard');
      if (dash && dash.style.display !== 'none' && SP.accessToken && SP.tokenExpiry > Date.now()) {
        document.getElementById('live-panel').classList.add('visible');
        fetchNowPlaying(); fetchRecentTracks();
      }
    });
    document.addEventListener('DOMContentLoaded', () => {
      const dash = document.getElementById('dashboard');
      if (dash) _dashObs.observe(dash, { attributes: true, attributeFilter: ['style'] });
      initSpotifyLive();
      checkAndRestoreSession();
    });

    /* ── Disconnect ── */
    function spotifyDisconnect() {
      SP.accessToken = null; SP.tokenExpiry = 0; SP.isPlaying = false;
      clearInterval(SP.pollTimer); cancelAnimationFrame(SP.rafId);
      try { localStorage.removeItem('sp_access_token'); localStorage.removeItem('sp_token_expiry'); localStorage.removeItem('sp_refresh_token'); } catch(e) {}
      document.getElementById('live-panel').classList.remove('visible');
      document.getElementById('now-playing-wrap').innerHTML = '';
      document.getElementById('recent-tracks-wrap').innerHTML = '';
      document.getElementById('np-bar').classList.remove('visible');
      _setCtxShift(false);
      updateSpotifyBtn();
    }

    /* ── Collapsible panel toggle ── */
    function toggleLiveSuper() {
      const body = document.getElementById('liveSuperBody');
      const chev = document.getElementById('liveSuperChevron');
      if (!body) return;
      const collapsed = body.classList.toggle('collapsed');
      if (chev) chev.classList.toggle('open', !collapsed);
      /* Recalculate scroll positions after height change */
      setTimeout(() => { if (typeof ScrollTrigger !== 'undefined') debouncedSTRefresh(); }, 350);
    }

    function toggleLivePanel() {
      SP.livePanelCollapsed = !SP.livePanelCollapsed;
      document.getElementById('liveBody').classList.toggle('collapsed', SP.livePanelCollapsed);
      document.getElementById('liveChevron').classList.toggle('open', !SP.livePanelCollapsed);
      setTimeout(() => { if (typeof ScrollTrigger !== 'undefined') debouncedSTRefresh(); }, 350);
    }

    /* ── Bar / panel open/close ── */
    function npBarClick(e) {
      if (e.target.tagName === 'BUTTON') return;
      toggleCtxPanel();
    }
    function _setCtxShift(open) {
      document.getElementById('np-bar').classList.toggle('shifted', open);
      document.getElementById('np-ctx').classList.toggle('open', open);
      document.getElementById('npb-expand-btn').textContent = open ? '‹ COLLAPSE' : 'EXPAND ›';
      const dash = document.getElementById('dashboard');
      if (dash) dash.classList.toggle('ctx-shifted', open);
      const hdr = document.querySelector('header');
      if (hdr) hdr.classList.toggle('ctx-shifted', open);
    }
    function toggleCtxPanel() {
      const willOpen = !document.getElementById('np-ctx').classList.contains('open');
      _setCtxShift(willOpen);
      if (willOpen) {
        const src = document.getElementById('recent-tracks-wrap');
        const dst = document.getElementById('npc-recent-wrap');
        if (src && dst) dst.innerHTML = src.innerHTML;
      }
    }
    function openCtxPanel() {
      _setCtxShift(true);
      const src = document.getElementById('recent-tracks-wrap');
      const dst = document.getElementById('npc-recent-wrap');
      if (src && dst) dst.innerHTML = src.innerHTML;
    }
    function closeCtxPanel() { _setCtxShift(false); }
    function npCtxBgClick(e) {
      if (e.target === document.getElementById('np-ctx')) closeCtxPanel();
    }

    /* ── Bar hide (keep for compat) ── */
    function hideFloat() {
      SP.floatHidden = true;
      document.getElementById('np-bar').classList.remove('visible');
    }

    /* ── Update sticky bar + context panel ── */
    function updateFloat(track, isPlaying, pct, progressMs, artists, art) {
      if (SP.floatHidden) return;
      const bar = document.getElementById('np-bar');

      /* ── Bar updates ── */
      const artHtml = art
        ? `<img class="npb-art" src="${art}" alt="">`
        : `<div class="npb-art-ph">🎵</div>`;
      document.getElementById('npb-art-wrap').innerHTML = artHtml;
      document.getElementById('npb-track').textContent   = track.name;
      document.getElementById('npb-artist').textContent  = artists;
      document.getElementById('npb-fill').style.width    = pct + '%';
      document.getElementById('npb-elapsed').textContent = msToMMSS(progressMs);
      document.getElementById('npb-duration').textContent = msToMMSS(track.duration_ms || 0);
      const playBtn = document.getElementById('npb-play-btn');
      if (playBtn) playBtn.textContent = isPlaying ? '⏸' : '▶';
      document.getElementById('npb-bars').querySelectorAll('.npb-bar').forEach(b => b.classList.toggle('paused', !isPlaying));
      bar.classList.add('visible');

      /* ── Context panel updates ── */
      /* art — full-width in panel */
      const panelArtHtml = art
        ? `<img class="npc-art-img" src="${art}" alt="">`
        : `<span class="npc-art-ph">🎵</span>`;
      document.getElementById('npc-art-wrap').innerHTML = panelArtHtml;

      document.getElementById('npc-track').textContent    = track.name;
      document.getElementById('npc-artist').textContent   = artists;
      document.getElementById('npc-fill').style.width     = pct + '%';
      document.getElementById('npc-elapsed').textContent  = msToMMSS(progressMs);
      document.getElementById('npc-duration').textContent = msToMMSS(track.duration_ms || 0);
      const npcPlay = document.getElementById('npc-play-btn');
      if (npcPlay) npcPlay.textContent = isPlaying ? '⏸' : '▶';
      document.getElementById('npc-bars').querySelectorAll('.npc-bar').forEach(b => b.classList.toggle('paused', !isPlaying));

      /* seekable progress in ctx panel */
      const npcProgBg = document.getElementById('npc-prog-bg');
      if (npcProgBg && !npcProgBg._seekInited) {
        npcProgBg._seekInited = true;
        npcProgBg.addEventListener('click', async (e) => {
          const rect = npcProgBg.getBoundingClientRect();
          const posMs = Math.floor((e.clientX - rect.left) / rect.width * (track.duration_ms || 0));
          if (!await ensureToken()) return;
          await fetch(`https://api.spotify.com/v1/me/player/seek?position_ms=${posMs}`, {
            method: 'PUT', headers: { Authorization: 'Bearer ' + SP.accessToken }
          });
          SP.progressMs = posMs; SP.progressTimestamp = performance.now();
        });
      }

      /* sync recent tracks if panel open */
      if (document.getElementById('np-ctx').classList.contains('open')) {
        const src = document.getElementById('recent-tracks-wrap');
        const dst = document.getElementById('npc-recent-wrap');
        if (src && dst) dst.innerHTML = src.innerHTML;
      }

      fetchDeviceBadge();
    }

    /* ── Fetch Now Playing ── */
    async function fetchNowPlaying() {
      if (!await ensureToken()) return;
      try {
        const res = await fetch('https://api.spotify.com/v1/me/player/currently-playing', {
          headers: { Authorization: 'Bearer ' + SP.accessToken }
        });
        if (res.status === 204 || res.status === 404) { renderNowPlaying(null, false, 0); return; }
        if (res.status === 401) { await refreshSpotifyToken(); fetchNowPlaying(); return; }
        const data = await res.json();
        if (data && data.item) {
          /* Sync progress: API gave us position at this moment */
          SP.progressMs = data.progress_ms || 0;
          SP.progressTimestamp = performance.now();
          SP.trackDuration = data.item.duration_ms || 0;
          SP.isPlaying = data.is_playing;
          renderNowPlaying(data.item, data.is_playing, data.progress_ms);
          if (data.is_playing) startProgressTicker();
          else cancelAnimationFrame(SP.rafId);
        } else {
          SP.isPlaying = false; cancelAnimationFrame(SP.rafId);
          renderNowPlaying(null, false, 0);
        }
      } catch(e) { renderNowPlaying(null, false, 0, true); }
    }

    function msToMMSS(ms) {
      const s = Math.floor(ms / 1000);
      return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    }

    function renderNowPlaying(track, isPlaying, progressMs, error) {
      const wrap = document.getElementById('now-playing-wrap');
      if (!wrap) return;

      const bars = document.getElementById('npBarsEl');
      if (bars) bars.querySelectorAll('.np-bar').forEach(b => b.classList.toggle('paused', !isPlaying));

      if (!track) {
        wrap.innerHTML = `<div class="np-nothing">${error ? '⚠ Could not reach Spotify' : 'Nothing playing right now &nbsp;🎧'}</div>`;
        document.getElementById('np-bar').classList.remove('visible');
        return;
      }

      const art = track.album?.images?.[0]?.url;
      const artEl = art
        ? `<div class="np-art-wrap"><img class="np-art" src="${art}" alt=""><div class="np-art-bars"><div class="np-art-bar${!isPlaying?' paused':''}" style="height:5px"></div><div class="np-art-bar${!isPlaying?' paused':''}" style="height:8px"></div><div class="np-art-bar${!isPlaying?' paused':''}" style="height:4px"></div></div></div>`
        : `<div class="np-art-placeholder">🎵</div>`;
      const pct = track.duration_ms ? (progressMs / track.duration_ms) * 100 : 0;
      const artists = (track.artists || []).map(a => a.name).join(', ');
      const durMs = track.duration_ms || 0;
      const trackId = track.id || '';

      wrap.innerHTML = `
        <div class="np-card">
          <div class="np-card-bg" id="np-card-bg"${art ? ` style="background-image:url('${art}')"` : ''}></div>
          ${artEl}
          <div class="np-info">
            <div class="np-track">${escHtml(track.name)}</div>
            <div class="np-artist">${escHtml(artists)}</div>
            <div class="np-album">${escHtml(track.album?.name || '')}</div>
            <div class="np-progress-wrap">
              <div class="np-progress-bar" id="np-prog-bar" title="Click to seek">
                <div class="np-progress-fill" id="np-fill-inline" style="width:${pct}%"></div>
              </div>
              <div class="np-times"><span id="np-elapsed-inline">${msToMMSS(progressMs)}</span><span>${msToMMSS(durMs)}</span></div>
            </div>
          </div>
          <button class="np-like" id="np-like-btn" onclick="npToggleLike('${trackId}')" title="Save to library">♡</button>
        </div>`;

      /* Seekable progress bar */
      const progBar = document.getElementById('np-prog-bar');
      if (progBar) {
        progBar.addEventListener('click', async (e) => {
          const rect = progBar.getBoundingClientRect();
          const pct = (e.clientX - rect.left) / rect.width;
          const posMs = Math.floor(pct * durMs);
          if (!await ensureToken()) return;
          await fetch(`https://api.spotify.com/v1/me/player/seek?position_ms=${posMs}`, {
            method: 'PUT', headers: { Authorization: 'Bearer ' + SP.accessToken }
          });
          SP.progressMs = posMs; SP.progressTimestamp = performance.now();
        });
      }

      /* Check if liked */
      checkLiked(trackId);
      fetchTrackStats(track);

      updateFloat(track, isPlaying, pct, progressMs, artists, art);
    }

    /* Like helpers */
    SP._currentTrackId = null;
    SP._currentLiked = false;
    async function checkLiked(trackId) {
      SP._currentTrackId = trackId;
      if (!trackId || !await ensureToken()) return;
      try {
        // Feb 2026 API: per-type /me/tracks/contains removed -> /me/library/contains?uris=
        const res = await fetch(`https://api.spotify.com/v1/me/library/contains?uris=${encodeURIComponent('spotify:track:' + trackId)}`, {
          headers: { Authorization: 'Bearer ' + SP.accessToken }
        });
        if (!res.ok) return;
        const data = await res.json();
        const liked = Array.isArray(data) && data[0] === true;
        SP._currentLiked = liked;
        ['np-like-btn','npb-like-btn','npc-like-btn'].forEach(id => {
          const btn = document.getElementById(id);
          if (btn) { btn.textContent = liked ? '♥' : '♡'; btn.classList.toggle('liked', liked); }
        });
      } catch(e) {}
    }
    async function npToggleLike(trackId) {
      if (!trackId || !await ensureToken()) return;
      const liked = SP._currentLiked;
      const method = liked ? 'DELETE' : 'PUT';
      // Feb 2026 API: PUT/DELETE /me/tracks removed -> /me/library?uris=
      await fetch(`https://api.spotify.com/v1/me/library?uris=${encodeURIComponent('spotify:track:' + trackId)}`, {
        method, headers: { Authorization: 'Bearer ' + SP.accessToken }
      }).catch(() => {});
      checkLiked(trackId);
    }
    async function npfToggleLike() {
      if (SP._currentTrackId) npToggleLike(SP._currentTrackId);
    }

    /* ── Track Stats for Sidebar Panel ── */
    SP._currentTrackData = null; // full track object
    SP._statPeriod = 'lifetime'; // 'lifetime' | 'year' | 'month'

    function switchStatPeriod(period, btn) {
      SP._statPeriod = period;
      document.querySelectorAll('.npc-stat-tab').forEach(b => b.classList.remove('act'));
      if (btn) btn.classList.add('act');
      renderTrackStats();
      if (SP._allTrackArtists && SP._allTrackArtists.length) {
        renderArtistStats(SP._currentArtistData);
      }
    }

    function fmtDate(isoStr) {
      if (!isoStr) return '—';
      const d = new Date(isoStr);
      return d.toLocaleDateString(undefined, { day:'numeric', month:'short', year:'2-digit' });
    }

    function renderTrackStats() {
      const track = SP._currentTrackData;
      const wrap = document.getElementById('npc-stats-wrap');
      if (!track || !wrap) return;
      wrap.style.display = 'block';

      const durMs = track.duration_ms || 0;
      const durMin = Math.round(durMs / 60000 * 10) / 10;

      // Local stats from uploaded listening history (S array)
      // cleanText: local data is normalized at ingest, normalize API names the same way before matching
      const trackName = cleanText(track.name || '').toLowerCase();
      const artistName = cleanText(track.artists?.[0]?.name || '').toLowerCase();
      const now = new Date();
      const allData = typeof S !== 'undefined' ? S : [];

      // All-time filtered (for first heard — always lifetime)
      const allFiltered = allData.filter(x => {
        const n = (x.track || '').toLowerCase();
        const a = (x.artist || '').toLowerCase();
        return n === trackName && a.includes(artistName.split(' ')[0]);
      });

      // Period filtered (for streams/minutes)
      let filtered = allFiltered.slice();
      if (SP._statPeriod === 'year') {
        const cutoff = new Date(now.getFullYear(), 0, 1).toISOString();
        filtered = filtered.filter(x => x.ts && x.ts >= cutoff);
      } else if (SP._statPeriod === 'month') {
        const cutoff = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        filtered = filtered.filter(x => x.ts && x.ts >= cutoff);
      }

      // First heard — earliest timestamp across all time
      const timestamps = allFiltered.map(x => x.ts).filter(Boolean).sort();
      const firstHeard = timestamps.length ? fmtDate(timestamps[0]) : (allData.length ? 'NOT YET' : '—');

      const streams = filtered.length;
      const minutes = streams > 0
        ? Math.round(filtered.reduce((a, x) => a + (x.ms || durMs), 0) / 60000)
        : '—';

      // Listening share bar: this track's streams / total streams (period)
      const totalStreams = filtered.length > 0 ? allData.filter(x => {
        if (SP._statPeriod === 'year') { const c = new Date(now.getFullYear(),0,1).toISOString(); return !x.ts || x.ts >= c; }
        if (SP._statPeriod === 'month') { const c = new Date(now.getFullYear(),now.getMonth(),1).toISOString(); return !x.ts || x.ts >= c; }
        return true;
      }).length : 1;
      const sharePct = streams > 0 ? Math.min(100, (streams / totalStreams) * 100 * 10) : 0;

      document.getElementById('npc-stat-first-heard').textContent = firstHeard;
      document.getElementById('npc-stat-streams').textContent = streams > 0 ? streams.toLocaleString() : (allData.length ? '0' : '—');
      document.getElementById('npc-stat-minutes').textContent = minutes !== '—' ? minutes + ' min' : '—';
      document.getElementById('npc-stat-duration').textContent = durMin + ' min';
      const bar = document.getElementById('npc-stat-bar');
      if (bar) bar.style.width = sharePct + '%';
    }

    async function fetchTrackStats(track) {
      SP._currentTrackData = track;
      renderTrackStats();
      npcUpdateRankBadge();
      // Multi-artist: fetch stats for ALL artists, not just the first
      if (track && track.artists && track.artists.length) {
        // Show combined artist name
        const allNames = track.artists.map(a => a.name).join(', ');
        // Fetch first artist's Spotify data for avatar/genres, but render stats for all
        fetchArtistStats(track.artists[0].id, allNames, track.artists);
      }
    }

    /* ── Artist Stats for Sidebar Panel ── */
    SP._currentArtistData = null;

    async function fetchArtistStats(artistId, artistName, allArtists) {
      const container = document.getElementById('npc-artist-stats-container');
      if (!container) return;
      container.style.display = 'block';
      SP._allTrackArtists = allArtists || [{ name: artistName }];

      // Render local stats immediately from uploaded data — one card per artist
      renderArtistStats(null);

      // Fetch Spotify artist data if connected (for primary artist only)
      if (!SP.accessToken || SP.tokenExpiry <= Date.now()) return;
      try {
        const res = await fetch('https://api.spotify.com/v1/artists/' + artistId, {
          headers: { Authorization: 'Bearer ' + SP.accessToken }
        });
        if (!res.ok) return;
        const artist = await res.json();
        SP._currentArtistData = artist;
        renderArtistStats(artist);
      } catch(e) {}
    }

    function renderArtistStats(spotifyArtist) {
      const container = document.getElementById('npc-artist-stats-container');
      if (!container) return;
      container.style.display = 'block';

      const artists = SP._allTrackArtists || [];
      if (!artists.length) { container.innerHTML = ''; return; }

      const allData = typeof S !== 'undefined' ? S : [];
      const now = new Date();

      // Build one card per artist
      container.innerHTML = artists.map((artistObj, idx) => {
        const name = artistObj.name || '—';
        const nameLower = cleanText(name).toLowerCase();

        // Match this specific artist only
        function matchesThisArtist(x) {
          const xArtist = (x.artist || '').toLowerCase();
          return xArtist.includes(nameLower.split(' ')[0]) && xArtist.includes(nameLower.split(' ').pop());
        }

        // All-time data for this artist
        const allArtistData = allData.filter(matchesThisArtist);

        // Period-filtered for plays/minutes
        let localData = allArtistData.slice();
        if (SP._statPeriod === 'year') {
          const cutoff = new Date(now.getFullYear(), 0, 1).toISOString();
          localData = localData.filter(x => x.ts && x.ts >= cutoff);
        } else if (SP._statPeriod === 'month') {
          const cutoff = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
          localData = localData.filter(x => x.ts && x.ts >= cutoff);
        }

        const plays = localData.length;
        const minutes = plays > 0
          ? Math.round(localData.reduce((a, x) => a + (x.ms || 180000), 0) / 60000)
          : null;

        // First heard
        const timestamps = allArtistData.map(x => x.ts).filter(Boolean).sort();
        const firstHeard = timestamps.length ? fmtDate(timestamps[0]) : (allData.length ? 'NOT YET' : '—');

        // Unique songs
        const uniqueSongs = new Set(allArtistData.map(x => (x.track||'').toLowerCase())).size;

        // Listening share
        const totalPeriodPlays = localData.length > 0 ? (SP._statPeriod === 'lifetime' || SP._statPeriod === undefined
          ? allData.length
          : allData.filter(x => {
              if (SP._statPeriod === 'year') { const c = new Date(now.getFullYear(),0,1).toISOString(); return !x.ts || x.ts >= c; }
              if (SP._statPeriod === 'month') { const c = new Date(now.getFullYear(),now.getMonth(),1).toISOString(); return !x.ts || x.ts >= c; }
              return true;
            }).length) : 1;
        const sharePct = plays > 0 ? Math.min(100, (plays / totalPeriodPlays) * 100 * 5) : 0;

        // Genres (only for first artist if Spotify data available)
        const genres = (idx === 0 && spotifyArtist && spotifyArtist.genres) ? spotifyArtist.genres.slice(0, 4) : [];
        const imgUrl = (idx === 0 && spotifyArtist && spotifyArtist.images && spotifyArtist.images[0]) ? spotifyArtist.images[0].url : '';

        return `<div class="npc-artist-stats-wrap">
          <div class="npc-artist-stats-header">
            <div class="npc-artist-avatar">${imgUrl ? '<img src="'+escHtml(imgUrl)+'" alt="">' : '🎤'}</div>
            <span class="npc-artist-stats-name">${escHtml(name)}</span>
            <span class="npc-artist-stats-title">ARTIST</span>
          </div>
          <div class="npc-artist-stats-grid">
            <div class="npc-stat-cell">
              <div class="npc-stat-lbl">FIRST HEARD</div>
              <div class="npc-stat-val" style="font-size:.7rem">${firstHeard}</div>
            </div>
            <div class="npc-stat-cell">
              <div class="npc-stat-lbl">YOUR PLAYS</div>
              <div class="npc-stat-val">${plays > 0 ? plays.toLocaleString() : (allData.length ? '0' : '—')}</div>
            </div>
            <div class="npc-stat-cell">
              <div class="npc-stat-lbl">YOUR MINUTES</div>
              <div class="npc-stat-val">${minutes !== null ? minutes + ' min' : '—'}</div>
            </div>
            <div class="npc-stat-cell">
              <div class="npc-stat-lbl">UNIQUE SONGS</div>
              <div class="npc-stat-val">${uniqueSongs > 0 ? uniqueSongs : (allData.length ? '0' : '—')}</div>
            </div>
          </div>
          <div class="npc-stat-bar-wrap">
            <div class="npc-stat-bar-lbl">LISTENING SHARE</div>
            <div class="npc-stat-bar-bg"><div class="npc-stat-bar-fill" style="width:${sharePct}%"></div></div>
          </div>
          ${genres.length ? '<div class="npc-artist-genre-row">' + genres.map(g => '<span class="npc-artist-genre-tag">' + escHtml(String(g).toUpperCase()) + '</span>').join('') + '</div>' : ''}
        </div>`;
      }).join('');
    }

    /* ── Album art dominant color → CSS var (kept for future use) ── */
    function extractGlowColor(artUrl, el) {}

    /* Device badge → replaced with dynamic rank badge */
    async function fetchDeviceBadge() {
      // Now a no-op — rank badge handled by npcUpdateRankBadge
      npcUpdateRankBadge();
    }

    /* Dynamic rank badge: shows #N / total in the controls row */
    function npcUpdateRankBadge() {
      const badge = document.getElementById('npc-device-badge');
      if (!badge) return;
      const track = SP._currentTrackData;
      if (!track || !track.name) { badge.textContent = ''; return; }
      const allData = typeof S !== 'undefined' ? S : [];
      if (!allData.length) { badge.textContent = ''; return; }

      const trackName = cleanText(track.name || '').toLowerCase();
      const artistName = cleanText(track.artists && track.artists[0] ? track.artists[0].name : '').toLowerCase();

      // Count plays per unique track
      const trackCounts = {};
      allData.forEach(x => {
        const k = ((x.track||'')+'||'+(x.artist||'')).toLowerCase();
        trackCounts[k] = (trackCounts[k] || 0) + 1;
      });

      // Sort by plays descending
      const sorted = Object.entries(trackCounts).sort((a,b) => b[1] - a[1]);
      const totalTracks = sorted.length;

      // Find this track's rank
      const searchKey = (trackName + '||' + artistName).toLowerCase();
      let rank = -1;
      for (let i = 0; i < sorted.length; i++) {
        if (sorted[i][0].includes(trackName) && sorted[i][0].includes(artistName.split(' ')[0])) {
          rank = i + 1;
          break;
        }
      }

      if (rank > 0) {
        badge.textContent = '#' + rank.toLocaleString() + ' / ' + totalTracks.toLocaleString();
        badge.title = 'Track rank #' + rank + ' out of ' + totalTracks + ' unique tracks in your library';
        badge.style.display = 'inline';
      } else {
        badge.textContent = 'NEW';
        badge.title = 'This track is not in your uploaded listening history';
        badge.style.display = 'inline';
      }
    }

    /* Rank section period tabs */
    SP._rankPeriod = 'lifetime';
    function npcSetRankPeriod(period, btn) {
      SP._rankPeriod = period;
      const wrap = btn.parentElement;
      wrap.querySelectorAll('.npc-rank-ptab').forEach(b => b.classList.remove('act'));
      btn.classList.add('act');
      npcRenderRank();
    }

    function npcRenderRank() {
      const track = SP._currentTrackData;
      if (!track || !track.name) return;
      const allData = typeof S !== 'undefined' ? S : [];
      if (!allData.length) return;

      const now = new Date();
      let filtered = allData;
      if (SP._rankPeriod === 'year') {
        const cutoff = new Date(now.getFullYear(), 0, 1).toISOString();
        filtered = allData.filter(x => x.ts && x.ts >= cutoff);
      } else if (SP._rankPeriod === 'month') {
        const cutoff = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        filtered = allData.filter(x => x.ts && x.ts >= cutoff);
      }

      const trackName = cleanText(track.name || '').toLowerCase();
      const artistName = cleanText(track.artists && track.artists[0] ? track.artists[0].name : '').toLowerCase();

      const trackCounts = {};
      filtered.forEach(x => {
        const k = ((x.track||'')+'||'+(x.artist||'')).toLowerCase();
        trackCounts[k] = (trackCounts[k] || 0) + 1;
      });

      const sorted = Object.entries(trackCounts).sort((a,b) => b[1] - a[1]);
      const totalTracks = sorted.length;
      let rank = -1, myPlays = 0;
      for (let i = 0; i < sorted.length; i++) {
        if (sorted[i][0].includes(trackName) && sorted[i][0].includes(artistName.split(' ')[0])) {
          rank = i + 1;
          myPlays = sorted[i][1];
          break;
        }
      }
      const topPlays = sorted.length ? sorted[0][1] : 1;
      const pct = myPlays > 0 ? Math.round((myPlays / topPlays) * 100) : 0;

      const numEl = document.getElementById('npc-rank-num');
      const ofEl = document.getElementById('npc-rank-of-total');
      const barDesc = document.getElementById('npc-rank-bar-desc');
      const barMins = document.getElementById('npc-rank-bar-mins');
      const barFill = document.getElementById('npc-rank-bar-fill');
      const rankWrap = document.getElementById('npc-rank-wrap');

      if (rankWrap) rankWrap.style.display = 'none';
      if (numEl) numEl.textContent = rank > 0 ? '#' + rank : '—';
      if (ofEl) ofEl.textContent = 'of ' + totalTracks.toLocaleString() + ' tracks';
      if (barDesc) barDesc.textContent = myPlays + ' streams';
      if (barMins) barMins.textContent = rank > 0 ? 'top ' + Math.max(1, Math.round(rank/totalTracks*100)) + '%' : '—';
      if (barFill) barFill.style.width = pct + '%';
    }

    /* npcRenderEnhancements — called by sidebar observer */
    function npcRenderEnhancements() {
      npcRenderRank();
      npcUpdateRankBadge();
    }

    /* Playback controls */
    async function spPlayerCmd(cmd) {
      SP._lastCmd = cmd;
      if (!await ensureToken()) return;
      try {
        if (cmd==='playpause') {
          const stateRes = await fetch('https://api.spotify.com/v1/me/player', {
            headers:{Authorization:'Bearer '+SP.accessToken}
          });
          if (stateRes.status===200) {
            const st = await stateRes.json();
            const ep = st.is_playing?'pause':'play';
            await fetch(`https://api.spotify.com/v1/me/player/${ep}`, {
              method:'PUT', headers:{Authorization:'Bearer '+SP.accessToken}
            });
          }
        } else if (cmd==='next') {
          await fetch('https://api.spotify.com/v1/me/player/next', {
            method:'POST', headers:{Authorization:'Bearer '+SP.accessToken}
          });
        } else if (cmd==='previous') {
          await fetch('https://api.spotify.com/v1/me/player/previous', {
            method:'POST', headers:{Authorization:'Bearer '+SP.accessToken}
          });
        }
        setTimeout(fetchNowPlaying, 700);
      } catch(e) {}
    }

    /* ── Fetch Recently Played ── */
    async function fetchRecentTracks() {
      if (!await ensureToken()) return;
      const wrap = document.getElementById('recent-tracks-wrap');
      if (!wrap) return;
      try {
        const res = await fetch('https://api.spotify.com/v1/me/player/recently-played?limit=10', {
          headers: { Authorization: 'Bearer ' + SP.accessToken }
        });
        if (res.status === 401) { await refreshSpotifyToken(); fetchRecentTracks(); return; }
        const data = await res.json();
        if (data.items && data.items.length) renderRecentTracks(data.items);
        else wrap.innerHTML = '<div class="np-nothing">No recent tracks found.</div>';
      } catch(e) {
        wrap.innerHTML = '<div class="np-nothing">Could not load recent tracks.</div>';
      }
    }

    function timeAgo(dateStr) {
      const diff = Date.now() - new Date(dateStr).getTime();
      const m = Math.floor(diff / 60000);
      if (m < 1) return 'just now';
      if (m < 60) return m + 'm ago';
      const h = Math.floor(m / 60);
      if (h < 24) return h + 'h ago';
      return Math.floor(h / 24) + 'd ago';
    }

    function renderRecentTracks(items) {
      const wrap = document.getElementById('recent-tracks-wrap');
      if (!wrap) return;
      wrap.innerHTML = items.map((item, i) => {
        const t = item.track;
        const art = t.album?.images?.[2]?.url || t.album?.images?.[1]?.url || t.album?.images?.[0]?.url;
        const artEl = art ? `<img class="rp-art" src="${art}" alt="" onerror="this.outerHTML='<div class=\\'rp-art-placeholder\\'>🎵</div>'">` : `<div class="rp-art-placeholder">🎵</div>`;
        const artists = (t.artists || []).map(a => a.name).join(', ');
        return `<div class="rp-item">
          <span class="rp-num">${i + 1}</span>
          ${artEl}
          <div class="rp-info">
            <div class="rp-track">${escHtml(t.name)}</div>
            <div class="rp-artist">${escHtml(artists)}</div>
          </div>
          <span class="rp-ago">${timeAgo(item.played_at)}</span>
        </div>`;
      }).join('');
    }

    // Feb 2026 API renamed playlist.tracks -> playlist.items; support both shapes
    function plTotal(p) { return (p && ((p.items && p.items.total) ?? (p.tracks && p.tracks.total))) || 0; }

    /* escHtml + cleanText are defined globally in the first <script> block */

    /* ══════════════════════════════════════
       PLAYLISTS PANEL
    ══════════════════════════════════════ */

    SP._playlists = [];       // raw list from API (ordered oldest→newest by index)
    SP._plSort = 'oldest';
    SP._plFilter = 'all';     // 'all' | 'mine' | 'following'
    SP._userId = null;        // fetched from /v1/me
    SP._plCollapsed = {};     // genre key → bool

    /* Genre palette — 12 colours cycling */
    const PL_GENRE_COLORS = [
      '#1DB954','#5b9cf6','#f5a623','#e05555','#a78bfa',
      '#34d399','#f472b6','#fb923c','#38bdf8','#a3e635','#e879f9','#fbbf24'
    ];
    const PL_GENRE_MAP = {
      'pop':'Pop','rock':'Rock','hip hop':'Hip-Hop','rap':'Hip-Hop',
      'r&b':'R&B','soul':'R&B','jazz':'Jazz','classical':'Classical',
      'electronic':'Electronic','edm':'Electronic','house':'Electronic',
      'techno':'Electronic','ambient':'Ambient','indie':'Indie',
      'metal':'Metal','punk':'Punk','folk':'Folk','country':'Country',
      'latin':'Latin','reggae':'Reggae','reggaeton':'Latin',
      'blues':'Blues','funk':'Funk','dance':'Dance',
      'k-pop':'K-Pop','anime':'Anime','world':'World'
    };

    function plGenreFromName(name) {
      const n = (name||'').toLowerCase();
      for (const [k,v] of Object.entries(PL_GENRE_MAP)) {
        if (n.includes(k)) return v;
      }
      return null;
    }

    function plGenreColor(genre, allGenres) {
      const idx = allGenres.indexOf(genre);
      return PL_GENRE_COLORS[idx % PL_GENRE_COLORS.length];
    }

    async function fetchAllPlaylists() {
      if (!await ensureToken()) return;
      // Fetch userId for owner filtering
      if (!SP._userId) {
        try {
          const meRes = await fetch('https://api.spotify.com/v1/me', { headers: { Authorization: 'Bearer ' + SP.accessToken } });
          if (meRes.ok) { const me = await meRes.json(); SP._userId = me.id; }
        } catch(e) {}
      }
      const wrap = document.getElementById('pl-genre-wrap');
      if (!wrap) return;
      wrap.innerHTML = '<div class="pl-loading">Fetching playlists…</div>';
      let all = [], url = 'https://api.spotify.com/v1/me/playlists?limit=50';
      try {
        while (url) {
          const res = await fetch(url, { headers: { Authorization: 'Bearer ' + SP.accessToken } });
          if (res.status === 401) { await refreshSpotifyToken(); fetchAllPlaylists(); return; }
          if (!res.ok) break;
          const data = await res.json();
          all = all.concat(data.items || []);
          url = data.next || null;
        }
        SP._playlists = all;
        const badge = document.getElementById('pl-count-badge');
        if (badge) badge.textContent = all.length + ' playlists';
        renderPlaylists();
      } catch(e) {
        wrap.innerHTML = '<div class="pl-loading">⚠ Could not load playlists</div>';
      }
    }

    function renderPlaylists() {
      const wrap = document.getElementById('pl-genre-wrap');
      if (!wrap) return;
      const q = (document.getElementById('pl-search')?.value || '').toLowerCase();
      let list = SP._playlists.slice();

      /* filter */
      if (q) list = list.filter(p => (p.name||'').toLowerCase().includes(q) || (p.description||'').toLowerCase().includes(q));
      if (SP._plFilter === 'mine' && SP._userId) list = list.filter(p => p.owner?.id === SP._userId);
      if (SP._plFilter === 'following' && SP._userId) list = list.filter(p => p.owner?.id !== SP._userId);

      /* determine oldest/newest by original index position */
      /* API returns playlists in reverse-chronological (newest first) on some accounts,
         so we treat index 0 of raw array as "newest" and last as "oldest" */
      const rawLen = SP._playlists.length;
      const oldestId = SP._playlists[rawLen - 1]?.id;
      const newestId = SP._playlists[0]?.id;

      /* sort */
      const sortKey = SP._plSort;
      if (sortKey === 'oldest') {
        list = list.slice().reverse(); // show oldest first
      } else if (sortKey === 'newest') {
        /* already newest-first from API */
      } else if (sortKey === 'name') {
        list.sort((a,b) => (a.name||'').localeCompare(b.name||''));
      } else if (sortKey === 'tracks') {
        list.sort((a,b) => plTotal(b) - plTotal(a));
      }

      /* group by genre (inferred from playlist name) */
      const groups = {};
      for (const p of list) {
        const g = plGenreFromName(p.name) || 'Other';
        if (!groups[g]) groups[g] = [];
        groups[g].push(p);
      }

      const allGenres = Object.keys(groups).sort((a,b) => a === 'Other' ? 1 : b === 'Other' ? -1 : groups[b].length - groups[a].length);

      if (!allGenres.length) {
        wrap.innerHTML = '<div class="pl-loading">No playlists found.</div>';
        return;
      }

      wrap.innerHTML = allGenres.map(genre => {
        const color = plGenreColor(genre, allGenres);
        const playlists = groups[genre];
        const collapsed = SP._plCollapsed[genre] ?? false;
        const cards = playlists.map(p => {
          const art = p.images?.[0]?.url;
          const artEl = art
            ? `<img class="pl-card-art" src="${escHtml(art)}" alt="" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="pl-card-art-ph" style="display:none">🎵</div>`
            : `<div class="pl-card-art-ph">🎵</div>`;
          const isOldest = p.id === oldestId;
          const isNewest = p.id === newestId;
          const tagEl = isOldest
            ? `<span class="pl-card-tag oldest">OLDEST</span>`
            : isNewest ? `<span class="pl-card-tag newest">NEWEST</span>` : '';
          const href = p.external_urls?.spotify || '#';
          return `<a class="pl-card" href="${escHtml(href)}" target="_blank" rel="noopener" title="${escHtml(p.name)}">
            ${tagEl}
            ${artEl}
            <div class="pl-card-body">
              <div class="pl-card-name">${escHtml(p.name)}</div>
              <div class="pl-card-meta">${plTotal(p)} tracks${p.public===false?' · 🔒':''}</div>
            </div>
          </a>`;
        }).join('');

        return `<div class="pl-genre-group">
          <div class="pl-genre-header" onclick="togglePlGenre('${escHtml(genre)}', this)">
            <div class="pl-genre-dot" style="background:${color}"></div>
            <span class="pl-genre-name">${escHtml(genre).toUpperCase()}</span>
            <span class="pl-genre-meta">${playlists.length} playlist${playlists.length!==1?'s':''}</span>
            <span class="pl-genre-chevron${collapsed?'':' open'}">▾</span>
          </div>
          <div class="pl-grid${collapsed?'':' open'}">${cards}</div>
        </div>`;
      }).join('');
    }

    function togglePlGenre(genre, headerEl) {
      SP._plCollapsed[genre] = !SP._plCollapsed[genre];
      const chevron = headerEl.querySelector('.pl-genre-chevron');
      const grid = headerEl.nextElementSibling;
      if (chevron) chevron.classList.toggle('open', !SP._plCollapsed[genre]);
      if (grid) grid.classList.toggle('open', !SP._plCollapsed[genre]);
    }

    function setPlFilter(key, btn) {
      SP._plFilter = key;
      document.querySelectorAll('.pl-filter-btn').forEach(b => b.classList.remove('act'));
      btn.classList.add('act');
      renderPlaylists();
    }

    function setPlSort(key, btn) {
      SP._plSort = key;
      document.querySelectorAll('.pl-sort-btn').forEach(b => b.classList.remove('act'));
      btn.classList.add('act');
      renderPlaylists();
    }

    function togglePlaylistsPanel() {
      SP._plPanelCollapsed = !SP._plPanelCollapsed;
      document.getElementById('plBody').style.display = SP._plPanelCollapsed ? 'none' : '';
      document.getElementById('playlistsChevron').classList.toggle('open', !SP._plPanelCollapsed);
      setTimeout(() => { if (typeof ScrollTrigger !== 'undefined') debouncedSTRefresh(); }, 350);
    }

    /* Hook into connect / disconnect / dashboard show */
    /* Playlist auto-show: patch SP callbacks after page load */
    document.addEventListener('DOMContentLoaded', () => {
      /* Show playlists panel whenever dashboard becomes visible while connected */
      const dash2 = document.getElementById('dashboard');
      if (dash2) {
        const plObs = new MutationObserver(() => {
          if (dash2.style.display !== 'none' && SP.accessToken && SP.tokenExpiry > Date.now()) {
            const plPanel = document.getElementById('playlists-panel');
            if (plPanel && plPanel.style.display === 'none') {
              plPanel.style.display = 'block';
              if (!SP._playlists || !SP._playlists.length) fetchAllPlaylists();
            }
          }
        });
        plObs.observe(dash2, { attributes: true, attributeFilter: ['style'] });
      }

      /* If already connected when page loads (token in localStorage), fetch playlists */
      if (SP.accessToken && SP.tokenExpiry > Date.now()) {
        const plPanel = document.getElementById('playlists-panel');
        const dash = document.getElementById('dashboard');
        if (plPanel && dash && dash.style.display !== 'none') {
          plPanel.style.display = 'block';
          fetchAllPlaylists();
        }
      }
    });

    /* Patch spotifyDisconnect to also hide playlists */
    (function() {
      const _orig = spotifyDisconnect;
      spotifyDisconnect = function() {
        _orig();
        const plPanel = document.getElementById('playlists-panel');
        if (plPanel) plPanel.style.display = 'none';
        SP._playlists = [];
      };
    })();

    /* Patch onSpotifyConnected to also show playlists */
    (function() {
      const _orig = onSpotifyConnected;
      onSpotifyConnected = function() {
        _orig();
        const plPanel = document.getElementById('playlists-panel');
        const dash = document.getElementById('dashboard');
        if (plPanel && dash && dash.style.display !== 'none') {
          plPanel.style.display = 'block';
          fetchAllPlaylists();
        }
      };
    })();

    /* ── Hide live button in YT mode ── */
    window.addEventListener('load', () => {
      updateSpotifyBtn();
      const toggle = document.getElementById('themeToggleBtn');
      if (toggle) toggle.addEventListener('click', () => setTimeout(updateSpotifyBtn, 100));
    });
