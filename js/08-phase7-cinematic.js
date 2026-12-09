  /* ══════════════════════════════════════════════════════════
     PHASE 7 — CINEMATIC & TIME FEATURES
  ══════════════════════════════════════════════════════════ */

  function initPhase7() {
    const wrap = document.getElementById('phase7-wrap');
    if (!wrap) return;
    wrap.style.display = 'block';
    p7YearReview();
    p7TimeCapsule();
    p7BarRace();
    p7MoodPlaylist();
    p7Predictor();
  }

  /* ── helpers ── */
  function p7S() { return (typeof S !== 'undefined' && S && S.length) ? S : (window.S||[]); }
  window.p7S = p7S;

  function p7MonthKey(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
  }

  function p7MonthLabel(key) {
    const [y,m] = key.split('-');
    return new Date(+y, +m-1, 1).toLocaleString('default',{month:'long',year:'numeric'});
  }

  function p7TopN(map, n=10) {
    return [...map.entries()].sort((a,b)=>b[1]-a[1]).slice(0,n);
  }

  /* ── F1: YEAR IN REVIEW ── */
  function p7YearReview() {
    const el = document.getElementById('p7YearReviewContent');
    if (!el) return;
    const all = p7S();
    if (!all.length) { el.innerHTML='<div style="color:var(--muted);font-size:.8rem">No data.</div>'; return; }

    const years = [...new Set(all.map(s => new Date(s.ts || s.endTime || s.played_at || 0).getFullYear()))].filter(y=>y>2000).sort((a,b)=>b-a);

    let selYear = years[0];
    let playing = false;
    let curIdx = 0;
    let timer = null;

    function buildMonths(year) {
      const filtered = all.filter(s => new Date(s.ts || s.endTime || s.played_at || 0).getFullYear() === year);
      const byMonth = {};
      filtered.forEach(s => {
        const mk = p7MonthKey(s.ts || s.endTime || s.played_at || 0);
        if (!byMonth[mk]) byMonth[mk] = { streams: [], artists: new Map(), tracks: new Map(), ms: 0 };
        const m = byMonth[mk];
        m.streams.push(s);
        const ar = s.artistName || s.artist || '';
        const tr = s.trackName || s.track || '';
        m.artists.set(ar, (m.artists.get(ar)||0)+1);
        m.tracks.set(tr, (m.tracks.get(tr)||0)+1);
        m.ms += (s.ms_played || s.msPlayed || s.ms || s.duration_ms || 0);
      });
      return Object.entries(byMonth).sort((a,b)=>a[0].localeCompare(b[0])).map(([mk,d])=>{
        const topArtist = p7TopN(d.artists,1)[0]?.[0] || '—';
        const topTrack = p7TopN(d.tracks,1)[0]?.[0] || '—';
        return { mk, label: p7MonthLabel(mk), topArtist, topTrack, streams: d.streams.length, hoursMs: d.ms };
      });
    }

    function render(months) {
      el.innerHTML = `
<div class="p7-yr-sel-row">
  <select class="p7-yr-sel" id="p7YrSel">${years.map(y=>`<option value="${y}"${y===selYear?' selected':''}>${y}</option>`).join('')}</select>
  <div class="p7-yr-controls">
    <button class="p7-yr-btn play-btn" id="p7YrPlay">▶ PLAY</button>
    <button class="p7-yr-btn" id="p7YrFs">⛶ FULLSCREEN</button>
  </div>
</div>
<div class="p7-yr-stage" id="p7YrStage">
  ${months.map((m,i)=>`
  <div class="p7-yr-month-card${i===0?' active':''}" data-idx="${i}">
    <div class="p7-yr-month-label">${m.label}</div>
    <div class="p7-yr-month-hero">${m.topArtist}</div>
    <div class="p7-yr-month-sub">Top track: ${m.topTrack}</div>
    <div class="p7-yr-month-stats">
      <div class="p7-yr-stat"><div class="p7-yr-stat-val">${m.streams.toLocaleString()}</div><div class="p7-yr-stat-lbl">STREAMS</div></div>
      <div class="p7-yr-stat"><div class="p7-yr-stat-val">${m.hoursMs>=3600000?Math.round(m.hoursMs/3600000)+'h':Math.round(m.hoursMs/60000)+'m'}</div><div class="p7-yr-stat-lbl">HOURS</div></div>
    </div>
  </div>`).join('')}
</div>
<div class="p7-yr-progress" id="p7YrPips" style="margin-bottom:12px">
  ${months.map((_,i)=>`<div class="p7-yr-pip${i===0?' current':''}" data-idx="${i}" onclick="p7GoMonth(${i})"></div>`).join('')}
</div>
<div class="p7-yr-fullscreen" id="p7YrFs2">
  <button class="p7-yr-fs-close" onclick="document.getElementById('p7YrFs2').classList.remove('open')">✕ EXIT</button>
  <div class="p7-yr-fs-inner" id="p7YrFsInner"></div>
</div>`;

      curIdx = 0;
      function updateCards() {
        document.querySelectorAll('#p7YrStage .p7-yr-month-card').forEach((c,i)=>c.classList.toggle('active',i===curIdx));
        document.querySelectorAll('#p7YrPips .p7-yr-pip').forEach((p,i)=>{
          p.classList.toggle('current',i===curIdx);
          p.classList.toggle('done',i<curIdx);
        });
        const m = months[curIdx];
        document.getElementById('p7YrFsInner').innerHTML = `<div class="p7-yr-month-label">${m.label}</div><div class="p7-yr-month-hero" style="font-size:3rem">${m.topArtist}</div><div class="p7-yr-month-sub" style="font-size:1rem;margin-bottom:24px">Top track: ${m.topTrack}</div><div class="p7-yr-month-stats"><div class="p7-yr-stat"><div class="p7-yr-stat-val" style="font-size:1.5rem">${m.streams.toLocaleString()}</div><div class="p7-yr-stat-lbl">STREAMS</div></div><div class="p7-yr-stat"><div class="p7-yr-stat-val" style="font-size:1.5rem">${m.hoursMs>=3600000?Math.round(m.hoursMs/3600000)+'h':Math.round(m.hoursMs/60000)+'m'}</div><div class="p7-yr-stat-lbl">HOURS</div></div></div>`;
      }

      window.p7GoMonth = function(i) {
        if (playing) { clearInterval(timer); playing=false; document.getElementById('p7YrPlay').textContent='▶ PLAY'; }
        curIdx = Math.max(0, Math.min(i, months.length-1));
        updateCards();
      };

      document.getElementById('p7YrPlay').onclick = function() {
        playing = !playing;
        this.textContent = playing ? '⏸ PAUSE' : '▶ PLAY';
        if (playing) {
          timer = setInterval(()=>{
            curIdx = (curIdx+1) % months.length;
            updateCards();
            if (curIdx === months.length-1) { clearInterval(timer); playing=false; document.getElementById('p7YrPlay').textContent='▶ PLAY'; }
          }, 1800);
        } else { clearInterval(timer); }
      };

      document.getElementById('p7YrFs').onclick = function() {
        document.getElementById('p7YrFs2').classList.add('open');
        updateCards();
      };

      document.getElementById('p7YrSel').onchange = function() {
        selYear = +this.value;
        clearInterval(timer); playing=false;
        render(buildMonths(selYear));
      };

      updateCards();
    }

    render(buildMonths(selYear));
  }

  /* ── F2: TIME CAPSULE ── */
  function p7TimeCapsule() {
    const el = document.getElementById('p7TimeCapsuleContent');
    if (!el) return;
    const all = p7S();
    if (!all.length) { el.innerHTML='<div style="color:var(--muted);font-size:.8rem">No data.</div>'; return; }

    const now = new Date();
    const todayMMDD = `${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;

    // Group by date YYYY-MM-DD
    const byDay = {};
    all.forEach(s=>{
      const d = new Date(s.ts || s.endTime || s.played_at || 0);
      const k = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
      if (!byDay[k]) byDay[k] = { streams:0, artists: new Map(), tracks: new Map() };
      byDay[k].streams++;
      const ar = s.artistName || s.artist || '';
      const tr = s.trackName || s.track || '';
      byDay[k].artists.set(ar,(byDay[k].artists.get(ar)||0)+1);
      byDay[k].tracks.set(tr,(byDay[k].tracks.get(tr)||0)+1);
    });

    const todayMatches = Object.entries(byDay).filter(([k])=>k.slice(5)===todayMMDD && k.slice(0,4)!==String(now.getFullYear())).sort((a,b)=>a[0].localeCompare(b[0]));
    const allEntries = Object.entries(byDay).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,60);

    function dayCard(k, d, highlight=false) {
      const yr = k.slice(0,4);
      const ago = now.getFullYear() - +yr;
      const topAr = p7TopN(d.artists,1)[0]?.[0]||'—';
      const topTr = p7TopN(d.tracks,1)[0]?.[0]||'—';
      return `<div class="p7-tc-item${highlight?' p7-tc-today':''}">
        <div class="p7-tc-date-col">
          <span class="p7-tc-yr">${k}</span>
          ${ago>0?`<span class="p7-tc-ago">${ago}y ago</span>`:'<span class="p7-tc-ago" style="color:var(--g)">Today</span>'}
        </div>
        <div>
          <div class="p7-tc-info-artist">${topAr}</div>
          <div class="p7-tc-info-track">${topTr}</div>
          <div class="p7-tc-info-streams">${d.streams} streams</div>
        </div>
      </div>`;
    }

    let html = '';
    if (todayMatches.length) {
      html += `<div class="p7-tc-today"><div class="p7-tc-today-lbl">✦ ON THIS DAY</div><div class="p7-tc-today-title">Your listening history for today</div><div class="p7-tc-today-sub">${todayMatches.length} year${todayMatches.length>1?'s':''} of data for ${now.toLocaleDateString('default',{month:'long',day:'numeric'})}</div></div>`;
      html += `<div class="p7-tc-list" style="margin-bottom:20px">${todayMatches.map(([k,d])=>dayCard(k,d,true)).join('')}</div>`;
    }
    html += `<div style="font-family:var(--mono);font-size:.55rem;letter-spacing:.12em;color:var(--muted);margin-bottom:10px">RECENT HISTORY</div>`;
    html += `<div class="p7-tc-list">${allEntries.map(([k,d])=>dayCard(k,d)).join('')}</div>`;
    el.innerHTML = html;
  }

  /* ── F3: TASTE TIMELINE RACE ── */
  function p7BarRace() {
    const el = document.getElementById('p7RaceContent');
    if (!el) return;
    const all = p7S();
    if (!all.length) { el.innerHTML='<div style="color:var(--muted);font-size:.8rem">No data.</div>'; return; }

    // Build cumulative monthly artist counts
    const byMonth = {};
    all.forEach(s=>{
      const mk = p7MonthKey(s.ts || s.endTime || s.played_at || 0);
      const ar = s.artistName || s.artist || '';
      if (!ar) return;
      if (!byMonth[mk]) byMonth[mk] = {};
      byMonth[mk][ar] = (byMonth[mk][ar]||0)+1;
    });

    const months = Object.keys(byMonth).sort();
    if (!months.length) { el.innerHTML='<div style="color:var(--muted);font-size:.8rem">Not enough data.</div>'; return; }

    // Build cumulative per month
    const cumulative = {};
    const allArtists = new Set();
    months.forEach(mk=>{
      const prev = cumulative[months[months.indexOf(mk)-1]] || {};
      cumulative[mk] = {...prev};
      Object.entries(byMonth[mk]).forEach(([ar,n])=>{
        cumulative[mk][ar] = (cumulative[mk][ar]||0)+n;
        allArtists.add(ar);
      });
    });

    const COLORS = ['#1DB954','#4ea8de','#c084fc','#f59e0b','#fb923c','#f43f5e','#34d399','#60a5fa','#a78bfa','#facc15'];

    let curMonth = 0;
    let playing = false;
    let timer = null;
    let speed = 900;
    let artistColorMap = {};
    let colorIdx = 0;

    el.innerHTML = `
<div class="p7-race-controls">
  <button class="p7-yr-btn play-btn" id="p7RacePlay">▶ PLAY</button>
  <button class="p7-race-speed act" onclick="p7RaceSpd(900,this)">1×</button>
  <button class="p7-race-speed" onclick="p7RaceSpd(450,this)">2×</button>
  <button class="p7-race-speed" onclick="p7RaceSpd(300,this)">3×</button>
  <button class="p7-race-speed" onclick="p7RaceSpd(180,this)">5×</button>
  <div class="p7-race-month-display" id="p7RaceMonth">—</div>
</div>
<div class="p7-race-stage" id="p7RaceStage"></div>`;

    window.p7RaceSpd = function(s, btn) {
      speed = s;
      document.querySelectorAll('.p7-race-speed').forEach(x=>x.classList.remove('act'));
      btn.classList.add('act');
      if (playing) { clearInterval(timer); timer=setInterval(advance,speed); }
    };

    function renderFrame(mk) {
      const data = cumulative[mk] || {};
      const top10 = Object.entries(data).sort((a,b)=>b[1]-a[1]).slice(0,10);
      const max = top10[0]?.[1] || 1;
      top10.forEach(([ar])=>{ if (!artistColorMap[ar]) artistColorMap[ar]=COLORS[colorIdx++%COLORS.length]; });
      document.getElementById('p7RaceMonth').textContent = p7MonthLabel(mk);
      const stage = document.getElementById('p7RaceStage');
      // Stable DOM: create rows on first render, update in-place after
      if (!stage._raceInit) {
        stage._raceInit = true;
        stage.innerHTML = Array.from({length:10},(_,i)=>`
          <div class="p7-race-bar-row" data-race-idx="${i}" style="transition:opacity 0.3s">
            <div class="p7-race-rank"></div>
            <div class="p7-race-artist"></div>
            <div class="p7-race-bar-wrap"><div class="p7-race-bar-fill" style="transition:width 0.5s ease;height:100%"></div></div>
            <div class="p7-race-count"></div>
          </div>`).join('');
      }
      const rows = stage.querySelectorAll('.p7-race-bar-row');
      rows.forEach((row, i) => {
        const [ar, cnt] = top10[i] || ['', 0];
        row.style.opacity = ar ? '1' : '0';
        row.querySelector('.p7-race-rank').textContent = ar ? i+1 : '';
        const artistEl = row.querySelector('.p7-race-artist');
        artistEl.textContent = ar;
        artistEl.title = ar;
        const fill = row.querySelector('.p7-race-bar-fill');
        fill.style.width = ar ? Math.round(cnt/max*100)+'%' : '0%';
        fill.style.background = ar ? (artistColorMap[ar]||'#1DB954') : '';
        row.querySelector('.p7-race-count').textContent = ar ? cnt : '';
      });
    }

    function advance() {
      renderFrame(months[curMonth]);
      curMonth++;
      if (curMonth >= months.length) { clearInterval(timer); playing=false; document.getElementById('p7RacePlay').textContent='▶ PLAY'; curMonth=0; }
    }

    document.getElementById('p7RacePlay').onclick = function() {
      playing = !playing;
      this.textContent = playing?'⏸ PAUSE':'▶ PLAY';
      if (playing) { timer=setInterval(advance,speed); } else { clearInterval(timer); }
    };

    renderFrame(months[0]);
  }

  /* ── F4: MOOD PLAYLIST BUILDER ── */
  function p7MoodPlaylist() {
    const el = document.getElementById('p7MoodContent');
    if (!el) return;
    const all = p7S();
    if (!all.length) { el.innerHTML='<div style="color:var(--muted);font-size:.8rem">No data.</div>'; return; }

    const now = new Date();
    const hr = now.getHours();
    const day = now.getDay(); // 0=Sun
    const mon = now.getMonth();
    const season = mon<=1||mon===11?'Winter':mon<=4?'Spring':mon<=7?'Summer':'Autumn';
    const isWeekend = day===0||day===6;
    const hrBand = (h)=>Math.floor(h/3);
    const curBand = hrBand(hr);

    // Find historically played tracks under similar conditions
    const candidates = {};
    all.forEach(s=>{
      const d = new Date(s.ts || s.endTime || s.played_at || 0);
      const sh = d.getHours();
      const sm = d.getMonth();
      const sSeason = sm<=1||sm===11?'Winter':sm<=4?'Spring':sm<=7?'Summer':'Autumn';
      const sWE = d.getDay()===0||d.getDay()===6;
      let score = 0;
      if (hrBand(sh)===curBand) score+=3;
      else if (Math.abs(sh-hr)<=2) score+=1;
      if (sSeason===season) score+=2;
      if (sWE===isWeekend) score+=1;
      if (score<2) return;
      const key = (s.trackName||s.track||'')+'|'+(s.artistName||s.artist||'');
      if (!candidates[key]) candidates[key]={track:s.trackName||s.track||'',artist:s.artistName||s.artist||'',score:0,plays:0};
      candidates[key].score+=score;
      candidates[key].plays++;
    });

    const top = Object.values(candidates).sort((a,b)=>b.score-a.score).slice(0,12).filter(x=>x.track);

    const hrLabel = `${hr}:00–${hr+3<24?hr+3:hr+3-24}:00`;
    const dayLabel = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][day];
    el.innerHTML = `
<div class="p7-mood-header">
  <div class="p7-mood-icon">${hr<6?'🌙':hr<12?'🌅':hr<18?'☀️':hr<22?'🌇':'🌙'}</div>
  <div class="p7-mood-ctx"><strong>What your past self played right now</strong>${hrLabel} · ${dayLabel} · ${season}${isWeekend?' · Weekend':''}</div>
</div>
${top.length?`<div class="p7-mood-track-list">${top.map((t,i)=>`
  <div class="p7-mood-track">
    <div class="p7-mood-tn">${i+1}</div>
    <div class="p7-mood-info">
      <div class="p7-mood-track-name">${t.track}</div>
      <div class="p7-mood-track-artist">${t.artist}</div>
    </div>
    <div class="p7-mood-plays">${t.plays}×</div>
  </div>`).join('')}</div>`:'<div style="color:var(--muted);font-size:.78rem">Not enough contextual history yet.</div>'}`;
  }

  /* ── F5: NEXT OBSESSION PREDICTOR ── */
  function p7Predictor() {
    const el = document.getElementById('p7PredictContent');
    if (!el) return;
    const all = p7S();
    if (!all.length) { el.innerHTML='<div style="color:var(--muted);font-size:.8rem">No data.</div>'; return; }

    const now = Date.now();
    const D30 = 30*24*3600*1000;
    const D7 = 7*24*3600*1000;

    // For each artist in last 30d, bucket into 4 weekly windows
    const artistWeeks = {};
    all.forEach(s=>{
      const ts = s.ts || s.endTime || s.played_at || 0;
      const age = now - new Date(ts).getTime();
      if (age > D30) return;
      const ar = s.artistName || s.artist || '';
      if (!ar) return;
      const week = Math.floor(age/D7); // 0=most recent
      if (!artistWeeks[ar]) artistWeeks[ar] = [0,0,0,0];
      artistWeeks[ar][3-week] = (artistWeeks[ar][3-week]||0)+1;
    });

    // Filter: 2-4 total plays, accelerating (last week > first week)
    const candidates = Object.entries(artistWeeks)
      .map(([ar,weeks])=>{
        const total=weeks.reduce((a,b)=>a+b,0);
        const accel = weeks[3]>weeks[0]; // rising trend
        return {ar,weeks,total,accel};
      })
      .filter(x=>x.total>=2&&x.total<=12&&x.accel)
      .sort((a,b)=>b.weeks[3]-a.weeks[3])
      .slice(0,8);

    if (!candidates.length) { el.innerHTML='<div style="color:var(--muted);font-size:.78rem">No emerging artists detected in last 30 days.</div>'; return; }

    const maxW = Math.max(...candidates.map(c=>Math.max(...c.weeks)),1);
    el.innerHTML = `<div class="p7-pred-grid">${candidates.map(c=>`
      <div class="p7-pred-card">
        <div class="p7-pred-badge">▲ WATCH THIS SPACE</div>
        <div class="p7-pred-artist" title="${c.ar}">${c.ar}</div>
        <div class="p7-pred-stat">${c.total} plays · past 30 days</div>
        <div class="p7-pred-spark">${c.weeks.map((w,i)=>`<div class="p7-pred-spark-bar${i===3?' latest':''}" style="height:${Math.round(w/maxW*100)}%"></div>`).join('')}</div>
      </div>`).join('')}</div>`;
  }

  /* ── Patch render() to call initPhase7 ── */
  (function(){
    const _orig=render;
    render=function(demo){ _orig(demo); setTimeout(initPhase7,900); };
  })();

  /* ── Hide phase7 on goHome ── */
  (function(){
    const _orig=goHome;
    goHome=function(){ _orig(); const w=document.getElementById('phase7-wrap'); if(w) w.style.display='none'; };
  })();
