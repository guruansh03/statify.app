    /* ═══════════════════════════════════════════════════════════
       PHASE 3 — ADVANCED INSIGHTS
       All computed from S[] (streams array)
       S[i]: { ts, artist, track, ms, skipped, platform, fullMs }
    ═══════════════════════════════════════════════════════════ */

    function initPhase3() {
      if (isYT) return;
      if (window._p3Initialized) {
        // Destroy untracked chart instances before re-render
        ['eraBarChart','resSparkChart','leLineChart','laChart'].forEach(id => {
          const el = document.getElementById(id);
          if (el && el._chartInstance) { try { el._chartInstance.destroy(); } catch(e){} el._chartInstance = null; }
        });
      }
      window._p3Initialized = true;
      const wrap = document.getElementById('phase3-wrap');
      if (wrap) wrap.style.display = '';
      renderOHW();
      renderEraCollector();
      renderListeningAge();
      renderBurnout();
      renderResurrection();
      renderEmotionalWeather();
      renderCompletionist();
      renderLoyaltyExplorer();
      renderForgottenMiddle();
      debouncedSTRefresh();
    }

    /* ── PHASE 3 HELPERS ── */
    function p3MonthKey(ts) { return ts ? ts.slice(0,7) : null; }
    function p3MonthLabel(mk) {
      if (!mk) return '';
      const d = new Date(mk+'-01');
      return d.toLocaleString('default',{month:'short',year:'2-digit'});
    }
    function p3DiffMonths(a, b) {
      const da=new Date(a), db=new Date(b);
      return (db.getFullYear()-da.getFullYear())*12 + db.getMonth()-da.getMonth();
    }
    function p3ColorByPct(pct) {
      if (pct >= 60) return '#1DB954';
      if (pct >= 30) return '#f5a623';
      return '#e05555';
    }
    function p3RelTime(ts) {
      if (!ts) return '?';
      const diff = Date.now() - new Date(ts).getTime();
      const mo = Math.floor(diff / (1000*60*60*24*30));
      if (mo < 1) return 'this month';
      if (mo === 1) return '1mo ago';
      if (mo < 12) return mo+'mo ago';
      const yr = Math.floor(mo/12);
      return yr+'yr ago';
    }

    /* ──────────────────────────────────────────
       F1 — ONE HIT WONDER RELATIONSHIP (A+B tabs)
       Artists with 5+ unique tracks where user plays only 1–2
    ────────────────────────────────────────── */
    function renderOHW() {
      const el = document.getElementById('ohwContent');
      if (!el || !S.length) { if(el) el.innerHTML='<div class="p3-empty">Not enough data.</div>'; return; }

      // Build per-artist unique tracks + stream counts
      const artistTracks = {};
      S.filter(x=>x.ts).forEach(x => {
        if (!artistTracks[x.artist]) artistTracks[x.artist] = {};
        artistTracks[x.artist][x.track] = (artistTracks[x.artist][x.track]||0)+1;
      });

      // Filter: artists with 5+ unique tracks but user plays only 1–2
      const ohwArtists = Object.entries(artistTracks)
        .map(([artist, tracks]) => {
          const sorted = Object.entries(tracks).sort((a,b)=>b[1]-a[1]);
          const uniqueCount = sorted.length;
          const topTrack = sorted[0][0];
          const topPlays = sorted[0][1];
          return { artist, uniqueCount, topTrack, topPlays };
        })
        .filter(x => x.uniqueCount >= 5 && Object.keys(artistTracks[x.artist]).length <= 2 ||
                     x.uniqueCount >= 8 && Object.keys(artistTracks[x.artist]).filter(t=>artistTracks[x.artist][t]>=3).length <= 2)
        .sort((a,b) => b.uniqueCount - a.uniqueCount)
        .slice(0, 30);

      // Recalculate: artists with estimated catalog >= 5, user played <=2 unique tracks significantly
      const ohw2 = Object.entries(artistTracks)
        .map(([artist, tracks]) => {
          const allTracks = Object.entries(tracks).sort((a,b)=>b[1]-a[1]);
          const totalPlays = allTracks.reduce((s,[,c])=>s+c,0);
          const topTrack = allTracks[0][0];
          const topPlays = allTracks[0][1];
          const topShare = Math.round((topPlays/totalPlays)*100);
          const uniqueCount = allTracks.length;
          return { artist, uniqueCount, topTrack, topPlays, topShare, totalPlays };
        })
        .filter(x => x.uniqueCount >= 5 && x.topShare >= 70)
        .sort((a,b) => b.uniqueCount - a.uniqueCount)
        .slice(0, 25);

      if (!ohw2.length) { el.innerHTML='<div class="p3-empty">No one-hit-wonder artists found. You explore deeply!</div>'; return; }

      const COLORS = ['#1DB954','#5b9cf6','#a855f7','#f5a623','#e05555','#f472b6','#34d399'];
      const ac = accentColor();

      el.innerHTML = `
        <div class="ohw-tabs-row">
          <button class="ohw-tab act" onclick="p3Tab('ohw','list',this)">RANKED LIST</button>
          <button class="ohw-tab" onclick="p3Tab('ohw','scatter',this)">SCATTER PLOT</button>
        </div>
        <div id="ohw-list-pane" class="ohw-pane act">
          <div class="ohw-list" id="ohw-list-items"></div>
          <div id="ohw-list-expand"></div>
        </div>
        <div id="ohw-scatter-pane" class="ohw-pane">
          <div class="ohw-scatter-wrap"><canvas id="ohwScatterChart"></canvas></div>
          <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:6px;font-family:var(--mono);font-size:.52rem;color:var(--muted)">
            <span>X = unique tracks played &nbsp;·&nbsp; Y = plays of top track &nbsp;·&nbsp; size = catalog breadth</span>
          </div>
        </div>`;

      // Build scatter on tab switch (lazy)
      window._ohwData = ohw2;
      window._ohwBuilt = false;
      // Populate OHW list with expand/collapse
      const OHW_LIMIT = 10;
      window._ohwExpanded = window._ohwExpanded || false;
      window._ohwData2 = ohw2;
      window._ohwRenderList = function() {
        const data = window._ohwData2;
        const vis = window._ohwExpanded ? data : data.slice(0, 10);
        document.getElementById('ohw-list-items').innerHTML = vis.map((d,i)=>`
          <div class="ohw-row">
            <div class="ohw-dot" style="background:${COLORS[i%COLORS.length]}"></div>
            <span class="ohw-artist">${d.artist}</span>
            <span class="ohw-track">${d.topTrack}</span>
            <span class="ohw-catalog">${d.uniqueCount} tracks \u00b7 ${d.topShare}% on one song</span>
          </div>`).join('');
        document.getElementById('ohw-list-expand').innerHTML = data.length > 10 ? `<button class="exp-btn" onclick="window._ohwExpanded=!window._ohwExpanded;window._ohwRenderList()"><span>${window._ohwExpanded?'SHOW LESS':'SEE ALL '+data.length}</span><svg width="12" height="12" viewBox="0 0 12 12" fill="none" style="transform:rotate(${window._ohwExpanded?180:0}deg);transition:transform .3s"><path d="M2 4l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>` : '';
      };
      window._ohwRenderList();
      document.querySelector('[onclick*="ohw\',\'scatter"]').addEventListener('click', () => {
        if (window._ohwBuilt) return;
        window._ohwBuilt = true;
        setTimeout(() => {
          const ctx = document.getElementById('ohwScatterChart');
          if (!ctx) return;
          if (ctx._chartInstance) { try { ctx._chartInstance.destroy(); } catch(e){} }
          const d = window._ohwData;
          ctx._chartInstance = new Chart(ctx, {
            type: 'bubble',
            data: { datasets: [{
              data: d.map(x=>({ x: x.uniqueCount, y: x.topPlays, r: Math.min(Math.max(x.topShare/12,4),14), label: x.artist })),
              backgroundColor: d.map((_,i)=>COLORS[i%COLORS.length]+'bb'),
              borderColor: 'transparent'
            }]},
            options: {
              responsive: true, maintainAspectRatio: false, animation: false,
              plugins: {
                legend: { display: false },
                tooltip: { callbacks: { label: c => { const p=c.raw; return `${p.label}: ${p.y} plays · ${p.x} tracks`; } } }
              },
              scales: {
                x: { grid:{color:'#1e1e1e'}, ticks:{color:'#555',font:{size:9}}, title:{display:true,text:'unique tracks played',color:'#555',font:{size:9}} },
                y: { grid:{color:'#1e1e1e'}, ticks:{color:'#555',font:{size:9}}, title:{display:true,text:'top track plays',color:'#555',font:{size:9}} }
              }
            }
          });
        }, 50);
      });
    }

    /* ──────────────────────────────────────────
       F2 — ERA COLLECTOR (A: Bar Chart)
       Unique tracks / estimated unique tracks = depth %
    ────────────────────────────────────────── */
    function renderEraCollector() {
      const el = document.getElementById('eraContent');
      if (!el || !S.length) { if(el) el.innerHTML='<div class="p3-empty">Not enough data.</div>'; return; }

      const artistTracks = {};
      S.filter(x=>x.ts).forEach(x => {
        if (!artistTracks[x.artist]) artistTracks[x.artist] = new Set();
        artistTracks[x.artist].add(x.track);
      });

      // Use unique track count as proxy for "catalog" — depth = unique/total unique
      // We'll rank by unique tracks and show depth relative to top artist
      const ranked = Object.entries(artistTracks)
        .map(([artist, tracks]) => ({ artist, unique: tracks.size }))
        .filter(x => x.unique >= 3)
        .sort((a,b) => b.unique - a.unique)
        .slice(0, 20);

      if (!ranked.length) { el.innerHTML='<div class="p3-empty">Not enough data.</div>'; return; }

      const maxUnique = ranked[0].unique;
      const labels = ranked.map(d => d.artist.length > 12 ? d.artist.slice(0,12)+'…' : d.artist);
      const values = ranked.map(d => d.unique);
      const bgColors = ranked.map(d => {
        const pct = (d.unique/maxUnique)*100;
        return pct >= 60 ? '#1DB954cc' : pct >= 30 ? '#f5a623cc' : '#e05555cc';
      });

      el.innerHTML = `<div class="era-chart-wrap"><canvas id="eraBarChart"></canvas></div>
        <div style="font-family:var(--mono);font-size:.52rem;color:var(--muted);margin-top:6px">Unique tracks played per artist. Longer bar = deeper catalog explorer.</div>`;

      const _eraEl = document.getElementById('eraBarChart');
      if (_eraEl && _eraEl._chartInstance) { try { _eraEl._chartInstance.destroy(); } catch(e){} }
      const _eraChartInst = new Chart(document.getElementById('eraBarChart').getContext('2d'), {
        type: 'bar',
        data: { labels, datasets: [{ data: values, backgroundColor: bgColors, borderRadius: 3, borderSkipped: false }] },
        options: {
          indexAxis: 'y',
          responsive: true, maintainAspectRatio: false, animation: false,
          plugins: { legend: { display: false }, tooltip: { callbacks: { title: items => ranked[items[0].dataIndex].artist, label: c => c.raw+' unique tracks' } } },
          scales: {
            x: { grid:{color:'#1e1e1e'}, ticks:{color:'#555',font:{family:'Space Mono',size:9}} },
            y: { grid:{display:false}, ticks:{color:'#aaa',font:{size:9},callback:v=>v}, title:{display:true,text:'unique tracks',color:'#666',font:{size:9}} }
          }
        }
      });
      const _eraCanvas = document.getElementById('eraBarChart');
      if (_eraCanvas) _eraCanvas._chartInstance = _eraChartInst;
    }

    /* ──────────────────────────────────────────
       F3 — LISTENING AGE (A: Multi-Line toggle)
       Genre diversity, skip rate, discovery rate per month
    ────────────────────────────────────────── */
    function renderListeningAge() {
      const el = document.getElementById('listeningAgeContent');
      if (!el || !S.length) { if(el) el.innerHTML='<div class="p3-empty">Not enough data.</div>'; return; }

      const sorted = [...S].filter(x=>x.ts).sort((a,b)=>a.ts.localeCompare(b.ts));
      const artistFirst = {};
      sorted.forEach(x => { if(!artistFirst[x.artist]) artistFirst[x.artist]=x.ts; });

      const monthData = {};
      sorted.forEach(x => {
        const mk = p3MonthKey(x.ts); if (!mk) return;
        if (!monthData[mk]) monthData[mk] = { artists: new Set(), total: 0, skipped: 0, newArtists: 0 };
        monthData[mk].artists.add(x.artist);
        monthData[mk].total++;
        if (x.skipped) monthData[mk].skipped++;
        if (artistFirst[x.artist] && p3MonthKey(artistFirst[x.artist]) === mk) monthData[mk].newArtists++;
      });

      const months = Object.keys(monthData).sort();
      if (months.length < 3) { el.innerHTML='<div class="p3-empty">Need 3+ months of data.</div>'; return; }

      const labels = months.map(p3MonthLabel);
      const diversityData = months.map(m => monthData[m].artists.size);
      const skipData = months.map(m => monthData[m].total ? Math.round((monthData[m].skipped/monthData[m].total)*100) : 0);
      const discoveryData = months.map(m => monthData[m].total ? Math.round((monthData[m].newArtists/monthData[m].total)*100) : 0);

      const datasets = [
        { id:'div', label:'Diversity (unique artists)', data: diversityData, borderColor:'#1DB954', backgroundColor:'rgba(29,185,84,.1)', borderWidth:2, tension:.4, pointRadius:0, fill:false, yAxisID:'y' },
        { id:'skip', label:'Skip Rate %', data: skipData, borderColor:'#f5a623', backgroundColor:'rgba(245,166,35,.08)', borderWidth:2, tension:.4, pointRadius:0, fill:false, yAxisID:'y2' },
        { id:'disc', label:'Discovery Rate %', data: discoveryData, borderColor:'#a855f7', backgroundColor:'rgba(168,85,247,.08)', borderWidth:2, tension:.4, pointRadius:0, fill:false, yAxisID:'y2' }
      ];

      el.innerHTML = `
        <div class="la-toggle-row">
          <button class="la-toggle-btn act" data-ds="div" onclick="p3LaToggle(this,'laChart')">DIVERSITY</button>
          <button class="la-toggle-btn act" data-ds="skip" onclick="p3LaToggle(this,'laChart')">SKIP RATE</button>
          <button class="la-toggle-btn act" data-ds="disc" onclick="p3LaToggle(this,'laChart')">DISCOVERY</button>
        </div>
        <div class="la-chart-wrap"><canvas id="laChart"></canvas></div>`;

      const chart = new Chart(document.getElementById('laChart').getContext('2d'), {
        type: 'line',
        data: { labels, datasets },
        options: {
          responsive: true, maintainAspectRatio: false, animation: false,
          plugins: { legend: { labels: { color:'#666', font:{size:9}, boxWidth:10 } } },
          scales: {
            x: { grid:{color:'#1e1e1e'}, ticks:{color:'#555',font:{family:'Space Mono',size:9},maxRotation:0,maxTicksLimit:8} },
            y: { grid:{color:'#1e1e1e'}, ticks:{color:'#555',font:{family:'Space Mono',size:9}}, title:{display:true,text:'artists',color:'#555',font:{size:8}} },
            y2: { position:'right', grid:{display:false}, ticks:{color:'#555',font:{family:'Space Mono',size:9},callback:v=>v+'%'}, title:{display:true,text:'%',color:'#555',font:{size:8}} }
          }
        }
      });
      window._laChart = chart;
      window._laDatasets = datasets;
    }

    function p3LaToggle(btn, chartId) {
      btn.classList.toggle('act');
      const chart = window._laChart;
      if (!chart) return;
      const dsId = btn.dataset.ds;
      const dsIdx = chart.data.datasets.findIndex(d=>d.id===dsId);
      if (dsIdx>=0) {
        chart.data.datasets[dsIdx].hidden = !btn.classList.contains('act');
        chart.update();
      }
    }

    /* ──────────────────────────────────────────
       F4 — BURNOUT DETECTOR (A: Timeline Events)
       Artist peak → >60% drop within 4 weeks
    ────────────────────────────────────────── */
    function renderBurnout() {
      const el = document.getElementById('burnoutContent');
      if (!el || !S.length) { if(el) el.innerHTML='<div class="p3-empty">Not enough data.</div>'; return; }

      const sorted = [...S].filter(x=>x.ts).sort((a,b)=>a.ts.localeCompare(b.ts));

      // Build weekly plays per artist
      function weekKey(ts) {
        const d = new Date(ts);
        const jan1 = new Date(d.getFullYear(),0,1);
        const wk = Math.floor((d-jan1)/(7*24*60*60*1000));
        return d.getFullYear()+'-W'+String(wk).padStart(2,'0');
      }

      const artistWeeks = {};
      sorted.forEach(x => {
        const wk = weekKey(x.ts);
        if (!artistWeeks[x.artist]) artistWeeks[x.artist] = {};
        artistWeeks[x.artist][wk] = (artistWeeks[x.artist][wk]||0)+1;
      });

      const burnouts = [];
      Object.entries(artistWeeks).forEach(([artist, weeks]) => {
        const wkKeys = Object.keys(weeks).sort();
        if (wkKeys.length < 6) return;
        for (let i=0; i<wkKeys.length-4; i++) {
          const peak = weeks[wkKeys[i]];
          if (peak < 10) continue;
          // Check next 4 weeks average
          const after = [wkKeys[i+1],wkKeys[i+2],wkKeys[i+3],wkKeys[i+4]]
            .map(k=>weeks[k]||0);
          const avgAfter = after.reduce((s,v)=>s+v,0)/4;
          if (avgAfter < peak * 0.4) {
            // Burnout detected — check recovery
            const laterKeys = wkKeys.slice(i+5);
            const latestPlays = laterKeys.length ? weeks[laterKeys[laterKeys.length-1]]||0 : 0;
            const avgLater = laterKeys.length ? laterKeys.reduce((s,k)=>s+(weeks[k]||0),0)/laterKeys.length : 0;
            let status = 'active'; // still burnt
            if (avgLater > peak * 0.5) status = 'recovered';
            else if (avgLater > peak * 0.25) status = 'recovering';
            const dropPct = Math.round((1-(avgAfter/peak))*100);
            burnouts.push({ artist, peakWk: wkKeys[i], peakPlays: peak, afterAvg: Math.round(avgAfter), dropPct, status });
            break; // one burnout per artist
          }
        }
      });

      burnouts.sort((a,b) => b.dropPct - a.dropPct);

      if (!burnouts.length) { el.innerHTML='<div class="p3-empty">No burnout patterns detected. Consistent listener!</div>'; return; }

      const statusMeta = {
        active: { color:'#e05555', border:'rgba(224,85,85,.3)', badge:'🔥 STILL BURNT', badgeBg:'rgba(224,85,85,.12)', dotColor:'#e05555' },
        recovering: { color:'#f5a623', border:'rgba(245,166,35,.3)', badge:'🧊 RECOVERING', badgeBg:'rgba(245,166,35,.1)', dotColor:'#f5a623' },
        recovered: { color:'#1DB954', border:'rgba(29,185,84,.2)', badge:'✅ RECOVERED', badgeBg:'rgba(29,185,84,.1)', dotColor:'#1DB954' }
      };

      el.innerHTML = `<div class="burnout-timeline">
        ${burnouts.slice(0,10).map(b => {
          const m = statusMeta[b.status];
          return `<div class="burnout-tl-item">
            <div class="burnout-tl-left">
              <div class="burnout-tl-dot" style="background:${m.dotColor};border-color:${m.dotColor}"></div>
              <div class="burnout-tl-line"></div>
            </div>
            <div class="burnout-tl-card" style="border-color:${m.border}">
              <span class="burnout-badge" style="background:${m.badgeBg};color:${m.color};border:1px solid ${m.border}">${m.badge}</span>
              <div class="burnout-tl-artist">${b.artist}</div>
              <div class="burnout-tl-meta">${b.peakWk.replace('-W',' wk')} · peak ${b.peakPlays}/wk → ${b.afterAvg}/wk · −${b.dropPct}% drop</div>
            </div>
          </div>`;
        }).join('')}
      </div>`;
    }

    /* ──────────────────────────────────────────
       F5 — RESURRECTION LIST (A+B tabs)
       Tracks with 2+ distinct peaks separated by 3+ month valley
    ────────────────────────────────────────── */
    function renderResurrection() {
      const el = document.getElementById('resurrectionContent');
      if (!el || !S.length) { if(el) el.innerHTML='<div class="p3-empty">Not enough data.</div>'; return; }

      const sorted = [...S].filter(x=>x.ts).sort((a,b)=>a.ts.localeCompare(b.ts));

      // Per track: per-month play counts
      const trackMonths = {};
      sorted.forEach(x => {
        const key = x.artist+'|'+x.track;
        const mk = p3MonthKey(x.ts);
        if (!mk) return;
        if (!trackMonths[key]) trackMonths[key] = { artist:x.artist, track:x.track, months:{} };
        trackMonths[key].months[mk] = (trackMonths[key].months[mk]||0)+1;
      });

      const resurrected = [];
      Object.values(trackMonths).forEach(td => {
        const mks = Object.keys(td.months).sort();
        if (mks.length < 4) return;
        // Find peaks: local maxima with value >= 5
        const vals = mks.map(m=>td.months[m]);
        const peaks = [];
        for (let i=0;i<vals.length;i++) {
          const prev=vals[i-1]||0, next=vals[i+1]||0;
          if (vals[i]>prev && vals[i]>=next && vals[i]>=5) peaks.push({mk:mks[i],count:vals[i]});
        }
        if (peaks.length < 2) return;
        // Find two peaks with 3+ month gap
        for (let i=0;i<peaks.length-1;i++) {
          const gap = p3DiffMonths(peaks[i].mk, peaks[i+1].mk);
          if (gap >= 3) {
            resurrected.push({ artist:td.artist, track:td.track, peak1:peaks[i], peak2:peaks[i+1], gap, allMonths:mks, allVals:vals });
            break;
          }
        }
      });

      resurrected.sort((a,b) => b.gap - a.gap);

      if (!resurrected.length) { el.innerHTML='<div class="p3-empty">No resurrection patterns found. Tracks stay dead or alive.</div>'; return; }

      const COLORS = ['#1DB954','#5b9cf6','#a855f7','#f5a623','#e05555'];

      el.innerHTML = `
        <div class="res-tabs-row">
          <button class="res-tab act" onclick="p3Tab('res','cards',this)">PEAK CARDS</button>
          <button class="res-tab" onclick="p3Tab('res','spark',this);if(window.p3BuildResSparkIfNeeded)window.p3BuildResSparkIfNeeded();">SPARKLINES</button>
        </div>
        <div id="res-cards-pane" class="res-pane act">
          <div class="res-list" id="res-cards-list"></div>
          <div id="res-cards-expand"></div>
        </div>
        <div id="res-spark-pane" class="res-pane">
          <div class="res-spark-wrap"><canvas id="resSparkChart"></canvas></div>
        </div>`;

      window._resData = resurrected;
      window._resSparkBuilt = false;
      // Populate resurrection cards with expand/collapse
      window._resExpanded = window._resExpanded || false;
      window._resRenderCards = function() {
        const data = window._resData;
        const vis = window._resExpanded ? data : data.slice(0, 5);
        document.getElementById('res-cards-list').innerHTML = vis.map(r=>`
          <div class="res-card">
            <div class="res-card-top">
              <span class="res-track-name">${r.track}</span>
              <span class="res-artist">${r.artist}</span>
              <span class="res-gap-badge">${r.gap}mo gap</span>
            </div>
            <div class="res-peaks-row">
              <div class="res-peak-box">
                <div class="res-peak-count">${r.peak1.count}</div>
                <div class="res-peak-date">${p3MonthLabel(r.peak1.mk)}</div>
              </div>
              <span class="res-arrow">\u2192</span>
              <div style="flex:1;height:1px;border-top:1.5px dashed var(--border2);margin:0 4px"></div>
              <span class="res-arrow">\u2192</span>
              <div class="res-peak-box">
                <div class="res-peak-count">${r.peak2.count}</div>
                <div class="res-peak-date">${p3MonthLabel(r.peak2.mk)}</div>
              </div>
            </div>
          </div>`).join('');
        document.getElementById('res-cards-expand').innerHTML = data.length > 5 ? `<button class="exp-btn" onclick="window._resExpanded=!window._resExpanded;window._resRenderCards()"><span>${window._resExpanded?'SHOW LESS':'SEE ALL '+data.length}</span><svg width="12" height="12" viewBox="0 0 12 12" fill="none" style="transform:rotate(${window._resExpanded?180:0}deg);transition:transform .3s"><path d="M2 4l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>` : '';
      };
      window._resRenderCards();
      // Use a named global so p3Tab can call it — avoids duplicate listener stacking on re-render
      window.p3BuildResSparkIfNeeded = function() {
        if (window._resSparkBuilt) return;
        window._resSparkBuilt = true;
        setTimeout(() => {
          const ctx = document.getElementById('resSparkChart');
          if (!ctx) return;
          const top5 = window._resData.slice(0,5);
          const maxLen = Math.max(...top5.map(r=>r.allVals.length));
          new Chart(ctx, {
            type: 'line',
            data: {
              labels: Array.from({length:maxLen},(_,i)=>''),
              datasets: top5.map((r,i)=>({
                label: r.track,
                data: r.allVals,
                borderColor: COLORS[i%COLORS.length],
                backgroundColor: COLORS[i%COLORS.length]+'18',
                borderWidth: 2, tension:.4, pointRadius:0, fill:true
              }))
            },
            options: {
              responsive:true, maintainAspectRatio:false, animation:false,
              plugins:{ legend:{labels:{color:'#666',font:{size:9},boxWidth:10}} },
              scales:{
                x:{display:false},
                y:{grid:{color:'#1e1e1e'},ticks:{color:'#555',font:{family:'Space Mono',size:9}}}
              }
            }
          });
        },50);
      };
    }

    /* ──────────────────────────────────────────
       F6 — EMOTIONAL WEATHER CALENDAR (A: Month Grid)
       Tag each month by dominant vibe from top genres/artists
    ────────────────────────────────────────── */
    function renderEmotionalWeather() {
      const el = document.getElementById('emotionalWeatherContent');
      if (!el || !S.length) { if(el) el.innerHTML='<div class="p3-empty">Not enough data.</div>'; return; }

      const MOODS = [
        { key:'hype', emoji:'☀️', color:'rgba(245,166,35,.25)', label:'hype' },
        { key:'chill', emoji:'🌊', color:'rgba(91,156,246,.2)', label:'chill' },
        { key:'late', emoji:'🌙', color:'rgba(168,85,247,.25)', label:'late-night' },
        { key:'sad', emoji:'🌧', color:'rgba(91,156,246,.18)', label:'sad' },
        { key:'energy', emoji:'🎉', color:'rgba(245,166,35,.22)', label:'energy' },
        { key:'discovery', emoji:'🌿', color:'rgba(29,185,84,.2)', label:'discovery' },
        { key:'fixation', emoji:'🔥', color:'rgba(224,85,85,.2)', label:'fixation' },
        { key:'comfort', emoji:'❄️', color:'rgba(29,185,84,.15)', label:'comfort' }
      ];

      const sorted = [...S].filter(x=>x.ts).sort((a,b)=>a.ts.localeCompare(b.ts));
      const artistFirst = {};
      sorted.forEach(x => { if(!artistFirst[x.artist]) artistFirst[x.artist]=x.ts; });

      // Per-month stats to infer mood
      const monthStats = {};
      sorted.forEach(x => {
        const mk = p3MonthKey(x.ts); if (!mk) return;
        if (!monthStats[mk]) monthStats[mk] = { total:0, skipped:0, lateNight:0, newArtists:new Set(), artists:{}, tracks:[] };
        const s = monthStats[mk];
        s.total++;
        if (x.skipped) s.skipped++;
        const h = new Date(x.ts).getHours();
        if (h>=23||h<4) s.lateNight++;
        if (artistFirst[x.artist] && p3MonthKey(artistFirst[x.artist])===mk) s.newArtists.add(x.artist);
        s.artists[x.artist] = (s.artists[x.artist]||0)+1;
        s.tracks.push(x.track);
      });

      const months = Object.keys(monthStats).sort().slice(-24); // last 24 months

      function inferMood(mk) {
        const s = monthStats[mk];
        if (!s||!s.total) return MOODS[1]; // default chill
        const skipRate = s.skipped/s.total;
        const lateRate = s.lateNight/s.total;
        const discovRate = s.newArtists.size/s.total;
        // Top artist share
        const topArtistPlays = Math.max(...Object.values(s.artists));
        const fixRate = topArtistPlays/s.total;
        if (fixRate > 0.5) return MOODS[6]; // fixation
        if (discovRate > 0.15) return MOODS[5]; // discovery
        if (lateRate > 0.25) return MOODS[2]; // late-night
        if (skipRate > 0.35) return MOODS[0]; // hype (lots of skipping = energetic searching)
        if (skipRate < 0.1 && s.total > 50) return MOODS[7]; // comfort
        if (s.total > 200) return MOODS[4]; // energy (high volume)
        if (lateRate > 0.15) return MOODS[3]; // sad
        return MOODS[1]; // chill default
      }

      const moodMap = {};
      months.forEach(mk => { moodMap[mk] = inferMood(mk); });

      el.innerHTML = `
        <div class="ew-grid">
          ${months.map(mk => {
            const mood = moodMap[mk];
            const lbl = new Date(mk+'-01').toLocaleString('default',{month:'short',year:'2-digit'});
            return `<div class="ew-month-cell" style="background:${mood.color}" onclick="p3EwClick('${mk}',this)">
              <span class="ew-month-lbl">${lbl}</span>
              <span class="ew-month-emoji">${mood.emoji}</span>
              <span class="ew-month-mood">${mood.label}</span>
            </div>`;
          }).join('')}
        </div>
        <div class="ew-detail" id="ewDetail"></div>`;

      window._ewMonthStats = monthStats;
    }

    function p3EwClick(mk, cell) {
      const detail = document.getElementById('ewDetail');
      if (!detail) return;
      // Toggle
      if (detail.dataset.open === mk) {
        detail.classList.remove('open');
        detail.dataset.open = '';
        return;
      }
      detail.dataset.open = mk;
      const s = window._ewMonthStats && window._ewMonthStats[mk];
      if (!s) return;
      const lbl = new Date(mk+'-01').toLocaleString('default',{month:'long',year:'numeric'});
      // Top tracks
      const trackCounts = {};
      (s.tracks||[]).forEach(t => { trackCounts[t]=(trackCounts[t]||0)+1; });
      const topTracks = Object.entries(trackCounts).sort((a,b)=>b[1]-a[1]).slice(0,8);
      detail.innerHTML = `
        <div class="ew-detail-title">${lbl} — top tracks</div>
        <div class="ew-detail-tracks">
          ${topTracks.map(([t,c],i)=>`<div class="ew-detail-track" style="display:flex;align-items:center;gap:10px;padding:7px 0;${i<topTracks.length-1?'border-bottom:1px solid var(--border);':''}">
            <span style="font-family:var(--mono);font-size:.6rem;color:var(--muted);width:18px;text-align:right;flex-shrink:0">${i+1}</span>
            <span style="flex:1;font-size:.78rem;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${t}</span>
            <span style="font-family:var(--mono);font-size:.65rem;color:var(--g);font-weight:700;flex-shrink:0">${c}<span style="font-size:.5rem;color:var(--muted);margin-left:2px">plays</span></span>
          </div>`).join('')}
        </div>`;
      detail.classList.add('open');
    }

    /* ──────────────────────────────────────────
       F7 — COMPLETIONIST SCORE (A: Leaderboard)
       Unique tracks / max unique per artist
    ────────────────────────────────────────── */
    function renderCompletionist() {
      const el = document.getElementById('completionistContent');
      if (!el || !S.length) { if(el) el.innerHTML='<div class="p3-empty">Not enough data.</div>'; return; }

      const artistTracks = {};
      S.filter(x=>x.ts).forEach(x => {
        if (!artistTracks[x.artist]) artistTracks[x.artist] = new Set();
        artistTracks[x.artist].add(x.track);
      });

      const ranked = Object.entries(artistTracks)
        .map(([artist, tracks]) => ({ artist, unique: tracks.size }))
        .filter(x => x.unique >= 2)
        .sort((a,b) => b.unique - a.unique);

      if (!ranked.length) { el.innerHTML='<div class="p3-empty">Not enough data.</div>'; return; }

      // Depth score: relative to top artist's catalog in this dataset
      const maxU = ranked[0].unique;
      const withPct = ranked.map(d => ({ ...d, pct: Math.round((d.unique/maxU)*100) }));
      const globalAvg = Math.round(withPct.reduce((s,d)=>s+d.pct,0)/withPct.length);

      el.innerHTML = `
        <div class="comp-score-hero">
          <div class="comp-score-num">${globalAvg}%</div>
          <div class="comp-score-label">Average catalog depth<br><span style="font-size:.6rem;color:var(--muted)">Relative to your most-explored artist</span></div>
        </div>
        <div class="comp-list">
          ${withPct.slice(0,20).map((d,i)=>`
            <div class="comp-row">
              <span class="comp-rank">#${i+1}</span>
              <span class="comp-artist-name">${d.artist}</span>
              <div class="comp-bar-wrap"><div class="comp-bar-fill" style="width:${d.pct}%;background:${p3ColorByPct(d.pct)}"></div></div>
              <span class="comp-pct" style="color:${p3ColorByPct(d.pct)}">${d.unique} tracks</span>
            </div>`).join('')}
        </div>`;
    }

    /* ──────────────────────────────────────────
       F8 — LOYALTY VS EXPLORER TENSION (A+C: Line + Gauges)
       +1 loyal month / -1 explorer month. Cumulative + overall split
    ────────────────────────────────────────── */
    function renderLoyaltyExplorer() {
      const el = document.getElementById('loyaltyExplorerContent');
      if (!el || !S.length) { if(el) el.innerHTML='<div class="p3-empty">Not enough data.</div>'; return; }

      const sorted = [...S].filter(x=>x.ts).sort((a,b)=>a.ts.localeCompare(b.ts));
      const artistFirst = {};
      sorted.forEach(x => { if(!artistFirst[x.artist]) artistFirst[x.artist]=x.ts; });

      const monthData = {};
      sorted.forEach(x => {
        const mk = p3MonthKey(x.ts); if (!mk) return;
        if (!monthData[mk]) monthData[mk] = { total:0, known:0, newA:0 };
        monthData[mk].total++;
        const firstTs = artistFirst[x.artist];
        if (firstTs && p3DiffMonths(firstTs, x.ts) >= 3) monthData[mk].known++;
        if (firstTs && p3MonthKey(firstTs)===mk) monthData[mk].newA++;
      });

      const months = Object.keys(monthData).sort();
      if (months.length < 3) { el.innerHTML='<div class="p3-empty">Need 3+ months.</div>'; return; }

      const scores = months.map(m => {
        const d = monthData[m];
        if (!d.total) return 0;
        const knownPct = d.known/d.total;
        const newPct = d.newA/d.total;
        if (knownPct > 0.6) return 1;
        if (newPct > 0.4) return -1;
        return 0;
      });

      // Cumulative
      const cumul = [];
      let sum=0;
      scores.forEach(s => { sum+=s; cumul.push(sum); });

      const loyalMonths = scores.filter(s=>s>0).length;
      const explorerMonths = scores.filter(s=>s<0).length;
      const totalScored = loyalMonths + explorerMonths || 1;
      const loyalPct = Math.round((loyalMonths/totalScored)*100);
      const explPct = 100-loyalPct;

      const labels = months.map(p3MonthLabel);
      const ac = accentColor();

      el.innerHTML = `
        <div class="le-chart-wrap"><canvas id="leLineChart"></canvas></div>
        <div class="le-legend">
          <div class="le-leg-item"><div class="le-leg-dot" style="background:${ac}"></div>cumulative score (+1 loyal / −1 explorer)</div>
          <div class="le-leg-item"><div class="le-leg-dot" style="background:#5b9cf6"></div>explorer phase</div>
        </div>
        <div class="le-gauge-row">
          <div class="le-gauge-box">
            <svg width="80" height="80" viewBox="0 0 80 80">
              <circle cx="40" cy="40" r="32" fill="none" stroke="#242424" stroke-width="6"/>
              <circle cx="40" cy="40" r="32" fill="none" stroke="${ac}" stroke-width="6"
                stroke-dasharray="${loyalPct*2.01} 201" stroke-dashoffset="50"
                transform="rotate(-90 40 40)"/>
              <text x="40" y="45" text-anchor="middle" font-family="Space Mono" font-size="12" fill="${ac}" font-weight="700">${loyalPct}%</text>
            </svg>
            <div class="le-gauge-label" style="color:${ac}">LOYALIST</div>
            <div class="le-gauge-sub">${loyalMonths} months</div>
          </div>
          <div style="font-family:var(--mono);font-size:.65rem;color:var(--muted)">vs</div>
          <div class="le-gauge-box">
            <svg width="80" height="80" viewBox="0 0 80 80">
              <circle cx="40" cy="40" r="32" fill="none" stroke="#242424" stroke-width="6"/>
              <circle cx="40" cy="40" r="32" fill="none" stroke="#5b9cf6" stroke-width="6"
                stroke-dasharray="${explPct*2.01} 201" stroke-dashoffset="50"
                transform="rotate(-90 40 40)"/>
              <text x="40" y="45" text-anchor="middle" font-family="Space Mono" font-size="12" fill="#5b9cf6" font-weight="700">${explPct}%</text>
            </svg>
            <div class="le-gauge-label" style="color:#5b9cf6">EXPLORER</div>
            <div class="le-gauge-sub">${explorerMonths} months</div>
          </div>
        </div>`;

      new Chart(document.getElementById('leLineChart').getContext('2d'), {
        type: 'line',
        data: {
          labels,
          datasets: [{
            data: cumul,
            borderWidth: 2, tension:.4, pointRadius:0, fill:{ target:{value:0}, above:ac+'22', below:'rgba(91,156,246,.15)' },
            segment: { borderColor: ctx => ctx.p1.parsed.y>=0 ? ac : '#5b9cf6' }
          }]
        },
        options: {
          responsive:true, maintainAspectRatio:false, animation:false,
          plugins:{ legend:{display:false} },
          scales:{
            x:{ grid:{color:'#1e1e1e'}, ticks:{color:'#555',font:{family:'Space Mono',size:9},maxRotation:0,maxTicksLimit:8} },
            y:{ grid:{color:'#1e1e1e'}, ticks:{color:'#555',font:{family:'Space Mono',size:9}} }
          }
        }
      });
    }

    /* ──────────────────────────────────────────
       F9 — FORGOTTEN MIDDLE (A+B tabs)
       Tracks ranked #51–200 by stream count
    ────────────────────────────────────────── */
    function renderForgottenMiddle() {
      const el = document.getElementById('forgottenMiddleContent');
      if (!el || !S.length) { if(el) el.innerHTML='<div class="p3-empty">Not enough data.</div>'; return; }

      const trackData = {};
      S.filter(x=>x.ts).forEach(x => {
        const key = x.artist+'|'+x.track;
        if (!trackData[key]) trackData[key] = { artist:x.artist, track:x.track, plays:0, lastTs:x.ts };
        trackData[key].plays++;
        if (x.ts > trackData[key].lastTs) trackData[key].lastTs = x.ts;
      });

      const sorted = Object.values(trackData).sort((a,b)=>b.plays-a.plays);
      if (sorted.length <= 50) { el.innerHTML='<div class="p3-empty">Need 50+ unique tracks to show the forgotten middle.</div>'; return; }

      const middle = sorted.slice(50, 200);

      el.innerHTML = `
        <div class="fm-tabs-row">
          <button class="fm-tab act" onclick="p3Tab('fm','grid',this)">CARD GRID</button>
          <button class="fm-tab" onclick="p3Tab('fm','list',this)">RANKED LIST</button>
        </div>
        <div id="fm-grid-pane" class="fm-pane act">
          <div class="fm-card-grid" id="fm-grid-items"></div>
          <div id="fm-grid-expand"></div>
        </div>
        <div id="fm-list-pane" class="fm-pane">
          <div id="fm-list-items"></div>
          <div id="fm-list-expand"></div>
        </div>`;

      // Populate with expand/collapse
      window._fmGridExp = window._fmGridExp || false;
      window._fmListExp = window._fmListExp || false;
      window._fmMiddleData = middle;
      window._fmRenderGrid = function() {
        const data = window._fmMiddleData;
        const vis = window._fmGridExp ? data : data.slice(0, 20);
        document.getElementById('fm-grid-items').innerHTML = vis.map((d,i)=>`
          <div class="fm-card-item">
            <div class="fm-card-rank">#${51+i}</div>
            <div class="fm-card-track" title="${d.track}">${d.track}</div>
            <div class="fm-card-artist" title="${d.artist}">${d.artist}</div>
            <div class="fm-card-stats">
              <span class="fm-card-plays">${d.plays}</span>
              <span class="fm-card-last">${p3RelTime(d.lastTs)}</span>
            </div>
          </div>`).join('');
        document.getElementById('fm-grid-expand').innerHTML = data.length > 20 ? `<button class="exp-btn" onclick="window._fmGridExp=!window._fmGridExp;window._fmRenderGrid()"><span>${window._fmGridExp?'SHOW LESS':'SEE ALL '+data.length}</span><svg width="12" height="12" viewBox="0 0 12 12" fill="none" style="transform:rotate(${window._fmGridExp?180:0}deg);transition:transform .3s"><path d="M2 4l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>` : '';
      };
      window._fmRenderList = function() {
        const data = window._fmMiddleData;
        const vis = window._fmListExp ? data : data.slice(0, 10);
        document.getElementById('fm-list-items').innerHTML = vis.map((d,i)=>`
          <div class="fm-list-row-p3">
            <span class="fm-list-rank">#${51+i}</span>
            <div class="fm-list-info">
              <div class="fm-list-track">${d.track}</div>
              <div class="fm-list-artist">${d.artist}</div>
            </div>
            <span class="fm-list-plays">${d.plays}</span>
            <span class="fm-list-last">${p3RelTime(d.lastTs)}</span>
          </div>`).join('');
        document.getElementById('fm-list-expand').innerHTML = data.length > 10 ? `<button class="exp-btn" onclick="window._fmListExp=!window._fmListExp;window._fmRenderList()"><span>${window._fmListExp?'SHOW LESS':'SEE ALL '+data.length}</span><svg width="12" height="12" viewBox="0 0 12 12" fill="none" style="transform:rotate(${window._fmListExp?180:0}deg);transition:transform .3s"><path d="M2 4l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>` : '';
      };
      window._fmRenderGrid();
      window._fmRenderList();
    }

    /* ── Generic tab switcher for p3 dual-tab sections ── */
    function p3Tab(prefix, pane, btn) {
      const parent = btn.closest('[id$="Content"]') || btn.parentElement.parentElement;
      parent.querySelectorAll(`.${prefix}-tab`).forEach(b => b.classList.remove('act'));
      btn.classList.add('act');
      parent.querySelectorAll(`.${prefix}-pane`).forEach(p => p.classList.remove('act'));
      const target = document.getElementById(`${prefix}-${pane}-pane`);
      if (target) target.classList.add('act');
    }

    /* ── Patch render() to also call initPhase3 ── */
    (function(){
      const _origRender2 = render;
      render = function(demo) {
        _origRender2(demo);
        setTimeout(initPhase3, 400);
      };
    })();

    /* ── Hide phase3 on goHome ── */
    (function(){
      const _origGoHome2 = goHome;
      goHome = function() {
        _origGoHome2();
        const w3=document.getElementById('phase3-wrap'); if(w3) w3.style.display='none';
      };
    })();
