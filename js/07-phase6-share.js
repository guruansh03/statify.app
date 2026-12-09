  /* ═══════════════════════════════════════════
     PHASE 6 — EXPORT & SHARING
  ═══════════════════════════════════════════ */

  function initPhase6() {
    const wrap = document.getElementById('phase6-wrap');
    if (!wrap) return;
    wrap.style.display = '';
    p6RenderWrapped();
    p6RenderPoster();
  }

  function p6S() { return (typeof S !== 'undefined' ? S : []); }
  function p6Artist(s) { return s.artist||s.artistName||s.master_metadata_album_artist_name||''; }
  function p6Track(s)  { return s.track||s.trackName||s.master_metadata_track_name||''; }
  function p6Ms(s)     { return s.ms||s.msPlayed||s.ms_played||0; }
  function p6Ts(s)     { return s.ts||s.endTime||''; }

  function p6FilterPeriod(streams, period) {
    if (period === 'all') return streams;
    if (period && period.startsWith('month:')) {
      const ym = period.slice(6); // 'YYYY-MM'
      return streams.filter(s => { try{ const d=new Date(p6Ts(s)); return d.getFullYear()+'-'+(String(d.getMonth()+1).padStart(2,'0'))===ym; }catch(e){return false;} });
    }
    if (period && period.startsWith('year:')) {
      const yr = parseInt(period.slice(5));
      return streams.filter(s => { try{ return new Date(p6Ts(s)).getFullYear()===yr; }catch(e){return false;} });
    }
    const now = new Date();
    const cutoffs = {'1m':30,'6m':182,'1y':365};
    const days = cutoffs[period] || 365;
    const cutoff = new Date(now.getTime() - days*86400000);
    return streams.filter(s => { try{return new Date(p6Ts(s)) >= cutoff;}catch(e){return false;} });
  }

  function p6Stats(streams) {
    const totalStreams = streams.length;
    const totalMs = streams.reduce((a,s)=>a+p6Ms(s),0);
    const hours = Math.round(totalMs/3600000);
    // top artists
    const artCt = {};
    streams.forEach(s=>{ const a=p6Artist(s); if(a) artCt[a]=(artCt[a]||0)+1; });
    const topArtists = Object.entries(artCt).sort((a,b)=>b[1]-a[1]);
    // top tracks
    const trkCt = {};
    streams.forEach(s=>{ const t=p6Track(s); if(t) trkCt[t]=(trkCt[t]||0)+1; });
    const topTracks = Object.entries(trkCt).sort((a,b)=>b[1]-a[1]);
    // peak hour
    const hourCt = {};
    streams.forEach(s=>{ try{const h=new Date(p6Ts(s)).getHours(); hourCt[h]=(hourCt[h]||0)+1;}catch(e){} });
    const peakH = Object.entries(hourCt).sort((a,b)=>b[1]-a[1])[0];
    const peakHour = peakH ? (+peakH[0]===0?'12 AM':+peakH[0]<12?peakH[0]+' AM':+peakH[0]===12?'12 PM':(+peakH[0]-12)+' PM') : '—';
    // skip rate
    const skipped = streams.filter(s=>p6Ms(s)<30000).length;
    const skipRate = totalStreams ? Math.round(skipped/totalStreams*100) : 0;
    // loyalty: top10 artist share
    const top10 = topArtists.slice(0,10).reduce((a,e)=>a+e[1],0);
    const loyalty = totalStreams ? Math.round(top10/totalStreams*100) : 0;
    // best month
    const monthCt = {};
    streams.forEach(s=>{ try{const d=new Date(p6Ts(s)); const k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); monthCt[k]=(monthCt[k]||0)+1;}catch(e){} });
    const bestMonth = Object.entries(monthCt).sort((a,b)=>b[1]-a[1])[0];
    const bestMonthStr = bestMonth ? new Date(bestMonth[0]+'-01').toLocaleDateString('en-US',{month:'long',year:'numeric'}) : '—';
    return { totalStreams, hours, topArtists, topTracks, peakHour, skipRate, loyalty, bestMonth: bestMonthStr };
  }

  // Card renderers
  const P6_CARD_TYPES = [
    'Total Streams','Top 5 Artists','Top 5 Tracks','Peak Listen Hour',
    'Listener Archetype','Best Month Ever','#1 Fan Of','Year In Music',
    'Emotional Weather','Listening DNA','Alter Ego','Skip + Guilty Pleasure'
  ];

  function p6BuildCard(stats, cardType, period) {
    const periodLabel = period==='1m'?'1 MONTH':period==='6m'?'6 MONTHS':period==='1y'?'1 YEAR':'ALL TIME';
    const top5Artists = stats.topArtists.slice(0,5);
    const maxArt = top5Artists[0]?top5Artists[0][1]:1;

    switch(cardType) {
      case 'Top 5 Artists':
        return `<div class="p6-wc-hero"><div class="p6-wc-big">${top5Artists[0]?top5Artists[0][0]:'—'}</div><div class="p6-wc-unit">TOP ARTIST</div></div>
<div class="p6-wc-section"><div class="p6-wc-sec-title">TOP 5 ARTISTS</div>
${top5Artists.map((a,i)=>`<div class="p6-wc-art-item"><div class="p6-wc-rank">#${i+1}</div><div class="p6-wc-name">${a[0]}</div><div class="p6-wc-bar-wrap"><div class="p6-wc-bar" style="width:${Math.round(a[1]/maxArt*100)}%"></div></div></div>`).join('')}
</div>`;

      case 'Top 5 Tracks':
        return `<div class="p6-wc-hero"><div class="p6-wc-big">${stats.topTracks[0]?stats.topTracks[0][1]:'—'}</div><div class="p6-wc-unit">TOP TRACK PLAYS</div></div>
<div class="p6-wc-section"><div class="p6-wc-sec-title">TOP 5 TRACKS</div>
${stats.topTracks.slice(0,5).map((t,i)=>`<div class="p6-wc-art-item"><div class="p6-wc-rank">#${i+1}</div><div class="p6-wc-name" style="font-size:.65rem">${t[0].length>22?t[0].slice(0,20)+'…':t[0]}</div><div class="p6-wc-bar-wrap"><div class="p6-wc-bar" style="width:${Math.round(t[1]/(stats.topTracks[0][1]||1)*100)}%"></div></div></div>`).join('')}
</div>`;

      case 'Peak Listen Hour':
        return `<div class="p6-wc-hero"><div class="p6-wc-big">${stats.peakHour}</div><div class="p6-wc-unit">PEAK LISTEN HOUR</div></div>
<div class="p6-wc-stats"><div class="p6-wc-stat"><div class="p6-wc-sv">${stats.totalStreams.toLocaleString()}</div><div class="p6-wc-sl">STREAMS</div></div><div class="p6-wc-stat"><div class="p6-wc-sv">${stats.skipRate}%</div><div class="p6-wc-sl">SKIP RATE</div></div></div>
<div class="p6-wc-section"><div class="p6-wc-sec-title">TOP ARTIST THIS PERIOD</div><div style="font-size:.9rem;font-weight:700;color:var(--text)">${top5Artists[0]?top5Artists[0][0]:'—'}</div></div>`;

      case 'Best Month Ever':
        return `<div class="p6-wc-hero"><div class="p6-wc-big" style="font-size:1.6rem">${stats.bestMonth}</div><div class="p6-wc-unit">BEST MONTH</div></div>
<div class="p6-wc-stats"><div class="p6-wc-stat"><div class="p6-wc-sv">${stats.hours}h</div><div class="p6-wc-sl">LISTENED</div></div><div class="p6-wc-stat"><div class="p6-wc-sv">${top5Artists[0]?top5Artists[0][0]:'—'}</div><div class="p6-wc-sl">TOP ARTIST</div></div></div>`;

      case '#1 Fan Of':
        const topArt = top5Artists[0];
        const dom = topArt ? Math.round(topArt[1]/stats.totalStreams*100) : 0;
        return `<div class="p6-wc-hero"><div class="p6-wc-big" style="font-size:1.5rem">${topArt?topArt[0]:'—'}</div><div class="p6-wc-unit">#1 FAN OF</div></div>
<div class="p6-wc-stats"><div class="p6-wc-stat"><div class="p6-wc-sv">${topArt?topArt[1]:0}</div><div class="p6-wc-sl">STREAMS</div></div><div class="p6-wc-stat"><div class="p6-wc-sv">${dom}%</div><div class="p6-wc-sl">DOMINANCE</div></div></div>
<div style="font-family:var(--mono);font-size:.5rem;color:var(--accent,#1DB954);margin-top:8px">★ YOU ARE THEIR #1 FAN</div>`;

      case 'Alter Ego':
        const _allS = p6S();
        const _morning = _allS.filter(s=>{ const h=new Date(s.ts||s.endTime||'').getHours(); return h>=6&&h<12; });
        const _night = _allS.filter(s=>{ const h=new Date(s.ts||s.endTime||'').getHours(); return h>=21||h<5; });
        const _topOf = arr => { const m={}; arr.forEach(s=>{const a=s.artist||s.channel||''; if(a) m[a]=(m[a]||0)+1;}); return Object.entries(m).sort((a,b)=>b[1]-a[1])[0]?.[0]||'—'; };
        const _mTop = _topOf(_morning), _nTop = _topOf(_night);
        return `<div class="p6-wc-hero"><div class="p6-wc-big" style="font-size:1.4rem">DAY vs NIGHT</div><div class="p6-wc-unit">ALTER EGO</div></div>
<div class="p6-wc-stats"><div class="p6-wc-stat"><div class="p6-wc-sv" style="font-size:.8rem">☀ ${_mTop}</div><div class="p6-wc-sl">6AM–12PM</div></div><div class="p6-wc-stat"><div class="p6-wc-sv" style="font-size:.8rem">☾ ${_nTop}</div><div class="p6-wc-sl">9PM–5AM</div></div></div>`;

      case 'Skip + Guilty Pleasure':
        return `<div class="p6-wc-hero"><div class="p6-wc-big">${stats.skipRate}%</div><div class="p6-wc-unit">SKIP RATE</div></div>
<div class="p6-wc-stats"><div class="p6-wc-stat"><div class="p6-wc-sv">${stats.totalStreams.toLocaleString()}</div><div class="p6-wc-sl">STREAMS</div></div><div class="p6-wc-stat"><div class="p6-wc-sv">${stats.loyalty}%</div><div class="p6-wc-sl">LOYALTY</div></div></div>
<div class="p6-wc-section"><div class="p6-wc-sec-title">MOST PLAYED</div><div style="font-size:.82rem;color:var(--text)">${top5Artists[0]?top5Artists[0][0]:'—'}</div></div>`;

      case 'Listening DNA':
        return `<div class="p6-wc-hero"><div class="p6-wc-big" style="font-size:1.2rem">YOUR DNA</div><div class="p6-wc-unit">LISTENING DNA</div></div>
<div class="p6-wc-stats"><div class="p6-wc-stat"><div class="p6-wc-sv">${stats.totalStreams.toLocaleString()}</div><div class="p6-wc-sl">STREAMS</div></div><div class="p6-wc-stat"><div class="p6-wc-sv">${stats.loyalty}%</div><div class="p6-wc-sl">LOYALTY</div></div></div>
<div class="p6-wc-section"><div class="p6-wc-sec-title">TOP ARTISTS</div>
${top5Artists.slice(0,3).map((a,i)=>`<div class="p6-wc-art-item"><div class="p6-wc-rank">#${i+1}</div><div class="p6-wc-name">${a[0]}</div></div>`).join('')}
</div>`;

      case 'Emotional Weather':
        return `<div class="p6-wc-hero"><div class="p6-wc-big" style="font-size:1.2rem">⛅ ${stats.skipRate<15?'SUNNY':'STORMY'}</div><div class="p6-wc-unit">EMOTIONAL WEATHER</div></div>
<div class="p6-wc-stats"><div class="p6-wc-stat"><div class="p6-wc-sv">${stats.skipRate}%</div><div class="p6-wc-sl">SKIP RATE</div></div><div class="p6-wc-stat"><div class="p6-wc-sv">${stats.peakHour}</div><div class="p6-wc-sl">PEAK HOUR</div></div></div>`;

      default: // Total Streams + others
        return `<div class="p6-wc-hero"><div class="p6-wc-big">${stats.totalStreams.toLocaleString()}</div><div class="p6-wc-unit">TOTAL STREAMS</div></div>
<div class="p6-wc-stats">
  <div class="p6-wc-stat"><div class="p6-wc-sv">${stats.hours}h</div><div class="p6-wc-sl">LISTENED</div></div>
  <div class="p6-wc-stat"><div class="p6-wc-sv">${stats.loyalty}%</div><div class="p6-wc-sl">LOYALTY</div></div>
  <div class="p6-wc-stat"><div class="p6-wc-sv">${stats.peakHour}</div><div class="p6-wc-sl">PEAK HOUR</div></div>
  <div class="p6-wc-stat"><div class="p6-wc-sv">${stats.skipRate}%</div><div class="p6-wc-sl">SKIP RATE</div></div>
</div>
<div class="p6-wc-section"><div class="p6-wc-sec-title">TOP ARTISTS</div>
${top5Artists.map((a,i)=>`<div class="p6-wc-art-item"><div class="p6-wc-rank">#${i+1}</div><div class="p6-wc-name">${a[0]}</div><div class="p6-wc-bar-wrap"><div class="p6-wc-bar" style="width:${Math.round(a[1]/maxArt*100)}%"></div></div></div>`).join('')}
</div>`;
    }
  }

  function p6RenderWrapped() {
    const el = document.getElementById('p6WrappedContent');
    if (!el) return;
    const streams = p6S();
    if (!streams.length) { el.innerHTML='<div style="color:var(--muted);font-size:.8rem">No data.</div>'; return; }

    let activePeriod = '6m';
    let activeCard = 'Total Streams';
    let activeSize = 'IG Story';
    let activeFmt = 'PNG';

    function getAvailableMonths() {
      const seen = {};
      streams.forEach(s => { try{ const d=new Date(p6Ts(s)); const ym=d.getFullYear()+'-'+(String(d.getMonth()+1).padStart(2,'0')); seen[ym]=true; }catch(e){} });
      return Object.keys(seen).sort().reverse();
    }
    function getAvailableYears() {
      const seen = {};
      streams.forEach(s => { try{ const y=new Date(p6Ts(s)).getFullYear(); if(y>1990&&y<2100) seen[y]=true; }catch(e){} });
      return Object.keys(seen).map(Number).sort().reverse();
    }
    function getPeriodLabel(p) {
      if (p==='1m') return '1 MONTH';
      if (p==='6m') return '6 MONTHS';
      if (p==='1y') return '1 YEAR';
      if (p==='all') return 'ALL TIME';
      if (p && p.startsWith('month:')) { const [yr,mo]=p.slice(6).split('-'); const mn=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][parseInt(mo)-1]; return mn+' '+yr; }
      if (p && p.startsWith('year:')) return p.slice(5);
      return p;
    }

    function rebuildCard() {
      const filtered = p6FilterPeriod(streams, activePeriod);
      const stats = p6Stats(filtered);
      document.getElementById('p6CardInner').innerHTML = p6BuildCard(stats, activeCard, activePeriod);
      document.getElementById('p6CardPeriod').textContent = getPeriodLabel(activePeriod);
    }

    el.innerHTML = `
<div class="p6-wrapped-layout">
  <div>
    <div class="p6-sidebar">
      <div class="p6-sidebar-title">CARD TYPE</div>
      ${P6_CARD_TYPES.map(t=>`<div class="p6-ct-item${t==='Total Streams'?' active':''}" onclick="p6SelectCard('${t}',this)"><span class="p6-ct-dot"></span>${t}</div>`).join('')}
    </div>
  </div>
  <div class="p6-card-area">
    <div class="p6-time-toggle">
      <button class="p6-ttog" onclick="p6SetPeriod('1m',this)">1m</button>
      <button class="p6-ttog active" onclick="p6SetPeriod('6m',this)">6m</button>
      <button class="p6-ttog" onclick="p6SetPeriod('1y',this)">1y</button>
      <button class="p6-ttog" onclick="p6SetPeriod('all',this)">all</button>
      <select class="p6-fmt-select" id="p6MonthSel" onchange="p6SetPeriod(this.value,null)" style="max-width:110px">
        <option value="">month/year…</option>
        ${getAvailableYears().map(y=>`<option value="year:${y}">${y}</option>`).join('')}
        ${getAvailableMonths().map(ym=>{ const [yr,mo]=ym.split('-'); const mn=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][parseInt(mo)-1]; return `<option value="month:${ym}">${mn} ${yr}</option>`; }).join('')}
      </select>
    </div>
    <div class="p6-wcard" id="p6Card">
      <div class="p6-wc-glow"></div>
      <div class="p6-wc-top">
        <div class="p6-wc-logo">STATIFY</div>
        <div class="p6-wc-period" id="p6CardPeriod">6 MONTHS</div>
      </div>
      <div id="p6CardInner"></div>
    </div>
    <div class="p6-export-bar">
      <span class="p6-export-label">SIZE</span>
      <button class="p6-fmt-btn active" onclick="p6SetSize('IG Story',this)">IG Story</button>
      <button class="p6-fmt-btn" onclick="p6SetSize('Twitter',this)">Twitter</button>
      <button class="p6-fmt-btn" onclick="p6SetSize('Square',this)">Square</button>
      <span class="p6-export-label" style="margin-left:6px">FMT</span>
      <select class="p6-fmt-select" id="p6FmtSelect"><option>PNG</option><option>JPEG</option><option>WEBP</option></select>
      <button class="p6-exp-btn" onclick="p6ExportCard()">↓ SAVE</button>
    </div>
    <div style="font-size:.65rem;color:var(--muted);font-family:var(--mono);margin-top:4px">IG Story: 1080×1920 · Twitter: 1200×675 · Square: 1080×1080</div>
  </div>
</div>`;

    // Expose handlers to window scope
    window.p6SelectCard = function(name, btn) {
      activeCard = name;
      document.querySelectorAll('.p6-ct-item').forEach(x=>x.classList.remove('active'));
      btn.classList.add('active');
      rebuildCard();
    };
    window.p6SetPeriod = function(p, btn) {
      if (!p) return;
      activePeriod = p;
      document.querySelectorAll('.p6-ttog').forEach(x=>x.classList.remove('active'));
      if (btn) { btn.classList.add('active'); const sel=document.getElementById('p6MonthSel'); if(sel) sel.value=''; }
      rebuildCard();
    };
    window.p6SetSize = function(s, btn) {
      activeSize = s;
      document.querySelectorAll('.p6-fmt-btn').forEach(x=>x.classList.remove('active'));
      btn.classList.add('active');
    };
    window.p6ExportCard = function() {
      const card = document.getElementById('p6Card');
      if (!card) return;
      const fmt = document.getElementById('p6FmtSelect')?.value || 'PNG';
      const sizes = {'IG Story':[1080,1920],'Twitter':[1200,675],'Square':[1080,1080]};
      const [w,h] = sizes[activeSize]||[1080,1080];
      if (typeof html2canvas === 'undefined') { alert('html2canvas not loaded — export requires the full Statify app.'); return; }
      html2canvas(card, {scale:2,backgroundColor:'#111',width:card.offsetWidth,height:card.offsetHeight,windowWidth:card.offsetWidth,windowHeight:card.offsetHeight,letterRendering:true}).then(canvas=>{
        const mime = fmt==='JPEG'?'image/jpeg':fmt==='WEBP'?'image/webp':'image/png';
        const q = fmt==='JPEG'?.92:fmt==='WEBP'?.85:1;
        const url = canvas.toDataURL(mime,q);
        const a = document.createElement('a'); a.href=url; a.download=`statify-card-${activeCard.replace(/\s/g,'-').toLowerCase()}.${fmt.toLowerCase()}`; a.click();
      });
    };

    rebuildCard();
  }

  /* ── F2: POSTER GENERATOR ── */
  const P6_POSTER_STYLES = ['Vintage','Modern','Neon','Newspaper','Concert Ticket','Cosmic','Vinyl Sleeve','Terminal'];

  function p6BuildPoster(artists, tracks, stats, style) {
    const a = artists.map(x=>x[0]);
    const h1 = a[0]||'—'; const h2 = a[1]||''; const h3 = [a[2],a[3]].filter(Boolean).join(' · ');
    const sm = a.slice(4,8).join(' · ');
    const year = new Date().getFullYear();

    switch(style) {
      case 'Modern':
        return `<div class="p6-poster p6-p-modern">
  <div class="p6-m-bar"><div class="p6-m-ey">Statify · ${year}</div><div class="p6-m-title">Your Year In Music</div></div>
  <div><div class="p6-m-h1">${h1.toUpperCase().replace(' ','<br>')}</div><div class="p6-m-rule"></div><div class="p6-m-h2">${h2.toUpperCase()}</div><div class="p6-m-rule"></div><div class="p6-m-h3">${h3}</div><div class="p6-m-rule"></div><div class="p6-m-sm">${sm}</div></div>
  <div class="p6-m-foot">Statify · Local · Private Analytics</div>
</div>`;
      case 'Neon':
        return `<div class="p6-poster p6-p-neon">
  <div class="p6-n-scan"></div>
  <div class="p6-n-inner">
    <div class="p6-n-ey">Statify · Your ${year}</div>
    <div><div class="p6-n-h1">${h1.toUpperCase().replace(' ','<br>')}</div><div class="p6-n-rule"></div><div class="p6-n-h2">${h2.toUpperCase()}</div><div class="p6-n-rule"></div><div class="p6-n-h3">${h3.toUpperCase()}</div><div class="p6-n-rule"></div><div class="p6-n-sm">${sm}</div></div>
    <div class="p6-n-foot">Statify · Private · Local</div>
  </div>
</div>`;
      case 'Newspaper':
        return `<div class="p6-poster p6-p-news">
  <div class="p6-nw-banner"><div class="p6-nw-pub">The Statify Gazette</div><div class="p6-nw-date">Vol. I · ${year}</div></div>
  <div class="p6-nw-headline">${h1.toUpperCase()} DOMINATES</div>
  <div class="p6-nw-deck">${h1} commands ${Math.round((artists[0]?.[1]||0)/Math.max(1,stats.totalStreams)*100)}% of all streams this year</div>
  <div class="p6-nw-cols">
    <div class="p6-nw-body">${h2} emerged as close second. ${h3.split('·')[0]||''} rounded out a fiercely competitive top three.</div>
    <div class="p6-nw-col-r p6-nw-body">Artists ${sm.split('·').slice(0,2).join(',')} filled out the supporting cast. Skip rate: ${stats.skipRate}%. Peak: ${stats.peakHour}.</div>
  </div>
  <div class="p6-nw-foot">Statify Private Analytics · All Data Local</div>
</div>`;
      case 'Concert Ticket':
        return `<div class="p6-poster p6-p-ticket">
  <div class="p6-tk-stub"><div class="p6-tk-rot">ADMIT ONE · STATIFY</div></div>
  <div class="p6-tk-inner">
    <div><div class="p6-tk-pres">Statify Presents</div><div class="p6-tk-eve">An Evening With</div><div class="p6-tk-h1">${h1.toUpperCase().replace(' ','<br>')}</div><div class="p6-tk-h2">Feat. ${h2}</div><div class="p6-tk-h3">& ${h3}</div></div>
    <div><div class="p6-tk-info"><div><div class="p6-tk-il">STREAMS</div><div class="p6-tk-iv">${stats.totalStreams.toLocaleString()}</div></div><div><div class="p6-tk-il">HOURS</div><div class="p6-tk-iv">${stats.hours}H</div></div><div><div class="p6-tk-il">YEAR</div><div class="p6-tk-iv">${year}</div></div><div><div class="p6-tk-il">PEAK</div><div class="p6-tk-iv">${stats.peakHour}</div></div></div>
    <div class="p6-tk-bc">${[12,9,12,7,11,12,8,12,10,12,7,12,11,9,12].map(h=>`<div class="p6-tk-b" style="width:${Math.random()>.5?2:1}px;height:${h}px"></div>`).join('')}</div></div>
  </div>
</div>`;
      case 'Cosmic':
        return `<div class="p6-poster p6-p-cosmic">
  <div class="p6-co-stars">${Array.from({length:9},(_,i)=>`<div class="p6-co-star" style="top:${[12,7,28,55,70,4,42,85,20][i]}%;left:${[18,68,82,8,72,42,52,30,55][i]}%;opacity:${[.7,.5,.8,.4,.6,.7,.3,.5,.4][i]}"></div>`).join('')}</div>
  <div class="p6-co-inner">
    <div class="p6-co-top">✦ Statify · Your ${year} ✦</div>
    <div><div class="p6-co-orbit"><div class="p6-co-sym">♪</div></div><div class="p6-co-line" style="margin-top:7px"></div><div class="p6-co-h1">${h1.replace(' ','<br>')}</div><div class="p6-co-line"></div><div class="p6-co-h2">${h2}</div><div class="p6-co-h3">${h3}</div><div class="p6-co-sm" style="margin-top:2px">${sm}</div></div>
    <div class="p6-co-foot">Private Listening · Statify</div>
  </div>
</div>`;
      case 'Vinyl Sleeve':
        return `<div class="p6-poster p6-p-vinyl">
  <div class="p6-vn-top"><div class="p6-vn-lbl">Statify Rec.</div><div class="p6-vn-cat">SF-${year}-01</div></div>
  <div class="p6-vn-disc"><div class="p6-vn-center"><div class="p6-vn-ct">STAT<br>IFY</div></div></div>
  <div class="p6-vn-h1">${h1}</div><div class="p6-vn-h2">Your ${year} in Music</div><div class="p6-vn-rule"></div>
  ${[h2,h3.split('·')[0],a[4]||'',a[5]||''].filter(Boolean).map((ar,i)=>`<div class="p6-vn-track"><div class="p6-vn-tn">${['A1','A2','B1','B2'][i]}</div><div class="p6-vn-tt">${ar.trim()}</div></div>`).join('')}
  <div class="p6-vn-foot"><span>℗ ${year} Statify</span><span>Private Use Only</span></div>
</div>`;
      case 'Terminal':
        const barChars = ['█','███','█████','███████','█████████'];
        return `<div class="p6-poster p6-p-term">
  <div class="p6-t-bar"><div class="p6-t-dot" style="background:#e05555"></div><div class="p6-t-dot" style="background:#f5a623"></div><div class="p6-t-dot" style="background:#1DB954"></div><div class="p6-t-bar-title">statify — report ${year}</div></div>
  <div class="p6-t-body">
    <span class="p6-tl"><span class="p6-t-prompt">$</span> <span class="p6-t-cmd">statify report --year ${year}</span></span>
    <span class="p6-tl p6-t-comment"># analyzing streams...</span>
    <span class="p6-tl p6-t-dim">────────────────────</span>
    <span class="p6-tl"><span class="p6-t-key">TOP_ARTIST</span> <span class="p6-t-str">"${h1}"</span></span>
    <span class="p6-tl"><span class="p6-t-key">STREAMS</span>    <span class="p6-t-num">${stats.totalStreams}</span></span>
    <span class="p6-tl"><span class="p6-t-key">HOURS</span>      <span class="p6-t-num">${stats.hours}</span></span>
    <span class="p6-tl p6-t-dim">────────────────────</span>
    ${artists.slice(0,5).map((ar,i)=>`<span class="p6-tl"><span class="p6-t-num">0${i+1}</span> <span class="p6-t-${i===0?'head':'out'}">${ar[0].slice(0,12).padEnd(12)}</span><span class="p6-t-green">${barChars[4-i]||'█'}</span></span>`).join('')}
    <span class="p6-tl p6-t-dim">────────────────────</span>
    <span class="p6-tl"><span class="p6-t-key">PEAK_HOUR</span>  <span class="p6-t-num">${stats.peakHour}</span></span>
    <span class="p6-tl p6-t-dim">────────────────────</span>
    <span class="p6-tl"><span class="p6-t-green">✓</span> <span class="p6-t-out">export → report.png</span></span>
    <span class="p6-tl"><span class="p6-t-prompt">$</span> <span class="p6-t-cursor"></span></span>
  </div>
</div>`;
      default: // Vintage
        return `<div class="p6-poster p6-p-vintage">
  <div class="p6-v-inner">
    <div class="p6-v-top">Statify · Your ${year} · Private</div>
    <div><div class="p6-v-dots">✦ ✦ ✦</div><div class="p6-v-h1">${h1.toUpperCase()}</div><div class="p6-v-dots">· · ·</div><div class="p6-v-h2">${h2}</div><div class="p6-v-dots">·</div><div class="p6-v-h3">${h3}</div><div class="p6-v-sm">${sm}</div></div>
    <div class="p6-v-foot">Statify Private Listening Report</div>
  </div>
</div>`;
    }
  }

  function p6RenderPoster() {
    const el = document.getElementById('p6PosterContent');
    if (!el) return;
    const streams = p6S();
    if (!streams.length) { el.innerHTML='<div style="color:var(--muted);font-size:.8rem">No data.</div>'; return; }

    let activeStyle = 'Vintage';
    let activePeriod = 'all';

    const allStats = p6Stats(streams);
    const allArtists = allStats.topArtists;
    const allTracks = allStats.topTracks;

    const styleDescs = {
      'Vintage':'Sepia paper · Playfair italic · decorative border · ornamental dividers',
      'Modern':'White bg · bold mono · strict typographic grid · zero decoration',
      'Neon':'Near-black · green/blue/amber hierarchy · scanline overlay',
      'Newspaper':'Broadsheet · Playfair serif · column grid · article-style copy',
      'Concert Ticket':'Red · dashed perforation stub · barcode · gold accent',
      'Cosmic':'Deep black · gold accents · starfield · orbital ring · Playfair',
      'Vinyl Sleeve':'Dark sleeve · grooved vinyl disc · gold center label · A/B tracklist',
      'Terminal':'Black bg · Space Mono · syntax colors · ASCII bars · blinking cursor'
    };

    function rebuildPoster() {
      const filtered = p6FilterPeriod(streams, activePeriod);
      const stats = p6Stats(filtered);
      document.getElementById('p6PosterEl').innerHTML = p6BuildPoster(stats.topArtists, stats.topTracks, stats, activeStyle);
      document.getElementById('p6PosterDesc').textContent = styleDescs[activeStyle]||'';
      document.getElementById('p6PosterStyleName').textContent = activeStyle;
      // Bug 3 fix: inject stats into info panel
      const descEl = document.getElementById('p6PosterDesc');
      if (descEl && stats) {
        const topArtist = stats.topArtists?.[0]?.[0] || '—';
        const totalStreams = stats.totalStreams || 0;
        const totalHours = stats.hours || 0;
        const peakHour = stats.peakHour !== undefined ? stats.peakHour : '—';
        descEl.innerHTML = `<span style="color:var(--text2)">${styleDescs[activeStyle]||''}</span>
          <div style="margin-top:10px;display:flex;flex-direction:column;gap:4px;font-family:var(--mono);font-size:.6rem;color:var(--text2)">
            <div>🎤 <b style="color:var(--text)">${escHtml(topArtist)}</b> · top artist</div>
            <div>🎵 <b style="color:var(--text)">${totalStreams.toLocaleString()}</b> streams</div>
            <div>⏱ <b style="color:var(--text)">${totalHours.toLocaleString()}</b> hours</div>
            <div>🕐 Peak hour: <b style="color:var(--text)">${peakHour}:00</b></div>
</div>`;
      }
    }

    el.innerHTML = `
<div class="p6-poster-nav">${P6_POSTER_STYLES.map(s=>`<button class="p6-pnav-btn${s==='Vintage'?' active':''}" onclick="p6SetStyle('${s}',this)">${s}</button>`).join('')}</div>
<div class="p6-period-row">
  <span style="font-family:var(--mono);font-size:.58rem;color:var(--muted)">PERIOD</span>
  <select class="p6-fmt-select" id="p6PosterPeriod" onchange="p6SetPosterPeriod(this.value)">
    <option value="all">All Time</option>
    <option value="1y">${new Date().getFullYear()}</option>
    <option value="6m">Last 6 Months</option>
    <option value="1m">Last Month</option>
  </select>
  <button class="p6-exp-btn" onclick="p6ExportPoster()">↓ EXPORT PNG</button>
  <select class="p6-fmt-select" id="p6PosterFmt"><option>PNG</option><option>JPEG</option><option>WEBP</option></select>
</div>
<div class="p6-poster-stage rv">
  <div class="p6-poster-canvas" id="p6PosterEl"></div>
  <div class="p6-poster-info">
    <div class="p6-poster-info-title" id="p6PosterStyleName">Vintage</div>
    <div class="p6-poster-info-desc" id="p6PosterDesc">${styleDescs['Vintage']}</div>
    <div style="font-size:.7rem;color:var(--muted);font-family:var(--mono)">A3 Print: 2480×3508 · IG Story: 1080×1920 · Square: 1080×1080</div>
  </div>
</div>`;

    window.p6SetStyle = function(s, btn) {
      activeStyle = s;
      document.querySelectorAll('.p6-pnav-btn').forEach(x=>x.classList.remove('active'));
      btn.classList.add('active');
      rebuildPoster();
    };
    window.p6SetPosterPeriod = function(p) {
      activePeriod = p;
      rebuildPoster();
    };
    window.p6ExportPoster = function() {
      const poster = document.getElementById('p6PosterEl')?.firstElementChild;
      if (!poster) return;
      const fmt = document.getElementById('p6PosterFmt')?.value || 'PNG';
      if (typeof html2canvas === 'undefined') { alert('html2canvas not loaded — export requires the full Statify app.'); return; }
      const _origMargin = poster.style.margin;
      poster.style.margin = '0';
      html2canvas(poster, {scale:4, backgroundColor:null, useCORS:true, windowWidth:poster.scrollWidth, windowHeight:poster.scrollHeight, onclone:(clonedDoc)=>{ const cs=getComputedStyle(document.documentElement); const root=clonedDoc.documentElement; ['--g','--g2','--bg','--s1','--s2','--s3','--text','--text2','--muted','--border'].forEach(p=>{ root.style.setProperty(p,cs.getPropertyValue(p).trim()); }); }}).then(canvas=>{
        poster.style.margin = _origMargin;
        const mime = fmt==='JPEG'?'image/jpeg':fmt==='WEBP'?'image/webp':'image/png';
        const q = fmt==='JPEG'?.92:fmt==='WEBP'?.85:1;
        const url = canvas.toDataURL(mime,q);
        const a = document.createElement('a'); a.href=url; a.download=`statify-poster-${activeStyle.replace(/\s/g,'-').toLowerCase()}.${fmt.toLowerCase()}`; a.click();
      });
    };

    setTimeout(rebuildPoster, 0);
  }

  /* ── Patch render() to call initPhase6 ── */
  (function(){
    const _orig=render;
    render=function(demo){ _orig(demo); setTimeout(initPhase6,800); };
  })();

  /* ── Hide phase6 on goHome ── */
  (function(){
    const _orig=goHome;
    goHome=function(){ _orig(); const w=document.getElementById('phase6-wrap'); if(w) w.style.display='none'; };
  })();
