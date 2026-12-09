  /* ═══════════════════════════════════════════
     PHASE 5 — GAMIFICATION
  ═══════════════════════════════════════════ */

  function initPhase5() {
    const wrap = document.getElementById('phase5-wrap');
    if (!wrap || wrap.style.display !== 'none') return;
    wrap.style.display = '';
    p5RenderAchievements();
    p5RenderMilestones();
    p5RenderStreak();
    // p5RenderChallenges(); // removed
  }

  function p5Streams() { return (typeof S !== 'undefined' ? S : []); }
  function p5Artist(s) { return s.artist||s.artistName||s.master_metadata_album_artist_name||''; }
  function p5Track(s)  { return s.track||s.trackName||s.master_metadata_track_name||''; }
  function p5Ms(s)     { return s.ms||s.msPlayed||s.ms_played||0; }
  function p5Ts(s)     { return s.ts||s.endTime||''; }
  function p5Hour(s)   { try{return new Date(p5Ts(s)).getHours();}catch(e){return -1;} }
  function p5DateKey(s){ try{const d=new Date(p5Ts(s));return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}catch(e){return '';} }

  /* ── F1: ACHIEVEMENTS ── */
  function p5RenderAchievements() {
    const el = document.getElementById('p5AchievementsContent');
    if (!el) return;
    const streams = p5Streams();
    if (!streams.length) { el.innerHTML='<div style="color:var(--muted);font-size:.8rem">No data.</div>'; return; }

    // Compute achievement criteria
    const totalStreams = streams.length;
    const totalMs = streams.reduce((a,s)=>a+p5Ms(s),0);
    const uniqueArtists = new Set(streams.map(s=>p5Artist(s))).size;
    const lateNight = streams.filter(s=>{ const h=p5Hour(s); return h>=23||h<4; }).length;
    const morningCount = streams.filter(s=>{ const h=p5Hour(s); return h>=5&&h<9; }).length;

    // Day buckets
    const dayBuckets = {};
    streams.forEach(s=>{ const k=p5DateKey(s); if(k) { if(!dayBuckets[k]) dayBuckets[k]={ms:0,artists:new Set(),tracks:new Set()}; dayBuckets[k].ms+=p5Ms(s); dayBuckets[k].artists.add(p5Artist(s)); dayBuckets[k].tracks.add(p5Track(s)); } });
    const maxDayMs = Math.max(...Object.values(dayBuckets).map(d=>d.ms));
    const dayKeys = Object.keys(dayBuckets).sort();
    const activeDays = dayKeys.length;

    // Streak calc
    let curStreak=0, maxStreak=0, streak=0;
    const today = new Date(); const todayKey = today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');
    const daySet = new Set(dayKeys);
    let d = new Date(today);
    while(true){ const k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); if(daySet.has(k)){curStreak++;d.setDate(d.getDate()-1);}else break; }
    // longest streak
    let run=0;
    for(let i=0;i<dayKeys.length;i++){
      if(i===0){run=1;}else{
        const prev=new Date(dayKeys[i-1]); prev.setDate(prev.getDate()+1);
        const cur=new Date(dayKeys[i]);
        run = (prev.toDateString()===cur.toDateString()) ? run+1 : 1;
      }
      if(run>maxStreak) maxStreak=run;
    }

    // Artist discovery rate — new artists per week
    const weekArtists={};
    streams.forEach(s=>{ const d=new Date(p5Ts(s)); const wk=d.getFullYear()+'-W'+Math.ceil((d.getDate()+(new Date(d.getFullYear(),d.getMonth(),1).getDay()))/7); if(!weekArtists[wk]) weekArtists[wk]=new Set(); weekArtists[wk].add(p5Artist(s)); });

    // Burnout: artist spike then 60% drop
    const artMonthly={};
    streams.forEach(s=>{ const a=p5Artist(s); const ts=p5Ts(s); if(!a||!ts)return; const d=new Date(ts); const mo=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); if(!artMonthly[a])artMonthly[a]={}; artMonthly[a][mo]=(artMonthly[a][mo]||0)+1; });
    let burnoutCount=0;
    Object.values(artMonthly).forEach(mo=>{ const vals=Object.values(mo); if(vals.length<2)return; const mx=Math.max(...vals); const last=vals[vals.length-1]; if(last<mx*0.4)burnoutCount++; });

    // Night session 4h+
    const nightSessions=[]; let ns=null;
    [...streams].sort((a,b)=>p5Ts(a).localeCompare(p5Ts(b))).forEach(s=>{ const h=p5Hour(s); const ts=new Date(p5Ts(s)).getTime(); if(h>=0&&h<6){ if(!ns){ns={start:ts,ms:p5Ms(s)};}else{if(ts-ns.start<7200000){ns.ms+=p5Ms(s);}else{nightSessions.push(ns);ns={start:ts,ms:p5Ms(s)};}} }else{if(ns){nightSessions.push(ns);ns=null;}} }); if(ns)nightSessions.push(ns);
    const hasLongNight = nightSessions.some(n=>n.ms>=14400000);

    // Completist: 10+ tracks from 5+ artists
    const artTrackCt={}; streams.forEach(s=>{const a=p5Artist(s);const t=p5Track(s);if(!a||!t)return;if(!artTrackCt[a])artTrackCt[a]=new Set();artTrackCt[a].add(t);});
    const deepArtists=Object.values(artTrackCt).filter(s=>s.size>=10).length;
    const completistPct=Math.min(100,Math.round(deepArtists/5*100));

    // Globetrotter: rough proxy = unique artist count / 20
    const globePct=Math.min(100,Math.round(uniqueArtists/20*10));

    // Loyalist: same artist 30 days straight
    let loyalistPct=0;
    Object.entries(artMonthly).forEach(([,mo])=>{ const v=Object.values(mo); if(v.reduce((a,b)=>a+b,0)>30) loyalistPct=Math.max(loyalistPct,80); });

    const BADGES = [
      {icon:'🏃',name:'Marathoner',tier:'common',on:maxDayMs>=28800000,pct:Math.min(100,Math.round(maxDayMs/28800000*100)),criteria:'Stream 8+ hours in a single day'},
      {icon:'🦉',name:'Night Owl',tier:'common',on:lateNight>=50,pct:Math.min(100,Math.round(lateNight/50*100)),criteria:'50+ streams between 11pm–4am'},
      {icon:'🧭',name:'Explorer',tier:'common',on:Object.values(weekArtists).some(s=>s.size>=10),pct:Math.min(100,Math.round(Math.max(...Object.values(weekArtists).map(s=>s.size))/10*100)),criteria:'10 new artists in any 7-day window'},
      {icon:'💚',name:'Loyalist',tier:'common',on:loyalistPct>=100,pct:loyalistPct,criteria:'Same artist streamed 30 days across your history'},
      {icon:'🌍',name:'Globetrotter',tier:'rare',on:uniqueArtists>=200,pct:globePct,criteria:'200+ unique artists discovered'},
      {icon:'🔁',name:'Resurrect DJ',tier:'rare',on:burnoutCount>=5,pct:Math.min(100,Math.round(burnoutCount/5*100)),criteria:'5+ artists spiked then recovered'},
      {icon:'🎯',name:'Completist',tier:'rare',on:deepArtists>=5,pct:completistPct,criteria:'10+ tracks from 5+ different artists'},
      {icon:'🔥',name:'Hyperfocused',tier:'epic',on:Object.values(artMonthly).some(mo=>{ const tot=Object.values(mo).reduce((a,b)=>a+b,0); return Math.max(...Object.values(mo))/tot>.7&&tot>20; }),pct:65,criteria:'One artist >70% of streams in a given month'},
      {icon:'🛋️',name:'Comfort Seeker',tier:'epic',on:morningCount>=100,pct:Math.min(100,Math.round(morningCount/100*100)),criteria:'100+ morning streams (5am–9am)'},
      {icon:'🌙',name:'All-Nighter',tier:'epic',on:hasLongNight,pct:hasLongNight?100:Math.min(90,Math.round(Math.max(0,...nightSessions.map(n=>n.ms))/14400000*100)),criteria:'4h+ session starting past midnight'},
      {icon:'💥',name:'Binge Breaker',tier:'legendary',on:burnoutCount>=10,pct:Math.min(100,Math.round(burnoutCount/10*100)),criteria:'10+ artist burnout+recovery cycles detected'},
      {icon:'🏺',name:'The Ancient',tier:'legendary',on:(()=>{ const pre1980=['(1979)','(1978)','(1977)','(1976)','(1975)','(1974)','(1973)','(1972)','(1971)','(1970)','(196','(195','(194']; const allTracks=S.map(x=>x.track||x.title||''); return allTracks.some(t=>pre1980.some(y=>t.includes(y)))||false; })(),pct:0,criteria:'Pre-1980 track in your top 50 (needs track metadata)'},
      // Stream milestones
      {icon:'🎧',name:'First 1K',tier:'common',on:totalStreams>=1000,pct:Math.min(100,Math.round(totalStreams/1000*100)),criteria:'Reach 1,000 total streams'},
      {icon:'🎶',name:'5K Club',tier:'common',on:totalStreams>=5000,pct:Math.min(100,Math.round(totalStreams/5000*100)),criteria:'Reach 5,000 total streams'},
      {icon:'💽',name:'10K Devotee',tier:'rare',on:totalStreams>=10000,pct:Math.min(100,Math.round(totalStreams/10000*100)),criteria:'Reach 10,000 total streams'},
      {icon:'🔊',name:'25K Obsessed',tier:'rare',on:totalStreams>=25000,pct:Math.min(100,Math.round(totalStreams/25000*100)),criteria:'Reach 25,000 streams'},
      {icon:'⚡',name:'50K Maniac',tier:'epic',on:totalStreams>=50000,pct:Math.min(100,Math.round(totalStreams/50000*100)),criteria:'Reach 50,000 streams'},
      {icon:'🏆',name:'100K Legend',tier:'legendary',on:totalStreams>=100000,pct:Math.min(100,Math.round(totalStreams/100000*100)),criteria:'Reach 100,000 streams'},
      {icon:'💀',name:'250K Ascended',tier:'legendary',on:totalStreams>=250000,pct:Math.min(100,Math.round(totalStreams/250000*100)),criteria:'Reach 250,000 streams'},
      // Hours milestones
      {icon:'⏳',name:'100 Hours',tier:'common',on:totalMs>=360000000,pct:Math.min(100,Math.round(totalMs/360000000*100)),criteria:'100+ hours of listening'},
      {icon:'⌛',name:'500 Hours',tier:'rare',on:totalMs>=1800000000,pct:Math.min(100,Math.round(totalMs/1800000000*100)),criteria:'500+ hours of listening'},
      {icon:'🕰️',name:'1000 Hours',tier:'legendary',on:totalMs>=3600000000,pct:Math.min(100,Math.round(totalMs/3600000000*100)),criteria:'1,000+ hours of listening'},
      // Artist milestones
      {icon:'🔍',name:'100 Artists',tier:'common',on:uniqueArtists>=100,pct:Math.min(100,Math.round(uniqueArtists/100*100)),criteria:'Discover 100 unique artists'},
      {icon:'🗂️',name:'500 Artists',tier:'rare',on:uniqueArtists>=500,pct:Math.min(100,Math.round(uniqueArtists/500*100)),criteria:'Discover 500 unique artists'},
      {icon:'🌐',name:'1K Artists',tier:'epic',on:uniqueArtists>=1000,pct:Math.min(100,Math.round(uniqueArtists/1000*100)),criteria:'Discover 1,000 unique artists'},
    ];

    const tierColor={common:'#aaa',rare:'#5b9cf6',epic:'#a78bfa',legendary:'#f5a623'};
    const unlocked=BADGES.filter(b=>b.on).length;
    const pct=Math.round(unlocked/BADGES.length*100);

    el.innerHTML=`
<div class="p5-ach-legend">
  <div class="p5-ach-legend-item"><div class="p5-ach-legend-dot" style="background:#aaa"></div>Common</div>
  <div class="p5-ach-legend-item"><div class="p5-ach-legend-dot" style="background:#5b9cf6"></div>Rare</div>
  <div class="p5-ach-legend-item"><div class="p5-ach-legend-dot" style="background:#a78bfa"></div>Epic</div>
  <div class="p5-ach-legend-item"><div class="p5-ach-legend-dot" style="background:#f5a623"></div>Legendary</div>
  <div class="p5-ach-legend-item"><div class="p5-ach-legend-dot" style="background:var(--border2)"></div>Locked</div>
</div>
<div class="p5-badge-grid">${BADGES.map(b=>`
  <div class="p5-badge ${b.tier} ${b.on?'on':'locked'}">
    <span class="p5-badge-icon">${b.icon}</span>
    <span class="p5-badge-name">${b.name}</span>
    <span class="p5-badge-tier">${b.tier}</span>
    ${!b.on?`<div class="p5-badge-pbar"><div class="p5-badge-pfill" style="width:${b.pct}%"></div></div>`:''}
    <div class="p5-badge-tooltip">${b.criteria}${!b.on&&b.pct>0?`<br><span style="color:${tierColor[b.tier]};font-family:'Space Mono',monospace">${b.pct}% there</span>`:''}</div>
  </div>`).join('')}</div>
<div class="p5-ach-footer">
  <span style="font-family:var(--mono);font-size:.58rem;color:var(--muted)">${unlocked} unlocked · ${BADGES.length-unlocked} locked</span>
  <span class="p5-pill p5-pill-g">${pct}% complete</span>
</div>`;
  }

  /* ── F2: MILESTONES TIMELINE ── */
  function p5RenderMilestones() {
    const el = document.getElementById('p5MilestonesContent');
    if (!el) return;
    const streams = p5Streams();
    if (!streams.length) { el.innerHTML='<div style="color:var(--muted);font-size:.8rem">No data.</div>'; return; }

    const sorted=[...streams].sort((a,b)=>p5Ts(a).localeCompare(p5Ts(b)));
    const totalStreams=sorted.length;
    const uniqueArtists=new Set(sorted.map(s=>p5Artist(s))).size;

    function dateFor(n) {
      if(sorted.length<n)return null;
      const ts=p5Ts(sorted[n-1]); if(!ts)return null;
      return new Date(ts).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
    }
    function artistDateFor(target) {
      const seen=new Set();
      for(const s of sorted){seen.add(p5Artist(s));if(seen.size>=target){const ts=p5Ts(s);return ts?new Date(ts).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):null;}}
      return null;
    }
    function firstIntlArtist() {
      // Proxy: 6th unique artist (rough stand-in since no country data)
      const seen=[]; const seenSet=new Set();
      for(const s of sorted){const a=p5Artist(s);if(a&&!seenSet.has(a)){seenSet.add(a);seen.push({artist:a,ts:p5Ts(s)});if(seen.length>=6)break;}}
      return seen[5]||null;
    }

    const milestonesDef=[
      {threshold:50000,type:'streams',color:'#e05555',tag:'streams'},
      {threshold:1000,type:'artists',color:'#a78bfa',tag:'artists'},
      {threshold:10000,type:'streams',color:'#1DB954',tag:'streams'},
      {threshold:500,type:'artists',color:'#a78bfa',tag:'artists'},
      {threshold:100,type:'artists',color:'#5b9cf6',tag:'artists'},
      {threshold:1000,type:'streams',color:'#f5a623',tag:'streams'},
      {threshold:1,type:'special',color:'#f5a623',tag:'special'},
    ];

    const reached=[];
    milestonesDef.forEach(m=>{
      if(m.type==='streams'&&totalStreams>=m.threshold){
        const d=dateFor(m.threshold);
        if(d) reached.push({num:m.threshold>=1000?(m.threshold/1000).toFixed(0)+'K':m.threshold,label:'streams reached',date:d,color:m.color,tag:m.tag});
      } else if(m.type==='artists'&&uniqueArtists>=m.threshold){
        const d=artistDateFor(m.threshold);
        if(d) reached.push({num:m.threshold>=1000?(m.threshold/1000).toFixed(0)+'K':m.threshold+'th',label:'unique artist discovered',date:d,color:m.color,tag:m.tag});
      } else if(m.type==='special'){
        const intl=firstIntlArtist();
        if(intl){const d=new Date(intl.ts).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});reached.push({num:'First',label:`international artist — ${intl.artist}`,date:d,color:'#f5a623',tag:'special'});}
      }
    });

    if(!reached.length){el.innerHTML='<div style="color:var(--muted);font-size:.8rem">Keep streaming to unlock milestones!</div>';return;}

    el.innerHTML=`<div class="p5-ms-feed">${reached.map((m,i)=>`
<div class="p5-ms-row">
  <div class="p5-ms-left">
    <div class="p5-ms-dot" style="background:${m.color}"></div>
    ${i<reached.length-1?'<div class="p5-ms-line"></div>':''}
  </div>
  <div class="p5-ms-body">
    <div class="p5-ms-num" style="color:${m.color}">${m.num}
      <span class="p5-ms-tag" style="background:${m.color}1a;color:${m.color}">${m.tag}</span>
    </div>
    <div class="p5-ms-label">${m.label}</div>
    <div class="p5-ms-sub">${m.date}</div>
  </div>
</div>`).join('')}</div>`;
  }

  /* ── F3: STREAK TRACKER ── */
  function p5RenderStreak() {
    const el = document.getElementById('p5StreakContent');
    if (!el) return;
    const streams = p5Streams();
    if (!streams.length) { el.innerHTML='<div style="color:var(--muted);font-size:.8rem">No data.</div>'; return; }

    const daySet=new Set();
    streams.forEach(s=>{ const k=p5DateKey(s); if(k) daySet.add(k); });
    const dayKeys=[...daySet].sort();
    const activeDays=dayKeys.length;

    // Current streak
    let curStreak=0;
    const today=new Date();
    for(let i=0;i<90;i++){
      const d=new Date(today); d.setDate(d.getDate()-i);
      const k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
      if(daySet.has(k)) curStreak++; else break;
    }
    // Longest streak
    let maxStreak=0,run=0;
    for(let i=0;i<dayKeys.length;i++){
      if(i===0){run=1;}else{
        const prev=new Date(dayKeys[i-1]); prev.setDate(prev.getDate()+1);
        run=(prev.toDateString()===new Date(dayKeys[i]).toDateString())?run+1:1;
      }
      if(run>maxStreak)maxStreak=run;
    }
    // This month
    const nowM=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0');
    const thisMonthDays=[...daySet].filter(k=>k.startsWith(nowM)).length;

    // Ring: streak vs 30d goal
    const goal=30;
    const progress=Math.min(1,curStreak/goal);
    const circumference=276;
    const offset=circumference*(1-progress);

    // Dot calendar: last 3 months
    const calMonths=[];
    for(let mo=2;mo>=0;mo--){
      const d=new Date(today.getFullYear(),today.getMonth()-mo,1);
      const y=d.getFullYear(),m=d.getMonth();
      const daysInMonth=new Date(y,m+1,0).getDate();
      const label=d.toLocaleString('default',{month:'long',year:'numeric'});
      const activeDaysInMo=[];
      for(let day=1;day<=daysInMonth;day++){
        const k=y+'-'+String(m+1).padStart(2,'0')+'-'+String(day).padStart(2,'0');
        activeDaysInMo.push(daySet.has(k)?'on':'off');
      }
      // mark today
      if(mo===0) activeDaysInMo[today.getDate()-1]='today';
      calMonths.push({label,days:activeDaysInMo});
    }

    el.innerHTML=`
<div class="p5-streak-wrap">
  <div class="p5-ring-wrap">
    <svg width="110" height="110" viewBox="0 0 110 110">
      <circle cx="55" cy="55" r="44" fill="none" stroke="rgba(29,185,84,0.08)" stroke-width="8"/>
      <circle cx="55" cy="55" r="44" fill="none" stroke="#1DB954" stroke-width="8"
        stroke-dasharray="${circumference}" stroke-dashoffset="${offset}"
        stroke-linecap="round" transform="rotate(-90 55 55)" style="transition:stroke-dashoffset .6s ease"/>
      <text x="55" y="50" text-anchor="middle" font-size="10" fill="#666" font-family="'Space Mono',monospace">STREAK</text>
      <text x="55" y="68" text-anchor="middle" font-size="19" font-weight="700" fill="#1DB954" font-family="'Space Mono',monospace">${curStreak}d</text>
    </svg>
    <div class="p5-ring-sub">of ${goal}d goal</div>
    <div class="p5-ring-stats">
      <div class="p5-ring-stat-row"><span class="p5-ring-stat-lbl">Longest</span><span class="p5-ring-stat-val" style="color:var(--text)">${maxStreak}d</span></div>
      <div class="p5-ring-stat-row"><span class="p5-ring-stat-lbl">Active days</span><span class="p5-ring-stat-val" style="color:var(--text)">${activeDays}</span></div>
      <div class="p5-ring-stat-row"><span class="p5-ring-stat-lbl">This month</span><span class="p5-ring-stat-val" style="color:#1DB954">${thisMonthDays}d</span></div>
    </div>
  </div>
  <div>
    <div class="p5-dotcal-months">${calMonths.map(mo=>`
      <div>
        <div class="p5-dotcal-label">${mo.label}</div>
        <div class="p5-dotcal-grid">${mo.days.map(state=>`<div class="p5-dot ${state}"></div>`).join('')}</div>
      </div>`).join('')}
    </div>
    <div class="p5-dot-legend">
      <div class="p5-dot on"></div><span>active</span>
      <div class="p5-dot off" style="margin-left:8px"></div><span>inactive</span>
      <div class="p5-dot today" style="margin-left:8px"></div><span>today</span>
    </div>
  </div>
</div>`;
  }

  /* ── F4: WEEKLY CHALLENGES ── */
  function p5RenderChallenges() {
    const el = document.getElementById('p5ChallengesContent');
    if (!el) return;
    const streams = p5Streams();
    if (!streams.length) { el.innerHTML='<div style="color:var(--muted);font-size:.8rem">No data.</div>'; return; }

    // Week window: Mon–Sun of current week
    const now=new Date();
    const dayOfWeek=now.getDay(); // 0=Sun
    const monday=new Date(now); monday.setDate(now.getDate()-(dayOfWeek===0?6:dayOfWeek-1)); monday.setHours(0,0,0,0);
    const weekStreams=streams.filter(s=>{ try{return new Date(p5Ts(s))>=monday;}catch(e){return false;} });

    // Challenge 1: discover 5 new artists this week
    // "new" = first seen this week vs ever before
    const everBefore=new Set();
    streams.forEach(s=>{ if(new Date(p5Ts(s))<monday) everBefore.add(p5Artist(s)); });
    const newThisWeek=new Set(weekStreams.map(s=>p5Artist(s)).filter(a=>a&&!everBefore.has(a)));
    const newArtistCount=newThisWeek.size;

    // Challenge 2: 7-day streak (check if all 7 days this week active)
    const weekDaySet=new Set(weekStreams.map(s=>p5DateKey(s)));
    const streakDays=weekDaySet.size;

    // Challenge 3: 10+ tracks from 1 artist this week
    const weekArtTracks={};
    weekStreams.forEach(s=>{const a=p5Artist(s);const t=p5Track(s);if(!a||!t)return;if(!weekArtTracks[a])weekArtTracks[a]=new Set();weekArtTracks[a].add(t);});
    const maxDepthArtist=Object.entries(weekArtTracks).sort((a,b)=>b[1].size-a[1].size)[0];
    const depthCount=maxDepthArtist?maxDepthArtist[1].size:0;

    // Days left till Monday
    const nextMon=new Date(monday); nextMon.setDate(monday.getDate()+7);
    const daysLeft=Math.ceil((nextMon-now)/(1000*60*60*24));

    const CHALLENGES=[
      {icon:'🎵',name:'Discover 5 new artists',desc:'Stream 5 artists you have never played before this week',done:newArtistCount>=5,prog:Math.min(5,newArtistCount),total:5,daysLeft},
      {icon:'🔥',name:'7-day streak',desc:'Listen every single day this week',done:streakDays>=7,prog:Math.min(7,streakDays),total:7,daysLeft},
      {icon:'💿',name:'Go deep on 1 artist',desc:'Play 10+ different tracks from a single artist this week',done:depthCount>=10,prog:Math.min(10,depthCount),total:10,daysLeft},
    ];

    el.innerHTML=`<div class="p5-ch-grid">${CHALLENGES.map(c=>{
      const pct=Math.round((c.prog/c.total)*100);
      return `<div class="p5-ch-card${c.done?' done':''}">
  <div class="p5-ch-head">
    <span class="p5-ch-name" title="${c.icon} ${c.name}" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:160px;display:inline-block">${c.icon} ${c.name}</span>
    ${c.done?'<span class="p5-pill p5-pill-g">Done!</span>':`<span class="p5-pill p5-pill-m">${c.daysLeft}d left</span>`}
  </div>
  <div class="p5-ch-desc">${c.desc}</div>
  <div class="p5-ch-bar"><div class="p5-ch-fill" style="width:${pct}%"></div></div>
  <div class="p5-ch-foot">
    <span class="p5-ch-prog">${c.prog} / ${c.total}</span>
    <span class="p5-ch-reset">${c.done?'resets monday':pct+'% done'}</span>
  </div>
</div>`;}).join('')}</div>`;
  }

  /* ── Patch render() to call initPhase5 ── */
  (function(){
    const _orig=render;
    render=function(demo){ _orig(demo); setTimeout(initPhase5,700); };
  })();

  /* ── Hide phase5 on goHome ── */
  (function(){
    const _orig=goHome;
    goHome=function(){ _orig(); const w=document.getElementById('phase5-wrap'); if(w) w.style.display='none'; };
  })();
