  /* ══════════════════════════════════════════
     PHASE 10 — YT DEEP FEATURES
  ══════════════════════════════════════════ */
  (function(){

  /* ── helpers ── */
  function fN(n){ if(n>=1e6) return (n/1e6).toFixed(1)+'M'; if(n>=1e3) return (n/1e3).toFixed(1)+'K'; return String(n); }
  function accentColor(v){ return v>75?'var(--g)':v>45?'var(--amber)':'var(--muted)'; }

  /* ── INIT ── */
  function initPhase10(){
    const wrap = document.getElementById('phase10-wrap');
    if(!wrap) return;
    // Only show on YT mode
    if(typeof isYT !== 'undefined' && !isYT){ wrap.style.display='none'; return; }
    wrap.style.display='';
    if(typeof ScrollTrigger !== 'undefined') debouncedSTRefresh();
    buildWatchTime();
    buildRabbitHoles();
    buildSpiral();
    buildChannelLoyalty();
    buildGhostTimeline();
    buildDurationTrend();
    buildRewatchTracker();
  }

  /* ── 01: WATCH TIME ESTIMATE ── */
  function buildWatchTime(){
    const el = document.getElementById('p10WatchStats');
    if(!el) return;
    // Compute from streams data
    const S = (typeof window.S !== "undefined" && window.S && window.S.length) ? window.S : [];
    const n = S.length;
    if(!n){ el.innerHTML='<p style="color:var(--muted);font-family:var(--mono);font-size:.7rem">No data</p>'; return; }

    // unique videos
    const vidCounts = {};
    S.forEach(x=>{ const k=x.track||x.title||''; if(k) vidCounts[k]=(vidCounts[k]||0)+1; });
    const uniqueVids = Object.keys(vidCounts).length;

    // estimate: use actual duration data if available, otherwise estimate per channel
    let avgMin = 12;
    const durEntries = S.filter(x => x.durationMs || x.duration_ms || x.duration).map(x => x.durationMs || x.duration_ms || x.duration || 0);
    if (durEntries.length > S.length * 0.1) {
      const sumDur = durEntries.reduce((a,b) => a + b, 0);
      avgMin = Math.round(sumDur / durEntries.length / 60000) || 12;
    }
    const avgMinDisplay = avgMin;
    const totalMin = n * avgMin;
    const totalHours = Math.round(totalMin/60);
    const days = (totalHours/24).toFixed(1);

    // active days
    const daySet = new Set(S.map(x=>(x.ts||x.date||'').slice(0,10)));
    const activeDays = daySet.size||1;
    const avgPerDay = (totalHours/activeDays).toFixed(1);

    el.innerHTML = `
      <div class="p10-sc"><div class="p10-sc-ico">▶</div><div class="p10-sc-lbl">TOTAL WATCH TIME</div><div class="p10-sc-val col-r">${fN(totalHours)}</div><div class="p10-sc-sub">estimated hours</div></div>
      <div class="p10-sc"><div class="p10-sc-ico">📅</div><div class="p10-sc-lbl">AVG PER DAY</div><div class="p10-sc-val col-a">${avgPerDay}h</div><div class="p10-sc-sub">over ${fN(activeDays)} active days</div></div>
      <div class="p10-sc"><div class="p10-sc-ico">🎬</div><div class="p10-sc-lbl">VIDEOS TRACKED</div><div class="p10-sc-val col-b">${fN(uniqueVids)}</div><div class="p10-sc-sub">unique titles</div></div>
      <div class="p10-sc"><div class="p10-sc-ico">⏱</div><div class="p10-sc-lbl">AVG VIDEO LENGTH</div><div class="p10-sc-val col-p">${avgMin}m</div><div class="p10-sc-sub">estimated average</div></div>
      <div class="p10-sc"><div class="p10-sc-ico">📆</div><div class="p10-sc-lbl">EQUIV. DAYS</div><div class="p10-sc-val" style="color:var(--green)">${days}</div><div class="p10-sc-sub">days of your life</div></div>
    `;
  }

  /* ── 02: RABBIT HOLE DETECTOR ── */
  function buildRabbitHoles(){
    const el = document.getElementById('p10RabbitList');
    if(!el) return;
    const S = (typeof window.S !== "undefined" && window.S && window.S.length) ? window.S : [];
    if(!S.length){ el.innerHTML='<p style="color:var(--muted);font-family:var(--mono);font-size:.7rem">No data</p>'; return; }

    // Sort by timestamp, find chains of different channels within 30-min windows
    const sorted = [...S].filter(x=>x.ts||x.date).sort((a,b)=>{
      const ta=new Date(a.ts||a.date).getTime(), tb=new Date(b.ts||b.date).getTime();
      return ta-tb;
    });

    const holes = [];
    let i=0;
    while(i<sorted.length){
      const chain=[sorted[i]];
      let j=i+1;
      while(j<sorted.length){
        const prev=new Date(sorted[j-1].ts||sorted[j-1].date).getTime();
        const curr=new Date(sorted[j].ts||sorted[j].date).getTime();
        const diffMin=(curr-prev)/60000;
        const prevCh=sorted[j-1].artist||sorted[j-1].channel||'';
        const currCh=sorted[j].artist||sorted[j].channel||'';
        if(diffMin<=30 && currCh && prevCh && currCh!==prevCh) { chain.push(sorted[j]); j++; }
        else break;
      }
      if(chain.length>=3){
        const channels=new Set(chain.map(x=>x.artist||x.channel||'?'));
        const dateStr=new Date(chain[0].ts||chain[0].date).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
        holes.push({chain,channels:channels.size,date:dateStr,totalMin:chain.length*10});
      }
      i=j>i+1?j:i+1;
    }

    holes.sort((a,b)=>b.totalMin-a.totalMin);
    const top5=holes.slice(0,5);

    if(!top5.length){
      // Fallback demo data
      el.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:180px;font-family:var(--mono);font-size:.7rem;color:var(--muted);text-align:center;flex-direction:column;gap:8px"><div>No rabbit holes detected in your watch history.</div><div style="font-size:.6rem;opacity:.6">Sessions are rabbit holes when ≥3 videos watched within 20 min of each other.</div></div>';
      return;
    }

    el.innerHTML = top5.map((h,idx)=>`
      <div class="p10-chain-wrap">
        <div class="p10-chain-meta">#${idx+1} · <span>${h.date}</span> · ${h.channels} channels · <span>~${h.totalMin}m total</span></div>
        <div class="p10-chain">
          ${h.chain.slice(0,5).map((v,vi)=>`
            ${vi>0?'<div class="p10-chain-arrow">→</div>':''}
            <div class="p10-chain-node ${vi===0?'origin':''}">
              <div class="p10-chain-node-title">${(v.track||v.title||'Unknown').slice(0,24)}</div>
              <div class="p10-chain-node-ch">${(v.artist||v.channel||'?').slice(0,18)}</div>
            </div>
          `).join('')}
          <div class="p10-chain-total">~${h.totalMin}m</div>
        </div>
      </div>
    `).join('');
  }

  function buildDemoRabbitHoles(){
    const demos=[
      {n:1,date:'Mar 12 2024',ch:4,total:'1h 19m',nodes:[{t:'How Black Holes Work',c:'Kurzgesagt',m:'22m'},{t:'Neutron Stars',c:'PBS Space Time',m:'18m'},{t:'Dark Matter',c:'Veritasium',m:'24m'},{t:'Fermi Paradox',c:'RealLifeLore',m:'15m'}]},
      {n:2,date:'Jan 5 2024',ch:3,total:'59m',nodes:[{t:'Making Real Ramen',c:'Joshua Weissman',m:'19m'},{t:'Perfect Tonkotsu',c:'Way of Ramen',m:'28m'},{t:'Japanese Broth Science',c:'Adam Ragusea',m:'12m'}]},
      {n:3,date:'Nov 18 2023',ch:3,total:'54m',nodes:[{t:'CSS Grid in 20min',c:'Kevin Powell',m:'21m'},{t:'CSS is Actually Good',c:'Fireship',m:'18m'},{t:'Stop Using Tailwind',c:'Theo',m:'15m'}]},
    ];
    return demos.map(h=>`
      <div class="p10-chain-wrap">
        <div class="p10-chain-meta">#${h.n} · <span>${h.date}</span> · ${h.ch} channels · <span>${h.total} total</span></div>
        <div class="p10-chain">
          ${h.nodes.map((nd,vi)=>`
            ${vi>0?'<div class="p10-chain-arrow">→</div>':''}
            <div class="p10-chain-node ${vi===0?'origin':''}">
              <div class="p10-chain-node-title">${nd.t}</div>
              <div class="p10-chain-node-ch">${nd.c}</div>
              <div class="p10-chain-node-t">${nd.m}</div>
            </div>
          `).join('')}
          <div class="p10-chain-total">${h.total}</div>
        </div>
      </div>
    `).join('');
  }

  /* ── 03: SPIRAL DEPTH SCORE ── */
  function buildSpiral(){
    const ringWrap = document.getElementById('p10SpiralRingWrap');
    const chartEl = document.getElementById('p10SpiralChart');
    if(!ringWrap||!chartEl) return;

    // Compute sessions from watch history (gap > 20min = new session)
    const _S = (window.S||[]).filter(x=>x.ts||x.endTime||x.watchedAt).sort((a,b)=>new Date(a.ts||a.endTime||a.watchedAt)-new Date(b.ts||b.endTime||b.watchedAt));
    const GAP_MS = SESSION_GAP_MS;
    const sessions = [];
    let cur = null;
    _S.forEach(x => {
      const t = new Date(x.ts||x.endTime||x.watchedAt).getTime();
      if(!cur || t - cur.lastT > GAP_MS) { cur = {items:[],lastT:t,month:(x.ts||x.endTime||x.watchedAt||'').slice(0,7)}; sessions.push(cur); }
      cur.items.push(x); cur.lastT = t;
    });
    const multiSessions = sessions.filter(s=>s.items.length>=3);

    if(!multiSessions.length){
      ringWrap.innerHTML = '<div style="font-family:var(--mono);font-size:.7rem;color:var(--muted);padding:20px;text-align:center">No spiral sessions found in your watch history.</div>';
      if(window._p10SpiralChart){ window._p10SpiralChart.destroy(); }
      return;
    }

    const avgHops = +(multiSessions.reduce((a,s)=>a+new Set(s.items.map(x=>x.artist||x.channel||'?')).size,0)/multiSessions.length).toFixed(1);
    const pct = Math.min(100,(avgHops/6)*100);
    const circumference = 2*Math.PI*46;
    const offset = circumference*(1-pct/100);

    // Monthly hop counts
    const monthlyHops = {};
    multiSessions.forEach(s=>{ const m=s.month; const hops=new Set(s.items.map(x=>x.artist||x.channel||'?')).size; if(!monthlyHops[m]||hops>monthlyHops[m]) monthlyHops[m]=hops; });
    const monthEntries = Object.entries(monthlyHops).sort().slice(-6);

    const topSessions = multiSessions.sort((a,b)=>b.items.length-a.items.length).slice(0,5);
    const maxH = Math.max(1,...topSessions.map(s=>new Set(s.items.map(x=>x.artist||x.channel||'?')).size));

    ringWrap.innerHTML = `
      <div class="p10-ring-wrap">
        <div class="p10-ring">
          <svg viewBox="0 0 110 110"><circle cx="55" cy="55" r="46" fill="none" stroke="var(--s3)" stroke-width="9"/>
          <circle cx="55" cy="55" r="46" fill="none" stroke="var(--g)" stroke-width="9" stroke-dasharray="${circumference.toFixed(0)}" stroke-dashoffset="${offset.toFixed(0)}" stroke-linecap="round" style="transition:stroke-dashoffset 1.2s cubic-bezier(.22,1,.36,1)"/></svg>
          <div class="p10-ring-val"><span class="p10-ring-num">${avgHops}</span><span class="p10-ring-unit">AVG HOPS</span></div>
        </div>
        <div class="p10-ring-lbl">SPIRAL DEPTH</div>
      </div>
      <div style="flex:1;min-width:140px">
        <div class="p10-bc">
          ${topSessions.map(s=>{const hops=new Set(s.items.map(x=>x.artist||x.channel||'?')).size;const pct=Math.round(hops/maxH*100);const label=s.month||'—';return `<div class="p10-br"><div class="p10-bl">${label}</div><div class="p10-bt"><div class="p10-bf" style="width:${pct}%"></div></div><div class="p10-bv">${hops} hops</div></div>`;}).join('')}
        </div>
      </div>
    `;

    const months = monthEntries.map(([m])=>m.slice(0,7));
    const hopsData = monthEntries.map(([,h])=>h);
    if(window._p10SpiralChart){ window._p10SpiralChart.destroy(); }
    window._p10SpiralChart = new Chart(chartEl,{
      type:'line',
      data:{labels:months,datasets:[{data:hopsData,borderColor:'#FF0000',backgroundColor:'rgba(255,0,0,.09)',tension:.42,fill:true,pointRadius:4,pointBackgroundColor:'#FF0000',pointBorderColor:'#0a0a0a',pointBorderWidth:2}]},
      options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{backgroundColor:'#181414',borderColor:'#362828',borderWidth:1,titleColor:'#705050',bodyColor:'#f5f0f0',titleFont:{family:'Space Mono',size:9},bodyFont:{family:'Space Mono',size:10},callbacks:{label:ctx=>`${ctx.parsed.y} hops`}}},scales:{x:{grid:{color:'#2a2020'},ticks:{color:'#705050',font:{family:'Space Mono',size:9}}},y:{grid:{color:'#2a2020'},min:0,max:6,ticks:{stepSize:1,color:'#705050',font:{family:'Space Mono',size:9}}}}}
    });
  }

  /* ── 04: CHANNEL LOYALTY SCORE ── */
  function buildChannelLoyalty(){
    const el = document.getElementById('p10LoyGrid');
    if(!el) return;
    const S = (typeof window.S !== "undefined" && window.S && window.S.length) ? window.S : [];
    if(!S.length){ el.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:160px;font-family:var(--mono);font-size:.7rem;color:var(--muted);text-align:center">Upload your YouTube watch history to see channel loyalty.</div>'; return; }

    // channel → videos, plays, month-set
    const chMap = {};
    S.forEach(x=>{
      const ch = x.artist||x.channel||'';
      const vid = x.track||x.title||'';
      const mo = (x.ts||x.date||'').slice(0,7);
      if(!ch) return;
      if(!chMap[ch]) chMap[ch]={vids:new Set(),plays:0,months:new Set()};
      if(vid) chMap[ch].vids.add(vid);
      chMap[ch].plays++;
      if(mo) chMap[ch].months.add(mo);
    });

    // score = (plays/maxPlays)*100, comfort = 3+ vids, 5+ plays, 4+ months
    const entries = Object.entries(chMap).map(([ch,d])=>({ch,vids:d.vids.size,plays:d.plays,months:d.months.size}));
    entries.sort((a,b)=>b.plays-a.plays);
    const maxPlays = entries[0]?.plays||1;
    const top8 = entries.slice(0,8);

    el.innerHTML = top8.map(e=>{
      const score = Math.round((e.plays/maxPlays)*100);
      const isComfort = e.vids>=3 && e.plays>=5 && e.months>=4;
      const scoreColor = accentColor(score);
      return `
        <div class="p10-loy-card ${isComfort?'comfort':''}">
          <div class="p10-loy-ch">${e.ch}</div>
          <div class="p10-loy-score" style="color:${scoreColor}">★ ${score} loyalty</div>
          <div class="p10-loy-stats">
            <div class="p10-loy-stat">videos watched <span>${e.vids}</span></div>
            <div class="p10-loy-stat">total plays <span>${e.plays}</span></div>
            <div class="p10-loy-stat">active span <span>${e.months} months</span></div>
          </div>
        </div>`;
    }).join('');
  }

  function buildDemoLoyalty(){
    const demo=[{ch:'Kurzgesagt',s:94,c:true,v:34,p:78,m:26},{ch:'Fireship',s:91,c:true,v:41,p:89,m:18},{ch:'Veritasium',s:87,c:true,v:28,p:51,m:22},{ch:'Kevin Powell',s:73,c:true,v:19,p:31,m:14},{ch:'3Blue1Brown',s:71,c:true,v:16,p:24,m:17},{ch:'Mark Rober',s:42,c:false,v:12,p:16,m:9}];
    return demo.map(e=>`
      <div class="p10-loy-card ${e.c?'comfort':''}">
        <div class="p10-loy-ch">${e.ch}</div>
        <div class="p10-loy-score" style="color:${accentColor(e.s)}">★ ${e.s} loyalty</div>
        <div class="p10-loy-stats">
          <div class="p10-loy-stat">videos watched <span>${e.v}</span></div>
          <div class="p10-loy-stat">total plays <span>${e.p}</span></div>
          <div class="p10-loy-stat">active span <span>${e.m} months</span></div>
        </div>
      </div>`).join('');
  }

  /* ── 05: GHOST SUB TIMELINE ── */
  function buildGhostTimeline(){
    const el = document.getElementById('p10GhostList');
    if(!el) return;

    const _subs = (typeof ytSubscriptions !== 'undefined' ? ytSubscriptions : []);
    const _S    = (window.S||[]);

    if(!_subs.length){
      el.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:160px;font-family:var(--mono);font-size:.7rem;color:var(--muted);text-align:center">Upload your YouTube subscriptions.csv to see ghost subs.</div>';
      return;
    }

    // Build first-watch timestamp per channel from watch history
    const firstWatch = {};
    _S.forEach(x => {
      const ch = (x.artist||x.channel||'').toLowerCase().trim();
      const t  = new Date(x.ts||x.endTime||x.watchedAt||0).getTime();
      if(ch && t > 0 && (!firstWatch[ch] || t < firstWatch[ch])) firstWatch[ch] = t;
    });

    // Build ghost entries: subs where channel was never watched
    const ghosts = _subs.map(s => {
      const ch   = (s.name||'').trim();
      const chLo = ch.toLowerCase();
      const fw   = firstWatch[chLo];
      return { ch, fw: fw || null };
    }).filter(x => !x.fw); // ghost = subscribed but never watched

    // Also build "late starter" entries: subbed but first watch was much later
    const lateStarters = _subs.map(s => {
      const ch   = (s.name||'').trim();
      const chLo = ch.toLowerCase();
      const fw   = firstWatch[chLo];
      if(!fw) return null;
      const fwDate = new Date(fw);
      return { ch, firstWatch: fwDate };
    }).filter(Boolean).sort((a,b) => b.firstWatch - a.firstWatch).slice(0, 5);

    if(!ghosts.length && !lateStarters.length){
      el.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:160px;font-family:var(--mono);font-size:.7rem;color:var(--muted);text-align:center">No ghost subs found — you watch everything you subscribe to!</div>';
      return;
    }

    const display = ghosts.length ? ghosts.slice(0,8) : lateStarters;
    const maxMs   = lateStarters.length ? (lateStarters[0].firstWatch.getTime() - new Date(_subs[0]?.date||Date.now()).getTime()) : 1;

    el.innerHTML = display.map((d,i) => {
      const pct  = Math.round(100 - (i / Math.max(display.length-1,1)) * 80);
      const col  = pct > 70 ? 'var(--g)' : pct > 40 ? 'var(--blue)' : 'var(--muted2)';
      const label = d.firstWatch
        ? d.firstWatch.toLocaleDateString('en-US',{month:'short',year:'numeric'})
        : 'never watched';
      return `
      <div class="p10-tl-row">
        <div class="p10-tl-left">
          <div class="p10-tl-ch">${d.ch}</div>
          <div class="p10-tl-dates">
            <div class="p10-tl-date">first watch <span>${label}</span></div>
          </div>
        </div>
        <div class="p10-tl-right">
          <div class="p10-tl-bar-wrap"><div class="p10-tl-bar" style="width:${pct}%;background:${col}"></div></div>
          <div class="p10-tl-val" style="color:${col}">${d.firstWatch ? '' : '👻'}</div>
        </div>
      </div>`;
    }).join('');
  }

  /* ── 06: VIDEO LENGTH PREFERENCE TREND ── */
  function buildDurationTrend(){
    const chartEl = document.getElementById('p10DurChart');
    const trendEl = document.getElementById('p10DurTrend');
    if(!chartEl) return;

    const _S = (typeof S !== 'undefined' && S && S.length) ? S : [];
    let monthDur = {};
    if(_S.length){
      _S.forEach(x=>{
        const mo=(x.ts||x.date||'').slice(0,7);
        if(!mo) return;
        if(!monthDur[mo]) monthDur[mo]={total:0,count:0,shorts:0};
        monthDur[mo].total+=12;
        monthDur[mo].count++;
        if((x.track||x.title||'').toLowerCase().includes('#short')) monthDur[mo].shorts++;
      });
    }

    let months, durData, shortsData;
    const moKeys = Object.keys(monthDur).sort().slice(-12);
    if(moKeys.length >= 3){
      months = moKeys.map(k=>{ const [y,m]=k.split('-'); return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][parseInt(m,10)-1]+' '+y.slice(2); });
      durData = moKeys.map(k=> monthDur[k].count ? Math.round(monthDur[k].total/monthDur[k].count) : 0);
      shortsData = moKeys.map(k=> monthDur[k].count ? Math.round(monthDur[k].shorts/monthDur[k].count*100) : 0);
    } else {
      months=['Aug','Sep','Oct','Nov','Dec','Jan','Feb','Mar','Apr','May','Jun','Jul'];
      durData=[8,9,7,10,11,9,13,14,12,16,17,18];
      shortsData=[35,32,38,28,25,30,22,18,20,14,13,11];
    }
    const trend = durData[durData.length-1]>durData[0] ? '↗ trending long-form' : '↘ trending short-form';
    if(trendEl) trendEl.textContent=trend;

    if(window._p10DurChart){ window._p10DurChart.destroy(); }
    window._p10DurChart = new Chart(chartEl,{
      type:'line',
      data:{labels:months,datasets:[
        {label:'Avg duration (min)',data:durData,borderColor:'#FF0000',backgroundColor:'rgba(255,0,0,.07)',tension:.42,fill:true,pointRadius:4,pointBackgroundColor:'#FF0000',pointBorderColor:'#0a0a0a',pointBorderWidth:2,yAxisID:'y'},
        {label:'Shorts %',data:shortsData,borderColor:'#3e2e2e',backgroundColor:'transparent',tension:.42,borderDash:[5,3],pointRadius:3,pointBackgroundColor:'#3e2e2e',yAxisID:'y1'}
      ]},
      options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{backgroundColor:'#181414',borderColor:'#362828',borderWidth:1,titleColor:'#705050',bodyColor:'#f5f0f0',titleFont:{family:'Space Mono',size:9},bodyFont:{family:'Space Mono',size:10}}},scales:{x:{grid:{color:'#2a2020'},ticks:{color:'#705050',font:{family:'Space Mono',size:9}}},y:{grid:{color:'#2a2020'},ticks:{color:'#705050',font:{family:'Space Mono',size:9}},title:{display:true,text:'minutes',color:'#3e2e2e',font:{family:'Space Mono',size:8}}},y1:{position:'right',grid:{display:false},ticks:{color:'#3e2e2e',font:{family:'Space Mono',size:9}},title:{display:true,text:'% shorts',color:'#3e2e2e',font:{family:'Space Mono',size:8}},min:0,max:50}}}
    });
  }

  /* ── 07: REWATCH TRACKER ── */
  function buildRewatchTracker(){
    const el = document.getElementById('p10RewatchGrid');
    if(!el) return;
    const S = (typeof window.S !== "undefined" && window.S && window.S.length) ? window.S : [];
    if(!S.length){ el.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:160px;font-family:var(--mono);font-size:.7rem;color:var(--muted);text-align:center">Upload your YouTube watch history to see rewatch data.</div>'; return; }

    const vidMap = {};
    S.forEach(x=>{
      const k=x.track||x.title||''; if(!k) return;
      const dt=(x.ts||x.date||'').slice(0,10);
      if(!vidMap[k]) vidMap[k]={count:0,dates:[]};
      vidMap[k].count++;
      if(dt) vidMap[k].dates.push(dt);
    });

    const rewatched = Object.entries(vidMap)
      .filter(([,d])=>d.count>=3)
      .sort((a,b)=>b[1].count-a[1].count)
      .slice(0,8);

    if(!rewatched.length){ el.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:160px;font-family:var(--mono);font-size:.7rem;color:var(--muted);text-align:center">No rewatch patterns found in your watch history.</div>'; return; }

    el.innerHTML = rewatched.map(([title,d])=>{
      const sorted=d.dates.sort();
      const first=sorted[0]; const last=sorted[sorted.length-1];
      const span = first&&last ? Math.round((new Date(last)-new Date(first))/(1000*60*60*24*30))+' mo span' : '';
      return `
        <div class="p10-rw-card">
          <span class="p10-rw-lbl">REWATCHED</span>
          <div class="p10-rw-count">${d.count}×</div>
          <div class="p10-rw-title">${title.slice(0,60)}</div>
          <div class="p10-rw-dates">
            ${first?`<span class="p10-rw-date">first ${first}</span>`:''}
            ${last&&last!==first?`<span class="p10-rw-date">last ${last}</span>`:''}
            ${span?`<span class="p10-rw-date">${span}</span>`:''}
          </div>
        </div>`;
    }).join('');
  }

  function buildDemoRewatch(){
    const demo=[
      {c:12,t:'How to Learn Anything Fast — The Feynman Technique',first:'Jan 2022',last:'Nov 2024',span:'34 mo span'},
      {c:9,t:'Lo-fi Hip Hop Radio — Beats to Study / Relax To',first:'Mar 2021',last:'Dec 2024',span:'45 mo span'},
      {c:7,t:'The Most Satisfying Video Ever Made',first:'Aug 2020',last:'Jun 2024',span:'46 mo span'},
      {c:6,t:'Interstellar OST — Hans Zimmer Full Album',first:'Nov 2022',last:'Oct 2024',span:'23 mo span'},
      {c:5,t:'Build This NASA App in 10 Minutes — Fireship',first:'Apr 2023',last:'Sep 2024',span:'17 mo span'},
      {c:4,t:'How to Study With Me — Pomodoro 2hr Session',first:'Jan 2023',last:'Aug 2024',span:'19 mo span'},
    ];
    return demo.map(d=>`
      <div class="p10-rw-card">
        <span class="p10-rw-lbl">REWATCHED</span>
        <div class="p10-rw-count">${d.c}×</div>
        <div class="p10-rw-title">${d.t}</div>
        <div class="p10-rw-dates">
          <span class="p10-rw-date">first ${d.first}</span>
          <span class="p10-rw-date">last ${d.last}</span>
          <span class="p10-rw-date">${d.span}</span>
        </div>
      </div>`).join('');
  }

  /* ── Patch render() to call initPhase10 ── */
  (function(){
    const _origR10 = render;
    render = function(demo){ _origR10(demo); setTimeout(initPhase10, 1100); };
  })();

  /* ── Hide phase10 on goHome ── */
  (function(){
    const _origG10 = goHome;
    goHome = function(){
      _origG10();
      const w=document.getElementById('phase10-wrap'); if(w) w.style.display='none';
    };
  })();

  })();
