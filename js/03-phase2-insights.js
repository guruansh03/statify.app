    /* ═══════════════════════════════════════════════════════════
       PHASE 2 — SPOTIFY INSIGHT GAPS
       All features computed from S[] (streams array)
       S[i]: { ts, artist, track, ms, skipped, platform, fullMs }
    ═══════════════════════════════════════════════════════════ */

    function initPhase2() {
      if (isYT) return; // Spotify only
      if (window._p2Initialized) {
        // Destroy untracked chart instances before re-render
        ['ohwScatterChart'].forEach(id => {
          const el = document.getElementById(id);
          if (el && el._chartInstance) { try { el._chartInstance.destroy(); } catch(e){} el._chartInstance = null; }
        });
      }
      window._p2Initialized = true;
      const wrap = document.getElementById('phase2-wrap');
      if (wrap) wrap.style.display = '';
      renderLoyaltyScore();
      renderFirstHeardScatter();
      renderRediscovery();
      renderSeasonal();
      renderSkipPsychology();
      renderGuiltyPleasure();
      renderComfort();
      renderHyperfixation();
      renderCommuteDetector();
      debouncedSTRefresh();
    }

    /* ── HELPERS ── */
    function p2MonthKey(ts) { return ts ? ts.slice(0,7) : null; }
    function p2Hour(ts) { return ts ? new Date(ts).getHours() : -1; }
    function p2Season(ts) {
      if (!ts) return null;
      const m = new Date(ts).getMonth();
      if (m >= 2 && m <= 4) return 'Spring';
      if (m >= 5 && m <= 7) return 'Summer';
      if (m >= 8 && m <= 10) return 'Autumn';
      return 'Winter';
    }
    function p2DateDiffMonths(a, b) {
      const da = new Date(a), db = new Date(b);
      return (db.getFullYear()-da.getFullYear())*12 + db.getMonth()-da.getMonth();
    }
    function p2ArcColors() {
      return ['#6c5ce7','#e17055','#00b894','#fdcb6e','#5b9cf6','#e05555','#a78bfa','#f472b6'];
    }

    /* ──────────────────────────────────────────
       1. LOYALTY SCORE OVER TIME (option B)
       Filled area + dashed vertical discovery ticks
    ────────────────────────────────────────── */
    function renderLoyaltyScore() {
      const el = document.getElementById('loyaltyContent');
      if (!el || !S.length) { if(el) el.innerHTML = '<div class="p2-empty">Not enough data.</div>'; return; }

      // Build per-artist first-heard date
      const artistFirst = {};
      const sorted = [...S].filter(x=>x.ts).sort((a,b)=>a.ts.localeCompare(b.ts));
      sorted.forEach(x => { if (!artistFirst[x.artist]) artistFirst[x.artist] = x.ts; });

      // Per-month: total streams, "loyal" streams (artist known 6+ months before this month)
      const monthData = {};
      sorted.forEach(x => {
        const mk = p2MonthKey(x.ts); if (!mk) return;
        if (!monthData[mk]) monthData[mk] = { total:0, loyal:0, newArtists:new Set() };
        monthData[mk].total++;
        const firstTs = artistFirst[x.artist];
        if (firstTs && p2DateDiffMonths(firstTs, x.ts) >= 6) monthData[mk].loyal++;
        // new artist = first ever seen in this month
        if (firstTs && p2MonthKey(firstTs) === mk) monthData[mk].newArtists.add(x.artist);
      });

      const months = Object.keys(monthData).sort();
      if (months.length < 2) { el.innerHTML = '<div class="p2-empty">Need 2+ months of data.</div>'; return; }

      const loyalPcts = months.map(m => monthData[m].total ? Math.round((monthData[m].loyal/monthData[m].total)*100) : 0);
      const newDiscoveries = months.map(m => monthData[m].newArtists.size);

      // Chart.js
      const canvasId = 'loyaltyChart';
      el.innerHTML = `
        <div class="loyalty-chart-wrap"><canvas id="${canvasId}"></canvas></div>
        <div class="loyalty-legend">
          <div class="loyalty-leg-item"><div class="loyalty-leg-line" style="background:var(--g)"></div>loyalty %</div>
          <div class="loyalty-leg-item"><div class="loyalty-leg-dot" style="background:var(--amber)"></div>new artists discovered</div>
        </div>`;

      const ac = accentColor();
      const ctx = document.getElementById(canvasId).getContext('2d');
      const grad = ctx.createLinearGradient(0,0,0,130);
      grad.addColorStop(0, ac+'55'); grad.addColorStop(1, ac+'08');

      if (window._loyaltyChart) { try { window._loyaltyChart.destroy() } catch(e){} }
      window._loyaltyChart = new Chart(ctx, {
        type: 'line',
        data: {
          labels: months.map(m => { const d=new Date(m+'-01'); return d.toLocaleString('default',{month:'short',year:'2-digit'}) }),
          datasets: [
            { label: 'Loyalty %', data: loyalPcts, borderColor: ac, backgroundColor: grad, fill: true, borderWidth: 2, pointRadius: 0, tension: 0.4 },
            { label: 'New Artists', data: newDiscoveries, borderColor: '#f5a623', backgroundColor: '#f5a623', type: 'scatter', pointRadius: months.map(n=>n>0?5:0), pointBackgroundColor: '#f5a623', showLine: false, yAxisID: 'y2' }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => ctx.datasetIndex===0 ? ctx.parsed.y+'% loyal' : ctx.parsed.y+' new artists' } } },
          scales: {
            x: { grid: { color: '#242424' }, ticks: { color: '#666', font: { family: 'Space Mono', size: 9 }, maxRotation: 0, maxTicksLimit: 8 } },
            y: { grid: { color: '#242424' }, ticks: { color: '#666', font: { family: 'Space Mono', size: 9 }, callback: v=>v+'%' }, min: 0, max: 100 },
            y2: { display: false, min: 0, max: Math.max(...newDiscoveries)*3 }
          }
        }
      });
    }

    /* ──────────────────────────────────────────
       2. FIRST HEARD vs MOST PLAYED — Scatter + quadrant zones (option A)
    ────────────────────────────────────────── */
    function renderFirstHeardScatter() {
      const el = document.getElementById('scatterContent');
      if (!el || !S.length) { if(el) el.innerHTML = '<div class="p2-empty">Not enough data.</div>'; return; }

      const sorted = [...S].filter(x=>x.ts).sort((a,b)=>a.ts.localeCompare(b.ts));
      const artistData = {};
      sorted.forEach(x => {
        if (!artistData[x.artist]) artistData[x.artist] = { first: x.ts, count: 0 };
        artistData[x.artist].count++;
      });

      const entries = Object.entries(artistData).sort((a,b)=>b[1].count-a[1].count).filter(([a])=>a&&a!=='Unknown').slice(0,25);
      if (entries.length < 5) { el.innerHTML = '<div class="p2-empty">Need more artists.</div>'; return; }

      // Convert first dates to numeric (days from earliest)
      const allDates = entries.map(([,d])=>new Date(d.first).getTime());
      const minDate = Math.min(...allDates), maxDate = Math.max(...allDates);
      const maxCount = Math.max(...entries.map(([,d])=>d.count));
      const medianCount = [...entries.map(([,d])=>d.count)].sort((a,b)=>a-b)[Math.floor(entries.length/2)];
      const medianDate = minDate + (maxDate-minDate)/2;

      const ac = accentColor();
      const points = entries.map(([artist,d]) => {
        const x = (new Date(d.first).getTime()-minDate)/(maxDate-minDate||1);
        const y = d.count/maxCount;
        // quadrant color
        const isEarly = x < 0.5, isHigh = d.count > medianCount;
        let color = ac;
        if (isEarly && isHigh) color = ac;
        else if (!isEarly && isHigh) color = '#f5a623';
        else if (isEarly && !isHigh) color = '#e05555';
        else color = '#666';
        return { x: x*100, y: y*100, artist, count: d.count, first: d.first.slice(0,10), color };
      });

      el.innerHTML = `<div class="scatter-outer"><canvas id="scatterChart"></canvas></div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:8px;font-family:var(--mono);font-size:.52rem;color:var(--muted)">
          <span><span style="color:${ac}">■</span> Early &amp; obsessed</span>
          <span><span style="color:#f5a623">■</span> Late discovery</span>
          <span><span style="color:#e05555">■</span> Fading out</span>
          <span><span style="color:#666">■</span> Casual</span>
        </div>`;

      const ctx2 = document.getElementById('scatterChart').getContext('2d');
      if (window._scatterChart) { try{window._scatterChart.destroy()}catch(e){} }
      window._scatterChart = new Chart(ctx2, {
        type: 'scatter',
        data: {
          datasets: [{
            data: points.map(p=>({x:p.x,y:p.y})),
            backgroundColor: points.map(p=>p.color+'cc'),
            pointRadius: points.map(p => Math.max(4, Math.min(10, 4+p.count/maxCount*8))),
            pointHoverRadius: 8
          }]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: ctx => { const p=points[ctx.dataIndex]; return [`${p.artist}`,`${p.count} streams`,`first: ${p.first}`] } } }
          },
          scales: {
            x: { grid:{color:'#242424'}, ticks:{color:'#666',font:{family:'Space Mono',size:9},callback:v=>v===0?'first heard→':v===100?'recent':''}, min:0, max:100, title:{display:true,text:'First heard →',color:'#444',font:{family:'Space Mono',size:9}} },
            y: { grid:{color:'#242424'}, ticks:{color:'#666',font:{family:'Space Mono',size:9},callback:v=>v===100?'most played':''}, min:0, max:100, title:{display:true,text:'Total streams ↑',color:'#444',font:{family:'Space Mono',size:9}} }
          }
        }
      });
    }

    /* ──────────────────────────────────────────
       3. REDISCOVERY TRACKER — arc cards (option B)
    ────────────────────────────────────────── */
    function renderRediscovery() {
      const el = document.getElementById('rediscoveryContent');
      if (!el || !S.length) { if(el) el.innerHTML='<div class="p2-empty">Not enough data.</div>'; return; }

      // Group streams by track+artist, bucket into 30-day windows
      const trackStreams = {};
      S.filter(x=>x.ts).forEach(x => {
        const k = x.track+'||'+x.artist;
        if (!trackStreams[k]) trackStreams[k] = [];
        trackStreams[k].push(new Date(x.ts).getTime());
      });

      const rediscovered = [];
      Object.entries(trackStreams).forEach(([k, times]) => {
        if (times.length < 3) return;
        times.sort((a,b)=>a-b);
        // cluster: group times within 30 days of each other
        const clusters = [[times[0]]];
        for (let i=1; i<times.length; i++) {
          const last = clusters[clusters.length-1];
          if (times[i]-last[last.length-1] < 30*86400000) last.push(times[i]);
          else clusters.push([times[i]]);
        }
        if (clusters.length < 2) return;
        // find max gap between clusters
        let maxGapMonths = 0, gapStart = 0, gapEnd = 0;
        for (let i=1; i<clusters.length; i++) {
          const gapMs = clusters[i][0] - clusters[i-1][clusters[i-1].length-1];
          const gapM = gapMs/1000/60/60/24/30;
          if (gapM > maxGapMonths) { maxGapMonths=gapM; gapStart=clusters[i-1][clusters[i-1].length-1]; gapEnd=clusters[i][0]; }
        }
        if (maxGapMonths >= 6) {
          const [track, artist] = k.split('||');
          rediscovered.push({ track, artist, gapMonths: Math.round(maxGapMonths), peakDate: new Date(gapStart).toISOString().slice(0,10), comebackDate: new Date(gapEnd).toISOString().slice(0,10) });
        }
      });

      rediscovered.sort((a,b)=>b.gapMonths-a.gapMonths);

      if (!rediscovered.length) { el.innerHTML='<div class="p2-empty">No tracks with 6+ month gaps found.</div>'; return; }

      const RD_LIMIT = 10;
      window._rdExpanded = window._rdExpanded || false;
      const rdVisible = window._rdExpanded ? rediscovered : rediscovered.slice(0, RD_LIMIT);
      const rdHasMore = rediscovered.length > RD_LIMIT;
      el.innerHTML = `<div class="rd-list">${rdVisible.map((r,i)=>`
        <div class="rd-card">
          <div class="rd-card-top">
            <div class="rd-card-rank">#${i+1}</div>
            <div>
              <div class="rd-track-name">${r.track}</div>
              <div class="rd-artist-name">${r.artist}</div>
            </div>
            <div class="rd-gap-badge">${r.gapMonths} mo gap</div>
          </div>
          <div class="rd-timeline">
            <div class="rd-tl-start">
              <div class="rd-tl-dot-fill"></div>
              <div class="rd-tl-sdate">${r.peakDate}</div>
            </div>
            <div class="rd-tl-segment"><div class="rd-tl-bar" style="width:${Math.min(r.gapMonths,18)*5}%"></div></div>
            <div class="rd-tl-end">
              <div class="rd-tl-dot-fill" style="background:var(--amber)"></div>
              <div class="rd-tl-sdate" style="color:var(--amber)">${r.comebackDate}</div>
            </div>
          </div>
        </div>`).join('')}</div>${rdHasMore ? `<button class="exp-btn" onclick="window._rdExpanded=!window._rdExpanded;renderRediscovery()"><span>${window._rdExpanded ? 'SHOW LESS' : 'SEE ALL '+rediscovered.length}</span><svg width="12" height="12" viewBox="0 0 12 12" fill="none" style="transform:rotate(${window._rdExpanded?180:0}deg);transition:transform .3s"><path d="M2 4l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>` : ''}`;
    }

    /* ──────────────────────────────────────────
       4. SEASONAL PERSONALITY — radar (option B)
    ────────────────────────────────────────── */
    function renderSeasonal() {
      const el = document.getElementById('seasonalContent');
      if (!el || !S.length) { if(el) el.innerHTML='<div class="p2-empty">Not enough data.</div>'; return; }

      const seasons = { Winter:{count:0,skips:0,genres:{}}, Spring:{count:0,skips:0,genres:{}}, Summer:{count:0,skips:0,genres:{}}, Autumn:{count:0,skips:0,genres:{}} };
      S.filter(x=>x.ts).forEach(x => {
        const s = p2Season(x.ts); if (!s) return;
        seasons[s].count++;
        if (x.skipped) seasons[s].skips++;
        // genre approximation from artist (we'll use platform as proxy since no genre data)
        // just track artist frequency per season for top-3
        const a = x.artist||'Unknown';
        seasons[s].genres[a] = (seasons[s].genres[a]||0)+1;
      });

      const total = S.length || 1;
      const seasonList = ['Winter','Spring','Summer','Autumn'];
      const counts = seasonList.map(s=>seasons[s].count);
      const maxCount = Math.max(...counts, 1);
      const seasonColors = { Winter:'#74b9ff', Spring:'#fd79a8', Summer:'#fdcb6e', Autumn:'#e17055' };
      const seasonIcons = { Winter:'❄', Spring:'✿', Summer:'☀', Autumn:'🍂' };

      el.innerHTML = `
        <div class="seasonal-radar-wrap"><canvas id="seasonalRadar" height="320"></canvas></div>
        <div class="seasonal-details">${seasonList.map(s=>{
          const topArtists = Object.entries(seasons[s].genres).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([a])=>a);
          const skipPct = seasons[s].count ? Math.round(seasons[s].skips/seasons[s].count*100) : 0;
          return `<div class="season-card" style="border-top-color:${seasonColors[s]}">
            <div class="season-card-name" style="color:${seasonColors[s]}">${seasonIcons[s]} ${s.toUpperCase()}</div>
            <div>${topArtists.map(a=>`<span class="season-tag">${a.length>16?a.slice(0,14)+'…':a}</span>`).join('')}</div>
            <div class="season-skip">skip ${skipPct}% · ${fN(seasons[s].count)} streams</div>
          </div>`;
        }).join('')}</div>`;

      const ctx3 = document.getElementById('seasonalRadar').getContext('2d');
      const ac = accentColor();
      if (window._seasonalChart) { try{window._seasonalChart.destroy()}catch(e){} }
      window._seasonalChart = new Chart(ctx3, {
        type: 'radar',
        data: {
          labels: ['❄ Winter','✿ Spring','☀ Summer','🍂 Autumn'],
          datasets: [{ data: counts.map(c=>Math.round(c/maxCount*100)), backgroundColor: ac+'33', borderColor: ac, borderWidth: 2, pointBackgroundColor: ac, pointRadius: 4 }]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: { r: { grid:{color:'#2a2a2a'}, angleLines:{color:'#2a2a2a'}, ticks:{display:false,stepSize:25}, pointLabels:{color:'#cccccc',font:{family:'Space Mono',size:11}}, min:0, max:100 } }
        }
      });
    }

    /* ──────────────────────────────────────────
       5. SKIP PSYCHOLOGY — two ranked lists (option A)
    ────────────────────────────────────────── */
    function renderSkipPsychology() {
      const el = document.getElementById('skipContent');
      if (!el || !S.length) { if(el) el.innerHTML='<div class="p2-empty">Not enough data.</div>'; return; }

      // Derive skip: use explicit skipped field if available, else ms_played < 25% of track duration (min floor 10s)
      const isSkipped = x => {
        if (x.skipped === true || x.skipped === 1) return true;
        const ms = x.ms || x.msPlayed || x.ms_played || 0;
        const durMs = x.track_duration_ms || x.duration_ms || x.durationMs || 0;
        if (durMs > 0) return ms < Math.max(10000, durMs * 0.25);
        return ms < 30000;
      };

      const artistSkips = {};
      S.filter(x=>x.ts&&x.artist).forEach(x=>{
        if (!artistSkips[x.artist]) artistSkips[x.artist]={total:0,skipped:0};
        artistSkips[x.artist].total++;
        if (isSkipped(x)) artistSkips[x.artist].skipped++;
      });

      // Min 10 streams for significance
      const qualified = Object.entries(artistSkips).filter(([,d])=>d.total>=10).map(([artist,d])=>({artist,skipPct:Math.round(d.skipped/d.total*100),total:d.total}));
      const devotion = qualified.filter(x=>x.skipPct<10).sort((a,b)=>a.skipPct-b.skipPct).slice(0,8);
      const regret = qualified.filter(x=>x.skipPct>40).sort((a,b)=>b.skipPct-a.skipPct).slice(0,8);

      if (!devotion.length && !regret.length) { el.innerHTML='<div class="p2-empty">Not enough data to separate finishers from skippers yet.</div>'; return; }

      el.innerHTML = `<div class="skip-cols">
        <div>
          <div class="skip-col-hdr" style="color:var(--g)">✓ Always Finish</div>
          ${devotion.map(x=>`<div class="skip-row-item">
            <span class="skip-row-name">${x.artist}</span>
            <div class="skip-bar-wrap"><div class="skip-bar-fill" style="width:${100-x.skipPct}%;background:var(--g)"></div></div>
            <span class="skip-pct">${x.skipPct}%</span>
          </div>`).join('')}
        </div>
        <div>
          <div class="skip-col-hdr" style="color:var(--red)">✗ Always Skip</div>
          ${regret.map(x=>`<div class="skip-row-item">
            <span class="skip-row-name">${x.artist}</span>
            <div class="skip-bar-wrap"><div class="skip-bar-fill" style="width:${x.skipPct}%;background:var(--red)"></div></div>
            <span class="skip-pct">${x.skipPct}%</span>
          </div>`).join('')}
        </div>
      </div>`;
    }

    /* ──────────────────────────────────────────
       6. GUILTY PLEASURE INDEX — blurred reveal (option A)
    ────────────────────────────────────────── */
    function renderGuiltyPleasure() {
      const el = document.getElementById('guiltyContent');
      if (!el || !S.length) { if(el) el.innerHTML='<div class="p2-empty">Not enough data.</div>'; return; }

      // Late night = 11pm–4am
      const trackData = {};
      S.filter(x=>x.ts&&x.track).forEach(x=>{
        const h = p2Hour(x.ts);
        const k = x.track+'||'+x.artist;
        if (!trackData[k]) trackData[k]={count:0,lateNight:0,track:x.track,artist:x.artist};
        trackData[k].count++;
        if (h>=22||h<4) trackData[k].lateNight++;
      });

      const guilty = Object.values(trackData)
        .filter(d=>d.count>=8&&d.count>0&&(d.lateNight/d.count)>=0.45)
        .map(d=>({...d,lnPct:Math.round(d.lateNight/d.count*100)}))
        .sort((a,b)=>b.lnPct-a.lnPct)
        .slice(0,10);

      if (!guilty.length) { el.innerHTML='<div class="p2-empty">No guilty pleasures detected — either you\'re shameless or need more late-night data.</div>'; return; }

      el.innerHTML = `
        <button class="guilty-reveal-all" onclick="revealAllGuilty(this)">👁 Reveal All</button>
        <div id="guiltyList">${guilty.map((g,i)=>`
          <div class="guilty-row-item">
            <span class="guilty-blur-text" id="gblur${i}" onclick="revealGuilt(${i})">${g.track} — ${g.artist}</span>
            <span class="guilty-time-pct">${g.lnPct}% late-night</span>
            <button class="guilty-reveal-btn" onclick="revealGuilt(${i})">REVEAL 👁</button>
          </div>`).join('')}
        </div>`;
    }
    function revealGuilt(i) {
      const el = document.getElementById('gblur'+i);
      if (el) el.classList.toggle('revealed');
    }
    function revealAllGuilty(btn) {
      document.querySelectorAll('.guilty-blur-text').forEach(el=>el.classList.add('revealed'));
      btn.textContent = '✓ Revealed';
    }

    /* ──────────────────────────────────────────
       7. COMFORT LISTENING — tabbed songs/artists (option B)
    ────────────────────────────────────────── */
    function renderComfort() {
      const el = document.getElementById('comfortContent');
      if (!el || !S.length) { if(el) el.innerHTML='<div class="p2-empty">Not enough data.</div>'; return; }

      // Comfort songs: 50+ streams
      const songMap = {};
      S.filter(x=>x.track).forEach(x=>{
        const k = x.track+'||'+x.artist;
        if (!songMap[k]) songMap[k]={track:x.track,artist:x.artist,count:0,first:x.ts,last:x.ts};
        songMap[k].count++;
        if (x.ts&&(!songMap[k].first||x.ts<songMap[k].first)) songMap[k].first=x.ts;
        if (x.ts&&(!songMap[k].last||x.ts>songMap[k].last)) songMap[k].last=x.ts;
      });
      const comfortSongs = Object.values(songMap).filter(d=>d.count>=50).sort((a,b)=>b.count-a.count).slice(0,30);

      // Comfort artists: criteria from roadmap
      const artistMap2 = {};
      S.filter(x=>x.artist&&x.track).forEach(x=>{
        if (!artistMap2[x.artist]) artistMap2[x.artist]={tracks:{},months:new Set(),total:0};
        const k = x.track;
        if (!artistMap2[x.artist].tracks[k]) artistMap2[x.artist].tracks[k]=0;
        artistMap2[x.artist].tracks[k]++;
        artistMap2[x.artist].total++;
        if (x.ts) artistMap2[x.artist].months.add(x.ts.slice(0,7));
      });
      const comfortArtists = Object.entries(artistMap2)
        .filter(([,d])=>{
          const tracks10 = Object.values(d.tracks).filter(c=>c>=10).length;
          return tracks10>=3 && d.total>=50 && d.months.size>=4;
        })
        .map(([artist,d])=>({artist,total:d.total,months:d.months.size,topTracks:Object.entries(d.tracks).sort((a,b)=>b[1]-a[1]).slice(0,5)}))
        .sort((a,b)=>b.total-a.total)
        .slice(0,12);

      if (!comfortSongs.length && !comfortArtists.length) { el.innerHTML='<div class="p2-empty">Not enough streams yet. Keep listening!</div>'; return; }

      el.innerHTML = `
        <div class="comfort-tabs-row">
          <button class="comfort-tab act" onclick="switchComfortTab('songs',this)">Songs (${comfortSongs.length})</button>
          <button class="comfort-tab" onclick="switchComfortTab('artists',this)">Artists (${comfortArtists.length})</button>
        </div>
        <div class="comfort-pane act" id="comfortSongsPane">
          ${comfortSongs.length ? `<div class="comfort-grid-items">${comfortSongs.map(s=>`
            <div class="comfort-item-card">
              <div class="ci-name" title="${s.track}">${s.track}</div>
              <div style="font-size:.68rem;color:var(--muted);margin-bottom:4px">${s.artist}</div>
              <div class="ci-count">${fN(s.count)} streams</div>
              <div class="ci-sub">first ${s.first?s.first.slice(0,10):'—'}</div>
            </div>`).join('')}</div>` : '<div class="p2-empty">No songs with 50+ streams yet.</div>'}
        </div>
        <div class="comfort-pane" id="comfortArtistsPane">
          ${comfortArtists.length ? comfortArtists.map(a=>`
            <div class="comfort-artist-card">
              <div class="ca-header">
                <div class="ca-init">${a.artist.charAt(0).toUpperCase()}</div>
                <div class="ca-name">${a.artist}</div>
                <div class="ca-total">${fN(a.total)} streams · ${a.months} months</div>
              </div>
              <div class="ca-tracks">${a.topTracks.map(([t,c])=>`<span class="ca-track-chip">${t.length>22?t.slice(0,20)+'…':t} ×${c}</span>`).join('')}</div>
            </div>`).join('') : '<div class="p2-empty">No comfort artists detected yet.</div>'}
        </div>`;
    }
    function switchComfortTab(tab, btn) {
      document.querySelectorAll('.comfort-tab').forEach(b=>b.classList.remove('act'));
      document.querySelectorAll('.comfort-pane').forEach(p=>p.classList.remove('act'));
      btn.classList.add('act');
      const pane = tab==='songs' ? 'comfortSongsPane' : 'comfortArtistsPane';
      const el = document.getElementById(pane); if (el) el.classList.add('act');
    }

    /* ──────────────────────────────────────────
       8. HYPERFIXATION DETECTOR — 5C arc + 5E pulse
    ────────────────────────────────────────── */
    function renderHyperfixation() {
      const el = document.getElementById('hyperfixContent');
      if (!el || !S.length) { if(el) el.innerHTML='<div class="p2-empty">Not enough data.</div>'; return; }

      // Build weekly artist streams
      function weekKey(ts) {
        const d=new Date(ts); const day=d.getDay(); const mon=new Date(d); mon.setDate(d.getDate()-day);
        return mon.toISOString().slice(0,10);
      }
      const weekData = {};
      S.filter(x=>x.ts&&x.artist).forEach(x=>{
        const wk=weekKey(x.ts);
        if (!weekData[wk]) weekData[wk]={total:0,artists:{}};
        weekData[wk].total++;
        weekData[wk].artists[x.artist]=(weekData[wk].artists[x.artist]||0)+1;
      });

      // Find weeks where one artist >70%
      const fixWeeks = Object.entries(weekData).filter(([,d])=>{
        const top=Object.entries(d.artists).sort((a,b)=>b[1]-a[1])[0];
        return top && (top[1]/d.total)>=0.7;
      }).map(([wk,d])=>{
        const top=Object.entries(d.artists).sort((a,b)=>b[1]-a[1])[0];
        return {week:wk,artist:top[0],pct:Math.round(top[1]/d.total*100),count:top[1],total:d.total};
      }).sort((a,b)=>a.week.localeCompare(b.week));

      if (!fixWeeks.length) { el.innerHTML='<div class="p2-empty">No hyperfixation periods detected. You\'re surprisingly balanced.</div>'; return; }

      // Group consecutive weeks into obsession periods
      const obsessions = [];
      let cur = null;
      fixWeeks.forEach(w=>{
        if (!cur || cur.artist!==w.artist) {
          if (cur) obsessions.push(cur);
          cur={artist:w.artist,weeks:[w],maxPct:w.pct,maxCount:w.count,startWeek:w.week,endWeek:w.week};
        } else {
          cur.weeks.push(w); cur.endWeek=w.week; if(w.pct>cur.maxPct){cur.maxPct=w.pct;cur.maxCount=w.count;}
        }
      });
      if (cur) obsessions.push(cur);
      obsessions.sort((a,b)=>b.weeks.length-a.weeks.length);

      const colors = p2ArcColors();
      const allWeeks = Object.keys(weekData).sort();

      el.innerHTML = `
        <div class="hyper-views">
          <button class="hyper-view-btn act" onclick="switchHyperView('cards',this)">Cards</button>
          <button class="hyper-view-btn" onclick="switchHyperView('arc',this)">Spike Arcs</button>
          <button class="hyper-view-btn" onclick="switchHyperView('pulse',this)">Pulse Stream</button>
        </div>
        <div class="hyper-pane act" id="hyperCardsPane">
          <div class="hyper-cards-grid">${obsessions.slice(0,6).map((ob,i)=>{
            const color = colors[i%colors.length];
            return `<div class="hyper-card" style="border-left:3px solid ${color}">
              <div class="hyper-card-avatar">${ob.artist.split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase()}</div>
              <div class="hyper-card-body">
                <div class="hyper-card-artist">${ob.artist}</div>
                <div class="hyper-card-meta">${ob.weeks.length} week${ob.weeks.length>1?'s':''} · ${ob.startWeek} → ${ob.endWeek}</div>
                <div class="hyper-card-stats">
                  <span>${ob.maxPct}% dominance</span>
                  <span>${ob.maxCount} streams peak</span>
                  <span>${ob.total||ob.weeks.reduce((s,w)=>s+w.count,0)} total</span>
                </div>
                <div class="hyper-card-weekly">${ob.weeks.map(w=>`<div class="hyper-week-chip" style="background:${color}${Math.round(w.pct/100*40+10).toString(16)}">W${w.week.slice(5)}<span>${w.pct}%</span></div>`).join('')}</div>
              </div>
            </div>`;
          }).join('')}</div>
        </div>
        <div class="hyper-pane" id="hyperArcPane">
          <div class="hyper-arc-list">${obsessions.slice(0,6).map((ob,i)=>{
            const color=colors[i%colors.length];
            const wkCount=ob.weeks.length;
            const startDate=ob.startWeek, endDate=ob.endWeek;
            const svgId='hyparc'+i;
            const wkStreams=ob.weeks.map(w=>w.count);
            const maxS=Math.max(...wkStreams,1);
            const pts=wkStreams.map((v,j)=>[j/(wkStreams.length-1||1)*200, 30-Math.round(v/maxS*28)]);
            const pathD=pts.length<2?'M0,30 L200,30':('M'+pts.map(([x,y])=>`${x},${y}`).join(' L'));
            const areaD=pts.length<2?'M0,30 L200,30 L200,35 L0,35Z':('M'+pts[0][0]+',35 L'+pts.map(([x,y])=>`${x},${y}`).join(' L')+` L${pts[pts.length-1][0]},35Z`);
            return `<div class="hyper-arc-item">
              <div class="hyper-arc-top">
                <span class="hyper-arc-artist">${ob.artist}</span>
                <span class="hyper-arc-meta">${wkCount} week${wkCount>1?'s':''} · ${startDate} → ${endDate}</span>
              </div>
              <div class="hyper-arc-svg-wrap">
                <svg id="${svgId}" width="100%" height="40" viewBox="0 0 200 35" preserveAspectRatio="none">
                  <path d="${areaD}" fill="${color}22"/>
                  <path d="${pathD}" fill="none" stroke="${color}" stroke-width="2"/>
                  ${pts.length?`<circle cx="${pts.reduce((a,b)=>b[1]<a[1]?b:a)[0]}" cy="${pts.reduce((a,b)=>b[1]<a[1]?b:a)[1]}" r="3" fill="${color}"/>`:''}
                </svg>
              </div>
              <div class="hyper-arc-peak">peak ${ob.maxCount} streams/wk · ${ob.maxPct}% dominance</div>
            </div>`;
          }).join('')}</div>
        </div>
        <div class="hyper-pane" id="hyperPulsePane">
          <div class="hyper-pulse-wrap">
            <div class="hyper-pulse-legend" id="hyperPulseLegend"></div>
            <div class="hyper-pulse-dots" id="hyperPulseDots"></div>
            <div class="hyper-pulse-hint">bigger dot = stronger fixation · colored = dominant artist that week · grey = mixed</div>
          </div>
        </div>`;

      // Build pulse dots
      const artistColorMap = {};
      obsessions.slice(0,6).forEach((ob,i)=>{ artistColorMap[ob.artist]=colors[i%colors.length]; });
      const legEl=document.getElementById('hyperPulseLegend');
      const dotsEl=document.getElementById('hyperPulseDots');
      if (legEl) legEl.innerHTML=obsessions.slice(0,6).map(ob=>`<div class="hyper-pulse-leg"><div class="hyper-pulse-leg-dot" style="background:${artistColorMap[ob.artist]}"></div>${ob.artist.length>18?ob.artist.slice(0,16)+'…':ob.artist}</div>`).join('');
      if (dotsEl) {
        const fixedSet=new Set(fixWeeks.map(w=>w.week+'||'+w.artist));
        dotsEl.innerHTML=allWeeks.map(wk=>{
          const wd=weekData[wk];
          const top=Object.entries(wd.artists).sort((a,b)=>b[1]-a[1])[0];
          const topPct=top?top[1]/wd.total:0;
          const isFix=top&&fixedSet.has(wk+'||'+top[0]);
          const color=isFix&&artistColorMap[top[0]]?artistColorMap[top[0]]:'#2d3436';
          const size=Math.max(6, Math.min(14, 6+topPct*10));
          return `<div class="hpd" style="width:${size}px;height:${size}px;background:${color}" title="${wk}: ${top?top[0]+' '+Math.round(topPct*100)+'%':'mixed'}"></div>`;
        }).join('');
      }
    }
    function switchHyperView(view, btn) {
      document.querySelectorAll('.hyper-view-btn').forEach(b=>b.classList.remove('act'));
      document.querySelectorAll('.hyper-pane').forEach(p=>p.classList.remove('act'));
      btn.classList.add('act');
      const pane=view==='arc'?'hyperArcPane':'hyperPulsePane';
      const el=document.getElementById(pane); if(el) el.classList.add('act');
    }

    /* ──────────────────────────────────────────
       9. COMMUTE PLAYLIST DETECTOR — playlist cards (option E)
    ────────────────────────────────────────── */
    function renderCommuteDetector() {
      const el = document.getElementById('commuteContent');
      if (!el || !S.length) { if(el) el.innerHTML='<div class="p2-empty">Not enough data.</div>'; return; }

      // Group by hour (±1), day-of-week, look for track clusters
      const hourBuckets = {};
      S.filter(x=>x.ts&&x.track).forEach(x=>{
        const d=new Date(x.ts);
        const h=d.getHours(), dow=d.getDay(), dateStr=x.ts.slice(0,10);
        // bucket to hour slot
        const slot = h;
        const k=slot;
        if (!hourBuckets[k]) hourBuckets[k]={days:new Set(),dates:new Set(),tracks:{}};
        hourBuckets[k].days.add(dow);
        hourBuckets[k].dates.add(dateStr);
        hourBuckets[k].tracks[x.track]=(hourBuckets[k].tracks[x.track]||0)+1;
      });

      // Find slots with 5+ distinct dates and 5-10 repeated tracks
      const detected = [];
      Object.entries(hourBuckets).forEach(([h,d])=>{
        if (d.dates.size<5) return;
        const topTracks=Object.entries(d.tracks).sort((a,b)=>b[1]-a[1]).filter(([,c])=>c>=3);
        if (topTracks.length<4) return;
        const dominantDows=[...d.days];
        const isWeekday=dominantDows.filter(dw=>dw>=1&&dw<=5).length>dominantDows.filter(dw=>dw===0||dw===6).length;
        const hour=parseInt(h);
        const ampm=hour<12?'am':'pm'; const h12=hour%12||12;
        const consistency=Math.min(5,Math.round(d.dates.size/5));
        const label = hour>=5&&hour<11?'Morning Commute':hour>=11&&hour<14?'Lunch Break':hour>=16&&hour<20?'Evening Wind-down':hour>=20?'Night Ritual':'Early Rise';
        const days=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
        const dayBits=[0,1,2,3,4,5,6].map(dw=>dominantDows.includes(dw));
        detected.push({ hour, label, ampm, h12, days: dayBits, dateCount: d.dates.size, topTracks: topTracks.slice(0,8).map(([t])=>t), consistency, lowConf: d.dates.size<10||topTracks.length<5 });
      });

      detected.sort((a,b)=>b.dateCount-a.dateCount);

      if (!detected.length) { el.innerHTML='<div class="p2-empty">No recurring listening routines detected yet. Need more consistent data.</div>'; return; }

      el.innerHTML = `<div class="commute-list">${detected.slice(0,6).map((c,i)=>`
        <div class="commute-card${c.lowConf?' low-conf':''}" onclick="toggleCommuteExpand(${i})">
          <div class="commute-time-badge">${c.h12}${c.ampm}</div>
          <div class="commute-info">
            <div class="commute-label">${c.label}</div>
            <div class="commute-meta">${c.dateCount} days detected${c.lowConf?' · low confidence':''}</div>
            <div class="commute-tracks">${c.topTracks.slice(0,4).join(' · ')}${c.topTracks.length>4?' +more':''}</div>
            <div class="commute-expanded" id="commuteExp${i}">
              <div class="commute-days-row">${['S','M','T','W','T','F','S'].map((d,di)=>`<div class="commute-day-dot ${c.days[di]?'on':'off'}">${d}</div>`).join('')}</div>
              <div class="commute-track-list" style="margin-top:8px">${c.topTracks.map(t=>`<span class="commute-track-chip">${t.length>26?t.slice(0,24)+'…':t}</span>`).join('')}</div>
            </div>
          </div>
          <div class="commute-consistency" style="color:${c.lowConf?'var(--muted)':'var(--g)'}">${'●'.repeat(c.consistency)}${'○'.repeat(5-c.consistency)}</div>
        </div>`).join('')}</div>`;
    }
    function toggleCommuteExpand(i) {
      const el=document.getElementById('commuteExp'+i); if(el) el.classList.toggle('open');
      debouncedSTRefresh();
    }

    /* ── Patch render() to call initPhase2 ── */
    (function(){
      const _origRender = render;
      render = function(demo) {
        _origRender(demo);
        setTimeout(initPhase2, 200);
      };
    })();

    /* ── Hide phase2 on goHome ── */
    (function(){
      const _origGoHome = goHome;
      goHome = function() {
        _origGoHome();
        window._p2Initialized = false;
        window._p3Initialized = false;
        const wrap=document.getElementById('phase2-wrap'); if(wrap) wrap.style.display='none';
      };
    })();

    /* ── Hide phase2 for YT theme ── */
    (function(){
      const _origToggleTheme = toggleTheme;
      toggleTheme = function(e) {
        _origToggleTheme(e);
        const wrap=document.getElementById('phase2-wrap'); if(wrap) wrap.style.display='none';
        const w3=document.getElementById('phase3-wrap'); if(w3) w3.style.display='none';
      };
    })();
