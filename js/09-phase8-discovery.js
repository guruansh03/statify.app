  /* ═══════════════════════════════════════════════════════════
     PHASE 8 — DISCOVERY & RELATIONSHIP
  ═══════════════════════════════════════════════════════════ */
  function initPhase8() {
    if (isYT) return;
    const wrap = document.getElementById('phase8-wrap');
    if (wrap) wrap.style.display = '';
    renderButterfly();
    // renderScene(); — removed: scene detector section deleted
    renderCompat();
    renderTwin();
    setTimeout(() => { if(typeof ScrollTrigger!=='undefined') debouncedSTRefresh(); }, 400);
  }

  /* ── shared helpers ── */
  function p8TopArtists(n) {
    const map = {};
    S.filter(x=>x.ts).forEach(x => { map[x.artist]=(map[x.artist]||0)+1; });
    return Object.entries(map).sort((a,b)=>b[1]-a[1]).slice(0,n).map(([a,c])=>({artist:a,count:c}));
  }
  function p8TopTracks(n) {
    const map = {};
    S.filter(x=>x.ts).forEach(x => {
      const k=x.artist+'|||'+x.track;
      if(!map[k]) map[k]={artist:x.artist,track:x.track,count:0};
      map[k].count++;
    });
    return Object.values(map).filter(x=>x.artist&&x.artist!=='Unknown').sort((a,b)=>b.count-a.count).slice(0,n);
  }
  function p8accentColor() { return getComputedStyle(document.documentElement).getPropertyValue('--g').trim() || '#1DB954'; }



  /* ════════════════════════════════════════════════════════════
     F1 — ARTIST DISCOVERY TIMELINE  (replaces Butterfly Effect)
  ════════════════════════════════════════════════════════════ */
  function renderButterfly() {
    const el = document.getElementById('butterflyContent');
    if (!el || S.length < 10) {
      if (el) el.innerHTML = '<div class="p3-empty">Need 10+ streams with timestamps.</div>';
      return;
    }
    const ac = p8accentColor();
    const colors = [ac,'#5b9cf6','#a855f7','#f5a623','#e05555','#34d399','#f472b6','#38bdf8','#fb923c','#fbbf24'];

    // Build first-heard map per artist
    const firstHeard = {};
    const artistStreams = {};
    [...S].filter(x=>x.ts&&(x.artist||x.channel)).sort((a,b)=>a.ts.localeCompare(b.ts)).forEach(x=>{
      const a = x.artistName||x.artist||x.channel||'?';
      if (!firstHeard[a]) firstHeard[a] = x.ts;
      artistStreams[a] = (artistStreams[a]||0)+1;
    });

    // Top 20 artists by stream count
    const top20 = Object.entries(artistStreams)
      .sort((a,b)=>b[1]-a[1]).slice(0,20)
      .map(([name, count]) => ({ name, count, first: firstHeard[name] }))
      .filter(a=>a.first)
      .sort((a,b)=>a.first.localeCompare(b.first));

    if (!top20.length) { el.innerHTML = '<div class="p3-empty">No timestamped data found.</div>'; return; }

    // Group by year-month
    const groups = {};
    top20.forEach(a => {
      const d = new Date(a.first);
      const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(a);
    });

    const sortedKeys = Object.keys(groups).sort();
    const totalMonths = sortedKeys.length;

    // Stats
    const streakMonths = sortedKeys.reduce((acc, k, i, arr) => {
      if (i===0) return [[k]];
      const prev = new Date(arr[i-1]+'-01'), cur = new Date(k+'-01');
      const diff = (cur.getFullYear()-prev.getFullYear())*12+(cur.getMonth()-prev.getMonth());
      if (diff===1) acc[acc.length-1].push(k); else acc.push([k]);
      return acc;
    }, []);
    const longestStreak = Math.max(...streakMonths.map(s=>s.length));
    const firstEver = top20[0];
    const mostRecentDisc = top20[top20.length-1];

    el.innerHTML = `
<div style="display:flex;gap:12px;margin-bottom:16px;flex-wrap:wrap">
  <div class="bf8-stat-chip"><span class="bf8-sc-val" style="color:${ac}">${top20.length}</span><span class="bf8-sc-lbl">TOP ARTISTS MAPPED</span></div>
  <div class="bf8-stat-chip"><span class="bf8-sc-val">${totalMonths}</span><span class="bf8-sc-lbl">DISCOVERY MONTHS</span></div>
  <div class="bf8-stat-chip"><span class="bf8-sc-val" style="color:#5b9cf6">${longestStreak}</span><span class="bf8-sc-lbl">LONGEST STREAK</span></div>
</div>
<div style="overflow-x:auto;-webkit-overflow-scrolling:touch">
<div style="min-width:${Math.max(600,totalMonths*80)}px;position:relative;padding:16px 0">
  <!-- Timeline axis -->
  <div style="display:flex;align-items:flex-start;gap:0;position:relative">
    ${sortedKeys.map((key, ki) => {
      const [yr, mo] = key.split('-');
      const label = new Date(key+'-01').toLocaleString('default',{month:'short'})+' '+yr.slice(2);
      const artists = groups[key];
      return `<div style="flex:0 0 ${Math.max(70, 560/totalMonths)}px;display:flex;flex-direction:column;align-items:center;position:relative">
        <div style="width:1px;background:var(--border);height:${12+artists.length*52}px;position:absolute;top:28px;left:50%;z-index:0"></div>
        ${artists.map((a,ai)=>{
          const col = colors[(top20.indexOf(a))%colors.length];
          return `<div style="position:relative;z-index:1;margin-bottom:6px;margin-top:${ai===0?32:0}px">
            <div title="${a.name} · first: ${new Date(a.first).toLocaleDateString()} · ${a.count} streams"
              style="background:var(--s2);border:1.5px solid ${col};border-radius:8px;padding:5px 7px;text-align:center;cursor:default;min-width:60px;transition:border-color .15s">
              <div style="font-size:9px;font-weight:700;color:${col};font-family:var(--mono);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:68px">${a.name.length>10?a.name.slice(0,9)+'…':a.name}</div>
              <div style="font-size:7px;color:var(--muted);font-family:var(--mono);margin-top:2px">${a.count} streams</div>
            </div>
          </div>`;
        }).join('')}
        <div style="font-family:var(--mono);font-size:.52rem;color:var(--muted);text-align:center;margin-top:6px;white-space:nowrap">${label}</div>
        <div style="width:8px;height:8px;border-radius:50%;background:var(--border2);border:1.5px solid var(--muted2);margin-top:4px"></div>
      </div>`;
    }).join('')}
  </div>
</div>
</div>
<div style="margin-top:12px;font-family:var(--mono);font-size:.6rem;color:var(--muted);display:flex;gap:16px;flex-wrap:wrap">
  <span>🎤 First top-20 discovery: <b style="color:var(--text)">${firstEver.name}</b> (${new Date(firstEver.first).toLocaleDateString()})</span>
  <span>🆕 Most recent: <b style="color:var(--text)">${mostRecentDisc.name}</b> (${new Date(mostRecentDisc.first).toLocaleDateString()})</span>
</div>`;
  }

  /* ════════════════════════════════════════════════════════════
     F2 — SCENE DETECTOR  (Packed Bubble Map)
  ════════════════════════════════════════════════════════════ */
  const SCENE_MAP = {
    'indie':'Indie/Alt','alternative':'Indie/Alt','alt-rock':'Indie/Alt','indie pop':'Indie/Alt',
    'hip hop':'Hip-Hop','rap':'Hip-Hop','trap':'Hip-Hop','drill':'Hip-Hop','conscious hip hop':'Hip-Hop',
    'electronic':'Electronic','edm':'Electronic','house':'Electronic','techno':'Electronic','ambient':'Electronic','synthpop':'Electronic',
    'pop':'Pop','dance pop':'Pop','teen pop':'Pop','electropop':'Pop',
    'r&b':'R&B','soul':'R&B','neo soul':'R&B','contemporary r&b':'R&B',
    'metal':'Metal','heavy metal':'Metal','death metal':'Metal','black metal':'Metal',
    'rock':'Rock','classic rock':'Rock','garage rock':'Rock',
    'country':'Country','folk':'Folk','singer-songwriter':'Folk',
    'jazz':'Jazz','blues':'Blues','classical':'Classical',
    'latin':'Latin','reggaeton':'Latin','k-pop':'K-Pop',
  };
  const SCENE_COLORS = {
    'Indie/Alt':'#1DB954','Hip-Hop':'#5b9cf6','Electronic':'#a855f7','Pop':'#f5a623',
    'R&B':'#e05555','Metal':'#94a3b8','Rock':'#f472b6','Folk':'#34d399',
    'Country':'#fb923c','Jazz':'#38bdf8','Classical':'#e879f9','Latin':'#fbbf24','K-Pop':'#f43f5e','Other':'#3a3a3a'
  };

  function inferScene(artist) {
    const a = artist.toLowerCase();
    for (const [key, scene] of Object.entries(SCENE_MAP)) {
      if (a.includes(key)) return scene;
    }
    return null;
  }

  function renderScene() {
    const el = document.getElementById('sceneContent');
    if (!el || !S.length) { if(el) el.innerHTML='<div class="p3-empty">Not enough data.</div>'; return; }

    // Build artist stream counts
    const artistStreams = {};
    S.filter(x=>x.ts).forEach(x => { artistStreams[x.artist]=(artistStreams[x.artist]||0)+1; });
    const topArtists = Object.entries(artistStreams).sort((a,b)=>b[1]-a[1]).slice(0,80);
    const total = topArtists.reduce((s,[,c])=>s+c, 0);

    // Assign scenes heuristically by artist name patterns
    const KNOWN = {
      'The Weeknd':'R&B','Drake':'Hip-Hop','Kendrick Lamar':'Hip-Hop','Taylor Swift':'Pop',
      'Billie Eilish':'Pop','Post Malone':'Hip-Hop','Travis Scott':'Hip-Hop','Juice WRLD':'Hip-Hop',
      'Doja Cat':'Pop','SZA':'R&B','Harry Styles':'Pop','Bad Bunny':'Latin',
      'Ariana Grande':'Pop','Justin Bieber':'Pop','Ed Sheeran':'Pop','Olivia Rodrigo':'Pop',
      'Radiohead':'Indie/Alt','Arctic Monkeys':'Indie/Alt','Tame Impala':'Indie/Alt',
      'Frank Ocean':'R&B','Tyler, the Creator':'Hip-Hop','Childish Gambino':'Hip-Hop',
      'BTS':'K-Pop','BLACKPINK':'K-Pop','Stray Kids':'K-Pop',
      'Metallica':'Metal','Linkin Park':'Metal','Slipknot':'Metal',
      'Daft Punk':'Electronic','Calvin Harris':'Electronic','The Chainsmokers':'Electronic',
    };

    const sceneCounts = {};
    topArtists.forEach(([artist, count]) => {
      const scene = KNOWN[artist] || inferScene(artist) || 'Other';
      sceneCounts[scene] = (sceneCounts[scene]||0) + count;
    });

    const scenes = Object.entries(sceneCounts).sort((a,b)=>b[1]-a[1]);
    const totalScenes = scenes.reduce((s,[,c])=>s+c,0);

    // Bubble map SVG
    const W=700, H=220;
    // Simple manual placement for up to 8 scenes
    const placements = [
      {x:180,y:110},{x:330,y:90},{x:460,y:120},{x:570,y:80},
      {x:250,y:185},{x:400,y:190},{x:520,y:180},{x:100,y:155}
    ];
    const maxPct = scenes[0] ? scenes[0][1]/totalScenes : 1;

    let svgS = `<defs><filter id="scglow"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
    scenes.slice(0,8).forEach(([scene, count], i) => {
      const pct = count/totalScenes;
      const r = Math.max(22, Math.min(60, Math.round(pct/maxPct*58)));
      const pos = placements[i] || {x:350+i*60,y:150};
      const color = SCENE_COLORS[scene] || '#3a3a3a';
      svgS += `<circle cx="${pos.x}" cy="${pos.y}" r="${r}" fill="${color}20" stroke="${color}" stroke-width="1.8" filter="url(#scglow)" style="cursor:pointer" onclick="p8SceneClick('${scene}',this)"/>`;
      svgS += `<text x="${pos.x}" y="${pos.y-5}" text-anchor="middle" dominant-baseline="middle" fill="${color}" font-family="Space Mono,monospace" font-size="${r>45?9:7.5}" font-weight="700">${scene}</text>`;
      svgS += `<text x="${pos.x}" y="${pos.y+8}" text-anchor="middle" dominant-baseline="middle" fill="${color}cc" font-family="Space Mono,monospace" font-size="${r>45?10:8}" font-weight="700">${Math.round(pct*100)}%</text>`;
    });

    // Top artists per scene
    const sceneArtists = {};
    topArtists.forEach(([artist]) => {
      const scene = KNOWN[artist] || inferScene(artist) || 'Other';
      if (!sceneArtists[scene]) sceneArtists[scene]=[];
      if (sceneArtists[scene].length<5) sceneArtists[scene].push(artist);
    });
    window._p8SceneArtists = sceneArtists;

    el.innerHTML = `
      <svg id="sc8-svg" width="100%" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="display:block;margin-bottom:12px">${svgS}</svg>
      <div id="sc8-detail" class="sc8-detail" style="display:none"></div>
      <div class="sc8-legend">
        ${scenes.slice(0,8).map(([scene,count])=>`
          <div class="sc8-leg-item">
            <div class="sc8-leg-dot" style="background:${SCENE_COLORS[scene]||'#3a3a3a'}"></div>
            <span class="sc8-leg-name">${scene}</span>
            <span class="sc8-leg-pct">${Math.round(count/totalScenes*100)}%</span>
          </div>`).join('')}
      </div>`;
  }

  function p8SceneClick(scene, circleEl) {
    const detail = document.getElementById('sc8-detail');
    if (!detail) return;
    if (detail.dataset.open === scene) {
      detail.style.display = 'none';
      detail.dataset.open = '';
      return;
    }
    detail.dataset.open = scene;
    const artists = (window._p8SceneArtists||{})[scene] || [];
    const color = SCENE_COLORS[scene] || '#aaa';
    detail.style.display = 'block';
    detail.innerHTML = `<span style="font-family:var(--mono);font-size:.62rem;color:${color};font-weight:700">${scene.toUpperCase()}</span>
      <span style="font-family:var(--mono);font-size:.58rem;color:var(--muted);margin-left:12px">Top artists: ${artists.join(' · ') || 'N/A'}</span>`;
  }

  /* ════════════════════════════════════════════════════════════
     F3 — COMPATIBILITY MATRIX  (Ranked Friend Cards)
  ════════════════════════════════════════════════════════════ */
  function renderCompat() {
    const el = document.getElementById('compatContent');
    if (!el) return;

    el.innerHTML = `
      <div class="cm8-intro">
        <p style="font-size:.8rem;color:var(--muted);font-family:var(--mono);margin-bottom:14px">Load up to 4 friend .statify.json profiles exported from Statify. Ranked by compatibility %.</p>
        <div class="cm8-upload-row">
          <label class="cm8-upload-btn" for="cm8-file-input">＋ Load Profile</label>
          <input type="file" id="cm8-file-input" accept=".json" multiple style="display:none" onchange="p8LoadProfiles(this.files)">
          <span class="cm8-loaded-count" id="cm8-loaded-count">0 / 4 loaded</span>
        </div>
      </div>
      <div id="cm8-cards"></div>`;
    
    window._p8Profiles = [];
    p8RenderCompatCards();
  }

  async function p8LoadProfiles(files) {
    if (!files || !files.length) return;
    for (const file of Array.from(files).slice(0, 4)) {
      try {
        const text = await file.text();
        // Friend profiles are third-party data: sanitize before any of it reaches the page
        const data = deepClean(JSON.parse(text));
        if (!data.shareable) { showToast('Not a shareable profile — use Export → Shareable Profile'); continue; }
        const name = cleanText(file.name.replace('.statify.json','').replace('statify-profile-','')) || 'Friend';
        window._p8Profiles = window._p8Profiles || [];
        if (window._p8Profiles.length >= 4) window._p8Profiles.pop();
        window._p8Profiles.unshift({ name, data });
      } catch(e) { showToast('Failed to load: ' + file.name); }
    }
    const countEl = document.getElementById('cm8-loaded-count');
    if (countEl) countEl.textContent = (window._p8Profiles||[]).length + ' / 4 loaded';
    p8RenderCompatCards();
  }

  function p8RenderCompatCards() {
    const el = document.getElementById('cm8-cards');
    if (!el) return;
    const profiles = window._p8Profiles || [];

    if (!profiles.length) {
      el.innerHTML = `
        <div class="cm8-demo-wrap">
          <div class="cm8-demo-label">// Demo — load real .statify.json profiles to compare</div>
          ${p8DemoCompatCards()}
        </div>`;
      return;
    }

    // Compute compatibility against own S data
    const myArtists = {};
    S.filter(x=>x.ts).forEach(x => { myArtists[x.artist]=(myArtists[x.artist]||0)+1; });
    const myTopArtists = new Set(Object.entries(myArtists).sort((a,b)=>b[1]-a[1]).slice(0,50).map(([a])=>a));
    const mySkipRate = S.filter(x=>x.ts).length ? S.filter(x=>x.skipped).length/S.filter(x=>x.ts).length : 0;
    const myHourMap = {};
    S.filter(x=>x.ts).forEach(x => { const h=new Date(x.ts).getHours(); myHourMap[h]=(myHourMap[h]||0)+1; });
    const myPeakHour = Object.entries(myHourMap).sort((a,b)=>b[1]-a[1])[0]?.[0]||0;

    const scored = profiles.map(({name, data}) => {
      const theirArtists = new Set((data.topArtists||[]).slice(0,50).map(a=>a.name||a));
      const sharedArtists = [...myTopArtists].filter(a=>theirArtists.has(a));
      const artistScore = Math.round((sharedArtists.length / Math.max(myTopArtists.size,1)) * 100);

      // genre score: artist overlap ratio as genre proxy (deterministic)
      const genreScore = Math.round(30 + (sharedArtists.length / Math.max(myTopArtists.size, 1)) * 70);

      // skip similarity: inverse distance
      const theirSkip = data.stats?.skipRate || 0.15;
      const skipScore = Math.round(100 - Math.abs(mySkipRate - theirSkip)*200);

      // peak hour: deterministic from both profiles
      const theirPeakHour = data.stats?.peakHour ?? data.peakHour ?? 20;
      const hourScore = Math.max(0, Math.min(100, Math.round(100 - Math.abs(+myPeakHour - +theirPeakHour) * 8)));

      const total = Math.round((artistScore*0.4)+(genreScore*0.2)+(skipScore*0.2)+(hourScore*0.2));
      return { name, sharedArtists: sharedArtists.slice(0,5), artistScore, genreScore: Math.max(0,Math.min(100,genreScore)), skipScore: Math.max(0,Math.min(100,skipScore)), hourScore, total: Math.max(0,Math.min(99,total)) };
    }).sort((a,b)=>b.total-a.total);

    el.innerHTML = scored.map((f,i)=>p8CompatCard(f,i)).join('');
  }

  function p8DemoCompatCards() {
    const demos = [
      { name:'Alex', total:88, artistScore:91, genreScore:78, skipScore:65, hourScore:95, sharedArtists:['Drake','SZA','Kendrick Lamar'] },
      { name:'Jordan', total:74, artistScore:60, genreScore:82, skipScore:80, hourScore:72, sharedArtists:['The Weeknd','Billie Eilish'] },
      { name:'Sam', total:61, artistScore:73, genreScore:55, skipScore:90, hourScore:62, sharedArtists:['Post Malone'] },
    ];
    return demos.map((f,i)=>p8CompatCard(f,i)).join('');
  }

  function p8CompatCard(f, rank) {
    const ac = p8accentColor();
    const score = f.total;
    const color = score>=80?ac:score>=65?'#5b9cf6':'#f5a623';
    const dims = [
      { label:'Artists', val:f.artistScore },
      { label:'Peak Hour', val:f.hourScore },
      { label:'Skip Sim', val:f.skipScore },
      { label:'Genre', val:f.genreScore },
    ];
    return `<div class="cm8-card">
      <div class="cm8-card-rank" style="color:${color}">#${rank+1}</div>
      <div class="cm8-card-avatar" style="background:${color}22;border-color:${color}">${(f.name||'?')[0].toUpperCase()}</div>
      <div class="cm8-card-info">
        <div class="cm8-card-name">${f.name}</div>
        <div class="cm8-card-shared">${f.sharedArtists&&f.sharedArtists.length?'Shared: '+f.sharedArtists.join(', '):'—'}</div>
        <div class="cm8-card-dims">
          ${dims.map(d=>`<div class="cm8-dim-pill" style="background:${d.val>=70?ac+'22':'#e0555522'};border-color:${d.val>=70?ac+'66':'#e0555566'};color:${d.val>=70?ac:'#e05555'}">${d.label} ${d.val}%</div>`).join('')}
        </div>
      </div>
      <div class="cm8-card-score" style="color:${color}">${score}%</div>
    </div>`;
  }

  /* ════════════════════════════════════════════════════════════
     F4 — MUSIC TWIN SCORE  (Venn Taste Overlap)
  ════════════════════════════════════════════════════════════ */
  function renderTwin() {
    const el = document.getElementById('twinContent');
    if (!el) return;

    el.innerHTML = `
      <div class="tw8-intro">
        <p style="font-size:.8rem;color:var(--muted);font-family:var(--mono);margin-bottom:14px">Load a friend's .statify.json profile to see your taste overlap as a Venn diagram.</p>
        <div class="cm8-upload-row">
          <label class="cm8-upload-btn" for="tw8-file-input">＋ Load Friend Profile</label>
          <input type="file" id="tw8-file-input" accept=".json" style="display:none" onchange="p8LoadTwin(this.files[0])">
        </div>
      </div>
      <div id="tw8-output">
        <div class="tw8-demo-note">// Demo mode — load a real .statify.json to compare your actual taste</div>
        <div id="tw8-venn-wrap">${p8BuildVenn(null)}</div>
      </div>`;
  }

  async function p8LoadTwin(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const data = deepClean(JSON.parse(text)); // third-party file: sanitize
      if (!data.shareable && !data.streams && !Array.isArray(data)) { showToast('Not a shareable profile — use Export → Shareable Profile'); return; }
      // If raw streams, compute topArtists on the fly
      if (!data.topArtists && (data.streams || Array.isArray(data))) {
        const rawStreams = Array.isArray(data) ? data : (data.streams || data.history || []);
        const amap = {};
        rawStreams.forEach(x=>{const a=x.artistName||x.artist||x.channel||'';if(a)amap[a]=(amap[a]||0)+1;});
        data.topArtists = Object.entries(amap).sort((a,b)=>b[1]-a[1]).slice(0,30).map(([name,count])=>({name,count}));
        if (!data.name) data.name = 'Friend';
      }
      const name = cleanText(file.name.replace('.statify.json','').replace('statify-profile-','')) || 'Friend';
      const vwrap = document.getElementById('tw8-venn-wrap');
      if (vwrap) vwrap.innerHTML = p8BuildVenn({ name, data });
      const note = document.querySelector('.tw8-demo-note');
      if (note) note.style.display = 'none';
    } catch(e) { showToast('Failed to load profile'); }
  }

  function p8BuildVenn(friend) {
    const ac = p8accentColor();

    // No friend loaded → empty state, don't render fake Venn
    if (!friend) {
      return `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:260px;gap:14px;opacity:.7">
        <svg width="64" height="64" viewBox="0 0 64 64" fill="none"><circle cx="22" cy="32" r="18" stroke="${ac}" stroke-width="2" opacity=".4"/><circle cx="42" cy="32" r="18" stroke="#5b9cf6" stroke-width="2" opacity=".4"/></svg>
        <div style="font-family:var(--mono);font-size:.7rem;color:var(--text2);text-align:center">Load a friend profile to see your overlap</div>
        <button class="sbtn" onclick="document.getElementById('tw8-upload-trigger')?.click()" style="font-size:.65rem;padding:6px 16px">Upload Friend Profile</button>
      </div>`;
    }

    const myArtistMap = {};
    S.filter(x=>x.ts).forEach(x => { const a=x.artistName||x.artist||x.channel||''; if(a) myArtistMap[a]=(myArtistMap[a]||0)+1; });
    const myTop = Object.entries(myArtistMap).sort((a,b)=>b[1]-a[1]).slice(0,30).map(([a])=>a);

    // Friend's top artists
    const friendName = friend.name;
    const friendTop = (friend.data.topArtists||[]).slice(0,30).map(a=>a.name||a);

    const mySet = new Set(myTop);
    const frSet = new Set(friendTop);
    const shared = myTop.filter(a=>frSet.has(a));
    const myOnly = myTop.filter(a=>!frSet.has(a)).slice(0,5);
    const frOnly = friendTop.filter(a=>!mySet.has(a)).slice(0,5);

    // Score
    const twinScore = Math.round((shared.length / Math.max(myTop.length, 1)) * 100);
    const sharedDisplay = shared.slice(0,5);

    // Venn SVG
    const W=640, H=280, r=100, lx=180, rx=460, cy=140;
    const overlapPct = Math.min(0.55, twinScore/100*0.7+0.1);
    const circleGap = Math.round(r*(2-overlapPct*2));
    const actualRx = lx+circleGap;

    const svgW = actualRx+r+20;

    const svgStr = `<svg width="100%" viewBox="0 0 ${Math.max(svgW,640)} ${H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <clipPath id="tw8lclip"><circle cx="${lx}" cy="${cy}" r="${r}"/></clipPath>
        <clipPath id="tw8rclip"><circle cx="${actualRx}" cy="${cy}" r="${r}"/></clipPath>
        <filter id="tw8glow"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <!-- left circle -->
      <circle cx="${lx}" cy="${cy}" r="${r}" fill="${ac}18" stroke="${ac}" stroke-width="2" filter="url(#tw8glow)"/>
      <!-- right circle -->
      <circle cx="${actualRx}" cy="${cy}" r="${r}" fill="#5b9cf618" stroke="#5b9cf6" stroke-width="2" filter="url(#tw8glow)"/>
      <!-- overlap fill -->
      <circle cx="${lx}" cy="${cy}" r="${r}" fill="#a855f730" clip-path="url(#tw8rclip)"/>
      <!-- labels -->
      <text x="${lx-20}" y="26" text-anchor="middle" fill="${ac}" font-family="Space Mono,monospace" font-size="9" font-weight="700">YOU</text>
      <text x="${actualRx+20}" y="26" text-anchor="middle" fill="#5b9cf6" font-family="Space Mono,monospace" font-size="9" font-weight="700">${friendName.toUpperCase().slice(0,8)}</text>
      <!-- your exclusives -->
      ${myOnly.map((a,i)=>`<text x="${lx-20}" y="${cy-20+i*20}" text-anchor="middle" fill="${ac}88" font-family="Plus Jakarta Sans,sans-serif" font-size="9">${a.length>13?a.slice(0,12)+'…':a}</text>`).join('')}
      <!-- shared -->
      ${sharedDisplay.map((a,i)=>`<text x="${(lx+actualRx)/2}" y="${cy-20+i*20}" text-anchor="middle" fill="#f0f0f0" font-family="Plus Jakarta Sans,sans-serif" font-size="9" font-weight="600">${a.length>11?a.slice(0,10)+'…':a}</text>`).join('')}
      <!-- friend exclusives -->
      ${frOnly.map((a,i)=>`<text x="${actualRx+20}" y="${cy-20+i*20}" text-anchor="middle" fill="#5b9cf688" font-family="Plus Jakarta Sans,sans-serif" font-size="9">${a.length>13?a.slice(0,12)+'…':a}</text>`).join('')}
      <!-- twin score -->
      <text x="${(lx+actualRx)/2}" y="${cy+70}" text-anchor="middle" fill="#a855f7" font-family="Space Mono,monospace" font-size="26" font-weight="700">${twinScore}%</text>
      <text x="${(lx+actualRx)/2}" y="${cy+86}" text-anchor="middle" fill="#555" font-family="Space Mono,monospace" font-size="7.5">TWIN SCORE · ${shared.length} shared artists</text>
    </svg>`;

    // Booster breakdown
    const mySkipRate = S.filter(x=>x.ts).length ? S.filter(x=>x.skipped).length/S.filter(x=>x.ts).length : 0;
    const myHourMap = {};
    S.filter(x=>x.ts).forEach(x => { const h=new Date(x.ts).getHours(); myHourMap[h]=(myHourMap[h]||0)+1; });
    const myPeakHour = Object.entries(myHourMap).sort((a,b)=>b[1]-a[1])[0]?.[0]||0;

    const boosters = [
      { label:'Artist Overlap', val:twinScore, color:ac },
      { label:'Guilty Pleasures ★', val:(()=>{ if(!friend) return 38; const KNOWN_POP=['Drake','Taylor Swift','The Weeknd','Ariana Grande','Ed Sheeran','Billie Eilish','Post Malone','Justin Bieber','Olivia Rodrigo','Harry Styles','Dua Lipa','Rihanna','Eminem','Beyoncé','Lady Gaga']; const myNiche=myTop.filter(a=>!KNOWN_POP.includes(a)); const frNiche=(friend.data.topArtists||friend.topArtists||[]).map(a=>a.name||a).filter(a=>!KNOWN_POP.includes(a)); const overlap=myNiche.filter(a=>frNiche.includes(a)).length; return Math.min(100,Math.round((overlap/Math.max(myNiche.length,1))*100+20)); })(), color:'#f5a623' },
      { label:'Peak Hour Match', val:friend?Math.max(0,Math.min(100,Math.round(100-Math.abs(+myPeakHour-(friend.stats?.peakHour??friend.peakHour??20))*8))):62, color:'#5b9cf6' },
      { label:'Skip Rate Similarity', val:friend?Math.max(0,Math.min(100,Math.round(100-Math.abs(mySkipRate-(friend.stats?.skipRate??0.15))*200))):55, color:'#a855f7' },
    ];

    return `${svgStr}
    <div class="tw8-boosts">
      ${boosters.map(b=>`
        <div class="tw8-boost-row">
          <span class="tw8-boost-label">${b.label}</span>
          <div class="tw8-boost-track"><div class="tw8-boost-fill" style="width:${b.val}%;background:${b.color}"></div></div>
          <span class="tw8-boost-val" style="color:${b.color}">${b.val}%</span>
        </div>`).join('')}
    </div>`;
  }

  /* ════════════════════════════════════════════════════════════
     CSS — Phase 8 specific styles
  ════════════════════════════════════════════════════════════ */
  (function injectP8Styles() {
    const style = document.createElement('style');
    style.textContent = `
      /* ── Butterfly ── */
      .bf8-controls { display:flex; align-items:center; gap:12px; margin-bottom:16px; flex-wrap:wrap }
      .bf8-view-tabs { display:flex; gap:0; border:1px solid var(--border); border-radius:4px; overflow:hidden }
      .bf8-vtab { font-family:var(--mono); font-size:.6rem; padding:6px 14px; background:none; border:none; color:var(--muted); cursor:pointer; transition:background .2s,color .2s; letter-spacing:.06em }
      .bf8-vtab.act { background:var(--g); color:#000; font-weight:700 }
      .bf8-pane { display:none }
      .bf8-pane.act { display:block }
      .bf8-stats-row { display:flex; flex-wrap:wrap; gap:8px; margin-top:16px }
      .bf8-stat-chip { background:var(--s2); border:1px solid var(--border); border-radius:6px; padding:10px 16px; display:flex; flex-direction:column; gap:3px; min-width:100px }
      .bf8-sc-val { font-size:1.4rem; font-weight:800; font-family:var(--mono); line-height:1; color:var(--text) }
      .bf8-sc-lbl { font-family:var(--mono); font-size:.48rem; color:var(--muted); letter-spacing:.08em }

      /* ── Scene ── */
      .sc8-detail { background:var(--s2); border:1px solid var(--border); border-radius:4px; padding:10px 14px; margin-bottom:12px; font-size:.78rem }
      .sc8-legend { display:flex; flex-wrap:wrap; gap:8px; margin-top:8px }
      .sc8-leg-item { display:flex; align-items:center; gap:6px; font-size:.72rem }
      .sc8-leg-dot { width:8px; height:8px; border-radius:50%; flex-shrink:0 }
      .sc8-leg-name { color:var(--text2) }
      .sc8-leg-pct { font-family:var(--mono); font-size:.6rem; color:var(--muted) }

      /* ── Compat ── */
      .cm8-intro { margin-bottom:16px }
      .cm8-upload-row { display:flex; align-items:center; gap:12px }
      .cm8-upload-btn { font-family:var(--mono); font-size:.62rem; padding:8px 16px; background:var(--s2); border:1px solid var(--border2); border-radius:4px; cursor:pointer; color:var(--text2); transition:border-color .2s,color .2s; letter-spacing:.06em }
      .cm8-upload-btn:hover { border-color:var(--g); color:var(--g) }
      .cm8-loaded-count { font-family:var(--mono); font-size:.6rem; color:var(--muted) }
      .cm8-demo-wrap { }
      .cm8-demo-label { font-family:var(--mono); font-size:.58rem; color:var(--muted2); margin-bottom:12px }
      .cm8-card { display:flex; align-items:center; gap:16px; padding:16px; background:var(--s2); border:1px solid var(--border); border-radius:8px; margin-bottom:10px; transition:border-color .2s }
      .cm8-card:hover { border-color:var(--border2) }
      .cm8-card-rank { font-family:var(--mono); font-size:1.1rem; font-weight:800; width:28px; flex-shrink:0 }
      .cm8-card-avatar { width:40px; height:40px; border-radius:50%; border:2px solid; display:flex; align-items:center; justify-content:center; font-family:var(--mono); font-size:.85rem; font-weight:700; flex-shrink:0 }
      .cm8-card-info { flex:1; min-width:0 }
      .cm8-card-name { font-weight:700; font-size:.9rem; margin-bottom:3px }
      .cm8-card-shared { font-family:var(--mono); font-size:.58rem; color:var(--muted); margin-bottom:7px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
      .cm8-card-dims { display:flex; flex-wrap:wrap; gap:5px }
      .cm8-dim-pill { font-family:var(--mono); font-size:.52rem; padding:3px 8px; border-radius:3px; border:1px solid; font-weight:700 }
      .cm8-card-score { font-family:var(--mono); font-size:1.8rem; font-weight:800; flex-shrink:0 }

      /* ── Twin ── */
      .tw8-intro { margin-bottom:16px }
      .tw8-demo-note { font-family:var(--mono); font-size:.58rem; color:var(--muted2); margin-bottom:10px }
      .tw8-boosts { display:flex; flex-direction:column; gap:8px; margin-top:16px; max-width:520px }
      .tw8-boost-row { display:flex; align-items:center; gap:10px }
      .tw8-boost-label { font-family:var(--mono); font-size:.58rem; color:var(--text2); width:140px; flex-shrink:0; text-align:right }
      .tw8-boost-track { flex:1; height:5px; background:var(--muted2); border-radius:3px; overflow:hidden }
      .tw8-boost-fill { height:100%; border-radius:3px; transition:width 1s cubic-bezier(.4,0,.2,1) }
      .tw8-boost-val { font-family:var(--mono); font-size:.58rem; width:36px }
    `;
    document.head.appendChild(style);
  })();

  /* ── Patch render to call initPhase8 ── */
  (function(){
    const _origRender3 = render;
    render = function(demo) {
      _origRender3(demo);
      setTimeout(initPhase8, 600);
    };
  })();

  /* ── Hide phase8 on goHome ── */
