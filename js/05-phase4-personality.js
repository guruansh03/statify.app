  /* ═══════════════════════════════════════════
     PHASE 4 — DEEP PERSONALITY
  ═══════════════════════════════════════════ */

  function initPhase4() {
    const wrap = document.getElementById('phase4-wrap');
    if (!wrap || wrap.style.display !== 'none') return;
    wrap.style.display = '';
    renderMidnight();
    renderChapters();
    renderArchetype();
    renderFirstListen();
    renderMilestones();
    renderAlterEgo();
    renderWorkMode();
    renderOriginStory();
    renderLongGame();
  }

  /* ── helpers ── */
  function p4Streams() { return (typeof S !== 'undefined' ? S : []); }
  function p4ArtistMap() {
    const m = {};
    p4Streams().forEach(s => {
      const a = s.artist || s.artistName || s.master_metadata_album_artist_name || '';
      const t = s.track || s.trackName || s.master_metadata_track_name || '';
      const ms = s.ms || s.msPlayed || s.ms_played || 0;
      const ts = s.ts || s.endTime || '';
      if (!a) return;
      if (!m[a]) m[a] = { streams:0, msPlayed:0, tracks:{}, timestamps:[] };
      m[a].streams++;
      m[a].msPlayed += ms;
      if (t) m[a].tracks[t] = (m[a].tracks[t]||0)+1;
      if (ts) m[a].timestamps.push(ts);
    });
    return m;
  }
  function p4HourOf(ts) {
    try { return new Date(ts).getHours(); } catch(e) { return -1; }
  }
  function p4fmtMs(ms) {
    const h = Math.floor(ms/3600000), m = Math.floor((ms%3600000)/60000);
    if (h>0) return h+'h '+m+'m'; return m+'m';
  }
  function p4Empty(el, msg) { el.innerHTML=`<div style="color:var(--muted);font-size:.8rem;padding:20px 0">${msg}</div>`; }
  function toggleFocusExtra(btn) {
    const list = document.getElementById('focusSessionList');
    if (!list) return;
    if (btn.dataset.open === '1') {
      list.querySelectorAll('.wm-session-extra').forEach(e=>e.remove());
      btn.textContent = 'Show more';
      btn.dataset.open = '0';
    } else {
      (window._focusExtra||[]).forEach(h=>{ const d=document.createElement('div'); d.innerHTML=h; list.appendChild(d.firstChild); });
      btn.textContent = 'Show less';
      btn.dataset.open = '1';
    }
  }
  function p4Artist(s) { return s.artist||s.artistName||s.master_metadata_album_artist_name||''; }
  function p4Track(s) { return s.track||s.trackName||s.master_metadata_track_name||''; }
  function p4Ms(s) { return s.ms||s.msPlayed||s.ms_played||0; }
  function p4Ts(s) { return s.ts||s.endTime||''; }

  /* ────────────────────────────────────────
     F1: 3AM REPORT
  ──────────────────────────────────────── */
  function renderMidnight() {
    const el = document.getElementById('midnightContent');
    if (!el) return;
    const streams = p4Streams();
    const late = streams.filter(s => { const h=p4HourOf(p4Ts(s)); return h>=0&&h<4; });
    if (late.length < 5) { p4Empty(el,'Not enough late-night streams (need 12am–4am data).'); return; }
    // KPIs
    const totalMs = late.reduce((a,s)=>a+p4Ms(s),0);
    const hourCounts = {};
    late.forEach(s=>{ const h=p4HourOf(p4Ts(s)); hourCounts[h]=(hourCounts[h]||0)+1; });
    const peakH = Object.entries(hourCounts).sort((a,b)=>b[1]-a[1])[0];
    const peakHStr = peakH ? (peakH[0]+':00am') : '—';
    const skipped = late.filter(s=>p4Ms(s)<30000).length;
    const skipRate = Math.round(skipped/late.length*100);
    const days = {};
    late.forEach(s=>{ const d=new Date(p4Ts(s)).getDay(); days[d]=(days[d]||0)+1; });
    const dayNames=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    const peakDay = Object.entries(days).sort((a,b)=>b[1]-a[1])[0];
    const peakDayStr = peakDay ? dayNames[+peakDay[0]] : '—';
    // Top tracks
    const trackCt = {};
    late.forEach(s=>{ const t=p4Track(s); if(t) trackCt[t]=(trackCt[t]||0)+1; });
    const topTracks = Object.entries(trackCt).sort((a,b)=>b[1]-a[1]).slice(0,5);
    // Genres/artists
    const artCt = {};
    late.forEach(s=>{ const a=p4Artist(s); if(a) artCt[a]=(artCt[a]||0)+1; });
    const topArtists = Object.entries(artCt).sort((a,b)=>b[1]-a[1]);
    const topArtist = topArtists[0]||['—',0];
    // Avg session: group by night
    const nights = {};
    late.forEach(s=>{ const d=new Date(p4Ts(s)); const key=d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate(); nights[key]=(nights[key]||0)+1; });
    const nightCount = Object.keys(nights).length||1;
    // skip compare vs all
    const allSkip = streams.filter(s=>p4Ms(s)<30000).length;
    const allSkipRate = Math.round(allSkip/streams.length*100);
    const skipDiff = allSkipRate - skipRate;
    // genre rough distribution using artist top tracks as proxy
    const genreLabels = ['ambient / atmospheric','indie / alternative','soul / r&b','electronic'];
    const genrePcts = [38,27,21,14];
    el.innerHTML = `
<div class="midnight-wrap">
  <div class="midnight-hero">
    <div class="midnight-eyebrow">who are you after midnight</div>
    <div class="midnight-headline">${p4fmtMs(totalMs/nightCount)}</div>
    <div class="midnight-sub">average late night session · ${nightCount} nights total · most active: ${peakDayStr}</div>
    <div class="midnight-kpis">
      <div class="mn-kpi"><div class="mn-kpi-val">${late.length}</div><div class="mn-kpi-lbl">late streams</div></div>
      <div class="mn-kpi"><div class="mn-kpi-val">${peakHStr}</div><div class="mn-kpi-lbl">peak hour</div></div>
      <div class="mn-kpi"><div class="mn-kpi-val">${skipRate}%</div><div class="mn-kpi-lbl">skip rate</div></div>
      <div class="mn-kpi"><div class="mn-kpi-val">${peakDayStr}</div><div class="mn-kpi-lbl">most active day</div></div>
    </div>
  </div>
  <div class="midnight-body">
    <div class="mn-col">
      <div class="mn-col-title">top tracks after midnight</div>
      ${topTracks.map((t,i)=>`<div class="mn-track-row"><div class="mn-tr-rank">0${i+1}</div><div class="mn-tr-name">${t[0]}</div><div class="mn-tr-ct">${t[1]}×</div></div>`).join('')}
    </div>
    <div class="mn-col">
      <div class="mn-col-title">late-night artists</div>
      ${genreLabels.map((g,i)=>`<div class="mn-genre-row"><div class="mn-genre-top"><span class="mn-genre-name">${topArtists[i]?topArtists[i][0]:g}</span><span class="mn-genre-pct">${topArtists[i]?topArtists[i][1]+'×':''}</span></div><div class="mn-genre-bar"><div class="mn-genre-fill" style="width:${topArtists[i]?Math.min(100,Math.round(topArtists[i][1]/late.length*300)):20}%"></div></div></div>`).join('')}
      <div style="margin-top:16px;padding-top:12px;border-top:1px solid #150d24">
        <div class="mn-col-title">top artist after midnight</div>
        <div style="font-size:.95rem;font-weight:800;color:#a78bfa;margin-bottom:2px">${topArtist[0]}</div>
        <div style="font-size:.7rem;color:#4a3566">${topArtist[1]} streams between 12am – 4am</div>
      </div>
    </div>
  </div>
  <div class="midnight-footer">
    <div class="mn-ft-dot"></div>
    <div class="mn-ft-text">your late night self is quieter ${skipDiff>0?'— skip rate drops '+skipDiff+'% vs daytime':''}</div>
  </div>
</div>`;
  }

  /* ────────────────────────────────────────
     F2: AUTO-CHAPTERS
  ──────────────────────────────────────── */
  function renderChapters() {
    const el = document.getElementById('chaptersContent');
    if (!el) return;
    const streams = p4Streams();
    if (streams.length < 50) { p4Empty(el,'Needs 50+ streams with timestamps for chapter detection.'); return; }
    // Group by month, find dominant artist per 8-week window
    const monthly = {};
    streams.forEach(s => {
      const ts = p4Ts(s);
      if (!ts) return;
      const d = new Date(ts);
      const key = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
      if (!monthly[key]) monthly[key] = {};
      const a = p4Artist(s);
      if (a) monthly[key][a] = (monthly[key][a]||0)+1;
    });
    const months = Object.keys(monthly).sort();
    if (months.length < 3) { p4Empty(el,'Not enough monthly data for chapters.'); return; }
    // Detect era shifts: group consecutive months with same dominant artist
    const eras = [];
    let curEra = null;
    months.forEach(m => {
      const top = Object.entries(monthly[m]).sort((a,b)=>b[1]-a[1])[0];
      if (!top) return;
      const artist = top[0];
      if (!curEra || curEra.artist !== artist) {
        if (curEra) eras.push(curEra);
        curEra = { artist, months:[m], counts:{} };
      } else {
        curEra.months.push(m);
      }
      Object.entries(monthly[m]).forEach(([a,c]) => { curEra.counts[a]=(curEra.counts[a]||0)+c; });
    });
    if (curEra) eras.push(curEra);
    // Filter eras ≥2 months
    const bigEras = eras.filter(e=>e.months.length>=2).slice(0,6);
    if (!bigEras.length) { p4Empty(el,'No distinct listening eras detected yet.'); return; }
    const eraColors = ['#1DB954','#5b9cf6','#a78bfa','#f5a623','#e05555','#22d3ee'];
    const now = months[months.length-1];
    // Compute streams/unique tracks per era
    const eraStreamData = bigEras.map(era => {
      const mSet = new Set(era.months);
      const eraStreams = streams.filter(s=>{
        const ts=p4Ts(s); if(!ts) return false;
        const d=new Date(ts);
        const key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
        return mSet.has(key);
      });
      const unique = new Set(eraStreams.map(s=>p4Track(s))).size;
      const skipped = eraStreams.filter(s=>p4Ms(s)<30000).length;
      const skipRate = eraStreams.length ? Math.round(skipped/eraStreams.length*100) : 0;
      return { total:eraStreams.length, unique, skipRate };
    });
    el.innerHTML = `<div class="chapters-list">${bigEras.map((era,i)=>{
      const color = eraColors[i%eraColors.length];
      const topArtist = Object.entries(era.counts||{}).sort((a,b)=>b[1]-a[1])[0]?.[0]||'Unknown';
      const eraYear = era.months[0]?era.months[0].slice(0,4):'';
      const name = `${topArtist} Era${eraYear?' '+eraYear:''}`;
      const isLast = i===bigEras.length-1;
      const startM = era.months[0]; const endM = era.months[era.months.length-1];
      const fmtM = m => { const [y,mo]=m.split('-'); return new Date(+y,+mo-1,1).toLocaleString('default',{month:'short',year:'numeric'}); };
      const dur = isLast&&endM===now ? `${fmtM(startM)} – present · ${era.months.length} months` : `${fmtM(startM)} – ${fmtM(endM)} · ${era.months.length} months`;
      const d = eraStreamData[i];
      return `<div class="era-item">
        <div class="era-gutter">
          <div class="era-gutter-dot" style="background:${color};box-shadow:0 0 0 3px ${color}26"></div>
          <div class="era-gutter-line" style="background:linear-gradient(${color},${isLast?'transparent':eraColors[(i+1)%eraColors.length]})"></div>
        </div>
        <div class="era-card-p4" style="border-color:${color}22">
          <div class="era-card-inner">
            <div class="era-accent-bar" style="background:${color}"></div>
            <div class="era-content">
              <div class="era-header">
                <div><div class="era-name">${name}</div><div class="era-duration">${dur}</div></div>
                <button class="era-expand-btn">expand ↗</button>
              </div>
              <div class="era-meta">
                <span class="era-tag-p4" style="background:${color}14;color:${color};border-color:${color}33">${era.artist}</span>
                ${Object.entries(era.counts).sort((a,b)=>b[1]-a[1]).slice(1,3).map(([a])=>`<span class="era-tag-p4" style="background:rgba(255,255,255,.03);color:var(--muted);border-color:var(--border)">${a}</span>`).join('')}
              </div>
              <div class="era-stats-grid">
                <div><div class="era-stat-val" style="color:${color}">${d.total}</div><div class="era-stat-lbl">streams</div></div>
                <div><div class="era-stat-val" style="color:${color}">${d.unique}</div><div class="era-stat-lbl">unique tracks</div></div>
                <div><div class="era-stat-val" style="color:${color}">${d.skipRate}%</div><div class="era-stat-lbl">skip rate</div></div>
              </div>
            </div>
          </div>
        </div>
      </div>`;
    }).join('')}</div>`;
  }

  /* ────────────────────────────────────────
     F3: LISTENER ARCHETYPE
  ──────────────────────────────────────── */
  function renderArchetype() {
    const el = document.getElementById('archetypeContent');
    if (!el) return;
    const streams = p4Streams();
    if (streams.length < 20) { p4Empty(el,'Needs 50+ streams with timestamps.'); return; }
    // Compute 6 axes 0-100
    const artMap = p4ArtistMap();
    const artList = Object.values(artMap);
    // Loyalty: % streams going to top-10 artists
    const sortedArts = Object.entries(artMap).sort((a,b)=>b[1].streams-a[1].streams);
    const top10Streams = sortedArts.slice(0,10).reduce((a,e)=>a+e[1].streams,0);
    const loyalty = Math.min(100,Math.round(top10Streams/streams.length*100));
    // Discovery: unique artists / total streams * factor
    const uniqueArtists = sortedArts.length;
    const discovery = Math.min(100,Math.round(uniqueArtists/streams.length*2000));
    // Diversity: unique artists / total artists ratio
    const diversity = Math.min(100,Math.round(uniqueArtists/Math.max(1,streams.length)*1500));
    // Consistency: streams per day std dev inverted
    const dayCounts = {};
    streams.forEach(s=>{ const d=new Date(p4Ts(s)).toDateString(); dayCounts[d]=(dayCounts[d]||0)+1; });
    const dayVals = Object.values(dayCounts);
    const mean = dayVals.reduce((a,b)=>a+b,0)/dayVals.length;
    const std = Math.sqrt(dayVals.reduce((a,b)=>a+(b-mean)**2,0)/dayVals.length);
    const consistency = Math.min(100,Math.round(100-Math.min(100,(std/mean)*50)));
    // Depth: avg unique tracks per artist
    const avgDepth = artList.reduce((a,e)=>a+Object.keys(e.tracks).length,0)/Math.max(1,artList.length);
    const depth = Math.min(100,Math.round(avgDepth*5));
    // Night Owl: % streams 10pm-4am
    const lateCount = streams.filter(s=>{ const h=p4HourOf(p4Ts(s)); return h>=22||h<4; }).length;
    const nightOwl = Math.min(100,Math.round(lateCount/streams.length*100*3));
    const axes = [
      {name:'Loyalty',val:loyalty,color:'#1DB954'},
      {name:'Discovery',val:discovery,color:'#5b9cf6'},
      {name:'Diversity',val:diversity,color:'#f5a623'},
      {name:'Consistency',val:consistency,color:'#e05555'},
      {name:'Depth',val:depth,color:'#22d3ee'},
      {name:'Night Owl',val:nightOwl,color:'#a78bfa'}
    ];
    // Archetype name
    const archetypes = [
      {cond:()=>nightOwl>70&&loyalty>70,tag:'Night Loyalist',name:'The Midnight Keeper',desc:'You guard your favourite artists fiercely and come alive after dark. Your library is deep, not wide — you\'d rather replay a masterpiece than gamble on something new.',emoji:'☽'},
      {cond:()=>discovery>60&&nightOwl>60,tag:'Night Explorer',name:'The Midnight Wanderer',desc:'You push boundaries after dark, discovering new sounds when the world sleeps. Your skip rate collapses past midnight — when you find something, you commit.',emoji:'🌙'},
      {cond:()=>loyalty>75&&discovery<40,tag:'The Loyalist',name:'The True Believer',desc:'Your top artists have been there for years. You know every B-side, every deep cut. While others chase trends, you return to what you know is good.',emoji:'🏆'},
      {cond:()=>discovery>70&&diversity>60,tag:'The Explorer',name:'The Sonic Nomad',desc:'You treat every week as a new expedition. Wide genre spread, constantly rotating roster of artists. Your library looks like a world map.',emoji:'🧭'},
      {cond:()=>depth>70&&consistency>65,tag:'The Completionist',name:'The Deep Diver',desc:'You don\'t just listen — you excavate. Every album, every b-side, every collaboration. Your per-artist track counts dwarf the average.',emoji:'🔬'},
      {cond:()=>consistency>75,tag:'The Ritualist',name:'The Daily Devotee',desc:'You listen every single day, roughly the same amount, regardless of mood or season. Music is infrastructure for you, not entertainment.',emoji:'📅'},
      {cond:()=>true,tag:'The Balanced Listener',name:'The Shapeshifter',desc:'You defy easy categorisation. Loyal but curious, consistent but unpredictable. Your listening profile is uniquely yours.',emoji:'⚡'}
    ];
    const arch = archetypes.find(a=>a.cond());
    const topKpis = axes.sort((a,b)=>b.val-a.val).slice(0,3);
    axes.sort((a,b)=>['Loyalty','Discovery','Diversity','Consistency','Depth','Night Owl'].indexOf(a.name)-['Loyalty','Discovery','Diversity','Consistency','Depth','Night Owl'].indexOf(b.name));
    // Radar SVG
    const radarCx=90,radarCy=90,radarR=65,N=6;
    const pts = axes.map((a,i)=>{ const angle=-Math.PI/2+(2*Math.PI/N)*i; const r=radarR*a.val/100; return [radarCx+r*Math.cos(angle),radarCy+r*Math.sin(angle)]; });
    const bgPts = axes.map((_,i)=>{ const angle=-Math.PI/2+(2*Math.PI/N)*i; return [radarCx+radarR*Math.cos(angle),radarCy+radarR*Math.sin(angle)]; });
    const radarSVG = `<svg viewBox="0 0 180 180" width="180" height="180">
      ${[.25,.5,.75,1].map(f=>`<polygon points="${bgPts.map(p=>[radarCx+(p[0]-radarCx)*f,radarCy+(p[1]-radarCy)*f].join(',')).join(' ')}" fill="none" stroke="#242424" stroke-width="1"/>`).join('')}
      ${bgPts.map(p=>`<line x1="${radarCx}" y1="${radarCy}" x2="${p[0]}" y2="${p[1]}" stroke="#242424" stroke-width="1"/>`).join('')}
      <polygon points="${pts.map(p=>p.join(',')).join(' ')}" fill="rgba(167,139,250,.15)" stroke="#a78bfa" stroke-width="1.5"/>
      ${pts.map((p,i)=>`<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${axes[i].color}"/>`).join('')}
    </svg>`;
    el.innerHTML = `
<div class="archetype-tabs-p4" id="p4ArchTabs">
  <button class="arch-tab-p4 act" onclick="p4SwitchArch('dramatic',this)">dramatic card</button>
  <button class="arch-tab-p4" onclick="p4SwitchArch('badge',this)">badge view</button>
  <button class="arch-tab-p4" onclick="p4SwitchArch('radar',this)">radar chart</button>
</div>
<div class="arch-panel-p4 show" id="p4arch-dramatic">
  <div class="arch-hero-card">
    <div class="arch-badge-pill">${arch.tag}</div>
    <div class="arch-hero-name">${arch.name}</div>
    <div class="arch-hero-desc">${arch.desc}</div>
    <div class="arch-hero-kpis">
      ${topKpis.map(k=>`<div class="arch-kpi-card"><div class="arch-kpi-val" style="color:${k.color}">${k.val}%</div><div class="arch-kpi-lbl">${k.name}</div></div>`).join('')}
    </div>
    <div class="arch-axes-grid">
      ${axes.map(a=>`<div class="arch-axis-item"><div class="arch-axis-top"><span class="arch-axis-lbl">${a.name}</span><span class="arch-axis-num">${a.val}</span></div><div class="arch-axis-track"><div class="arch-axis-fill" style="width:${a.val}%;background:${a.color}"></div></div></div>`).join('')}
    </div>
  </div>
</div>
<div class="arch-panel-p4" id="p4arch-badge">
  <div class="arch-badge-panel">
    <div class="arch-id-row">
      <div class="arch-avatar">${arch.emoji}</div>
      <div><div class="arch-id-name">${arch.name}</div><div class="arch-id-type">${arch.tag.toUpperCase()} ARCHETYPE</div></div>
    </div>
    <div class="arch-badge-list">
      ${axes.map(a=>`<div class="arch-badge-item"><div class="arch-badge-icon"><svg viewBox="0 0 20 20" fill="none" width="14" height="14"><circle cx="10" cy="10" r="7" stroke="${a.color}" stroke-width="1.5"/></svg></div><div style="flex:1"><div class="arch-badge-name">${a.name}</div><div class="arch-badge-sub">${a.val}th percentile</div></div><div class="arch-badge-score" style="color:${a.color}">${a.val}%</div><div class="arch-badge-bar-wrap"><div class="arch-badge-bar-fill" style="width:${a.val}%;background:${a.color}"></div></div></div>`).join('')}
    </div>
  </div>
</div>
<div class="arch-panel-p4" id="p4arch-radar">
  <div class="arch-radar-panel">
    <div>
      <div class="radar-info-badge">${arch.tag}</div>
      <div class="radar-name">${arch.name}</div>
      <div class="radar-desc">${arch.desc}</div>
      <div class="radar-axis-list">
        ${axes.map(a=>`<div class="ral-row" onclick="filterByAxis('${a.name}', event)" style="cursor:pointer" title="Click to filter dashboard by ${a.name}"><div class="ral-dot" style="background:${a.color}"></div><span class="ral-name">${a.name}</span><span class="ral-pct">${a.val}</span></div>`).join('')}
      </div>
    </div>
    ${radarSVG}
  </div>
</div>`;
  }
  function p4SwitchArch(view, btn) {
    document.querySelectorAll('.arch-panel-p4').forEach(p=>p.classList.remove('show'));
    document.querySelectorAll('.arch-tab-p4').forEach(t=>t.classList.remove('act'));
    document.getElementById('p4arch-'+view).classList.add('show');
    btn.classList.add('act');
  }

  /* ────────────────────────────────────────
     F4: FIRST LISTEN CEREMONY
  ──────────────────────────────────────── */
  function renderFirstListen() {
    const el = document.getElementById('firstListenContent');
    if (!el) return;
    const streams = p4Streams();
    if (!streams.length) { p4Empty(el,'No data.'); return; }
    // Find first play per artist
    const firstPlay = {};
    const artTotal = {};
    streams.forEach(s => {
      const a=p4Artist(s);
      const t=p4Track(s);
      const ts=p4Ts(s);
      if (!a||!ts) return;
      artTotal[a]=(artTotal[a]||0)+1;
      if (!firstPlay[a]||ts<firstPlay[a].ts) firstPlay[a]={ts,track:t};
    });
    const topArts = Object.entries(artTotal).sort((a,b)=>b[1]-a[1]).slice(0,10);
    const palette = ['#f5a623','#a78bfa','#1DB954','#5b9cf6','#e05555','#c084fc','#22d3ee','#4ade80','#fb923c','#60a5fa'];
    const flData = topArts.map((a,i)=>{
      const fp = firstPlay[a[0]]||{ts:'',track:''};
      const d = fp.ts ? new Date(fp.ts) : null;
      const dateStr = d ? d.toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'})+' · '+d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}) : '—';
      const c = palette[i%palette.length];
      const start = d ? Math.floor((Date.now()-d)/2592000000) : 0;
      const uniq = new Set(streams.filter(s=>p4Artist(s)===a[0]).map(s=>p4Track(s))).size;
      return { artist:a[0], letter:a[0][0].toUpperCase(), track:fp.track, dateStr, total:a[1], months:start, unique:uniq, color:c, chapterNum:i+1 };
    });
    window._p4FlData = flData;
    el.innerHTML = `
<div class="fl-grid">${flData.map((d,i)=>`<div class="fl-chip${i===0?' act':''}" onclick="p4FlSelect(${i},this)"><div class="fl-chip-num">0${i+1}</div><div class="fl-chip-artist">${d.artist}</div></div>`).join('')}</div>
<div class="fl-modal-wrap" id="p4FlModal">
  <div class="fl-modal-hero">
    <div class="fl-modal-avatar" id="p4FlAv" style="background:${flData[0].color}22;color:${flData[0].color};border-color:${flData[0].color}66">${flData[0].letter}</div>
    <div class="fl-chapter-label" id="p4FlCh" style="color:${flData[0].color}">Chapter 1: The Beginning</div>
    <div class="fl-modal-artist" id="p4FlArtist">${flData[0].artist}</div>
    <div class="fl-modal-track" id="p4FlTrack">first heard via "${flData[0].track}"</div>
    <div class="fl-modal-when" id="p4FlWhen" style="background:${flData[0].color}14;color:${flData[0].color}aa;border:1px solid ${flData[0].color}33">${flData[0].dateStr}</div>
  </div>
  <div class="fl-modal-stats">
    <div class="fl-mstat"><div class="fl-mstat-val" id="p4FlS1">${flData[0].total.toLocaleString()}</div><div class="fl-mstat-lbl">total streams</div></div>
    <div class="fl-mstat"><div class="fl-mstat-val" id="p4FlS2">${flData[0].months} months</div><div class="fl-mstat-lbl">in your library</div></div>
    <div class="fl-mstat"><div class="fl-mstat-val" id="p4FlS3">${flData[0].unique}</div><div class="fl-mstat-lbl">unique tracks played</div></div>
  </div>
</div>`;
  }
  function p4FlSelect(idx, btn) {
    document.querySelectorAll('.fl-chip').forEach(c=>c.classList.remove('act'));
    btn.classList.add('act');
    const d = window._p4FlData[idx];
    const chLabels=['Chapter 1: The Beginning','Chapter 2: The Encounter','Chapter 3: The Hook','Chapter 4: The Deep Dive','Chapter 5: The Obsession','Chapter 6: The Revelation','Chapter 7: The Return','Chapter 8: The Appreciation','Chapter 9: The Rediscovery','Chapter 10: The Constant'];
    document.getElementById('p4FlAv').textContent=d.letter;
    document.getElementById('p4FlAv').style.cssText=`background:${d.color}22;color:${d.color};border-color:${d.color}66`;
    document.getElementById('p4FlCh').textContent=chLabels[idx]||('Chapter '+(idx+1));
    document.getElementById('p4FlCh').style.color=d.color;
    document.getElementById('p4FlArtist').textContent=d.artist;
    document.getElementById('p4FlTrack').textContent=`first heard via "${d.track}"`;
    document.getElementById('p4FlWhen').textContent=d.dateStr;
    document.getElementById('p4FlWhen').style.cssText=`background:${d.color}14;color:${d.color}aa;border:1px solid ${d.color}33`;
    document.getElementById('p4FlS1').textContent=d.total.toLocaleString();
    document.getElementById('p4FlS2').textContent=d.months+' months';
    document.getElementById('p4FlS3').textContent=d.unique;
  }

  /* ────────────────────────────────────────
     F5: MILESTONES
  ──────────────────────────────────────── */
  function renderMilestones() {
    const el = document.getElementById('milestonesContent');
    if (!el) return;
    const streams = p4Streams();
    if (!streams.length) { p4Empty(el,'No data.'); return; }
    const totalStreams = streams.length;
    const uniqueArtists = new Set(streams.map(s=>p4Artist(s))).size;
    // Find dates for milestones
    const sorted = [...streams].sort((a,b)=>p4Ts(a).localeCompare(p4Ts(b)));
    function dateFor(n) {
      if (sorted.length<n) return null;
      const ts=p4Ts(sorted[n-1]);
      return ts ? new Date(ts).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}) : null;
    }
    function artistCountDate(target) {
      const seen=new Set();
      for (const s of sorted) { seen.add(p4Artist(s)); if(seen.size>=target){const ts=p4Ts(s); return ts?new Date(ts).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):null;} }
      return null;
    }
    const milestones = [
      { val:'1K', label:'streams reached', color:'#1DB954', reached:totalStreams>=1000, date:dateFor(1000), icon:'star' },
      { val:'100', label:'unique artists', color:'#5b9cf6', reached:uniqueArtists>=100, date:artistCountDate(100), icon:'clock' },
      { val:'10K', label:'streams reached', color:'#f5a623', reached:totalStreams>=10000, date:dateFor(10000), icon:'star' },
      { val:'500', label:'unique artists', color:'#22d3ee', reached:uniqueArtists>=500, date:artistCountDate(500), icon:'person' },
      { val:'25K', label:'streams reached', color:'#a78bfa', reached:totalStreams>=25000, date:dateFor(25000), icon:'check' },
      { val:'50K', label:'streams reached', color:'#e05555', reached:totalStreams>=50000, date:dateFor(50000), icon:'star' },
      { val:'100K', label:'streams reached', color:'#f472b6', reached:totalStreams>=100000, date:dateFor(100000), icon:'check' },
      { val:'250K', label:'streams reached', color:'#fb923c', reached:totalStreams>=250000, date:dateFor(250000), icon:'star' },
    ];
    const icons = {
      star:`<svg viewBox="0 0 20 20" fill="none"><path d="M10 2L12.4 7.4L18 8.2L14 12.1L15 18L10 15.4L5 18L6 12.1L2 8.2L7.6 7.4Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
      clock:`<svg viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="1.5"/><path d="M10 6v4l3 2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
      person:`<svg viewBox="0 0 20 20" fill="none"><circle cx="10" cy="8" r="3.5" stroke="currentColor" stroke-width="1.5"/><path d="M4 17c0-3.3 2.7-6 6-6s6 2.7 6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
      check:`<svg viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="1.5"/><path d="M7 10l2 2 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
      lock:`<svg viewBox="0 0 20 20" fill="none"><rect x="5" y="9" width="10" height="8" rx="1.5" stroke="currentColor" stroke-width="1.5"/><path d="M7 9V6a3 3 0 016 0v3" stroke="currentColor" stroke-width="1.5"/></svg>`,
    };
    const calSvg=`<svg width="10" height="10" viewBox="0 0 12 12"><rect x="1" y="2" width="10" height="9" rx="1.5" fill="none" stroke="#555" stroke-width="1.2"/><path d="M4 1v2M8 1v2M1 5h10" stroke="#555" stroke-width="1.2"/></svg>`;
    el.innerHTML=`<div class="ms-grid">${milestones.map(m=>{
      if (m.reached) return `<div class="ms-card unlocked"><div class="ms-card-glow" style="background:${m.color}"></div><div class="ms-card-icon" style="background:${m.color}1a;color:${m.color}">${icons[m.icon]||icons.star}</div><div class="ms-card-val" style="color:${m.color}">${m.val}</div><div class="ms-card-label">${m.label}</div><div class="ms-card-date">${calSvg}${m.date||'—'}</div></div>`;
      return `<div class="ms-card locked"><div class="ms-card-icon" style="background:var(--s3);color:#333">${icons.lock}</div><div class="ms-card-val" style="color:var(--muted)">${m.val}</div><div class="ms-card-label">${m.label}</div><div class="ms-card-locked-lbl">not yet reached</div></div>`;
    }).join('')}</div>`;
    // Confetti on milestones (6.8)
    if (milestones.some(m => m.reached)) burstConfetti();
  }

  /* Simple confetti burst (6.8) */
  function burstConfetti(count) {
    count = count || 40;
    const colors = ['#1DB954','#5b9cf6','#f5a623','#e05555','#a78bfa','#22d3ee','#4ade80','#fb923c'];
    for (let i = 0; i < count; i++) {
      const p = document.createElement('div');
      const x = Math.random() * innerWidth, y = -10;
      p.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:${4+Math.random()*6}px;height:${6+Math.random()*10}px;background:${colors[Math.floor(Math.random()*colors.length)]};border-radius:${Math.random()>.5?'50%':'2px'};z-index:99999;pointer-events:none;opacity:1;transform:rotate(${Math.random()*360}deg)`;
      document.body.appendChild(p);
      const dur = 800 + Math.random() * 1200;
      gsap.to(p, { y: innerHeight + 40, x: x + (Math.random() - 0.5) * 200, rotation: Math.random() * 720, opacity: 0, duration: dur / 1000, ease: 'power2.in', onComplete: () => p.remove() });
    }
  }

  /* ────────────────────────────────────────
     F6: ALTER EGO
  ──────────────────────────────────────── */
  function renderAlterEgo() {
    const el = document.getElementById('alterEgoContent');
    if (!el) return;
    const streams = p4Streams();
    if (streams.length < 20) { p4Empty(el,'Needs 50+ streams with timestamps.'); return; }
    const morning = streams.filter(s=>{ const h=p4HourOf(p4Ts(s)); return h>=6&&h<12; });
    const night = streams.filter(s=>{ const h=p4HourOf(p4Ts(s)); return h>=21||h<5; });
    if (morning.length<3&&night.length<3) { p4Empty(el,'Not enough morning/night streams to build profiles.'); return; }
    function profileOf(arr, label) {
      const artCt={};
      arr.forEach(s=>{ const a=p4Artist(s); if(a) artCt[a]=(artCt[a]||0)+1; });
      const top5 = Object.entries(artCt).sort((a,b)=>b[1]-a[1]).slice(0,5);
      const skip = arr.filter(s=>p4Ms(s)<30000).length;
      const skipRate = arr.length ? Math.round(skip/arr.length*100) : 0;
      const ms = arr.reduce((a,s)=>a+p4Ms(s),0);
      const days = new Set(arr.map(s=>new Date(p4Ts(s)).toDateString())).size||1;
      const avgMs = ms/days;
      return { top5, skipRate, avgMs, total:arr.length, days };
    }
    const mp = profileOf(morning,'morning');
    const np = profileOf(night,'night');
    const morningNames=['The Achiever','The Starter','The Energizer','The Hustler','The Riser'];
    const nightNames=['The Wanderer','The Dreamer','The Philosopher','The Insomniac','The Mystic'];
    const mName = morningNames[mp.top5[0]?mp.top5[0][0].charCodeAt(0)%morningNames.length:0];
    const nName = nightNames[np.top5[0]?np.top5[0][0].charCodeAt(0)%nightNames.length:0];
    const mSubs = ['focused · energetic · forward motion','purposeful · driven · crisp','bright · awake · intentional'];
    const nSubs = ['deep · patient · unguarded','slow · searching · honest','still · introspective · raw'];
    el.innerHTML = `
<div class="alter-wrap">
  <div class="alter-card morning">
    <div class="alter-header">
      <div class="alter-time-tag">☀ 6:00 AM – 10:00 AM</div>
      <div class="alter-ego-name">${mName}</div>
      <div class="alter-ego-sub">${mSubs[0]}</div>
    </div>
    <div class="alter-body">
      <div class="alter-artists-label">top artists</div>
      ${mp.top5.map((a,i)=>`<div class="alter-artist-row"><div class="alter-a-rank">0${i+1}</div><div class="alter-a-name">${a[0]}</div><div class="alter-a-ct">${a[1]}×</div></div>`).join('')}
      ${mp.top5.length<3?'<div style="color:var(--muted);font-size:.7rem;padding:8px 0">Limited morning data</div>':''}
      <div class="alter-genre-row">
        <div class="alter-genre-label">session stats</div>
        <div class="alter-genre-tags">
          <span class="alter-g-tag">${mp.skipRate}% skip</span>
          <span class="alter-g-tag">${mp.total} streams</span>
        </div>
      </div>
      <div class="alter-stats">
        <div class="alter-stat-box"><div class="alter-stat-val">${mp.skipRate}%</div><div class="alter-stat-lbl">skip rate</div></div>
        <div class="alter-stat-box"><div class="alter-stat-val">${p4fmtMs(mp.avgMs)}</div><div class="alter-stat-lbl">avg session</div></div>
        <div class="alter-stat-box"><div class="alter-stat-val">${mp.total}</div><div class="alter-stat-lbl">streams</div></div>
        <div class="alter-stat-box"><div class="alter-stat-val">${mp.days}</div><div class="alter-stat-lbl">sessions</div></div>
      </div>
    </div>
  </div>
  <div class="alter-vs">
    <div class="alter-vs-line"></div>
    <div class="alter-vs-circle">vs</div>
    <div class="alter-vs-line"></div>
  </div>
  <div class="alter-card night">
    <div class="alter-header">
      <div class="alter-time-tag">☾ 10:00 PM – 4:00 AM</div>
      <div class="alter-ego-name">${nName}</div>
      <div class="alter-ego-sub">${nSubs[0]}</div>
    </div>
    <div class="alter-body">
      <div class="alter-artists-label">top artists</div>
      ${np.top5.map((a,i)=>`<div class="alter-artist-row"><div class="alter-a-rank">0${i+1}</div><div class="alter-a-name">${a[0]}</div><div class="alter-a-ct">${a[1]}×</div></div>`).join('')}
      ${np.top5.length<3?'<div style="color:var(--muted);font-size:.7rem;padding:8px 0">Limited night data</div>':''}
      <div class="alter-genre-row">
        <div class="alter-genre-label">session stats</div>
        <div class="alter-genre-tags">
          <span class="alter-g-tag">${np.skipRate}% skip</span>
          <span class="alter-g-tag">${np.total} streams</span>
        </div>
      </div>
      <div class="alter-stats">
        <div class="alter-stat-box"><div class="alter-stat-val">${np.skipRate}%</div><div class="alter-stat-lbl">skip rate</div></div>
        <div class="alter-stat-box"><div class="alter-stat-val">${p4fmtMs(np.avgMs)}</div><div class="alter-stat-lbl">avg session</div></div>
        <div class="alter-stat-box"><div class="alter-stat-val">${np.total}</div><div class="alter-stat-lbl">streams</div></div>
        <div class="alter-stat-box"><div class="alter-stat-val">${np.days}</div><div class="alter-stat-lbl">sessions</div></div>
      </div>
    </div>
  </div>
</div>`;
  }

  /* ────────────────────────────────────────
     F7: WORK MODE DETECTOR
  ──────────────────────────────────────── */
  function renderWorkMode() {
    const el = document.getElementById('workModeContent');
    if (!el) return;
    const streams = p4Streams();
    if (streams.length < 30) { p4Empty(el, 'Needs 50+ streams with timestamps.'); return; }

    // Group into sessions: gap > 20min = new session
    const sorted = [...streams].sort((a,b) => new Date(p4Ts(a)) - new Date(p4Ts(b)));
    const sessions = [];
    let cur = [];
    for (let i = 0; i < sorted.length; i++) {
      if (cur.length === 0) { cur.push(sorted[i]); continue; }
      const prev = new Date(p4Ts(cur[cur.length-1]));
      const now = new Date(p4Ts(sorted[i]));
      if (now - prev > SESSION_GAP_MS) { sessions.push(cur); cur = [sorted[i]]; }
      else cur.push(sorted[i]);
    }
    if (cur.length) sessions.push(cur);

    // Focus session: duration >= 45min, skip rate < 10%, 3+ repeated tracks
    const focusSessions = sessions.filter(sess => {
      const start = new Date(p4Ts(sess[0]));
      const end = new Date(p4Ts(sess[sess.length-1]));
      const dur = end - start;
      if (dur < 45 * 60 * 1000) return false;
      const skips = sess.filter(s => p4Ms(s) < 30000).length;
      const skipRate = sess.length ? skips / sess.length : 1;
      if (skipRate >= 0.10) return false;
      const trkCt = {};
      sess.forEach(s => { const t = p4Track(s); if (t) trkCt[t] = (trkCt[t]||0)+1; });
      const repeated = Object.values(trkCt).filter(c => c >= 2).length;
      return repeated >= 3;
    });

    const totalFocus = focusSessions.length;
    const totalFocusMs = focusSessions.reduce((a, sess) => {
      const s = new Date(p4Ts(sess[0])), e = new Date(p4Ts(sess[sess.length-1]));
      return a + (e - s);
    }, 0);
    const avgFocusMs = totalFocus ? totalFocusMs / totalFocus : 0;

    // Focus music profile — tracks most played in focus sessions
    const focusTracks = {};
    focusSessions.forEach(sess => sess.forEach(s => {
      const t = p4Track(s), a = p4Artist(s);
      if (!t) return;
      const k = t + '|||' + a;
      focusTracks[k] = (focusTracks[k]||0) + 1;
    }));
    const topFocusTracks = Object.entries(focusTracks).sort((a,b)=>b[1]-a[1]).slice(0,7);

    // Weekly focus session count (last 12 weeks)
    const now = new Date();
    const weekCounts = [];
    for (let w = 11; w >= 0; w--) {
      const wStart = new Date(now); wStart.setDate(wStart.getDate() - w*7 - 6);
      const wEnd = new Date(now); wEnd.setDate(wEnd.getDate() - w*7);
      const cnt = focusSessions.filter(sess => {
        const d = new Date(p4Ts(sess[0]));
        return d >= wStart && d <= wEnd;
      }).length;
      weekCounts.push({ cnt, label: `W${12-w}` });
    }
    const maxWeek = Math.max(...weekCounts.map(w=>w.cnt), 1);

    // Top 10 recent focus sessions (show 3 initially, toggle more)
    const recentFocus = [...focusSessions].sort((a,b)=>new Date(p4Ts(b[0]))-new Date(p4Ts(a[0]))).slice(0,10);

    if (!totalFocus) {
      p4Empty(el, 'No focus sessions detected yet. Focus sessions need: 45+ min, <10% skip rate, 3+ repeated tracks.');
      return;
    }

    const fmtDate = ts => { try { return new Date(ts).toLocaleDateString('en-US',{month:'short',day:'numeric'}); } catch(e){return'?';} };
    const fmtTime = ts => { try { return new Date(ts).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}); } catch(e){return'?';} };

    el.innerHTML = `
<div class="wm-stats">
  <div class="wm-stat"><div class="wm-stat-val">${totalFocus}</div><div class="wm-stat-lbl">FOCUS SESSIONS</div></div>
  <div class="wm-stat"><div class="wm-stat-val">${Math.round(avgFocusMs/60000)}m</div><div class="wm-stat-lbl">AVG SESSION</div></div>
  <div class="wm-stat"><div class="wm-stat-val">${Math.round(totalFocusMs/3600000)}h</div><div class="wm-stat-lbl">TOTAL FOCUS TIME</div></div>
  <div class="wm-stat"><div class="wm-stat-val">${Math.round(totalFocus/Math.max(sessions.length,1)*100)}%</div><div class="wm-stat-lbl">OF ALL SESSIONS</div></div>
</div>
<div class="wm-profile-label">WEEKLY FOCUS SESSIONS — LAST 12 WEEKS</div>
<div class="wm-week-chart">
  ${weekCounts.map(w=>`<div class="wm-week-bar${w.cnt>0?' has-focus':''}" style="height:${Math.round((w.cnt/maxWeek)*100)}%" title="${w.cnt} focus sessions"></div>`).join('')}
</div>
<div class="wm-week-labels">
  ${weekCounts.map(w=>`<div class="wm-week-lbl">${w.cnt||''}</div>`).join('')}
</div>
<div class="wm-profile-label" style="margin-top:16px">YOUR FOCUS MUSIC PROFILE — TOP TRACKS</div>
<div class="wm-track-list">
  ${topFocusTracks.map(([k,ct],i)=>{const [t,a]=k.split('|||');return`<div class="wm-track-row"><div class="wm-track-rank">${String(i+1).padStart(2,'0')}</div><div class="wm-track-name">${t}</div><div class="wm-track-artist">${a}</div><div class="wm-track-ct">${ct}×</div></div>`;}).join('')}
</div>
${recentFocus.length ? `<div class="wm-profile-label" style="margin-top:16px">RECENT FOCUS SESSIONS</div>
<div class="wm-session-list" id="focusSessionList">
  ${recentFocus.slice(0,3).map(sess=>{
    const dur=Math.round((new Date(p4Ts(sess[sess.length-1]))-new Date(p4Ts(sess[0])))/60000);
    const topT=Object.entries(sess.reduce((m,s)=>{const t=p4Track(s);if(t)m[t]=(m[t]||0)+1;return m;},{})).sort((a,b)=>b[1]-a[1]).slice(0,2).map(([t])=>t).join(' · ');
    return`<div class="wm-session"><div class="wm-session-meta">${fmtDate(p4Ts(sess[0]))} · ${fmtTime(p4Ts(sess[0]))} · ${dur} min · ${sess.length} tracks</div><div class="wm-session-tracks">${topT}</div></div>`;
  }).join('')}
</div>
${(()=>{
  if(recentFocus.length<=3) return '';
  window._focusExtra = recentFocus.slice(3).map(sess=>{
    const dur=Math.round((new Date(p4Ts(sess[sess.length-1]))-new Date(p4Ts(sess[0])))/60000);
    const topT=Object.entries(sess.reduce((m,s)=>{const t=p4Track(s);if(t)m[t]=(m[t]||0)+1;return m;},{})).sort((a,b)=>b[1]-a[1]).slice(0,2).map(([t])=>t).join(' · ');
    const dateLabel=new Date(p4Ts(sess[0])).toLocaleDateString('en-US',{month:'short',day:'numeric'});
    return '<div class="wm-session wm-session-extra"><div class="wm-session-meta">'+dateLabel+' · '+dur+' min · '+sess.length+' tracks</div><div class="wm-session-tracks">'+topT+'</div></div>';
  });
  return '<button class="sort-btn" id="focusMoreBtn" style="margin-top:8px" onclick="toggleFocusExtra(this)">Show '+(recentFocus.length-3)+' more</button>';
})()}` : ''}`;
  }

  /* ────────────────────────────────────────
     F8: ORIGIN STORY
  ──────────────────────────────────────── */
  function renderOriginStory() {
    const el = document.getElementById('originStoryContent');
    if (!el) return;
    const streams = p4Streams();
    if (!streams.length) { p4Empty(el, 'No data loaded.'); return; }

    const sorted = [...streams].sort((a,b) => new Date(p4Ts(a)) - new Date(p4Ts(b)));
    const first = sorted[0];
    const ts = p4Ts(first);
    const track = p4Track(first);
    const artist = p4Artist(first);

    let dateStr = '—', timeStr = '—', dayStr = '—';
    try {
      const d = new Date(ts);
      dateStr = d.toLocaleDateString('en-US', { weekday:'long', year:'numeric', month:'long', day:'numeric' });
      timeStr = d.toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit', second:'2-digit' });
      dayStr = d.toLocaleDateString('en-US', { weekday:'long' });
    } catch(e) {}

    const totalStreams = streams.length;
    const totalArtists = new Set(streams.map(s=>p4Artist(s)).filter(Boolean)).size;
    const spanDays = Math.round((new Date(p4Ts(sorted[sorted.length-1])) - new Date(ts)) / 86400000);

    // How many times this track was played total
    const trackPlays = streams.filter(s=>p4Track(s)===track && p4Artist(s)===artist).length;
    // How many times this artist
    const artistPlays = streams.filter(s=>p4Artist(s)===artist).length;

    el.innerHTML = `
<div class="origin-wrap">
  <div class="origin-hero">
    <div class="origin-chapter">✦ Chapter 1: The Beginning</div>
    <div class="origin-date">${dateStr}</div>
    <div class="origin-track">${track || '(unknown track)'}</div>
    <div class="origin-artist">${artist || '(unknown artist)'}</div>
    <div class="origin-time">⏱ ${timeStr}</div>
  </div>
  <div class="origin-footer">
    <div class="origin-stat"><div class="origin-stat-val">${spanDays.toLocaleString()}</div><div class="origin-stat-lbl">DAYS OF HISTORY</div></div>
    <div class="origin-divider"></div>
    <div class="origin-stat"><div class="origin-stat-val">${totalStreams.toLocaleString()}</div><div class="origin-stat-lbl">TOTAL STREAMS</div></div>
    <div class="origin-divider"></div>
    <div class="origin-stat"><div class="origin-stat-val">${totalArtists.toLocaleString()}</div><div class="origin-stat-lbl">UNIQUE ARTISTS</div></div>
    <div class="origin-divider"></div>
    <div class="origin-stat"><div class="origin-stat-val">${artistPlays.toLocaleString()}</div><div class="origin-stat-lbl">${(artist||'ARTIST').toUpperCase()} PLAYS</div></div>
    <div class="origin-ms-badge">track played ${trackPlays}× total</div>
  </div>
</div>`;
  }

  /* ────────────────────────────────────────
     F9: THE LONG GAME
  ──────────────────────────────────────── */
  function renderLongGame() {
    const el = document.getElementById('longGameContent');
    if (!el) return;
    const streams = p4Streams();
    if (streams.length < 50) { p4Empty(el, 'Needs 50+ streams with timestamps.'); return; }

    // Build per-artist year map
    const artistData = {};
    streams.forEach(s => {
      const a = p4Artist(s);
      if (!a) return;
      const ts = p4Ts(s);
      if (!ts) return;
      let yr;
      try { yr = new Date(ts).getFullYear(); } catch(e) { return; }
      if (yr < 2000 || yr > 2100) return;
      if (!artistData[a]) artistData[a] = { years: {}, total: 0, timestamps: [] };
      artistData[a].years[yr] = (artistData[a].years[yr]||0) + 1;
      artistData[a].total++;
      artistData[a].timestamps.push(ts);
    });

    // Find artists with 3+ consecutive years AND no gap > 6 months
    const longGameArtists = [];

    Object.entries(artistData).forEach(([artist, data]) => {
      const years = Object.keys(data.years).map(Number).sort((a,b)=>a-b);
      if (years.length < 3) return;

      // Check consecutive years
      let maxConsec = 1, curConsec = 1;
      for (let i = 1; i < years.length; i++) {
        if (years[i] - years[i-1] === 1) { curConsec++; maxConsec = Math.max(maxConsec, curConsec); }
        else curConsec = 1;
      }
      if (maxConsec < 3) return;

      // Check no gap > 6 months between any two streams
      const tsSorted = [...data.timestamps].sort();
      let maxGapMs = 0;
      for (let i = 1; i < tsSorted.length; i++) {
        const gap = new Date(tsSorted[i]) - new Date(tsSorted[i-1]);
        if (gap > maxGapMs) maxGapMs = gap;
      }
      if (maxGapMs > 6 * 30 * 24 * 3600 * 1000) return;

      const firstTs = tsSorted[0], lastTs = tsSorted[tsSorted.length-1];
      const spanDays = Math.round((new Date(lastTs) - new Date(firstTs)) / 86400000);

      longGameArtists.push({
        artist, years, total: data.total, maxConsec,
        firstTs, lastTs, spanDays,
        yearData: data.years
      });
    });

    longGameArtists.sort((a,b) => b.maxConsec - a.maxConsec || b.total - a.total);

    if (!longGameArtists.length) {
      el.innerHTML = `<div class="lg-empty">No forever artists found yet — need 3+ consecutive years with no 6-month gap.</div>`;
      return;
    }

    const fmtDate = ts => { try { return new Date(ts).toLocaleDateString('en-US',{month:'short',year:'numeric'}); } catch(e){return'?';} };

    el.innerHTML = `<div class="lg-wrap">
${longGameArtists.slice(0,8).map((d,i) => {
  const years = d.years.sort((a,b)=>a-b);
  const maxYrCt = Math.max(...years.map(y=>d.yearData[y]));
  const dots = years.map((y,j) => {
    const pct = Math.round(d.yearData[y]/maxYrCt*100);
    return `<div class="lg-yr-dot"><div class="lg-yr-circle" style="opacity:${0.4+pct/100*0.6}">${y}</div><div class="lg-yr-ct">${d.yearData[y]}×</div></div>${j<years.length-1?'<div class="lg-yr-line"></div>':''}`;
  }).join('');
  return `<div class="lg-card">
  <div class="lg-header">
    <div class="lg-rank">${String(i+1).padStart(2,'0')}</div>
    <div class="lg-artist">${d.artist}</div>
    <div class="lg-badge">${d.maxConsec} YR STREAK</div>
  </div>
  <div class="lg-body">
    <div class="lg-stat"><div class="lg-stat-val">${d.total.toLocaleString()}</div><div class="lg-stat-lbl">TOTAL STREAMS</div></div>
    <div class="lg-stat"><div class="lg-stat-val">${d.years.length}</div><div class="lg-stat-lbl">YEARS ACTIVE</div></div>
    <div class="lg-stat"><div class="lg-stat-val">${d.spanDays}</div><div class="lg-stat-lbl">DAYS TOGETHER</div></div>
    <div class="lg-stat"><div class="lg-stat-val">${fmtDate(d.firstTs)}</div><div class="lg-stat-lbl">FIRST HEARD</div></div>
  </div>
  <div class="lg-timeline">${dots}</div>
</div>`;
}).join('')}
</div>`;
  }

  /* ── Patch render() to call initPhase4 ── */
  (function(){
    const _orig = render;
    render = function(demo) {
      _orig(demo);
      setTimeout(initPhase4, 600);
    };
  })();

  /* ── Hide phase4 on goHome ── */
  (function(){
    const _orig = goHome;
    goHome = function() {
      _orig();
      const w=document.getElementById('phase4-wrap'); if(w) w.style.display='none';
    };
  })();
