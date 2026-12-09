    /* ═══════════════════════════════════════
       BG CANVAS
    ═══════════════════════════════════════ */
    const bgC = document.getElementById('bg-canvas'), bgX = bgC.getContext('2d'); let pts = [];
    function rbg() { bgC.width = window.innerWidth; bgC.height = window.innerHeight }
    rbg(); window.addEventListener('resize', rbg);
    for (let i = 0; i < 55; i++)pts.push({ x: Math.random() * window.innerWidth, y: Math.random() * window.innerHeight, r: Math.random() * 1.4 + .3, vx: (Math.random() - .5) * .25, vy: (Math.random() - .5) * .25, a: Math.random() * .4 + .08 });
    let _bgRafId = null, _bgRunning = false;
    function startBgCanvas() {
      if (_bgRunning) return;
      _bgRunning = true;
      (function ab() {
        if (!_bgRunning) return;
        bgX.clearRect(0, 0, bgC.width, bgC.height);
        const yt = document.body.classList.contains('yt-theme');
        pts.forEach(p => {
          p.x += p.vx; p.y += p.vy;
          if (p.x < 0) p.x = bgC.width; if (p.x > bgC.width) p.x = 0;
          if (p.y < 0) p.y = bgC.height; if (p.y > bgC.height) p.y = 0;
          bgX.beginPath(); bgX.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          bgX.fillStyle = yt ? `rgba(255,0,0,${p.a})` : `rgba(29,185,84,${p.a})`;
          bgX.fill();
        });
        _bgRafId = requestAnimationFrame(ab);
      })();
    }
    function stopBgCanvas() {
      _bgRunning = false;
      if (_bgRafId) { cancelAnimationFrame(_bgRafId); _bgRafId = null; }
      bgX.clearRect(0, 0, bgC.width, bgC.height);
    }
    startBgCanvas();

    /* ═══════════════════════════════════════
       DND
    ═══════════════════════════════════════ */
    const dz = document.getElementById('dropzone');
    dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('drag') });
    dz.addEventListener('dragleave', () => dz.classList.remove('drag'));
    dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('drag'); isYT ? handleYTFiles(e.dataTransfer.files) : handleFiles(e.dataTransfer.files) });

    /* ═══════════════════════════════════════
       TOOLTIP
    ═══════════════════════════════════════ */
    const tip = document.getElementById('tooltip');
    const _tipStore = {};
    let _tipId = 0;
    function showTip(e, t) { tip.style.display = 'block'; tip.innerHTML = typeof t === 'string' ? t : ''; tip.style.left = (e.clientX + 14) + 'px'; tip.style.top = (e.clientY - 36) + 'px' }
    function showTipId(e, id) { showTip(e, _tipStore[id] || ''); }
    function hideTip() { tip.style.display = 'none' }
    document.addEventListener('mousemove', e => { if (tip.style.display === 'block') { tip.style.left = (e.clientX + 14) + 'px'; tip.style.top = (e.clientY - 36) + 'px' } });

    /* ═══════════════════════════════════════
       STATE
    ═══════════════════════════════════════ */
    let SESSION_GAP_MS = 20 * 60 * 1000; // unified session gap threshold
    let S = [], lib = null, mci = null, wmode = 'alltime', tkMap = {}, top50open = false, sort50 = 'streams', sortArt = 'streams', sortMon = 'time';
    let isYT = false;          // current platform mode
    let _intervals = [];       // tracked intervals for cleanup
    let _memoCache = {};       // memoization cache
    function memoize(key, fn) { if (_memoCache[key] !== undefined) return _memoCache[key]; const val = fn(); _memoCache[key] = val; return val; }
    function clearMemo() { _memoCache = {}; }
    let dashboardOpen = false; // is dashboard showing?
    let ytMusicData = [];      // parsed music library CSV rows
    let ytWatchData = [];      // parsed watch history events
    let ytSearchData = [];     // parsed search history
    let ytSubscriptions = [];  // parsed subscriptions.csv
    let ytComments = [];       // parsed comments.csv
    let ytLiveChats = [];      // parsed live chats csv
    let ytPlaylists = {};      // keyed by playlist name
    let genreCI = null;        // genre chart instance
    let cmpCI = null;          // compare chart instance

    /* ═══════════════════════════════════════
       CHART.JS REGISTRY — destroy before recreate
    ═══════════════════════════════════════ */
    const _chartRegistry = new Map();
    function safeChart(canvasId, config) {
      const old = _chartRegistry.get(canvasId);
      if (old) { try { old.destroy(); } catch(e) {} }
      const el = typeof canvasId === 'string' ? document.getElementById(canvasId) : canvasId;
      if (!el) return null;
      const ctx = el.getContext ? el.getContext('2d') : el;
      const inst = new Chart(ctx, config);
      _chartRegistry.set(canvasId, inst);
      return inst;
    }
    function destroyAllCharts() {
      _chartRegistry.forEach((c) => { try { c.destroy(); } catch(e) {} });
      _chartRegistry.clear();
    }

    /* ═══════════════════════════════════════
       CENTRALIZED UTILS
    ═══════════════════════════════════════ */
    // unit label: 'streams' | 'watches' | 'videos' | 'plays' | 'STREAMS' etc.
    function unit(style) {
      if (style === 'upper') return isYT ? 'WATCHES' : 'STREAMS';
      if (style === 'plays') return isYT ? 'WATCHES' : 'PLAYS';
      if (style === 'videos') return isYT ? 'videos' : 'streams';
      return isYT ? 'watches' : 'streams';
    }

    // field accessors — handle Spotify + YT + raw takeout field naming
    function getArtist(x) { return x.artist || x.channel || x.artistName || x.master_metadata_album_artist_name || '?'; }
    function getTrack(x)  { return x.track  || x.title  || x.trackName  || x.master_metadata_track_name  || '?'; }
    function getMs(x)     { return x.ms || x.msPlayed || x.ms_played || 0; }
    function getTs(x)     { return x.ts || x.endTime || ''; }
    window.getArtist = getArtist; window.getTrack = getTrack; window.getMs = getMs; window.getTs = getTs;

    // topBy(arr, keyFn) → [[key, count], ...] sorted desc
    function topBy(arr, keyFn) {
      const m = {};
      arr.forEach(x => { const k = keyFn(x); if (k) m[k] = (m[k] || 0) + 1; });
      return Object.entries(m).sort((a, b) => b[1] - a[1]);
    }
    window.topBy = topBy;

    // topByObj(arr, keyFn) → [[key, {count,ms}], ...] sorted desc by count
    function topByObj(arr, keyFn) {
      const m = {};
      arr.forEach(x => {
        const k = keyFn(x);
        if (!k) return;
        if (!m[k]) m[k] = { count: 0, ms: 0 };
        m[k].count++;
        m[k].ms += getMs(x);
      });
      return Object.entries(m).sort((a, b) => b[1].count - a[1].count);
    }

    // shared GT chunk parser — returns [{block, tsISO}] from outer-cell HTML
    const GT_CHUNK_RE = () => /<div[^>]+class="[^"]*outer-cell[^"]*"[^>]*>([\s\S]*?)(?=<div[^>]+class="[^"]*outer-cell|$)/gi;
    const GT_TS_RE = /([A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2}(?::\d{2})?\s[AP]M(?:\s+GMT[+-]\d{2}:\d{2})?)/;
    function parseGTChunks(content) {
      const results = [];
      const re = GT_CHUNK_RE();
      let chunk;
      while ((chunk = re.exec(content)) !== null) {
        const block = chunk[1];
        const tsMatch = block.match(GT_TS_RE);
        if (!tsMatch) continue;
        const tsISO = parseGTTimestamp(tsMatch[1]);
        if (!tsISO) continue;
        results.push({ block, tsISO });
      }
      return results;
    }

    /* ═══════════════════════════════════════
       UPLOAD ROUTING
    ═══════════════════════════════════════ */
    function triggerUpload() {
      if (isYT) document.getElementById('fi-yt').click();
      else document.getElementById('fi').click();
    }

    /* ═══════════════════════════════════════
       SPOTIFY DEMO DATA
    ═══════════════════════════════════════ */
    function genDemo() {
      const arts = [['The Weeknd', ['Blinding Lights', 'Save Your Tears', 'Starboy', 'Die For You', 'After Hours', 'Heartless']], ['Drake', ["God's Plan", 'One Dance', 'Hotline Bling', 'Rich Flex', 'Forever']], ['Kendrick Lamar', ['HUMBLE.', 'DNA.', 'Swimming Pools', 'Alright', 'Money Trees']], ['Taylor Swift', ['Anti-Hero', 'Shake It Off', 'Blank Space', 'Cruel Summer', 'cardigan']], ['Billie Eilish', ['bad guy', 'Happier Than Ever', 'Ocean Eyes', 'Therefore I Am', 'lovely']], ['Post Malone', ['Rockstar', 'Sunflower', 'Circles', 'Better Now', 'Psycho']], ['Travis Scott', ['SICKO MODE', 'goosebumps', 'HIGHEST IN THE ROOM', 'Antidote', 'WAKE UP']], ['Juice WRLD', ['Lucid Dreams', 'All Girls Are the Same', 'Wishing Well', 'Robbery', 'Come & Go']], ['Doja Cat', ['Say So', 'Kiss Me More', 'Need to Know', 'Streets', 'Woman']], ['SZA', ['Kill Bill', 'Good Days', 'Shirt', 'I Hate U', 'Nobody Gets Me']]];
      const plats = ['iOS', 'Android', 'Windows', 'Web Player', 'macOS'], pw = [40, 25, 20, 10, 5];
      const now = new Date(), strms = [];
      for (let i = 0; i < 365; i++) {
        const date = new Date(now - i * 86400000);
        const isWE = date.getDay() === 0 || date.getDay() === 6;
        const n = isWE ? Math.floor(Math.random() * 32) + 18 : Math.floor(Math.random() * 22) + 9;
        for (let j = 0; j < n; j++) {
          const [artist, tracks] = arts[Math.floor(Math.random() * arts.length)];
          const track = tracks[Math.floor(Math.random() * tracks.length)];
          const hw = [.3, .2, .1, .1, .1, .2, .4, .7, 1, 1.1, 1, .9, .8, .75, .75, .85, 1, 1.25, 1.4, 1.55, 1.5, 1.3, .9, .5];
          let hour = 0, rand = Math.random() * hw.reduce((a, b) => a + b, 0), cum = 0;
          for (let h = 0; h < 24; h++) { cum += hw[h]; if (rand < cum) { hour = h; break } }
          const ts = new Date(date); ts.setHours(hour, Math.floor(Math.random() * 60), 0, 0);
          const fullMs = Math.floor(Math.random() * 90000) + 150000;
          const skC = track === 'bad guy' || track === 'DNA.' || track === 'Shake It Off' ? .38 : .1;
          const sk = Math.random() < skC;
          const ms = sk ? Math.floor(Math.random() * 18000) + 4000 : fullMs;
          let pr = Math.random() * 100, pc = 0, platform = 'iOS';
          for (let p = 0; p < plats.length; p++) { pc += pw[p]; if (pr < pc) { platform = plats[p]; break } }
          strms.push({ ts: ts.toISOString(), artist, track, ms, skipped: sk, platform, fullMs });
        }
      }
      lib = { tracks: Array(847).fill(0), albums: Array(93).fill(0), artists: Array(214).fill(0), shows: Array(12).fill(0) };
      return strms.sort((a, b) => new Date(a.ts) - new Date(b.ts));
    }

    /* ═══════════════════════════════════════
       YOUTUBE DEMO DATA
    ═══════════════════════════════════════ */
    function genYTDemo() {
      const channelData = {
        'MrBeast': ['I Spent 50 Hours Buried Alive', '$456,000 Squid Game In Real Life', 'I Built 100 Houses And Gave Them Away', 'Ages 1-100 Decide Who Wins $250,000', 'Would You Rather Have $100,000 OR This Mystery Gift', 'I Survived 7 Days In An Abandoned City', 'Last To Leave Circle Wins $500,000', 'I Ate The Worlds Largest Slice Of Pizza', 'Lamborghini vs Shredder', 'I Opened A Free Car Dealership', 'Press This Button To Win $100,000', 'Going Through The Worlds Largest Maze', 'I Bought Everything In A Store'],
        'Veritasium': ['The Simplest Math Problem No One Can Solve', 'How Electricity Actually Works', 'Why No One Has Measured The Speed Of Light', 'The Biggest Misconception About Electricity', 'How One Line in the Oldest Math Text Hinted at Hidden Universes', 'Parallel Worlds Probably Exist', 'Math Has a Fatal Flaw', 'Why Gravity Is NOT A Force', 'The Discovery That Changed Physics', 'How Were the Pyramids Built', 'Why Machines That Break the Laws of Physics Actually Work'],
        'MKBHD': ['iPhone 16 Pro Max Review: The REAL Deal', 'Galaxy S25 Ultra: The Full Picture', 'The Best Smartphones of 2025', 'Tesla Cybertruck Review: The HARSH Truth', 'Why Everyone is Wrong About EVs', 'Apple Vision Pro Review: Tomorrow is Here', 'The Pixel 9 Pro is Unreal', 'This $200 Phone Changed My Mind', 'M4 MacBook Pro vs M3: Worth the Upgrade?', 'AirPods Pro 3: The Best Yet', 'Best Tech Under $100 in 2025', 'My Favorite Camera Gear Right Now'],
        'Kurzgesagt': ['The Egg - A Short Story', 'What If We Detonated All Nuclear Bombs at Once', 'The Last Human - A Glimpse Into The Far Future', 'Why Black Holes Could Delete The Universe', 'What Happens If The Sun Goes Out', 'You Are Not Where You Think You Are', 'The Most Dangerous Stuff in the Universe', 'How to Make a Kurzgesagt Video in 1200 Hours', 'Is Reality Real? The Simulation Argument', 'What Happened Before History: Human Origins', 'The Most Illegal Thing in the Universe'],
        'Linus Tech Tips': ['We BUILT a Mass Production PC Factory!', 'The REAL Reason Intel is Different Now', 'I Bought a $2,000 Amazon Returns Pallet', 'Why I Still Use This 10 Year Old Phone', 'This Changes EVERYTHING About Gaming PCs', 'Is 8K Worth It Yet in 2025?', 'Building a Home Server for $500', 'RTX 5080 vs 4090: Worth the Wait?', 'The Truth About PC Building in 2025', 'Why SSDs Are Getting Cheaper', 'This Keyboard Changed How I Work', 'Building the ULTIMATE Setup'],
        'PewDiePie': ['I Made My Own Movie in 24 Hours', 'Reacting to My First YouTube Video', 'Minecraft Hardcore Day 1000', 'The Internet Has Changed Forever', 'I Finally Beat the Hardest Game', 'This Fan-Made Game Blew My Mind', '6 YouTubers vs 1 Secret Impostor', 'Rating Every Meme of 2025', 'LWIAY Returns: Your Best Memes', 'Cooking Japanese Food Like a Pro', 'My Studio Tour 2025', 'Reading Terrible Mobile Game Ads'],
        'Mark Rober': ['Egg Drop From Space', 'Worlds Largest Nerf Blaster', 'Glitter Bomb Trap Catches Porch Pirate', 'Shark Attack vs Crocodile Attack Comparison', 'Building a REAL Lightsaber', 'Worlds Largest Jello Pool', 'Testing if Sharks Can Smell a Drop of Blood', 'Feeding Bill Gates a Fake Burger', 'Rocket Powered Golf Club at 100,000 RPM', 'Underwater Suction Cup Challenge', 'How to Beat Every Carnival Game'],
        '3Blue1Brown': ['But what is a neural network? Chapter 1', 'The Beauty of Bézier Curves', 'Why is pi here? And why is it squared?', 'Essence of Linear Algebra Ep.1', 'But How Does Bitcoin Actually Work?', 'Exponential Growth Is Not That Impressive', 'The Most Unexpected Answer to a Counting Puzzle', 'Visualizing Quaternions', 'A Visual Guide to Bayesian Thinking', 'The Hardest Problem on the Hardest Test', 'Simulating an Epidemic', 'How Do You Find Primes?'],
        'Tom Scott': ['The Infinite Pattern That Never Repeats', 'Why Roundabouts Are Everywhere Now', 'I Mass-Produced My Own PCB', 'The Worlds Most Dangerous Hiking Trail', 'Why Traffic Lights Are Red Yellow and Green', 'I Flew Over Every Country On Earth', 'This Video Has 98,342,129 Views', 'The Map That Changed The World', 'Why You Cant Trust Your Own Memory', 'The Artificial Gravity Lab That NASA Built', 'The Lake That Exploded and Killed 1,800 People'],
        'Wendover Productions': ['The Electric Vehicle Charging Problem', 'Why South Africa is Still So Segregated', 'The Logistics of the US Census', 'How Airlines Quietlyستgogle Billions', 'Why Trains Suck in America', 'The Economics of Private Jets', 'How Container Ships Changed the World', 'The Failed Promise of Nuclear Cars', 'Why City Design is Important', 'Hawaiis Water Crisis Explained', 'The Most Satisfying Video About Trains'],
        'CGP Grey': ['Rules for Rulers', 'The Trouble with Tumbleweeds', 'This Video Will Make You Angry', 'Humans Need Not Apply', 'You Are Two', 'The Simple Solution to Traffic', 'Death and Dynasties', 'Hexagons are the Bestagons', 'The Race to Win Staten Island', 'How to become Pope', 'Who Owns The Statue of Liberty'],
        'Vsauce': ['What If Everyone JUMPED At Once?', 'Is Your Red The Same as My Red?', 'What Is The Speed of Dark?', 'How Much Does a Shadow Weigh?', 'What If The Moon Was a Disco Ball?', 'Which Way Is Down?', 'Is Anything Real?', 'What Color Is a Mirror?', 'How Hot Can It Get?', 'The Brachistochrone', 'Fixed Points', 'The Zipf Mystery'],
        'Corridor Crew': ['VFX Artists React to Bad CGI 47', 'We Made Squid Game in Real Life', 'Stuntmen React to Bad Hollywood Stunts', 'How to Film a Car Chase on Zero Budget', 'We Made a Marvel-Level Action Scene', 'Animators vs Their Own Animations', 'Why CGI Looks Bad in New Movies', 'Making the Impossible Camera Move', 'Real Explosions vs Movie Explosions', 'We Fixed the Worst CGI in Movie History', '$1 vs $10,000,000 Movie Set'],
        'Nile Red': ['Making transparent wood', 'Making aerogel', 'Making superconductors', 'Making uranium glass', 'I made the worlds clearest ice', 'Making cotton candy from dryer lint', 'Making a mirror that reflects everything', 'I turned plastic gloves into hot sauce', 'Making stinky perfume from scratch', 'Dissolving a car with chemicals', 'The most satisfying chemical reactions'],
        'Practical Engineering': ['How Does a Hydroelectric Dam Work', 'The Genius of Sewer Design', 'The Problem with Trying to Build a Road', 'Why Tunnels Dont Collapse', 'How Water Towers Work', 'Why Most Bridges Are Not Suspension Bridges', 'The Hidden Infrastructure of Modern Cities', 'What Makes a Good Foundation', 'Why Americas Power Grid is So Fragile', 'How Does a Water Treatment Plant Work', 'Earthquake Engineering Explained']
      };
      const channels = Object.keys(channelData);
      const now = new Date();
      const events = [];
      /* Weighted channel popularity: MrBeast & MKBHD watched more */
      const chWeights = [16, 12, 14, 10, 13, 8, 9, 7, 8, 6, 5, 9, 8, 7, 6];
      const chCum = []; let cc = 0; chWeights.forEach(w => { cc += w; chCum.push(cc) });
      function pickChannel() { const r = Math.random() * cc; for (let i = 0; i < chCum.length; i++) { if (r < chCum[i]) return channels[i] } return channels[0] }
      for (let i = 0; i < 365; i++) {
        const date = new Date(now - i * 86400000);
        const isWE = date.getDay() === 0 || date.getDay() === 6;
        /* Seasonal variation: more watching in winter months */
        const month = date.getMonth();
        const seasonal = [1.2, 1.15, 1.0, .9, .85, .8, .75, .8, .9, 1.0, 1.1, 1.3][month];
        const baseN = isWE ? Math.floor(Math.random() * 16) + 8 : Math.floor(Math.random() * 10) + 4;
        const n = Math.round(baseN * seasonal);
        for (let j = 0; j < n; j++) {
          const ch = pickChannel();
          const vids = channelData[ch];
          const vid = vids[Math.floor(Math.random() * vids.length)];
          /* Realistic hour-of-day weighting: peak evenings, dip at night */
          const hw = [.15, .08, .05, .04, .03, .05, .12, .35, .55, .7, .75, .8, .85, .78, .72, .7, .78, .95, 1.2, 1.45, 1.5, 1.35, 1.0, .5];
          let hour = 0, r = Math.random() * hw.reduce((a, b) => a + b, 0), cum = 0;
          for (let h = 0; h < 24; h++) { cum += hw[h]; if (r < cum) { hour = h; break } }
          const ts = new Date(date); ts.setHours(hour, Math.floor(Math.random() * 60), Math.floor(Math.random() * 60), 0);
          events.push({ ts: ts.toISOString(), channel: ch, title: vid, artist: ch, track: vid, ms: 0, skipped: false, platform: '', fullMs: 0 });
        }
      }
      /* Demo music library with realistic song/album names */
      const musicLib = [
        { artist: 'Taylor Swift', songs: ['Anti-Hero', 'Cruel Summer', 'Blank Space', 'Shake It Off', 'Love Story', 'Cardigan', 'All Too Well', 'Lavender Haze', 'Midnight Rain', 'Style', 'Wildest Dreams', 'Enchanted'], albums: ['Midnights', '1989', 'Folklore', 'Evermore', 'Red', 'Lover'] },
        { artist: 'Drake', songs: ['Gods Plan', 'One Dance', 'Hotline Bling', 'Rich Flex', 'Started From The Bottom', 'In My Feelings', 'Nice For What', 'Passionfruit', 'Hold On Were Going Home', 'Headlines'], albums: ['Certified Lover Boy', 'Scorpion', 'Views', 'Her Loss', 'Take Care'] },
        { artist: 'The Weeknd', songs: ['Blinding Lights', 'Save Your Tears', 'Starboy', 'Die For You', 'After Hours', 'Heartless', 'I Feel It Coming', 'The Hills', 'Cant Feel My Face', 'Call Out My Name'], albums: ['After Hours', 'Dawn FM', 'Starboy', 'Beauty Behind the Madness', 'Kiss Land'] },
        { artist: 'Billie Eilish', songs: ['bad guy', 'Happier Than Ever', 'Ocean Eyes', 'Therefore I Am', 'Lovely', 'Everything I Wanted', 'When The Partys Over', 'Birds of a Feather', 'Lunch', 'NDA'], albums: ['When We All Fall Asleep', 'Happier Than Ever', 'Hit Me Hard and Soft'] },
        { artist: 'Kendrick Lamar', songs: ['HUMBLE', 'DNA', 'Swimming Pools', 'Alright', 'Money Trees', 'Not Like Us', 'United in Grief', 'LOVE', 'Bitch Dont Kill My Vibe', 'King Kunta'], albums: ['DAMN', 'Mr Morale', 'good kid m.A.A.d city', 'To Pimp a Butterfly'] },
        { artist: 'Doja Cat', songs: ['Say So', 'Kiss Me More', 'Need to Know', 'Streets', 'Woman', 'Paint The Town Red', 'Get Into It Yuh', 'Boss Bitch', 'You Right', 'Agora Hills'], albums: ['Planet Her', 'Hot Pink', 'Scarlet'] },
        { artist: 'SZA', songs: ['Kill Bill', 'Good Days', 'Shirt', 'I Hate U', 'Nobody Gets Me', 'Snooze', 'Kiss Me More', 'Love Galore', 'Garden', 'Broken Clocks'], albums: ['SOS', 'Ctrl', 'Lana'] },
        { artist: 'Bad Bunny', songs: ['Titi Me Pregunto', 'Me Porto Bonito', 'Dakiti', 'Yonaguni', 'Callaita', 'Moscow Mule', 'Ojitos Lindos', 'Efecto', 'WHERE SHE GOES', 'Monaco'], albums: ['Un Verano Sin Ti', 'YHLQMDLG', 'El Ultimo Tour Del Mundo', 'Nadie Sabe Lo Que Va a Pasar'] },
        { artist: 'Harry Styles', songs: ['As It Was', 'Watermelon Sugar', 'Adore You', 'Sign of the Times', 'Late Night Talking', 'Golden', 'Falling', 'Kiwi', 'Lights Up', 'Matilda'], albums: ['Harrys House', 'Fine Line', 'Harry Styles'] },
        { artist: 'Olivia Rodrigo', songs: ['drivers license', 'good 4 u', 'vampire', 'deja vu', 'brutal', 'traitor', 'happier', 'All-American Bitch', 'get him back!', 'obsessed'], albums: ['SOUR', 'GUTS'] },
        { artist: 'Ariana Grande', songs: ['thank u next', '7 rings', 'positions', 'no tears left to cry', 'Into You', 'yes and?', 'we cant be friends', 'Side To Side', 'Break Free', 'Problem'], albums: ['thank u next', 'Positions', 'eternal sunshine', 'Sweetener'] },
        { artist: 'BTS', songs: ['Dynamite', 'Butter', 'Boy With Luv', 'Fake Love', 'Spring Day', 'DNA', 'IDOL', 'MIC Drop', 'Black Swan', 'Life Goes On'], albums: ['BE', 'Map of the Soul: 7', 'Love Yourself: Tear', 'Wings'] },
        { artist: 'Ed Sheeran', songs: ['Shape of You', 'Perfect', 'Photograph', 'Thinking Out Loud', 'Bad Habits', 'Castle on the Hill', 'Shivers', 'Eyes Closed', 'Galway Girl', 'Happier'], albums: ['Divide', 'Equals', 'Subtract', 'Multiply'] },
        { artist: 'Dua Lipa', songs: ['Levitating', 'Dont Start Now', 'New Rules', 'Physical', 'One Kiss', 'Break My Heart', 'Love Again', 'Training Season', 'Illusion', 'Houdini'], albums: ['Future Nostalgia', 'Radical Optimism', 'Dua Lipa'] },
        { artist: 'Post Malone', songs: ['Rockstar', 'Sunflower', 'Circles', 'Better Now', 'Psycho', 'Congratulations', 'I Like You', 'Chemical', 'White Iverson', 'Mourning'], albums: ['Beerbongs', 'Hollywoods Bleeding', 'Austin', 'Twelve Carat Toothache'] }
      ];
      ytMusicData = [];
      musicLib.forEach(({ artist, songs, albums }) => {
        /* Each artist gets a weighted random number of saved songs */
        const count = Math.floor(Math.random() * 40) + 20;
        for (let i = 0; i < count; i++) {
          const song = songs[Math.floor(Math.random() * songs.length)];
          const album = albums[Math.floor(Math.random() * albums.length)];
          ytMusicData.push({ title: song, artist, album });
        }
      });
      /* Shuffle music library */
      for (let i = ytMusicData.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[ytMusicData[i], ytMusicData[j]] = [ytMusicData[j], ytMusicData[i]] }
      return events.sort((a, b) => new Date(a.ts) - new Date(b.ts));
    }

    /* ═══════════════════════════════════════
       FILE HANDLING — SPOTIFY
    ═══════════════════════════════════════ */
    // Expand any .zip in the selection (Spotify / Takeout exports arrive zipped) into plain File objects
    async function expandZips(fileList, keepExt) {
      const out = [];
      for (const fi of Array.from(fileList)) {
        if (!/\.zip$/i.test(fi.name)) { out.push(fi); continue; }
        if (typeof JSZip === 'undefined') { console.warn('JSZip unavailable, skipping', fi.name); continue; }
        try {
          const zip = await JSZip.loadAsync(fi);
          const entries = Object.values(zip.files).filter(z => !z.dir && keepExt.test(z.name) && !/(^|\/)__MACOSX\//.test(z.name));
          for (const z of entries) {
            const blob = await z.async('blob');
            out.push(new File([blob], z.name.split('/').pop()));
          }
        } catch (e) { console.warn('Could not read zip', fi.name, e); }
      }
      return out;
    }

    // Worker reads AND parses the files, so large exports never block the main thread
    // and the raw text is never held on the main thread.
    const PARSE_WORKER_SRC = `
      self.onmessage = async function(e) {
        const out = [];
        for (const file of e.data) {
          try { out.push({ name: file.name, data: JSON.parse(await file.text()), ok: true }); }
          catch (err) { out.push({ name: file.name, data: null, ok: false }); }
        }
        self.postMessage(out);
      };
    `;
    async function parseJsonFilesOnMainThread(files) {
      const out = [];
      for (const fi of files) {
        try { out.push({ name: fi.name, data: JSON.parse(await fi.text()), ok: true }); }
        catch (e) { out.push({ name: fi.name, data: null, ok: false }); }
      }
      return out;
    }
    // Failed import: return to the upload screen without wiping a previously saved session
    function backToDropzone() {
      setTimeout(() => {
        document.getElementById('loader').style.display = 'none';
        document.getElementById('dropzone').style.display = 'block';
      }, 1800);
    }
    function finishSpotifyParse(parsed) {
      parseFiles(parsed);
      if (!S.length) {
        showLoader('NO LISTENING HISTORY FOUND');
        backToDropzone();
        return;
      }
      saveSessionToDB().catch(()=>{});
      showDash(false);
    }

    async function handleFiles(f) {
      if (!f.length) return;
      showLoader('READING FILES...');
      const files = (await expandZips(f, /\.json$/i)).filter(fi => /\.json$/i.test(fi.name));
      window._lastFileNames = files.map(x => x.name);
      if (!files.length) { showLoader('NO .JSON FILES FOUND'); backToDropzone(); return; }
      showLoader('PARSING...');
      let worker = null, workerUrl = null;
      try {
        workerUrl = URL.createObjectURL(new Blob([PARSE_WORKER_SRC], { type: 'application/javascript' }));
        worker = new Worker(workerUrl);
      } catch (e) { worker = null; }
      if (!worker) { finishSpotifyParse(await parseJsonFilesOnMainThread(files)); return; }
      const cleanup = () => { worker.terminate(); URL.revokeObjectURL(workerUrl); };
      worker.onmessage = e => { cleanup(); finishSpotifyParse(e.data); };
      worker.onerror = async () => { cleanup(); finishSpotifyParse(await parseJsonFilesOnMainThread(files)); };
      worker.postMessage(files);
    }

    // Spotify's account-data export (StreamingHistory_music_*.json) writes endTime as
    // "YYYY-MM-DD HH:MM" in UTC with no zone marker; new Date() would read it as local time.
    function normalizeSpotifyTs(s) {
      const raw = s.ts || s.endTime || s.timestamp || '';
      if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(raw)) {
        return raw.replace(' ', 'T') + (raw.length === 16 ? ':00' : '') + 'Z';
      }
      return raw;
    }

    function parseFiles(res) {
      S = []; lib = null;
      const errors = [];
      let raw = [];
      for (const item of res) {
        try {
          if (item.ok === false) { errors.push(item.name); continue; }
          const d = item.ok !== undefined ? item.data : JSON.parse(item.content);
          if (!d) { errors.push(item.name); continue; }
          const ln = item.name.toLowerCase();
          if (ln.includes('yourlibrary') || ln.includes('your_library')) { lib = deepClean(d); }
          else if (Array.isArray(d) && d.length && d[0] && (d[0].endTime || d[0].ts)) { raw.push(...d); }
        } catch (e) { errors.push(item.name); }
      }
      // Show error banner for failed files
      if (errors.length) {
        const banner = document.createElement('div');
        banner.className = 'parse-error-banner';
        banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;background:#1a0505;border-bottom:2px solid #e05555;padding:12px 20px;display:flex;align-items:center;gap:12px;font-family:var(--mono);font-size:.72rem;color:#e05555;animation:slideDown .3s ease';
        banner.textContent = `⚠ ${errors.length} file(s) could not be parsed: ${errors.join(', ')}`;
        const closeBtn = document.createElement('button');
        closeBtn.textContent = '✕';
        closeBtn.style.cssText = 'background:none;border:1px solid #e05555;color:#e05555;border-radius:3px;padding:2px 8px;cursor:pointer;margin-left:auto;flex-shrink:0;font-size:.7rem';
        closeBtn.addEventListener('click', () => banner.remove());
        banner.appendChild(closeBtn);
        document.body.appendChild(banner);
        setTimeout(() => banner.remove(), 15000);
      }
      const seen = new Set();
      for (const s of raw) {
        if (!s) continue;
        const track = s.trackName || s.master_metadata_track_name || s.track;
        // Podcast episodes, audiobooks and video entries carry no track name: they are not music plays
        if (!track) continue;
        const ts = normalizeSpotifyTs(s);
        const artist = s.artistName || s.master_metadata_album_artist_name || s.artist || 'Unknown';
        const ms = s.msPlayed || s.ms_played || s.ms || 0;
        // The same play can appear twice when overlapping exports (or the same file) are dropped together
        const key = ts + '|' + track + '|' + artist + '|' + ms;
        if (seen.has(key)) continue;
        seen.add(key);
        S.push({
          ts, artist: cleanText(artist), track: cleanText(track), ms,
          skipped: s.skipped === true, platform: cleanText(s.platform || ''), fullMs: s.fullMs || 0,
          uri: s.spotify_track_uri || ''
        });
      }
      S.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
    }

    /* ═══════════════════════════════════════
       FILE HANDLING — YOUTUBE
    ═══════════════════════════════════════ */
    async function handleYTFiles(fileList) {
      if (!fileList.length) return;
      showLoader('READING YT FILES...');
      const f = await expandZips(fileList, /\.(html|csv)$/i);
      window._lastFileNames = f.map(x => x.name);
      const r = [];
      for (const fi of f) {
        // Skip image files and channel/video-metadata CSVs we don't use
        const ln = fi.name.toLowerCase();
        const skip = ln.endsWith('.jpg') || ln.endsWith('.png') || ln.endsWith('.jpeg') ||
          ln.includes('channel feature') || ln.includes('channel page') || ln.includes('channel url') ||
          ln.includes('channel community') || ln.includes('video recordings') || ln.includes('video texts');
        if (skip) continue;
        r.push(new Promise(res => {
          const rd = new FileReader();
          rd.onload = () => res({ name: fi.name, content: rd.result, type: fi.name.split('.').pop().toLowerCase(), size: fi.size });
          rd.onerror = () => res({ name: fi.name, content: '', type: fi.name.split('.').pop().toLowerCase(), size: 0, error: true });
          rd.readAsText(fi);
        }));
      }
      if (!r.length) { showLoader('NO VALID FILES'); backToDropzone(); return; }
      Promise.all(r).then(res => {
        showLoader('PARSING ' + res.length + ' FILES...');
        // Parse in next tick so loader renders
        setTimeout(() => {
          try {
            parseYTFiles(res);
          } catch(e) {
            console.error('parseYTFiles error:', e);
          }
          console.log('Parse complete — S.length:', S.length, 'search:', ytSearchData.length, 'subs:', ytSubscriptions.length, 'comments:', ytComments.length, 'playlists:', Object.keys(ytPlaylists).length);
          saveSessionToDB().catch(()=>{});
          showYTDash(false);
        }, 100);
      });
    }
    function parseCSVRows(content) {
      // RFC 4180: quoted fields may contain commas, escaped quotes ("") and line breaks.
      // Splitting on '\n' first (old behaviour) broke every multi-line comment/live-chat row.
      const records = [];
      let row = [], cur = '', inQ = false;
      const text = (content || '').replace(/^﻿/, '');
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (inQ) {
          if (ch === '"') {
            if (text[i + 1] === '"') { cur += '"'; i++; }
            else inQ = false;
          } else cur += ch;
        } else if (ch === '"') inQ = true;
        else if (ch === ',') { row.push(cur); cur = ''; }
        else if (ch === '\n' || ch === '\r') {
          if (ch === '\r' && text[i + 1] === '\n') i++;
          row.push(cur); cur = '';
          records.push(row); row = [];
        } else cur += ch;
      }
      if (cur !== '' || row.length) { row.push(cur); records.push(row); }
      if (!records.length) return [];
      const header = records[0].map(h => h.trim().toLowerCase());
      const rows = [];
      for (let r = 1; r < records.length; r++) {
        const cols = records[r];
        if (cols.length < 2) continue;
        const obj = {};
        header.forEach((h, idx) => { obj[h] = (cols[idx] || '').trim(); });
        rows.push(obj);
      }
      return rows;
    }

    // Helper: decode HTML entities from Google Takeout text
    function decodeHTML(str) {
      if (!str) return str;
      return str.replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&apos;/g,"'").replace(/&nbsp;/g,' ');
    }

    // Helper: parse Google Takeout timestamp "Apr 17, 2026, 9:44:30 PM GMT+05:30"
    // Note: Google uses U+202F narrow no-break space between time and AM/PM
    function parseGTTimestamp(str) {
      if (!str) return null;
      // Normalize narrow no-break space (U+202F) and non-breaking space (U+00A0) to regular space
      str = str.replace(/\u202f/g, ' ').replace(/\u00a0/g, ' ');
      const m = str.match(/^(.+?)\s+GMT([+-])(\d{2}):(\d{2})$/);
      if (m) {
        const base = new Date(m[1]);
        if (!isNaN(base)) {
          const offMin = (parseInt(m[3]) * 60 + parseInt(m[4])) * (m[2] === '+' ? -1 : 1);
          return new Date(base.getTime() + offMin * 60000).toISOString();
        }
      }
      const d = new Date(str);
      return isNaN(d) ? null : d.toISOString();
    }

    // Helper: unwrap Google Takeout JSON-encoded text fields e.g. {"text":"hello"}
    function unwrapGTText(raw) {
      if (!raw) return '';
      let s = String(raw).trim();
      // Handle Excel-style double-quote escaping: {""text"":""hello""} -> {"text":"hello"}
      if (s.startsWith('{') && s.includes('""')) s = s.replace(/""/g, '"');
      if (s.startsWith('{')) {
        // Try standard JSON first
        try {
          const obj = JSON.parse(s);
          return obj.text || obj.message || obj.content || Object.values(obj).find(v => typeof v === 'string' && v.length > 0) || '';
        } catch (e) {}
        // Try quoted key: {"text":"..."} or {text:"..."}
        const m1 = s.match(/"text"\s*:\s*"((?:[^"\\]|\\.)*)"/);
        if (m1) return m1[1].replace(/\\"/g, '"');
        const m2 = s.match(/text\s*:\s*"((?:[^"\\]|\\.)*)"/);
        if (m2) return m2[1].replace(/\\"/g, '"');
        // Handle unquoted value: {text:hello world} — Google Takeout actual format
        const m3 = s.match(/^\{\s*(?:"?text"?|text)\s*:\s*(.*?)\s*\}$/s);
        if (m3) {
          let val = m3[1].trim();
          // Remove surrounding quotes if present
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
          }
          return val;
        }
        // Fallback: strip outer braces and return remainder after first colon
        const colonIdx = s.indexOf(':');
        if (colonIdx !== -1) {
          let val = s.slice(colonIdx + 1, -1).trim();
          if ((val.startsWith('"') && val.endsWith('"'))) val = val.slice(1,-1);
          return val;
        }
        return s;
      }
      return s;
    }

    function parseYTFiles(files) {
      S = []; ytMusicData = []; ytSearchData = []; ytSubscriptions = []; ytComments = []; ytLiveChats = []; ytPlaylists = {};
      for (const { name, content, type } of files) {
        const ln = name.toLowerCase();

        // ── WATCH HISTORY HTML ──
        if (type === 'html' && ln.includes('watch')) {
          // REGEX-BASED PARSER — avoids DOMParser choking on large files
          for (const { block, tsISO } of parseGTChunks(content)) {
            const links = [];
            let lm;
            const lre = /<a[^>]+href="([^"]*)"[^>]*>([^<]{1,200})<\/a>/gi;
            lre.lastIndex = 0;
            while ((lm = lre.exec(block)) !== null) {
              links.push({ href: lm[1], text: lm[2].trim() });
            }
            const vidLink = links.find(l => l.href.includes('watch?v=') || l.href.includes('youtu.be/') || l.href.includes('youtube.com/shorts/'));
            // Only process actual watched videos (skip community posts, visits, etc.)
            if (!vidLink) continue;
            // Skip deleted/unavailable videos where title = URL (video was removed)
            const rawTitle = vidLink.text.trim();
            if (rawTitle.startsWith('http') || rawTitle.startsWith('www.youtube')) continue;
            // Channel link — exclude myaccount.google.com "here" footer links
            const chanLink = links.find(l => (l.href.includes('/channel/') || l.href.includes('/@') || l.href.includes('/user/')) && !l.href.includes('myaccount'));
            // Safe fallback: use next non-myaccount, non-youtube-watch link as channel
            const safeFallbackChan = links.find(l => !l.href.includes('watch?v=') && !l.href.includes('youtu.be/') && !l.href.includes('shorts/') && !l.href.includes('myaccount') && !l.href.includes('/post/'));
            const channel = decodeHTML(chanLink?.text || safeFallbackChan?.text || 'Unknown Channel');
            S.push({ ts: tsISO, artist: channel, track: decodeHTML(rawTitle), channel, ms: 0, skipped: false, platform: '', fullMs: 0 });
          }
          // Fallback for older format
          if (!S.length) {
            const ENTRY_RE = /Watched\s*<a[^>]+href="([^"]*)"[^>]*>([^<]{1,300})<\/a>[\s\S]{0,500}?<a[^>]+href="([^"]*)"[^>]*>([^<]{1,200})<\/a>[\s\S]{0,300}?([A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2}(?::\d{2})?\s[AP]M(?:\s+GMT[+-]\d{2}:\d{2})?)/gi;
            let em;
            while ((em = ENTRY_RE.exec(content)) !== null) {
              const tsISO = parseGTTimestamp(em[5]);
              if (!tsISO) continue;
              S.push({ ts: tsISO, artist: em[4].trim(), track: em[2].trim(), channel: em[4].trim(), ms: 0, skipped: false, platform: '', fullMs: 0 });
            }
          }
          console.log('watch-history parsed:', S.length, 'entries');
        }

        // ── SEARCH HISTORY HTML ──
        else if (type === 'html' && ln.includes('search')) {
          for (const { block, tsISO } of parseGTChunks(content)) {
            const slm = block.match(/<a[^>]+href="([^"]*)"[^>]*>([^<]{1,300})<\/a>/i);
            const query = slm ? slm[2].trim() : null;
            if (query) ytSearchData.push({ ts: tsISO, query });
          }
          if (!ytSearchData.length) {
            const SENTRY_RE = /Searched\s+for\s+<a[^>]*>([^<]{1,200})<\/a>[\s\S]{0,300}?([A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2}(?::\d{2})?\s[AP]M(?:\s+GMT[+-]\d{2}:\d{2})?)/gi;
            let sem;
            while ((sem = SENTRY_RE.exec(content)) !== null) {
              const tsISO = parseGTTimestamp(sem[2]);
              if (tsISO) ytSearchData.push({ ts: tsISO, query: sem[1].trim() });
            }
          }
          console.log('search-history parsed:', ytSearchData.length, 'entries');
        }

        // ── SUBSCRIPTIONS CSV ──
        // Actual cols: Channel Id, Channel Url, Channel Title
        else if (type === 'csv' && ln.includes('subscription')) {
          parseCSVRows(content).forEach(row => {
            const name = row['channel title'] || row['channeltitle'] || row['title'] || row['name'] || row['channel name'] || Object.values(row).find(v => v && v.length > 1 && !v.startsWith('UC') && !v.startsWith('http')) || '';
            const url = row['channel url'] || row['channelurl'] || row['url'] || '';
            const id = row['channel id'] || row['channelid'] || '';
            if (name && name.length > 0) ytSubscriptions.push({ name: name.trim(), url, id });
          });
          console.log('subscriptions parsed:', ytSubscriptions.length);
        }

        // ── COMMENTS CSV ──
        // Actual cols: Comment ID, Channel ID, Comment Create Timestamp, Price, Parent Comment ID, Post ID, Video ID, Comment Text, Top-Level Comment ID
        // Comment Text is JSON-encoded: {"text":"..."}
        else if (type === 'csv' && ln.includes('comment')) {
          const rows = parseCSVRows(content);
          if (rows.length) console.log('comments cols:', Object.keys(rows[0]).join(', '));
          rows.forEach(row => {
            const rawText = row['comment text'] || row['commenttext'] || row['content'] || row['text'] || row['value'] || '';
            const text = unwrapGTText(rawText);
            const ts = row['comment create timestamp'] || row['createtimestamp'] || row['date'] || row['timestamp'] || row['createdat'] || row['time'] || '';
            const videoId = row['video id'] || row['videoid'] || row['post id'] || row['url'] || '';
            if (text && text.length > 0) ytComments.push({ text: text.trim(), ts, videoId });
          });
          console.log('comments parsed:', ytComments.length);
        }

        // ── LIVE CHATS CSV ──
        // Actual cols: Live Chat ID, Channel ID, Live Chat Create Timestamp, Price, Video ID, Live Chat Text
        // Live Chat Text is JSON-encoded: {"text":"..."} or {"text":"","emoji":{...}}
        else if (type === 'csv' && (ln.includes('live chat') || ln.includes('live_chat'))) {
          const rows = parseCSVRows(content);
          if (rows.length) console.log('live chat cols:', Object.keys(rows[0]).join(', '));
          rows.forEach(row => {
            const rawMsg = row['live chat text'] || row['livechattext'] || row['message'] || row['message text'] || row['messagetext'] || row['text'] || row['content'] || '';
            const msg = unwrapGTText(rawMsg);
            const ts = row['live chat create timestamp'] || row['createtimestamp'] || row['date'] || row['timestamp'] || '';
            const videoId = row['video id'] || row['videoid'] || '';
            if (msg && msg.length > 0) ytLiveChats.push({ msg: msg.trim(), ts, videoId });
          });
          console.log('live chats parsed:', ytLiveChats.length);
        }

        // ── PLAYLIST METADATA CSV (playlists.csv) ── skip, it's metadata not video list
        else if (type === 'csv' && ln === 'playlists.csv') {
          const rows = parseCSVRows(content);
          // Store playlist names for display but don't treat as video list
          rows.forEach(row => {
            const pname = row['playlist title (original)'] || row['playlist title'] || row['title'] || '';
            if (pname) { if (!ytPlaylists[pname]) ytPlaylists[pname] = []; }
          });
          console.log('playlists metadata:', rows.length, 'playlists');
        }

        // ── PLAYLIST VIDEO CSVs ──
        // Actual cols: Video ID, Playlist Video Creation Timestamp (NO title/channel — just IDs)
        // These are named like "goosebumps-videos.csv", "peak-videos.csv", "Watch_later-videos.csv" etc.
        else if (type === 'csv' && (ln.includes('-videos') || ln.includes('_videos') || ln.includes('watch later') || ln.includes('watch_later') || ln.includes('nostalgia') || ln.includes('goosebump') || ln.includes('peak') || ln.includes('music-video'))) {
          const rows = parseCSVRows(content);
          if (rows.length) console.log('playlist', name, 'cols:', Object.keys(rows[0]).join(', '));
          // Derive playlist name from filename
          const playlistName = name
            .replace(/-videos\.csv$/i,'').replace(/_videos\.csv$/i,'')
            .replace(/\.csv$/i,'').replace(/-/g,' ').replace(/_/g,' ').trim();
          if (!ytPlaylists[playlistName]) ytPlaylists[playlistName] = [];
          rows.forEach(row => {
            // Actual format: only Video ID + timestamp. Use Video ID as title placeholder.
            const videoId = row['video id'] || row['videoid'] || '';
            const title = row['video title'] || row['videotitle'] || row['title'] || row['name'] || (videoId ? videoId : '');
            const channel = row['channel title'] || row['channeltitle'] || row['channel'] || '';
            const url = row['video url'] || row['videourl'] || row['url'] || (videoId ? `https://youtube.com/watch?v=${videoId}` : '');
            const ts = row['playlist video creation timestamp'] || row['time added'] || row['timeadded'] || '';
            if (videoId || title) ytPlaylists[playlistName].push({ title: title.trim(), channel: channel.trim(), url, videoId, ts });
          });
          console.log('playlist', playlistName, ':', ytPlaylists[playlistName].length, 'entries');
        }

        // ── MUSIC LIBRARY CSV ──
        // Actual cols: Video ID, Song Title, Album Title, Artist Name 1..5
        else if (type === 'csv' && ln.includes('music') && (ln.includes('library') || ln.includes('song'))) {
          const rows = parseCSVRows(content);
          if (rows.length) console.log('music library cols:', Object.keys(rows[0]).join(', '));
          rows.forEach(row => {
            const title = row['song title'] || row['title'] || row['track title'] || row['video title'] || row['name'] || '';
            // Artist Name 1 is the primary; fallback to other variants
            const artist = row['artist name 1'] || row['artist name'] || row['artist'] || row['channel title'] || 'Unknown';
            const album = row['album title'] || row['album'] || '';
            if (title) ytMusicData.push({ title: title.trim(), artist: artist.trim(), album: album.trim() });
          });
          console.log('music library parsed:', ytMusicData.length);
        }
      }
      // Neutralize every imported string (titles, channels, comments, playlist names…) and
      // keep only http(s) links, so file content can never inject markup or javascript: URLs
      S = deepClean(S);
      ytSearchData = deepClean(ytSearchData);
      ytSubscriptions = deepClean(ytSubscriptions).map(x => ({ ...x, url: safeUrl(x.url) }));
      ytComments = deepClean(ytComments);
      ytLiveChats = deepClean(ytLiveChats);
      ytMusicData = deepClean(ytMusicData);
      ytPlaylists = deepClean(ytPlaylists);
      Object.keys(ytPlaylists).forEach(k => { ytPlaylists[k] = ytPlaylists[k].map(v => ({ ...v, url: safeUrl(v.url) })); });
      S.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
      ytWatchData = [...S];
      console.log('=== YT PARSE SUMMARY ===');
      console.log('Watch history:', S.length, 'videos');
      console.log('Search history:', ytSearchData.length, 'searches');
      console.log('Subscriptions:', ytSubscriptions.length, 'channels');
      console.log('Comments:', ytComments.length, 'comments');
      console.log('Live chats:', ytLiveChats.length, 'messages');
      console.log('Playlists:', Object.keys(ytPlaylists).map(k => k+':'+ytPlaylists[k].length).join(', '));
      console.log('Music library:', ytMusicData.length, 'songs');
    }


    function loadDemo() {
      showLoader('GENERATING DEMO...');
      if (isYT) {
        setTimeout(() => { S = genYTDemo(); showYTDash(true) }, 700);
      } else {
        setTimeout(() => { S = genDemo(); showDash(true) }, 700);
      }
    }
    function showLoader(m) {
      document.getElementById('dropzone').style.display = 'none';
      document.getElementById('loader').style.display = 'flex';
      document.getElementById('lmsg').textContent = m;
    }
    /* P6 fix: debounced ScrollTrigger.refresh — coalesces rapid calls into one */
    let _stRefreshTimer = null;
    function debouncedSTRefresh(delay) {
      clearTimeout(_stRefreshTimer);
      _stRefreshTimer = setTimeout(() => {
        if (typeof ScrollTrigger !== 'undefined') debouncedSTRefresh();
      }, delay || 350);
    }
    function showDash(d) {
      setTimeout(() => {
        document.getElementById('loader').style.display = 'none';
        render(d);
        document.getElementById('dashboard').style.display = 'block';
        document.getElementById('yt-watch-dash').style.display = 'block';
        document.getElementById('yt-music-dash').style.display = 'none';
        document.getElementById('decPlatSection').style.display = '';
        dashboardOpen = true;
        document.body.setAttribute('data-view', 'dashboard');
        lockToggle(true);
        document.getElementById('exportBtn').style.display = '';
        document.getElementById('dataExportBtn').style.display = '';
        initAnim();
      }, 400);
    }
    function showYTDash(d) {
      setTimeout(() => {
        document.getElementById('loader').style.display = 'none';
        // Default to watch tab if we have watch data, else music
        if (S.length) {
          renderYTWatch(d);
          switchYTTab('watch');
        } else if (ytMusicData.length) {
          switchYTTab('music');
        }
        document.getElementById('dashboard').style.display = 'block';
        dashboardOpen = true;
        document.body.setAttribute('data-view', 'dashboard');
        lockToggle(true);
        document.getElementById('exportBtn').style.display = '';
        document.getElementById('dataExportBtn').style.display = '';
        initAnim();
      }, 400);
    }

    /* ═══════════════════════════════════════
       LOCK / UNLOCK TOGGLE
    ═══════════════════════════════════════ */
    function lockToggle(lock) {
      const btn = document.getElementById('themeToggleBtn');
      btn.disabled = lock;
    }

    /* ═══════════════════════════════════════
       GO HOME
    ═══════════════════════════════════════ */
    function goHome() {
      if (dashboardOpen) {
        // Animate dashboard out
        gsap.to('#dashboard', {
          opacity: 0, y: -18, duration: .3, onComplete: () => {
            document.getElementById('dashboard').style.display = 'none';
            document.getElementById('dashboard').style.opacity = '';
            document.getElementById('dashboard').style.transform = '';
          }
        });
      }
      S = []; lib = null; tkMap = {}; top50open = false; ytMusicData = []; ytWatchData = []; ytSearchData = []; ytSubscriptions = []; ytComments = []; ytLiveChats = []; ytPlaylists = {};
      // Memory leak: clear all tracked intervals
      _intervals.forEach(id => { try { clearInterval(id) } catch(e){} }); _intervals = [];
      // Clear requestAnimationFrame
      if (window._rafIds) { window._rafIds.forEach(id => cancelAnimationFrame(id)); window._rafIds = []; }
      clearMemo();
      destroyAllCharts();
      if (mci) { mci.destroy(); mci = null }
      if (typeof genreCI !== 'undefined' && genreCI) { genreCI.destroy(); genreCI = null }
      if (typeof cmpCI !== 'undefined' && cmpCI) { cmpCI.destroy(); cmpCI = null }
      if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.getAll().forEach(t => t.kill());
      document.getElementById('dropzone').style.display = 'block';
      document.getElementById('loader').style.display = 'none';
      document.getElementById('exportBtn').style.display = 'none';
      document.getElementById('dataExportBtn').style.display = 'none';
      document.getElementById('dataExportMenu').style.display = 'none';
      clearSessionDB().catch(()=>{});
      dashboardOpen = false;
      document.body.setAttribute('data-view', 'home');
      lockToggle(false);
      // Bug fix: ensure ctx-shifted state is cleared on home navigation
      if (typeof _setCtxShift === 'function') _setCtxShift(false);
      // P3 fix: resume bg particles on landing page
      startBgCanvas();
      // Animate dropzone back in
      gsap.fromTo('#dropzone', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: .4, delay: .1, ease: 'power2.out' });
    }

    // Memory leak: clear intervals & RAF on tab close
    window._rafIds = [];
    window.addEventListener('beforeunload', () => {
      _intervals.forEach(id => { try { clearInterval(id) } catch(e){} });
      if (window._rafIds) window._rafIds.forEach(id => cancelAnimationFrame(id));
    });

    /* ═══════════════════════════════════════
       YT TAB SWITCHER
    ═══════════════════════════════════════ */
    function switchYTTab(tab) {
      document.getElementById('ytTabWatch').classList.toggle('act', tab === 'watch');
      document.getElementById('ytTabMusic').classList.toggle('act', tab === 'music');
      const wd = document.getElementById('yt-watch-dash');
      const md = document.getElementById('yt-music-dash');
      if (tab === 'watch') {
        wd.style.display = 'block';
        md.style.display = 'none';
        gsap.fromTo(wd, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: .3, ease: 'power2.out' });
        if (!S.length && ytWatchData.length) { S = [...ytWatchData]; renderYTWatch(false); }
      } else {
        wd.style.display = 'none';
        md.style.display = 'block';
        gsap.fromTo(md, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: .3, ease: 'power2.out' });
        renderYTMusic();
      }
    }

    /* ═══════════════════════════════════════
       RENDER YT WATCH HISTORY
    ═══════════════════════════════════════ */
    function renderYTWatch(demo) {
      document.getElementById('top50Label').textContent = 'Your Top 50 Videos';
      document.getElementById('topArtistLabel').textContent = 'Top Channels';
      document.getElementById('heatmapTitle').textContent = 'When do you watch most?';
      document.getElementById('heatmapLabel').textContent = 'Hour & Day Patterns';
      document.getElementById('artistDiveLabel').textContent = 'Channel Deep Dive';
      document.getElementById('artistDiveHint').textContent = 'Click any channel for your stats with them';
      document.getElementById('decPlatSection').style.display = 'none';
      render(demo);
      document.getElementById('hbadge').textContent = demo ? 'DEMO MODE — SAMPLE YOUTUBE DATA' : 'YOUR YOUTUBE WATCH HISTORY';
      renderYTSearch();
      renderYTSubscriptions();
      renderYTComments();
      renderYTPlaylists();
    }

    function renderYTSearch() {
      const sec = document.getElementById('yt-search-section');
      const body = document.getElementById('yt-search-body');
      if (!ytSearchData.length) { if(sec) sec.style.display='none'; return; }
      if(sec) sec.style.display='';
      if(body) { body.classList.remove('collapsed'); body.style.maxHeight = 'none'; }

      const total = ytSearchData.length;
      const qMap = {};
      ytSearchData.forEach(x => {
        const q = (x.query||'').toLowerCase().trim();
        if (q) qMap[q] = (qMap[q]||0) + 1;
      });
      const topQ = Object.entries(qMap).sort((a,b)=>b[1]-a[1]);
      const uniqueQ = topQ.length;

      // Stats grid
      const statsEl = document.getElementById('yt-search-stats');
      if (statsEl) statsEl.innerHTML = [
        { n: fN(total), l: 'TOTAL SEARCHES', s: 'tracked in history' },
        { n: fN(uniqueQ), l: 'UNIQUE TERMS', s: 'different searches' },
        { n: topQ[0] ? '"'+topQ[0][0]+'"' : '—', l: 'TOP SEARCH', s: topQ[0] ? topQ[0][1]+' times' : '' },
      ].map(c=>`<div class="sc"><div class="sc-val">${c.n}</div><div class="sc-lbl">${c.l}</div><div class="sc-sub">${c.s}</div></div>`).join('');

      // Top search list
      const listEl = document.getElementById('yt-search-list');
      if (listEl) listEl.innerHTML = topQ.slice(0,20).map((([q,cnt],i)=>`
        <div class="ri" style="padding:10px 16px">
          <span class="rn" style="color:var(--muted);font-size:.72rem;font-family:var(--mono);width:24px">${i+1}</span>
          <div style="flex:1;font-size:.85rem;font-weight:600">${q}</div>
          <span style="font-family:var(--mono);font-size:.72rem;color:var(--g)">${cnt}x</span>
        </div>`)).join('');
    }

    function renderYTSubscriptions() {
      const sec = document.getElementById('yt-subs-section');
      const body = document.getElementById('yt-subs-body');
      if (!ytSubscriptions.length) { if(sec) sec.style.display='none'; return; }
      if(sec) sec.style.display='';
      if(body) { body.classList.remove('collapsed'); body.style.maxHeight = 'none'; }

      const total = ytSubscriptions.length;
      // Cross ref with watch history
      const watchedChannels = new Set(S.map(x=>(x.channel||'').toLowerCase()));
      const watched = ytSubscriptions.filter(s => watchedChannels.has((s.name||'').toLowerCase()));
      const ghost = ytSubscriptions.filter(s => !watchedChannels.has((s.name||'').toLowerCase()));
      const watchPct = total ? Math.round((watched.length/total)*100) : 0;

      const statsEl = document.getElementById('yt-subs-stats');
      if (statsEl) statsEl.innerHTML = [
        { n: fN(total), l: 'TOTAL SUBS', s: 'channels subscribed' },
        { n: fN(watched.length), l: 'ACTUALLY WATCHED', s: watchPct+'% of subs' },
        { n: fN(ghost.length), l: 'GHOST SUBS', s: 'subbed, never watched' },
      ].map(c=>`<div class="sc"><div class="sc-val">${c.n}</div><div class="sc-lbl">${c.l}</div><div class="sc-sub">${c.s}</div></div>`).join('');

      // Get watch counts for watched channels
      const chanCounts = {};
      S.forEach(x => { const ch=(x.channel||'').toLowerCase(); chanCounts[ch]=(chanCounts[ch]||0)+1; });

      const watchedEl = document.getElementById('yt-subs-watched');
      if (watchedEl) watchedEl.innerHTML = watched.sort((a,b)=>(chanCounts[(b.name||'').toLowerCase()]||0)-(chanCounts[(a.name||'').toLowerCase()]||0)).slice(0,15).map((s,i)=>`
        <div class="ri" style="padding:10px 16px">
          <span class="rn" style="color:var(--muted);font-size:.72rem;font-family:var(--mono);width:24px">${i+1}</span>
          <div style="flex:1;font-size:.85rem;font-weight:600">${s.name}</div>
          <span style="font-family:var(--mono);font-size:.72rem;color:var(--g)">${chanCounts[(s.name||'').toLowerCase()]||0} views</span>
        </div>`).join('');

      const ghostEl = document.getElementById('yt-subs-ghost');
      if (ghostEl) ghostEl.innerHTML = ghost.slice(0,15).map((s,i)=>`
        <div class="ri" style="padding:10px 16px">
          <span class="rn" style="color:var(--muted);font-size:.72rem;font-family:var(--mono);width:24px">${i+1}</span>
          <div style="flex:1;font-size:.85rem;font-weight:600;color:var(--muted)">${s.name}</div>
          <span style="font-family:var(--mono);font-size:.72rem;color:var(--muted)">0 views</span>
        </div>`).join('');
    }

    function renderYTComments() {
      const sec = document.getElementById('yt-comments-section');
      const body = document.getElementById('yt-comments-body');
      if (!ytComments.length) { if(sec) sec.style.display='none'; return; }
      if(sec) sec.style.display='';
      if(body) { body.classList.remove('collapsed'); body.style.maxHeight = 'none'; }

      const total = ytComments.length;
      const lengths = ytComments.map(c=>c.text.length);
      const avgLen = Math.round(lengths.reduce((a,b)=>a+b,0)/total);
      const longest = ytComments.reduce((a,b)=>b.text.length>a.text.length?b:a, ytComments[0]);

      const statsEl = document.getElementById('yt-comments-stats');
      if (statsEl) statsEl.innerHTML = [
        { n: fN(total), l: 'TOTAL COMMENTS', s: 'left by you' },
        { n: avgLen, l: 'AVG LENGTH', s: 'characters per comment' },
        { n: fN(longest?.text?.length||0), l: 'LONGEST COMMENT', s: 'characters' },
      ].map(c=>`<div class="sc"><div class="sc-val">${c.n}</div><div class="sc-lbl">${c.l}</div><div class="sc-sub">${c.s}</div></div>`).join('');

      const listEl = document.getElementById('yt-comments-list');
      if (listEl) listEl.innerHTML = ytComments.slice(0,10).map(c=>`
        <div style="padding:12px 16px;border:1px solid var(--border);border-radius:4px;margin-bottom:8px">
          <div style="font-size:.82rem;color:var(--text2);line-height:1.6;margin-bottom:6px">"${c.text.slice(0,200)}${c.text.length>200?'…':''}"</div>
          ${c.ts ? '<div style="font-family:var(--mono);font-size:.6rem;color:var(--muted)">'+new Date(c.ts).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"})+'</div>' : ''}
        </div>`).join('');
    }

    function renderYTPlaylists() {
      const sec = document.getElementById('yt-playlists-section');
      const body = document.getElementById('yt-playlists-body');
      const entries = Object.entries(ytPlaylists).filter(([,v])=>v.length>0);
      if (!entries.length) { if(sec) sec.style.display='none'; return; }
      if(sec) sec.style.display='';
      if(body) { body.classList.remove('collapsed'); body.style.maxHeight = 'none'; }

      const el = document.getElementById('yt-playlists-content');
      if (!el) return;
      el.innerHTML = entries.map(([name, vids])=>`
        <div style="margin-bottom:24px">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
            <span style="font-family:var(--mono);font-size:.72rem;color:var(--g);letter-spacing:.1em;text-transform:uppercase">${name}</span>
            <span style="font-family:var(--mono);font-size:.62rem;color:var(--muted)">${fN(vids.length)} videos</span>
          </div>
          <div style="border:1px solid var(--border);border-radius:4px">
            ${vids.slice(0,8).map((v,i)=>`
              <div class="ri" style="padding:8px 14px">
                <span style="color:var(--muted);font-size:.68rem;font-family:var(--mono);width:20px">${i+1}</span>
                <div style="flex:1;min-width:0">
                  <div style="font-size:.82rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${v.title && v.title !== v.videoId ? v.title : (v.url ? `<a href="${v.url}" target="_blank" rel="noopener" style="color:var(--g);text-decoration:none">▶ ${v.videoId || 'Watch'}</a>` : v.title)}</div>
                  ${v.channel?'<div style="font-size:.68rem;color:var(--muted);font-family:var(--mono)">'+v.channel+'</div>':''}
                </div>
              </div>`).join('')}
            ${vids.length>8?'<div style="padding:8px 14px;font-family:var(--mono);font-size:.62rem;color:var(--muted)">+'+fN(vids.length-8)+' more</div>':''}
          </div>
        </div>`).join('');
    }

    /* ═══════════════════════════════════════
       RENDER YT MUSIC LIBRARY
    ═══════════════════════════════════════ */
    function renderYTMusic() {
      if (!ytMusicData.length) {
        document.getElementById('ytLibGrid').innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:40px;font-family:var(--mono);font-size:.72rem;color:var(--muted)">Upload your music-library-songs.csv to see your library stats</div>';
        document.getElementById('ytTopSavedArtists').innerHTML = '';
        return;
      }
      const total = ytMusicData.length;
      const artistMap = {};
      const albumSet = new Set();
      ytMusicData.forEach(s => {
        if (s.artist && s.artist !== 'Unknown') { artistMap[s.artist] = (artistMap[s.artist] || 0) + 1; }
        if (s.album) albumSet.add(s.album);
      });
      const topArtist = Object.entries(artistMap).sort((a, b) => b[1] - a[1])[0];
      const uniqueArtists = Object.keys(artistMap).length;
      document.getElementById('ytMusicCount').textContent = fN(total);
      document.getElementById('ytMusicSub').textContent = `${uniqueArtists} artists · ${albumSet.size} albums in your YouTube Music library`;
      // Waveform
      const wfm = document.getElementById('wfMusic'); wfm.innerHTML = '';
      for (let i = 0; i < 30; i++) { const b = document.createElement('div'); b.className = 'wb'; b.style.cssText = `height:${Math.random() * 100}%;animation-delay:${(i * .065).toFixed(2)}s;animation-duration:${(.8 + Math.random() * .9).toFixed(2)}s`; wfm.appendChild(b) }
      // Overview cards
      const avgPerArtist = uniqueArtists ? Math.round(total / uniqueArtists) : 0;
      const topArtistShare = topArtist ? Math.round((topArtist[1] / total) * 100) : 0;
      document.getElementById('ytLibGrid').innerHTML = [
        { n: fN(total), l: 'SONGS SAVED', s: 'in your library' },
        { n: fN(uniqueArtists), l: 'UNIQUE ARTISTS', s: 'you follow' },
        { n: fN(albumSet.size), l: 'ALBUMS', s: 'in your collection' },
        { n: avgPerArtist, l: 'AVG SONGS', s: 'per artist' },
        { n: topArtistShare + '%', l: 'TOP ARTIST SHARE', s: topArtist ? topArtist[0] : '—' },
        { n: Object.values(artistMap).filter(c => c >= 5).length, l: 'CORE ARTISTS', s: '5+ songs saved' },
      ].map(c => `<div class="yt-lib-card rv"><div class="yt-lib-num">${c.n}</div><div class="yt-lib-lbl">${c.l}</div><div class="yt-lib-sub">${c.s}</div></div>`).join('');
      // Top saved artists
      const topSaved = Object.entries(artistMap).sort((a, b) => b[1] - a[1]).slice(0, 15);
      document.getElementById('ytTopSavedArtists').innerHTML = topSaved.map(([a, c], i) => `
    <div class="ri"><span class="rn ${i < 3 ? 't3' : ''}">${String(i + 1).padStart(2, '0')}</span>
    <div class="ri-info"><div class="ri-name">${a}</div><div class="ri-sub">${c} song${c > 1 ? 's' : ''} saved</div></div>
    <div class="rc"><div class="rc-n">${c}</div><div class="rc-l">SONGS</div></div></div>`).join('');
      // Animate
      setTimeout(() => {
        document.querySelectorAll('#yt-music-dash .rv').forEach(el => {
          gsap.to(el, { opacity: 1, y: 0, duration: .4, ease: 'power2.out' });
        });
        document.querySelectorAll('#yt-music-dash .yt-lib-card').forEach((el, i) => {
          gsap.fromTo(el, { opacity: 0, y: 18, scale: .96 }, { opacity: 1, y: 0, scale: 1, duration: .38, delay: .05 + i * .06, ease: 'back.out(1.4)' });
        });
      }, 80);
    }

    /* ═══════════════════════════════════════
       UTILS
    ═══════════════════════════════════════ */
    function fmt(ms) { const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000); if (h >= 1000) return Math.round(h / 24) + 'd'; if (h > 0) return h + 'h ' + m + 'm'; return m + 'm' }
    function fN(n) { return n >= 10000 ? (n / 1000).toFixed(1) + 'k' : n.toLocaleString() }
    function accentColor() {
      const custom = document.documentElement.style.getPropertyValue('--g');
      if (custom && custom.trim()) return custom.trim();
      return isYT ? '#FF0000' : '#1DB954';
    }
    function accentRgb() {
      const ac = accentColor();
      if (ac === '#FF0000') return '255,0,0';
      if (ac === '#1DB954') return '29,185,84';
      // Parse hex to rgb
      const r = parseInt(ac.slice(1,3),16), g = parseInt(ac.slice(3,5),16), b = parseInt(ac.slice(5,7),16);
      return isNaN(r) ? '29,185,84' : `${r},${g},${b}`;
    }

    /* ═══════════════════════════════════════
       MAIN RENDER (Spotify + YT Watch)
    ═══════════════════════════════════════ */
    function render(demo) {
      if (!S.length) return;
      window.S = S;
      stopBgCanvas(); // P3 fix: no need to run particles while dashboard is shown
      /* P5 fix: single O(n) pass to build stats cache — replaces 15+ individual iterations */
      const _SC = window._SC = (function() {
        let tot = 0, sk = 0;
        const trackSet = new Set(), artistSet = new Set(), daySet = new Set();
        const tkMap_ = {}, aMap_ = {}, hC_ = new Array(24).fill(0), dC_ = new Array(7).fill(0);
        const dC2_ = {}, mM_ = {}, vCounts_ = {};
        const dates_ = [];
        for (const x of S) {
          const ms = getMs(x);
          tot += ms;
          if (x.skipped) sk++;
          const tk = x.track + '||' + x.artist;
          trackSet.add(tk); artistSet.add(x.artist);
          const k2 = tk;
          if (!tkMap_[k2]) tkMap_[k2] = { count: 0, ms: 0 };
          tkMap_[k2].count++; tkMap_[k2].ms += ms;
          if (!aMap_[x.artist]) aMap_[x.artist] = { count: 0, ms: 0 };
          aMap_[x.artist].count++; aMap_[x.artist].ms += ms;
          if (x.ts) {
            dates_.push(x.ts);
            const d = new Date(x.ts);
            if (!isNaN(d)) { hC_[d.getHours()]++; dC_[d.getDay()]++; }
            const day = x.ts.slice(0, 10); daySet.add(day); dC2_[day] = (dC2_[day] || 0) + 1;
            const mo = x.ts.slice(0, 7); if (mo) mM_[mo] = (mM_[mo] || 0) + 1;
          }
          vCounts_[x.track] = (vCounts_[x.track] || 0) + 1;
        }
        dates_.sort();
        const d0 = dates_[0]?.slice(0, 10) || '—', d1 = dates_[dates_.length - 1]?.slice(0, 10) || '—';
        const span_ = dates_.length > 1 ? Math.max(1, Math.round((new Date(d1) - new Date(d0)) / 86400000)) : 1;
        return { tot, n: S.length, sk, uT: trackSet.size, uA: artistSet.size,
          d0, d1, span: span_, tkMap: tkMap_, aMap: aMap_,
          hC: hC_, dC: dC_, dC2: dC2_, mM: mM_, vCounts: vCounts_,
          daySet, dates: dates_ };
      })();
      const { tot, n, sk, d0, d1, span } = _SC;
      const tot_ = tot; // alias used by inner functions
      const ac = accentColor(), ar = accentRgb();
      /* HERO */
      if (!isYT) document.getElementById('hbadge').textContent = demo ? 'DEMO MODE — SAMPLE DATA' : 'YOUR SPOTIFY DATA';
      document.getElementById('htitle').innerHTML = `<span class="g">${fN(n)}</span> ${isYT ? 'videos watched' : 'streams'} · <span class="g">${isYT ? '' : fmt(tot)}</span>`;
      if (isYT) document.getElementById('htitle').innerHTML = `<span class="g">${fN(n)}</span> videos watched`;
      document.getElementById('hsub').textContent = `${d0} → ${d1} · ${span} days`;
      const wf = document.getElementById('wf'); wf.innerHTML = '';
      for (let i = 0; i < 30; i++) { const b = document.createElement('div'); b.className = 'wb'; b.style.cssText = `height:${Math.random() * 100}%;animation-delay:${(i * .065).toFixed(2)}s;animation-duration:${(.8 + Math.random() * .9).toFixed(2)}s`; wf.appendChild(b) }
      /* STATS */
      const timeLabel = isYT ? 'VIDEOS WATCHED' : 'TOTAL STREAMS';
      const cards = [
        { l: timeLabel, v: fN(n), i: '♫' },
        { l: isYT ? 'DAYS ACTIVE' : 'LISTENING TIME', v: isYT ? fN(_SC.daySet.size) : fmt(tot), i: '◷' },
        { l: 'DAILY AVERAGE', v: isYT ? Math.round(n / span) + '/day' : fmt(tot / span), i: '⏤' },
        { l: isYT ? 'UNIQUE VIDEOS' : 'UNIQUE TRACKS', v: fN(_SC.uT), i: '♪' },
        { l: isYT ? 'CHANNELS' : 'UNIQUE ARTISTS', v: fN(_SC.uA), i: '◉' },
        { l: isYT ? 'RE-WATCHED' : 'SKIP RATE', v: isYT ? fN(Object.values(_SC.vCounts).filter(c => c > 1).length) : ((sk / n) * 100).toFixed(1) + '%', i: isYT ? '↩' : '»' },
        { l: 'DAYS TRACKED', v: span, i: '▦' },
        { l: lib ? 'LIBRARY' : (isYT ? 'UNIQUE VIDEOS' : 'UNIQUE TRACKS'), v: lib ? fN((lib.tracks || []).length) : (isYT && ytMusicData.length ? fN(ytMusicData.length) : fN(_SC.uT)), i: '♥' }
      ];
      document.getElementById('statGrid').innerHTML = cards.map(c => `<div class="sc"><div class="sc-lbl">${c.l}</div><div class="sc-val" data-count="${c.v}">${c.v}</div><div class="sc-ico">${c.i}</div></div>`).join('');
      animateCountUp();
      /* TOP 50 — use cache */
      tkMap = _SC.tkMap;
      renderTop50();
      /* TOP ARTISTS — use cache */
      const aMap = _SC.aMap;
      renderTopArtists(aMap);
      /* HEATMAP — use cache */
      const hC = _SC.hC;
      const mxH = Math.max(...hC);
      document.getElementById('hmlb').innerHTML = Array.from({ length: 24 }, (_, i) => `<div class="hmlb">${i.toString().padStart(2, '0')}</div>`).join('');
      document.getElementById('hmg').innerHTML = hC.map((c, h) => { const al = mxH ? c / mxH : 0; const bg = al < .02 ? 'var(--s3)' : `rgba(${ar},${(.08 + al * .92).toFixed(2)})`; return `<div class="hmc" style="background:${bg}" onmouseenter="showTip(event,'${h}:00<br>${c} ${isYT ? 'videos' : 'streams'}')" onmouseleave="hideTip()"></div>` }).join('');
      /* DAY BARS — use cache */
      const dN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], dC = _SC.dC;
      const mxD = Math.max(...dC);
      document.getElementById('dayBars').innerHTML = dC.map((c, i) => `<div class="br"><div class="bl">${dN[i]}</div><div class="bt"><div class="bf" data-target="${mxD ? (c / mxD * 100) : 0}"></div></div><div class="bv">${c}</div></div>`).join('');
      /* MONTHLY — use cache */
      const years = [...new Set(_SC.dates.map(ts => ts.slice(0, 4)).filter(Boolean))].sort();
      const ys = document.getElementById('mysel'); ys.innerHTML = years.map(y => `<option value="${y}">${y}</option>`).join(''); ys.value = years[years.length - 1] || '';
      renderMonthly(); renderMonthChart();
      /* SECTIONS */
      renderPersonality(span, tot); renderDeep(span);
      const topA2 = topByObj(S, x => x.artist).slice(0, 12);
      renderArtistGrid(topA2);
      if (!isYT) { renderDecade(); renderPlatform(); }
      renderWrapped('alltime'); renderFunFacts(); renderDNA();
      /* NEW SECTIONS */
      renderCalendar(); renderGenre(); renderJourney(); renderCompare();
      /* Set date picker to most active day — use cache */
      const topDay2 = Object.entries(_SC.dC2).sort((a, b) => b[1] - a[1])[0];
      if (topDay2) document.getElementById('dayDate').value = topDay2[0];
      renderYourDay();
    }

    /* ═══════════════════════════════════════
       MONTHLY
    ═══════════════════════════════════════ */
    function renderMonthly() {
      const yr = document.getElementById('mysel').value, mo = document.getElementById('mmsel').value;
      const pf = mo ? `${yr}-${mo}` : yr;
      const fl = S.filter(x => x.ts && x.ts.startsWith(pf));
      const tm = fl.reduce((a, x) => a + getMs(x), 0);
      const label = isYT ? 'VIDEOS' : 'STREAMS';
      document.getElementById('mstats').innerHTML = `<div class="ms"><div class="ms-l">${label}</div><div class="ms-v">${fN(fl.length)}</div></div><div class="ms"><div class="ms-l">${isYT ? 'UNIQUE VIDEOS' : 'LISTEN TIME'}</div><div class="ms-v">${isYT ? fN(new Set(fl.map(x => x.track)).size) : fmt(tm)}</div></div><div class="ms"><div class="ms-l">${isYT ? 'CHANNELS' : 'UNIQUE TRACKS'}</div><div class="ms-v">${fN(new Set(fl.map(x => isYT ? x.artist : x.track)).size)}</div></div>`;
      const tm2 = {}; fl.forEach(x => { const k = x.track + '||' + x.artist; if (!tm2[k]) tm2[k] = { count: 0, ms: 0 }; tm2[k].count++; tm2[k].ms += getMs(x) });
      const top = Object.entries(tm2).sort((a, b) => sortMon === 'time' ? b[1].ms - a[1].ms : b[1].count - a[1].count).slice(0, 8);
      document.getElementById('mtracks').innerHTML = top.length ? top.map(([k, v], i) => { const [t, a] = k.split('||'); return `<div class="ri"><span class="rn ${i < 3 ? 't3' : ''}">${String(i + 1).padStart(2, '0')}</span><div class="ri-info"><div class="ri-name">${t}</div><div class="ri-sub">${a}</div></div><div class="rc"><div class="rc-n">${v.count}</div><div class="rc-l">${isYT ? 'WATCHES' : 'STREAMS'}</div></div>${!isYT ? `<div style="width:6px"></div><div class="rc rc-b"><div class="rc-n">${fmt(v.ms)}</div><div class="rc-l">TIME</div></div>` : ''}</div>` }).join('') : '<div style="padding:18px;text-align:center;font-family:var(--mono);font-size:.72rem;color:var(--muted)">No data for this period</div>';
    }
    function renderMonthChart() {
      const mM = (window._SC && window._SC.mM) || (() => { const m = {}; S.forEach(x => { if (!x.ts) return; const mo = x.ts.slice(0, 7); if (mo) m[mo] = (m[mo] || 0) + 1 }); return m; })();
      const mE = Object.entries(mM).sort((a, b) => a[0].localeCompare(b[0]));
      if (mci) mci.destroy();
      const ac = accentColor();
      const ctx = document.getElementById('mchart').getContext('2d');
      mci = new Chart(ctx, { type: 'line', data: { labels: mE.map(([m]) => m.slice(2)), datasets: [{ data: mE.map(([, c]) => c), borderColor: ac, borderWidth: 2, fill: true, backgroundColor: ac + '12', tension: .4, pointBackgroundColor: ac, pointRadius: 3, pointHoverRadius: 6 }] }, options: { responsive: true, maintainAspectRatio: false, animation: { duration: 1400, easing: 'easeInOutQuart' }, plugins: { legend: { display: false } }, scales: { x: { ticks: { color: '#666', font: { family: 'Space Mono', size: 10 } }, grid: { color: '#1a1a1a' } }, y: { ticks: { color: '#666', font: { family: 'Space Mono', size: 10 } }, grid: { color: '#1a1a1a' }, beginAtZero: true } } } });
    }

    /* ═══════════════════════════════════════
       PERSONALITY
    ═══════════════════════════════════════ */
    function renderPersonality(span, tot) {
      const hC = new Array(24).fill(0); S.forEach(x => { if (!x.ts) return; const d = new Date(x.ts); if (!isNaN(d)) hC[d.getHours()]++ });
      const ns = (hC.slice(22).concat(hC.slice(0, 6))).reduce((a, b) => a + b, 0);
      const ms = hC.slice(6, 12).reduce((a, b) => a + b, 0);
      const np = Math.round((ns / S.length) * 100), mp = Math.round((ms / S.length) * 100);
      const isNO = np > mp;
      const aEntries = topBy(S, x => x.artist);
      const aM = Object.fromEntries(aEntries);
      const loy = Math.round((aEntries.filter(([,c]) => c > 5).reduce((a,[,c]) => a + c, 0) / S.length) * 100);
      const disc = Math.round((aEntries.filter(([,c]) => c === 1).length / aEntries.length) * 100);
      const skpct = S.filter(x => x.skipped).length ? Math.round((S.filter(x => x.skipped).length / S.length) * 100) : 0;
      const sorted = S.filter(x => x.ts).sort((a, b) => new Date(a.ts) - new Date(b.ts));
      let lng = 0, cur = 0, last = null;
      sorted.forEach(x => { const t = new Date(x.ts).getTime(); if (last && t - last < 30 * 60 * 1000) cur++; else cur = 1; if (cur > lng) lng = cur; last = t });
      const avgD = Math.round(S.length / Math.max(1, span));
      const topTk = Object.entries(tkMap).sort((a, b) => b[1].count - a[1].count)[0];
      const repS = topTk ? Math.round((topTk[1].count / S.length) * 100) : 0;
      const u = unit();
      const cards = [
        { i: '🌙', title: isNO ? 'Night Owl' : 'Early Bird', lbl: 'CHRONOTYPE', val: (isNO ? np : mp) + '%', desc: isNO ? `${np}% of ${u} happen after 10pm` : `${mp}% of ${u} are in the morning`, bar: isNO ? np : mp },
        { i: '♥', title: isYT ? 'Channel Loyalty' : 'Artist Loyalty', lbl: 'LOYALTY SCORE', val: loy + '%', desc: `${loy}% of ${u} are established favourites`, bar: loy },
        { i: '🔍', title: 'Explorer', lbl: 'DISCOVERY RATE', val: disc + '%', desc: `${disc}% of ${isYT ? 'channels' : 'artists'} only visited once`, bar: disc },
        { i: '⏭', title: isYT ? 'Rewatcher' : 'Replay Addict', lbl: isYT ? 'REWATCH SHARE' : 'TOP TRACK SHARE', val: repS + '%', desc: `Top ${isYT ? 'video' : 'track'} is ${repS}% of all ${u}`, bar: Math.min(repS * 4, 100) },
        { i: '📅', title: 'Consistent Viewer', lbl: 'CONSISTENCY', val: avgD + '/day', desc: `Average ${avgD} ${u} per day`, bar: Math.min(avgD * 4, 100) },
        { i: '🎯', title: lng > 50 ? 'Binge Master' : lng > 20 ? 'Long Sessions' : 'Short Bursts', lbl: 'SESSION STYLE', val: lng + ' in a row', desc: `Longest ${lng} consecutive ${u}`, bar: Math.min(lng, 100) },
        { i: '⚡', title: 'Variety Index', lbl: isYT ? 'CHANNELS EXPLORED' : 'ARTISTS EXPLORED', val: aEntries.length, desc: `${aEntries.length} distinct ${isYT ? 'channels' : 'artists'} in your history`, bar: Math.min(aEntries.length / 1.5, 100) },
      ];
      if (!isYT) cards.splice(3, 0, { i: '⏭', title: skpct > 25 ? 'The Curator' : skpct > 12 ? 'Selective' : 'Casual', lbl: 'SKIP PERSONALITY', val: skpct + '%', desc: `You skip ${skpct}% of tracks`, bar: Math.min(skpct * 2, 100) });
      document.getElementById('pg').innerHTML = cards.map(c => `<div class="pc"><div class="pc-ico">${c.i}</div><div class="pc-title">${c.title}</div><div class="pc-lbl">${c.lbl}</div><div class="pc-val">${c.val}</div><div class="pc-desc">${c.desc}</div><div class="pbt"><div class="pbf" data-target="${Math.min(Math.max(c.bar || 0, 0), 100)}"></div></div></div>`).join('');
    }

    /* ═══════════════════════════════════════
       DEEP STATS
    ═══════════════════════════════════════ */
    function renderDeep(span) {
      const sorted = S.filter(x => x.ts).sort((a, b) => new Date(a.ts) - new Date(b.ts));
      let sess = [], cs = 1, ls = 0, last = null, tc = 0, sc = 0;
      sorted.forEach(x => { const t = new Date(x.ts).getTime(); if (last && t - last < SESSION_GAP_MS) cs++; else { if (cs > 1) { sess.push(cs); if (cs > ls) ls = cs; tc += cs; sc++ } cs = 1 } last = t });
      const avgSL = sc ? Math.round(tc / sc) : 0;
      const days = (window._SC && window._SC.daySet) || new Set(S.map(x => x.ts?.slice(0, 10)).filter(Boolean));
      const dl = [...days].sort(); let cStr = 1, mStr = 1;
      for (let i = 1; i < dl.length; i++) { const df = (new Date(dl[i]) - new Date(dl[i - 1])) / 86400000; if (df === 1) cStr++; else { if (cStr > mStr) mStr = cStr; cStr = 1 } }
      if (cStr > mStr) mStr = cStr;
      let curStr = 0, cd = new Date();
      while (days.has(cd.toISOString().slice(0, 10))) { curStr++; cd.setDate(cd.getDate() - 1) }
      const hC = new Array(24).fill(0); S.forEach(x => { if (!x.ts) return; const d = new Date(x.ts); if (!isNaN(d)) hC[d.getHours()]++ });
      const pH = hC.indexOf(Math.max(...hC));
      const pAP = pH < 12 ? `${pH === 0 ? 12 : pH}am` : `${pH === 12 ? 12 : pH - 12}pm`;
      const mid = S.filter(x => { if (!x.ts) return false; const h = new Date(x.ts).getHours(); return h >= 0 && h < 4 }).length;
      const dC2 = {}; S.forEach(x => { if (!x.ts) return; const d = x.ts.slice(0, 10); dC2[d] = (dC2[d] || 0) + 1 });
      const topDay = Object.entries(dC2).sort((a, b) => b[1] - a[1])[0];
      const topTk = Object.entries(tkMap).sort((a, b) => b[1].count - a[1].count)[0];
      const u = unit();
      const dc = [
        { i: '🔥', l: 'LONGEST BINGE', v: ls + ' ' + u, s: 'consecutive without pause' },
        { i: '🗓', l: 'LONGEST STREAK', v: mStr + ' days', s: 'in a row' },
        { i: '⚡', l: 'CURRENT STREAK', v: curStr + ' days', s: 'keep it going' },
        { i: '⏰', l: 'PEAK HOUR', v: pAP, s: `most active at ${pH}:00` },
        { i: '♻', l: 'AVG SESSION', v: avgSL + ' ' + u, s: 'per session' },
        { i: '🌑', l: 'MIDNIGHT VIEWER', v: Math.round((mid / S.length) * 100) + '%', s: `${u} after midnight` },
        { i: '📅', l: 'BEST DAY EVER', v: topDay ? topDay[1] + ' ' + u : '—', s: topDay ? topDay[0] : 'no data' },
        { i: '🏆', l: 'MOST REWATCHED', v: topTk ? topTk[1].count + '×' : '—', s: topTk ? topTk[0].split('||')[0] : '' },
      ];
      document.getElementById('dg').innerHTML = dc.map(c => `<div class="dc"><div class="dc-ico">${c.i}</div><div class="dc-lbl">${c.l}</div><div class="dc-val">${c.v}</div><div class="dc-sub">${c.s}</div></div>`).join('');
    }

    /* ═══════════════════════════════════════
       ARTIST / CHANNEL GRID
    ═══════════════════════════════════════ */
    function renderArtistGrid(topA) {
      const label = isYT ? 'EXPLORE CHANNEL →' : 'TAP TO EXPLORE →';
      document.getElementById('ag').innerHTML = topA.slice(0, 12).map(([a, v]) => {
        const ini = a.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
        const streams = v.count || v.streams || 0;
        const fl = S.filter(x => x.artist === a).sort((x,y) => new Date(x.ts||0) - new Date(y.ts||0));
        const sparkline = fl.slice(0, 30).map(x => {
          const h = new Date(x.ts).getHours(); return Math.round((h/24)*100);
        }).join(',');
        return `<div class="ac card-flip" onclick="event.stopPropagation(); this.classList.toggle('flipped')">
          <div class="card-inner">
            <div class="card-front">
              <div class="ai">${ini}</div><div class="an">${a}</div>
              <div class="ap"><span>${streams}</span> ${unit()}${!isYT ? ' · ' + fmt(v.ms) : ''}</div>
              <div class="ah">${label}</div>
            </div>
            <div class="card-back">
              <div style="font-family:var(--mono);font-size:.58rem;color:var(--muted);margin-bottom:8px">ACTIVITY SPARKLINE</div>
              <div style="display:flex;align-items:flex-end;gap:2px;height:40px">${fl.slice(0, 30).map((x,i) => `<div style="flex:1;background:var(--g);opacity:${0.2+Math.random()*0.8};height:${5+Math.random()*35}px;border-radius:1px" title="${x.ts?.slice(0,10)||''}"></div>`).join('')}</div>
              <div style="font-family:var(--mono);font-size:.5rem;color:var(--muted);margin-top:8px" onclick="event.stopPropagation();openModal('${a.replace(/'/g, "\\'")}')">tap for full stats →</div>
            </div>
          </div>
        </div>`;
      }).join('');
    }
    function openModal(artist) {
      const fl = S.filter(x => x.artist === artist); if (!fl.length) return;
      const tm = fl.reduce((a, x) => a + getMs(x), 0);
      const dates = fl.map(x => x.ts).filter(Boolean).sort();
      const top = topBy(fl, x => x.track).slice(0, 5);
      const skp = Math.round((fl.filter(x => x.skipped).length / fl.length) * 100);
      const hC2 = new Array(24).fill(0); fl.forEach(x => { if (!x.ts) return; const d = new Date(x.ts); if (!isNaN(d)) hC2[d.getHours()]++ });
      const pH = hC2.indexOf(Math.max(...hC2));
      const ini = artist.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
      const mMap = {}; fl.forEach(x => { if (!x.ts) return; const m = x.ts.slice(0, 7); mMap[m] = (mMap[m] || 0) + 1 });
      const peakMonth = Object.entries(mMap).sort((a, b) => b[1] - a[1])[0];
      const u = unit();
      document.getElementById('ambody').innerHTML = `
    <div class="amh"><div class="amini">${ini}</div><div><div class="amn">${artist}</div><div class="ams">Your personal stats</div></div></div>
    <div class="amstats">
      <div class="amst"><div class="amst-l">TOTAL ${u.toUpperCase()}</div><div class="amst-v">${fN(fl.length)}</div></div>
      <div class="amst"><div class="amst-l">${isYT ? 'FIRST WATCHED' : 'TIME SPENT'}</div><div class="amst-v">${isYT ? dates[0]?.slice(0, 7) || '—' : fmt(tm)}</div></div>
      <div class="amst"><div class="amst-l">${isYT ? 'LAST WATCHED' : 'SKIP RATE'}</div><div class="amst-v">${isYT ? dates[dates.length - 1]?.slice(0, 7) || '—' : skp + '%'}</div></div>
    </div>
    <div style="display:flex;gap:10px;margin-bottom:16px">
      <div class="amst" style="flex:1"><div class="amst-l">FIRST</div><div style="font-family:var(--mono);font-size:.78rem;color:var(--text2)">${dates[0]?.slice(0, 10) || '—'}</div></div>
      <div class="amst" style="flex:1"><div class="amst-l">PEAK HOUR</div><div style="font-family:var(--mono);font-size:.78rem;color:var(--text2)">${pH}:00</div></div>
      <div class="amst" style="flex:1"><div class="amst-l">BEST MONTH</div><div style="font-family:var(--mono);font-size:.78rem;color:var(--text2)">${peakMonth ? peakMonth[0] : '—'}</div></div>
    </div>
    <div class="amsec">TOP ${isYT ? 'VIDEOS FROM' : 'TRACKS FROM'} ${artist.toUpperCase()}</div>
    <div class="rl" style="border:1px solid var(--border);border-radius:4px">${top.map(([t, c], i) => `<div class="ri"><span class="rn ${i < 3 ? 't3' : ''}">${String(i + 1).padStart(2, '0')}</span><div class="ri-info"><div class="ri-name">${t}</div></div><div class="rc"><div class="rc-n">${c}</div><div class="rc-l">PLAYS</div></div></div>`).join('')}</div>`;
      const mod = document.getElementById('amodal'); mod.classList.add('show');
      gsap.fromTo('.ami', { opacity: 0, scale: .95, y: 18 }, { opacity: 1, scale: 1, y: 0, duration: .32, ease: 'back.out(1.5)' });
    }

    /* ═══════════════════════════════════════
       DECADE / PLATFORM (Spotify only)
    ═══════════════════════════════════════ */
    function renderDecade() {
      const adec = { 'The Weeknd': '2010s', 'Drake': '2010s', 'Kendrick Lamar': '2010s', 'Taylor Swift': '2010s', 'Billie Eilish': '2010s', 'Post Malone': '2010s', 'Travis Scott': '2010s', 'Ed Sheeran': '2010s', 'Bad Bunny': '2020s', 'SZA': '2020s', 'Doja Cat': '2020s', 'Olivia Rodrigo': '2020s', 'Eminem': '2000s', 'Linkin Park': '2000s', 'Coldplay': '2000s', 'Michael Jackson': '80s', 'Prince': '80s', 'Madonna': '80s', 'The Beatles': '70s', 'Led Zeppelin': '70s', 'David Bowie': '70s', 'Ariana Grande': '2010s', 'Justin Bieber': '2010s', 'Rihanna': '2010s', 'Bruno Mars': '2010s', 'Kanye West': '2010s', 'J. Cole': '2010s', 'Future': '2010s', 'Lil Wayne': '2000s', 'Nicki Minaj': '2010s', 'Chris Brown': '2010s', 'Usher': '2000s', 'Beyoncé': '2000s', 'Jay-Z': '2000s', 'OutKast': '2000s', 'Nas': '90s', 'The Notorious B.I.G.': '90s', '2Pac': '90s', 'Dr. Dre': '90s', 'Snoop Dogg': '90s', 'Aaliyah': '90s', 'TLC': '90s', 'Destiny\'s Child': '2000s', 'Alicia Keys': '2000s', 'John Legend': '2000s', 'Maroon 5': '2010s', 'One Direction': '2010s', 'Shawn Mendes': '2010s', 'Camila Cabello': '2010s', 'Dua Lipa': '2020s', 'Lil Nas X': '2020s', 'Jack Harlow': '2020s', 'Lil Baby': '2020s', 'Megan Thee Stallion': '2020s', 'Doechii': '2020s', 'Ice Spice': '2020s', '21 Savage': '2010s', 'Juice WRLD': '2010s', 'XXXTentacion': '2010s', 'Mac Miller': '2010s', 'Tyler, The Creator': '2010s', 'Frank Ocean': '2010s', 'Childish Gambino': '2010s', 'The xx': '2010s', 'Tame Impala': '2010s', 'Arctic Monkeys': '2000s', 'Radiohead': '90s', 'Nirvana': '90s', 'Pearl Jam': '90s', 'Foo Fighters': '90s', 'Green Day': '90s', 'Blink-182': '90s', 'Red Hot Chili Peppers': '90s', 'U2': '80s', 'Queen': '70s', 'Fleetwood Mac': '70s', 'Stevie Wonder': '70s', 'Marvin Gaye': '70s', 'Aretha Franklin': '60s', 'Elton John': '70s', 'Billy Joel': '70s', 'Bruce Springsteen': '70s', 'The Rolling Stones': '60s', 'Bob Marley': '70s', 'Bob Dylan': '60s', 'Jimi Hendrix': '60s', 'Pink Floyd': '70s', 'The Who': '60s', 'Adele': '2010s', 'Lorde': '2010s', 'Sam Smith': '2010s', 'Lana Del Rey': '2010s', 'Halsey': '2010s', 'Melanie Martinez': '2010s', 'Mitski': '2010s', 'Phoebe Bridgers': '2020s', 'Clairo': '2020s', 'beabadoobee': '2020s', 'boygenius': '2020s', 'Gracie Abrams': '2020s', 'Chappell Roan': '2020s', 'Sabrina Carpenter': '2020s', 'Tate McRae': '2020s', 'Benson Boone': '2020s', 'Charli xcx': '2010s', 'Troye Sivan': '2010s', 'Harry Styles': '2010s', 'Miley Cyrus': '2000s', 'Selena Gomez': '2010s', 'Demi Lovato': '2010s', 'Lady Gaga': '2000s', 'Katy Perry': '2010s', 'Britney Spears': '90s', 'Christina Aguilera': '90s', 'Shakira': '2000s', 'Pitbull': '2010s', 'Daddy Yankee': '2000s', 'J Balvin': '2010s', 'Rosalía': '2020s', 'Karol G': '2020s', 'Peso Pluma': '2020s', 'Metro Boomin': '2010s', 'Marshmello': '2010s', 'The Chainsmokers': '2010s', 'Calvin Harris': '2010s', 'David Guetta': '2000s', 'Skrillex': '2010s', 'Avicii': '2010s', 'Zedd': '2010s', 'twenty one pilots': '2010s', 'Panic! At The Disco': '2000s', 'Fall Out Boy': '2000s', 'My Chemical Romance': '2000s', 'Paramore': '2000s', 'Bring Me The Horizon': '2000s', 'Slipknot': '90s', 'Metallica': '80s', 'Iron Maiden': '80s', 'Black Sabbath': '70s', 'AC/DC': '70s', 'Guns N\' Roses': '80s', 'Aerosmith': '70s', 'Bon Jovi': '80s', 'Def Leppard': '80s', 'Mötley Crüe': '80s', 'Kiss': '70s', 'The Doors': '60s', 'The Eagles': '70s', 'Journey': '80s', 'Toto': '80s', 'Wham!': '80s', 'George Michael': '80s', 'Whitney Houston': '80s', 'Mariah Carey': '90s', 'Céline Dion': '90s', 'Janet Jackson': '80s', 'Tina Turner': '80s', 'Cher': '60s', 'ABBA': '70s', 'Bee Gees': '70s', 'Earth, Wind & Fire': '70s', 'Kool & The Gang': '80s', 'Luther Vandross': '80s', 'Anita Baker': '80s', 'Sade': '80s', 'Enya': '90s', 'Nelly': '2000s', '50 Cent': '2000s', 'Ludacris': '2000s', 'T.I.': '2000s', 'Rick Ross': '2000s', 'Lil Uzi Vert': '2010s', 'Playboi Carti': '2020s', 'Young Thug': '2010s', 'Gunna': '2020s', 'Roddy Ricch': '2020s', 'Polo G': '2020s', 'Lil Durk': '2020s', 'Central Cee': '2020s', 'Dave': '2020s', 'Stormzy': '2010s', 'Skepta': '2010s', 'AJ Tracey': '2020s', 'Disclosure': '2010s', 'ODESZA': '2010s', 'Flume': '2010s', 'RL Grime': '2010s', 'Kaytranada': '2010s', 'Flying Lotus': '2010s', 'Gorillaz': '2000s', 'Daft Punk': '90s', 'Kraftwerk': '70s', 'Depeche Mode': '80s', 'New Order': '80s', 'The Cure': '80s', 'The Smiths': '80s', 'Joy Division': '80s', 'Talking Heads': '80s', 'R.E.M.': '80s', 'Sonic Youth': '80s', 'Pixies': '80s', 'Weezer': '90s', 'Beck': '90s', 'Björk': '90s', 'Massive Attack': '90s', 'Portishead': '90s', 'Tricky': '90s', 'Aphex Twin': '90s', 'The Prodigy': '90s', 'The Chemical Brothers': '90s', 'Fatboy Slim': '90s', 'Moby': '90s', 'Nightwish': '90s', 'Evanescence': '2000s', 'Three Days Grace': '2000s', 'Disturbed': '2000s', 'System of a Down': '90s', 'Tool': '90s', 'Deftones': '90s', 'Incubus': '90s', 'Korn': '90s', 'Limp Bizkit': '90s', 'Linkin Park': '2000s', 'Sum 41': '2000s', 'Good Charlotte': '2000s', 'Simple Plan': '2000s', 'The Offspring': '90s', 'Rage Against The Machine': '90s', 'Soundgarden': '90s', 'Alice in Chains': '90s', 'Stone Temple Pilots': '90s', 'P!nk': '2000s', 'Kelly Clarkson': '2000s', 'Carrie Underwood': '2000s', 'Garth Brooks': '90s', 'Shania Twain': '90s', 'Dolly Parton': '70s', 'Johnny Cash': '60s', 'Willie Nelson': '60s', 'Kenny Rogers': '70s', 'Luke Combs': '2020s', 'Morgan Wallen': '2020s', 'Zach Bryan': '2020s', 'Noah Kahan': '2020s', 'Hozier': '2010s', 'Bon Iver': '2010s', 'Sufjan Stevens': '2000s', 'FKA twigs': '2010s', 'Grimes': '2010s', 'St. Vincent': '2000s', 'Janelle Monáe': '2010s', 'Solange': '2000s', 'The Weeknd': '2010s', 'PARTYNEXTDOOR': '2010s', 'dvsn': '2010s', 'Majid Jordan': '2010s', '070 Shake': '2020s', 'Steve Lacy': '2020s', 'Omar Apollo': '2020s', 'Kali Uchis': '2020s', 'Jorja Smith': '2010s', 'Mahalia': '2010s', 'Raye': '2020s', 'JADE': '2020s', 'The Marías': '2020s', 'Men I Trust': '2010s' };
      const dm = { '2020s': 0, '2010s': 0, '2000s': 0, '90s': 0, '80s': 0, '70s': 0 };
      function decadeKey(yr) { if(yr>=2020)return'2020s'; if(yr>=2010)return'2010s'; if(yr>=2000)return'2000s'; if(yr>=1990)return'90s'; if(yr>=1980)return'80s'; return'70s'; }
      // Build per-artist first-stream year (earliest listen ≈ era of discovery)
      const _artistFirstYear = {};
      S.forEach(x => { const yr = new Date(x.ts||x.endTime||x.watchedAt||0).getFullYear(); if(yr>1970&&yr<2100){ const a=x.artist||x.artistName||''; if(!_artistFirstYear[a]||yr<_artistFirstYear[a])_artistFirstYear[a]=yr; } });
      S.forEach(x => { const a=x.artist||x.artistName||''; let d=adec[a]; if(!d&&_artistFirstYear[a])d=decadeKey(_artistFirstYear[a]); if(!d)d='2010s'; dm[d]=(dm[d]||0)+1; });
      const tot = Object.values(dm).reduce((a, b) => a + b, 0);
      const cols = ['#1DB954', '#5b9cf6', '#f5a623', '#e05555', '#888', '#a78bfa'];
      document.getElementById('decChart').innerHTML = Object.entries(dm).filter(([,c])=>c>0).map(([e, c], i) => { const p = tot ? Math.round((c / tot) * 100) : 0; return `<div class="dr"><div class="de">${e}</div><div class="dt"><div class="df" data-target="${p}" style="background:${cols[i]}"></div></div><div class="dp">${p}%</div></div>` }).join('');
    }
    let _platExpanded = false;
    function renderPlatform() {
      const pM = {}; S.forEach(x => { const p = x.platform || 'Unknown'; if (!pM[p]) pM[p] = { count: 0, ms: 0 }; pM[p].count++; pM[p].ms += getMs(x) });
      const sorted = Object.entries(pM).sort((a, b) => b[1].count - a[1].count);
      const tot = S.length;
      const icos = { 'iOS': '📱', 'Android': '📱', 'Windows': '💻', 'Web Player': '🌐', 'macOS': '💻', 'Unknown': '❓', 'Windows Phone': '📱', 'Linux': '🐧', 'Chromecast': '📺', 'TV': '📺', 'Car Thing': '🚗', 'PlayStation': '🎮', 'Xbox': '🎮', 'Nintendo': '🎮', 'Smart Speaker': '🔊', 'Web': '🌐', 'Desktop App': '💻', 'Partner': '🎵' };
      const cols = { 'iOS': 'rgba(91,156,246,.18)', 'Android': 'rgba(29,185,84,.14)', 'Windows': 'rgba(91,156,246,.12)', 'Web Player': 'rgba(245,166,35,.14)', 'macOS': 'rgba(91,156,246,.12)', 'Windows Phone': 'rgba(91,156,246,.18)', 'Linux': 'rgba(245,166,35,.14)', 'Chromecast': 'rgba(91,156,246,.12)', 'TV': 'rgba(245,166,35,.14)', 'Car Thing': 'rgba(29,185,84,.14)', 'PlayStation': 'rgba(91,156,246,.12)', 'Xbox': 'rgba(29,185,84,.14)', 'Nintendo': 'rgba(245,166,35,.14)', 'Smart Speaker': 'rgba(91,156,246,.12)', 'Web': 'rgba(245,166,35,.14)', 'Desktop App': 'rgba(91,156,246,.12)', 'Partner': 'rgba(29,185,84,.14)' };
      const PLAT_LIMIT = 5;
      const visible = _platExpanded ? sorted : sorted.slice(0, PLAT_LIMIT);
      const hasMore = sorted.length > PLAT_LIMIT;
      const platEl = document.getElementById('platList');
      platEl.innerHTML = visible.map(([p, v]) => {
        const pct = Math.round((v.count / tot) * 100);
        const knownP = Object.keys(icos).some(k => k.toLowerCase() === p.toLowerCase());
        const ico = knownP ? icos[Object.keys(icos).find(k => k.toLowerCase() === p.toLowerCase())] : '🎵';
        const known2 = Object.keys(cols).some(k => k.toLowerCase() === p.toLowerCase());
        const bg = known2 ? cols[Object.keys(cols).find(k => k.toLowerCase() === p.toLowerCase())] : 'var(--s3)';
        return `<div class="pi"><div class="pico" style="background:${bg}">${ico}</div><div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:5px"><span class="pn">${p}</span><span style="font-family:var(--mono);font-size:.68rem;color:var(--g);font-weight:700">${pct}%</span></div><div style="height:3px;background:var(--s3);border-radius:2px;overflow:hidden"><div style="height:100%;background:var(--g);width:0%;border-radius:2px;transition:width 1.3s ease" data-target="${pct}"></div></div><div style="font-family:var(--mono);font-size:.58rem;color:var(--muted);margin-top:5px">${fN(v.count)} streams · ${fmt(v.ms)}</div></div></div>`;
      }).join('') + (hasMore ? `<button class="exp-btn" onclick="_platExpanded=!_platExpanded;renderPlatform()"><span>${_platExpanded ? 'SHOW LESS' : 'SEE ALL '+sorted.length}</span><svg width="12" height="12" viewBox="0 0 12 12" fill="none" style="transform:rotate(${_platExpanded?180:0}deg);transition:transform .3s"><path d="M2 4l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>` : '');
    }

    /* ═══════════════════════════════════════
       WRAPPED CARD
    ═══════════════════════════════════════ */
    function setWrapped(m, btn) { wmode = m; document.querySelectorAll('.wtab').forEach(t => t.classList.remove('act')); btn.classList.add('act'); renderWrapped(m) }
    // Gesture support for wrapped tabs (6.7)
    (function initGestures() {
      let touchStartX = 0, touchStartY = 0;
      document.addEventListener('touchstart', function(e) {
        if (e.target.closest('.wtabs')) { touchStartX = e.touches[0].clientX; touchStartY = e.touches[0].clientY; }
        // Pinch detect for heatmap
        if (e.touches.length === 2) window._pinchStart = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      }, {passive: true});
      document.addEventListener('touchend', function(e) {
        if (!e.target.closest('.wtabs') || !touchStartX) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) {
          const tabs = ['alltime', 'year', 'month'];
          const cur = tabs.indexOf(wmode);
          const next = dx < 0 ? Math.min(cur + 1, 2) : Math.max(cur - 1, 0);
          if (next !== cur) {
            const btn = document.querySelector(`.wtab[onclick*="${tabs[next]}"]`);
            if (btn) setWrapped(tabs[next], btn);
          }
        }
        touchStartX = 0;
      }, {passive: true});
      // Pinch zoom for heatmap
      document.addEventListener('touchmove', function(e) {
        if (e.touches.length === 2 && window._pinchStart && e.target.closest('#heatmap')) {
          const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
          const scale = dist / window._pinchStart;
          const hm = document.getElementById('heatmap');
          if (hm && scale > 0.5 && scale < 3) hm.style.transform = `scale(${scale})`;
        }
      }, {passive: true});
    })();
    function renderWrapped(mode) {
      let fl = S, label = 'All Time', period = 'Since the beginning';
      // Use the latest timestamp in data, not today's date
      const latestTs = S.reduce((max, x) => { const t = x.ts || x.endTime || x.watchedAt || ''; return t > max ? t : max; }, '');
      const now = new Date();
      const dataDate = latestTs ? new Date(latestTs) : now;
      if (mode === 'year') { const y = dataDate.getFullYear().toString(); fl = S.filter(x => x.ts && x.ts.startsWith(y)); label = y; period = `Jan – Dec ${y}` }
      else if (mode === 'month') { const ym = dataDate.toISOString().slice(0, 7); fl = S.filter(x => x.ts && x.ts.startsWith(ym)); const mn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; const mIdx = dataDate.getMonth(); label = mn[mIdx] + ' ' + dataDate.getFullYear(); period = label }
      const tm = fl.reduce((a, x) => a + getMs(x), 0);
      const artistEntries = topBy(fl, x => x.artist);
      const tA = artistEntries[0];
      const tT = topBy(fl, x => x.track)[0];
      const mC = {}; fl.forEach(x => { if (!x.ts) return; const m = x.ts.slice(0, 7); mC[m] = (mC[m] || 0) + 1 });
      const bars = Object.values(mC).slice(-12); const mxB = Math.max(...bars, 1);
      const uA = artistEntries.length, uT = new Set(fl.map(x => x.track)).size;
      const sk = Math.round((fl.filter(x => x.skipped).length / Math.max(fl.length, 1)) * 100);
      const hC3 = new Array(24).fill(0); fl.forEach(x => { if (!x.ts) return; const h = new Date(x.ts).getHours(); if (!isNaN(h)) hC3[h]++ });
      const peakH = hC3.indexOf(Math.max(...hC3));
      const peakHlbl = peakH < 12 ? (peakH === 0 ? '12am' : `${peakH}am`) : (peakH === 12 ? '12pm' : `${peakH - 12}pm`);
      const top3A = artistEntries.slice(0, 3).map(([a]) => a);
      const u = unit('videos');
      const ac = accentColor(), ar = accentRgb();
      document.getElementById('wcard').innerHTML = `
    <div class="wch"><div class="wcd"></div><span class="wcl">STATIFY</span><span class="wcp">${period}</span></div>
    <div class="wct">Your ${label} in ${isYT ? 'watch history' : 'music'}</div>
    <div class="wcb"><span class="g">${fN(fl.length)}</span> ${u}</div>
    <div style="font-family:var(--mono);font-size:.62rem;color:var(--muted);margin-top:3px">${isYT ? `${uA} channels · ${uT} unique videos` : `${fmt(tm)} of listening time · ${uA} artists`}</div>
    <div class="wcbars">${bars.map(b => `<div class="wcbar" style="height:${Math.round((b / mxB) * 100)}%"></div>`).join('')}</div>
    <div class="wcdiv"></div>
    <div class="wcrow" style="gap:12px">
    <div class="wcc" style="flex:1;min-width:0">
      <div class="wcc-l">${isYT ? '📺 TOP CHANNEL' : '🎤 TOP ARTIST'}</div>
      <div class="wcc-v" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${tA ? tA[0] : '—'}</div>
      <div class="wcc-s">${tA ? tA[1] + ' ' + u + ' watched' : ''}</div>
    </div>
    <div class="wcc" style="flex:1;min-width:0;border-left:1px solid var(--border);padding-left:12px">
      <div class="wcc-l">${isYT ? '🎬 TOP VIDEO' : '🎵 TOP TRACK'}</div>
      <div class="wcc-v" style="font-size:.74rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%">${tT ? tT[0].split('||')[0] : '—'}</div>
      <div class="wcc-s" style="margin-top:3px">${tT ? '<span style=\'color:var(--g);font-weight:700\'>' + tT[1] + '×</span> plays' : ''}</div>
    </div>
    </div>
    <div class="wcrow"><div class="wcc"><div class="wcc-l">UNIQUE ${isYT ? 'VIDEOS' : 'TRACKS'}</div><div class="wcc-v">${fN(uT)}</div></div><div class="wcc" style="text-align:center"><div class="wcc-l">${isYT ? 'CHANNELS' : 'SKIP RATE'}</div><div class="wcc-v">${isYT ? fN(uA) : sk + '%'}</div></div><div class="wcc" style="text-align:right"><div class="wcc-l">PEAK HOUR</div><div class="wcc-v">${peakHlbl}</div></div></div>
    ${top3A.length ? `<div style="margin-bottom:10px"><div class="wcc-l" style="margin-bottom:6px">TOP 3 ${isYT ? 'CHANNELS' : 'ARTISTS'}</div><div style="display:flex;gap:6px;flex-wrap:wrap">${top3A.map((a, i) => `<span style="font-family:var(--mono);font-size:.62rem;padding:3px 9px;border-radius:2px;background:rgba(${ar},.1);border:1px solid rgba(${ar},.2);color:${ac}">${i + 1}. ${a}</span>`).join('')}</div></div>` : ''}
    <div class="wcftr"><span class="wcfl">statify · ${new Date().toLocaleDateString()}</span><span class="wcfr">Your data, your story</span></div>`;
      gsap.fromTo('#wcard', { opacity: 0, y: 12, scale: .98 }, { opacity: 1, y: 0, scale: 1, duration: .4, ease: 'power2.out' });
    }

    /* ═══════════════════════════════════════
       SAVE CARD
    ═══════════════════════════════════════ */
    function saveCard() {
      const card = document.getElementById('wcard');
      if (!card || !window.html2canvas) { alert('Save failed — try screenshot.'); return }
      const sbtn = document.querySelector('.sbtn'); sbtn.textContent = '⏳ Generating...'; sbtn.disabled = true;
      html2canvas(card, { backgroundColor: '#080808', scale: 2, useCORS: true, logging: false }).then(canvas => {
        const a = document.createElement('a'); a.download = 'statify-card.png'; a.href = canvas.toDataURL('image/png'); a.click();
        sbtn.textContent = '⬇ Save as Image'; sbtn.disabled = false;
      }).catch(() => { sbtn.textContent = '⬇ Save as Image'; sbtn.disabled = false; alert('Export failed — try right-click → Save Image.') });
    }

    /* ═══════════════════════════════════════
       TOP 50
    ═══════════════════════════════════════ */
    function renderTop50() {
      const t50 = Object.entries(tkMap).sort((a, b) => sort50 === 'time' ? b[1].ms - a[1].ms : b[1].count - a[1].count).slice(0, 50);
      const u = unit('upper');
      document.getElementById('top50').innerHTML = t50.map(([k, v], i) => { const [t, a] = k.split('||'); return `<div class="ri"><span class="rn ${i < 3 ? 't3' : ''}">${String(i + 1).padStart(2, '0')}</span><div class="ri-info"><div class="ri-name" onmouseenter="previewTrack('${t.replace(/'/g, "\\'")}','${a.replace(/'/g, "\\'")}',event)" onmouseleave="stopPreview()">${t}</div><div class="ri-sub">${a}</div></div><div class="rc"><div class="rc-n">${v.count}</div><div class="rc-l">${u}</div></div>${!isYT ? `<div style="width:6px"></div><div class="rc rc-b"><div class="rc-n">${fmt(v.ms)}</div><div class="rc-l">TIME</div></div>` : ''}</div>` }).join('');
      document.querySelectorAll('.s50-btn').forEach(b => b.classList.toggle('act', b.dataset.sort === sort50));
    }
    function setSort50(s, el) { sort50 = s; renderTop50(); document.querySelectorAll('.s50-btn').forEach(b => b.classList.toggle('act', b.dataset.sort === s)) }
    function toggle50() {
      top50open = !top50open;
      const el = document.getElementById('top50'), btn = document.getElementById('exp50btn'), lbl = document.getElementById('exp50lbl');
      if (top50open) { el.classList.add('exp'); const hidden = el.querySelectorAll('.ri:nth-child(n+11)'); gsap.fromTo(hidden, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: .3, stagger: .02, ease: 'power2.out' }); lbl.textContent = 'SHOW LESS'; btn.classList.add('open') }
      else { el.classList.remove('exp'); lbl.textContent = 'SEE ALL 50'; btn.classList.remove('open'); document.getElementById('top50').scrollIntoView({ behavior: 'smooth', block: 'start' }) }
    }

    /* ═══════════════════════════════════════
       TOP ARTISTS
    ═══════════════════════════════════════ */
    function renderTopArtists(aMap) {
      if (!aMap) { aMap = Object.fromEntries(topByObj(S, x => x.artist)) }
      const topAList = Object.entries(aMap).sort((a, b) => sortArt === 'time' ? b[1].ms - a[1].ms : b[1].count - a[1].count).slice(0, 12);
      const u = unit('plays');
      document.getElementById('topArtists').innerHTML = topAList.map(([a, v], i) => {
        return `<div class="ri"><span class="rn ${i < 3 ? 't3' : ''}">${String(i + 1).padStart(2, '0')}</span><div class="ri-info"><div class="ri-name">${a}</div><div class="ri-sub">${isYT ? v.count + ' videos watched' : v.count + ' streams'}</div></div><div class="rc"><div class="rc-n">${v.count}</div><div class="rc-l">${u}</div></div>${!isYT ? `<div style="width:6px"></div><div class="rc rc-b"><div class="rc-n">${fmt(v.ms)}</div><div class="rc-l">TIME</div></div>` : ''}</div>`;
      }).join('');
      document.querySelectorAll('.sart-btn').forEach(b => b.classList.toggle('act', b.dataset.sort === sortArt));
    }
    function setSort(type, s, el) {
      if (type === 'art') { sortArt = s; renderTopArtists(Object.fromEntries(topByObj(S, x => x.artist))) }
      else if (type === 'mon') { sortMon = s; renderMonthly(); document.querySelectorAll('.smon-btn').forEach(b => b.classList.toggle('act', b.dataset.sort === s)) }
    }

    /* ═══════════════════════════════════════
       FUN FACTS
    ═══════════════════════════════════════ */
    function renderFunFacts() {
      const tot = S.reduce((a, x) => a + getMs(x), 0);
      const totH = tot / 3600000;
      const topA = topBy(S, x => x.artist)[0];
      const topT = topBy(S, x => x.track + '||' + x.artist)[0];
      const nightStreams = S.filter(x => { if (!x.ts) return false; const h = new Date(x.ts).getHours(); return h >= 0 && h < 4 }).length;
      const wknd = S.filter(x => { if (!x.ts) return false; const d = new Date(x.ts).getDay(); return d === 0 || d === 6 }).length;
      const u = unit('videos');
      const facts = [
        { i: '🌍', l: isYT ? 'DAYS OF CONTENT' : 'TIME EQUIVALENT', v: isYT ? fN(S.length) + ' vids' : Math.round(totH / 24) + ' days', s: isYT ? 'total watch history events' : 'of your life spent listening' },
        { i: '🚗', l: 'ROAD TRIP', v: isYT ? fN(S.length * 15) + ' km' : Math.round(totH * 100) + ' km', s: isYT ? 'if each video were 15 mins of highway' : 'you could drive non-stop at 100 km/h' },
        { i: '🏆', l: `TOP ${isYT ? 'VIDEO' : 'TRACK'} PLAYS`, v: topT ? topT[1] + '×' : '—', s: topT ? `"${topT[0].split('||')[0]}" watched ${topT[1]} times` : '' },
        { i: '🌙', l: 'LATE NIGHT', v: fN(nightStreams), s: `${u} between midnight and 4am` },
        { i: '📅', l: 'WEEKEND WARRIOR', v: Math.round((wknd / S.length) * 100) + '%', s: `of your ${u} happen on weekends` },
        { i: '🎤', l: `${isYT ? 'CHANNEL' : 'ARTIST'} DEVOTION`, v: topA ? topA[1] + ' ' + u : '—', s: topA ? `${topA[0]} owns ${Math.round((topA[1] / S.length) * 100)}% of your history` : '' },
      ];
      document.getElementById('funfacts').innerHTML = facts.map(c => `<div class="dc"><div class="dc-ico">${c.i}</div><div class="dc-lbl">${c.l}</div><div class="dc-val">${c.v}</div><div class="dc-sub">${c.s}</div></div>`).join('');
    }

    /* ═══════════════════════════════════════
       LISTENING DNA
    ═══════════════════════════════════════ */
    function renderDNA() {
      const tot = S.length; if (!tot) return;
      const hC = new Array(24).fill(0); S.forEach(x => { if (!x.ts) return; const h = new Date(x.ts).getHours(); if (!isNaN(h)) hC[h]++ });
      const night = (hC.slice(22).concat(hC.slice(0, 6))).reduce((a, b) => a + b, 0);
      const morn = hC.slice(6, 12).reduce((a, b) => a + b, 0);
      const aft = hC.slice(12, 18).reduce((a, b) => a + b, 0);
      const eve = hC.slice(18, 22).reduce((a, b) => a + b, 0);
      const aM = Object.fromEntries(topBy(S, x => x.artist).map(([k,v]) => [k,v]));
      const topACount = topBy(S, x => x.artist)[0]?.[1] || 0;
      const loyalty = Math.round((topACount / tot) * 100);
      const discovery = Math.round((Object.values(aM).filter(c => c === 1).length / Object.keys(aM).length) * 100);
      const skpct = Math.round((S.filter(x => x.skipped).length / tot) * 100);
      const daysMap = {}; S.forEach(x => { if (!x.ts) return; const d = new Date(x.ts).getDay(); daysMap[d] = (daysMap[d] || 0) + 1 });
      const wknd = (((daysMap[0] || 0) + (daysMap[6] || 0)) / tot) * 100;
      const ac = accentColor();
      const rows = [
        { label: 'MORNING', val: Math.round((morn / tot) * 100), color: '#f5a623', tag: '6am–12pm' },
        { label: 'AFTERNOON', val: Math.round((aft / tot) * 100), color: '#5b9cf6', tag: '12pm–6pm' },
        { label: 'EVENING', val: Math.round((eve / tot) * 100), color: ac, tag: '6pm–10pm' },
        { label: 'NIGHT OWL', val: Math.round((night / tot) * 100), color: '#e05555', tag: '10pm–6am' },
        { label: isYT ? 'CHANNEL LOYALTY' : 'ARTIST LOYALTY', val: loyalty, color: ac, tag: 'top channel share' },
        { label: 'DISCOVERY', val: discovery, color: '#5b9cf6', tag: 'one-time visits' },
        { label: isYT ? 'REWATCH RATE' : 'SKIP TENDENCY', val: skpct, color: '#e05555', tag: isYT ? 'revisited content' : 'tracks skipped' },
        { label: 'WEEKEND SHARE', val: Math.round(wknd), color: '#f5a623', tag: 'sat & sun activity' },
      ];
      document.getElementById('dnaRows').innerHTML = rows.map(r => `<div class="dna-row"><div class="dna-label">${r.label}</div><div class="dna-bar"><div class="dna-fill" data-target="${r.val}" style="background:${r.color}"></div></div><div class="dna-value">${r.val}%</div><div class="dna-tag">${r.tag}</div></div>`).join('');
    }

    /* ═══════════════════════════════════════
       ANIMATIONS
    ═══════════════════════════════════════ */
    function initAnim() {
      gsap.registerPlugin(ScrollTrigger);
      /* Kill old triggers to prevent stacking on re-render */
      ScrollTrigger.getAll().forEach(t => t.kill());
      const SEL = '.rv,.panel,.pc,.dc,.ac,.dr,.pi,.ri,.sc';
      /* Reset any leftover inline styles from a previous render */
      document.querySelectorAll(SEL).forEach(el => { el.style.opacity = ''; el.style.transform = ''; el.style.clipPath = ''; el.style.visibility = ''; delete el.dataset.sm; });
      const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      const setBars = (c, animate) => c.querySelectorAll('[data-target]').forEach((b, i) => {
        const t = parseFloat(b.dataset.target) || 0;
        if (animate) gsap.to(b, { width: t + '%', duration: 1.2 + i * .04, delay: i * .05, ease: 'power3.out' });
        else b.style.width = t + '%';
      });

      /* Hero entrance on load (unchanged) */
      gsap.from('.hero-badge', { opacity: 0, y: 16, duration: .5, delay: .1 });
      gsap.from('.hero-title', { opacity: 0, y: 28, duration: .7, delay: .2, ease: 'power3.out' });
      gsap.from('.hero-sub', { opacity: 0, y: 14, duration: .5, delay: .32 });
      gsap.from('.waveform', { opacity: 0, duration: .6, delay: .44 });

      if (reduce) {
        document.querySelectorAll(SEL).forEach(el => gsap.set(el, { opacity: 1, x: 0, y: 0 }));
        document.querySelectorAll('.panel,.pc,.dc,.ac,.dr,.pi').forEach(el => setBars(el, false));
        return;
      }

      /* Scroll-scrubbed motion: progress follows the scroll position, so scrolling up
         plays it backwards. Blocks come in from the side of the column they sit in;
         full-width blocks alternate; list rows come from the right one after another;
         section labels draw in from the left. Transform, opacity and clip-path only. */
      const vw = () => document.documentElement.clientWidth;
      const dist = () => (vw() < 700 ? 48 : 110);
      const st = (el, extra) => Object.assign({ trigger: el, start: 'top 95%', end: 'top 55%', scrub: 0.6 }, extra || {});
      const sideOf = (el, i) => {
        const r = el.getBoundingClientRect(), w = vw();
        if (r.width > w * 0.7) return i % 2 ? 'right' : 'left';
        const c = (r.left + r.right) / 2;
        return c < w * 0.47 ? 'left' : c > w * 0.53 ? 'right' : (i % 2 ? 'right' : 'left');
      };
      const slide = (el, side, extra) => {
        const from = { autoAlpha: 0 };
        if (side === 'left') from.x = -dist(); else if (side === 'right') from.x = dist(); else from.y = 40;
        gsap.fromTo(el, from, { x: 0, y: 0, autoAlpha: 1, ease: 'none', scrollTrigger: st(el, extra) });
      };
      const skip = el => el.closest('#yt-music-dash');

      const pass = initial => {
      /* Blocks already on the first screen just fade in once */
      const onLoad = [];
      /* skip elements not rendered yet (phase sections start hidden); a later pass picks them up */
      const fresh = el => { if (el.dataset.sm || !el.getClientRects().length) return false; el.dataset.sm = '1'; return true; };
      const firstScreen = el => el.getBoundingClientRect().top + window.scrollY < window.innerHeight * 0.92;

      /* Section labels and collapsible rows: draw in from the left */
      document.querySelectorAll('.sl.rv, .coll-header.rv').forEach(el => {
        if (skip(el) || !fresh(el)) return;
        if (firstScreen(el)) { onLoad.push(el); return; }
        gsap.fromTo(el, { autoAlpha: 0, y: 0, clipPath: 'inset(0 100% 0 0)' }, { autoAlpha: 1, y: 0, clipPath: 'inset(0 0% 0 0)', ease: 'none', scrollTrigger: st(el, { end: 'top 60%' }) });
      });

      /* Panels and cards: from the side of their column */
      let k = 0;
      document.querySelectorAll('.panel,.pc,.dc,.ac,.dr,.pi,.sc,.rv').forEach(el => {
        if (skip(el) || el.matches('.sl, .coll-header, .ri') || el.closest('.ri') || !fresh(el)) return;
        if (el.matches('.rv') && !el.matches('.panel,.pc,.dc,.ac,.dr,.pi,.sc')) {
          /* wrappers: let the cards inside move, keep the wrapper itself visible */
          if (el.parentElement.closest('.panel,.pc,.dc,.ac,.dr,.pi,.sc') || el.querySelector('.panel,.pc,.dc,.ac,.dr,.pi,.sc,.ri')) { gsap.set(el, { autoAlpha: 1, y: 0 }); return; }
        }
        setBars(el, false);
        if (firstScreen(el)) { onLoad.push(el); return; }
        slide(el, sideOf(el, k++));
        el.querySelectorAll('[data-target]').forEach(b => gsap.fromTo(b, { scaleX: 0, transformOrigin: '0 50%' }, { scaleX: 1, ease: 'none', scrollTrigger: st(el, { start: 'top 90%', end: 'top 50%' }) }));
      });

      /* List rows: from the right, one after another */
      const rowIdx = new Map();
      document.querySelectorAll('.ri').forEach(el => {
        if (skip(el) || !fresh(el)) return;
        if (firstScreen(el)) { onLoad.push(el); return; }
        const p = el.parentElement, i = rowIdx.get(p) || 0; rowIdx.set(p, i + 1);
        const o = Math.min(i, 6) * 2;
        slide(el, 'right', { start: `top ${98 - o}%`, end: `top ${68 - o}%` });
      });

      if (onLoad.length) gsap.fromTo(onLoad, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: .45, stagger: .04, delay: initial ? .45 : 0, ease: 'power2.out' });
      onLoad.forEach(el => setBars(el, true));
      debouncedSTRefresh();
      };
      pass(true);
      /* the phase sections render a little after the main dashboard (200–1100ms) */
      clearTimeout(window._smPass1); clearTimeout(window._smPass2);
      window._smPass1 = setTimeout(() => pass(false), 1400);
      window._smPass2 = setTimeout(() => pass(false), 2600);
    }

    /* ═══════════════════════════════════════
       ██████╗ THEME TOGGLE (HOME ONLY)
    ═══════════════════════════════════════ */
    function toggleTheme(e) {
      // Guard: only on home screen — use body attribute instead of global boolean
      if (document.body.getAttribute('data-view') === 'dashboard') return;

      isYT = !isYT;
      const overlay = document.getElementById('theme-overlay');
      const body = document.body;
      const btn = document.getElementById('themeToggleBtn');
      const rect = btn.getBoundingClientRect();
      const ox = rect.left + rect.width / 2, oy = rect.top + rect.height / 2;
      const maxR = Math.hypot(Math.max(ox, innerWidth - ox), Math.max(oy, innerHeight - oy)) * 2.2;
      const color = isYT ? '#FF0000' : '#1DB954';
      const rgb = isYT ? '255,0,0' : '29,185,84';

      /* ── 1. Apply theme class immediately ── */
      body.classList.toggle('yt-theme', isYT);
      document.getElementById('themeLbl').textContent = isYT ? 'YOUTUBE' : 'SPOTIFY';
      document.title = isYT ? 'Statify — YouTube Analyzer' : 'Statify — Spotify Data Analyzer';

      /* ── 2. Burst particles from button ── */
      spawnBurst(ox, oy, color, 22);

      /* ── 3. Full-screen radial ripple ── */
      const ripple = document.createElement('div');
      ripple.style.cssText = `position:absolute;border-radius:50%;pointer-events:none;width:${maxR}px;height:${maxR}px;left:${ox - maxR / 2}px;top:${oy - maxR / 2}px;background:radial-gradient(circle,${color}20 0%,transparent 65%);transform:scale(0);opacity:1`;
      overlay.appendChild(ripple);
      let rs = null; const rd = 680;
      function ar2(ts) { if (!rs) rs = ts; const p = Math.min((ts - rs) / rd, 1); const ease = 1 - Math.pow(1 - p, 3); ripple.style.transform = `scale(${ease})`; ripple.style.opacity = `${1 - p * .95}`; if (p < 1) requestAnimationFrame(ar2); else overlay.removeChild(ripple) }
      requestAnimationFrame(ar2);

      /* ── 4. Animate HOME PAGE ELEMENTS ── */
      // Dropzone icon swap
      const svgSp = document.getElementById('dropSvgSpotify');
      const svgYT = document.getElementById('dropSvgYT');
      gsap.to(isYT ? svgSp : svgYT, {
        opacity: 0, scale: .5, duration: .25, onComplete: () => {
          (isYT ? svgSp : svgYT).style.display = 'none';
          const other = isYT ? svgYT : svgSp; other.style.display = 'block';
          gsap.fromTo(other, { opacity: 0, scale: .4, rotation: -15 }, { opacity: 1, scale: 1, rotation: 0, duration: .45, ease: 'back.out(2)' });
        }
      });

      // Dropzone title typewriter wipe
      const dzTitle = document.getElementById('dzTitle');
      const newTitle = isYT ? 'Drop your YouTube history file' : 'Drop your Spotify JSON files';
      gsap.to(dzTitle, { opacity: 0, y: -6, duration: .2, onComplete: () => { dzTitle.textContent = newTitle; gsap.to(dzTitle, { opacity: 1, y: 0, duration: .3 }) } });

      // Tags swap
      const dzTags = document.getElementById('dzTags');
      gsap.to(dzTags, {
        opacity: 0, duration: .15, onComplete: () => {
          dzTags.innerHTML = isYT
            ? '<span class="ftag">watch-history.html</span><span class="ftag">search-history.html</span><span class="ftag">subscriptions.csv</span><span class="ftag">comments.csv</span><span class="ftag">live chats.csv</span><span class="ftag">playlist CSVs</span>'
            : '<span class="ftag">StreamingHistory_music_0.json</span><span class="ftag">StreamingHistory_music_1.json</span><span class="ftag">YourLibrary.json</span>';
          gsap.fromTo(Array.from(dzTags.children), { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: .3, stagger: .06, ease: 'power2.out' });
        }
      });

      // Hint text
      const hint = document.getElementById('dzHint');
      gsap.to(hint, {
        opacity: 0, duration: .15, onComplete: () => {
          hint.textContent = isYT ? 'Get data: Google Takeout → YouTube and YouTube Music → history' : 'Request data: Spotify → Account → Privacy Settings → Download your data';
          gsap.to(hint, { opacity: 1, duration: .25 });
        }
      });

      // Demo button text
      const demoBtn = document.getElementById('demoBtn');
      gsap.to(demoBtn, { scale: .94, duration: .12, yoyo: true, repeat: 1, onComplete: () => { demoBtn.textContent = (isYT ? '▶\u00a0Try with demo YT data' : '▶\u00a0Try with demo data') } });

      // Upload button label
      document.getElementById('uploadBtn').textContent = isYT ? 'Upload YT Files' : 'Upload Files';

      /* ── 5. Dropzone border color ── */
      const dze = document.getElementById('dropzone');
      const svgCircles = dze.querySelectorAll('circle');
      svgCircles.forEach(c => c.setAttribute('stroke', color));
      const svgPaths = dze.querySelectorAll('path');
      svgPaths.forEach(p => { if (p.getAttribute('stroke')) p.setAttribute('stroke', color); if (p.getAttribute('fill') && p.getAttribute('fill') !== 'none') p.setAttribute('fill', color) });

      /* ── 6. Staggered card-pop on page elements ── */
      const els = [dze, document.querySelector('.hdr-tag')];
      els.forEach((el, i) => {
        if (!el) return; setTimeout(() => {
          el.style.boxShadow = `0 0 22px ${color}22`;
          setTimeout(() => { el.style.boxShadow = '' }, 400);
        }, 50 + i * 80)
      });
    }

    /* ═══════════════════════════════════════
       PARTICLE BURST
    ═══════════════════════════════════════ */
    function spawnBurst(cx, cy, color, count) {
      const overlay = document.getElementById('theme-overlay');
      for (let i = 0; i < count; i++) {
        const p = document.createElement('div');
        const angle = (Math.PI * 2 * i) / count + Math.random() * .5;
        const dist = 50 + Math.random() * 100;
        const size = 2 + Math.random() * 5;
        const tx = Math.cos(angle) * dist, ty = Math.sin(angle) * dist;
        p.style.cssText = `position:absolute;width:${size}px;height:${size}px;border-radius:50%;background:${color};left:${cx - size / 2}px;top:${cy - size / 2}px;pointer-events:none;opacity:1`;
        overlay.appendChild(p);
        let s2 = null; const dur = 450 + Math.random() * 300;
        function ap2(ts) { if (!s2) s2 = ts; const pr = Math.min((ts - s2) / dur, 1); const ease = 1 - Math.pow(1 - pr, 2); p.style.transform = `translate(${tx * ease}px,${ty * ease}px) scale(${1 - pr * .7})`; p.style.opacity = `${1 - pr}`; if (pr < 1) requestAnimationFrame(ap2); else overlay.removeChild(p) }
        requestAnimationFrame(ap2);
      }
    }

    /* ═══════════════════════════════════════
       LIGHT / DARK MODE
    ═══════════════════════════════════════ */
    function toggleMode() {
      const on = document.body.classList.toggle('light-mode');
      document.getElementById('modeIco').textContent = on ? '☀️' : '🌙';
      document.getElementById('modeLbl').textContent = on ? 'LIGHT' : 'DARK';
      try { localStorage.setItem('statify-mode', on ? 'light' : 'dark') } catch (e) { }
      // Dark/light transition ripple (6.10)
      const btn = document.getElementById('modeToggle');
      const overlay = document.getElementById('theme-overlay');
      if (btn && overlay) {
        const rect = btn.getBoundingClientRect();
        const ox = rect.left + rect.width / 2, oy = rect.top + rect.height / 2;
        const maxR = Math.hypot(Math.max(ox, innerWidth - ox), Math.max(oy, innerHeight - oy)) * 1.8;
        const color = on ? '#ffffff' : '#080808';
        const ripple = document.createElement('div');
        ripple.style.cssText = `position:absolute;border-radius:50%;pointer-events:none;width:${maxR}px;height:${maxR}px;left:${ox - maxR/2}px;top:${oy - maxR/2}px;background:radial-gradient(circle,${color}18 0%,transparent 65%);transform:scale(0);opacity:1`;
        overlay.appendChild(ripple);
        let rs = null; const rd = 500;
        function ar(ts) { if (!rs) rs = ts; const p = Math.min((ts - rs) / rd, 1); const ease = 1 - Math.pow(1 - p, 3); ripple.style.transform = `scale(${ease})`; ripple.style.opacity = `${1 - p}`; if (p < 1) requestAnimationFrame(ar); else overlay.removeChild(ripple) }
        requestAnimationFrame(ar);
      }
    }
    (function initMode() {
      try { if (localStorage.getItem('statify-mode') === 'light') { document.body.classList.add('light-mode'); document.getElementById('modeIco').textContent = '☀️'; document.getElementById('modeLbl').textContent = 'LIGHT' } } catch (e) { }
    })();

    /* ═══════════════════════════════════════
       KEYBOARD SHORTCUTS
    ═══════════════════════════════════════ */
    function showShortcutsModal() {
      const m = document.getElementById('amodal');
      document.getElementById('ambody').innerHTML = `
        <div style="font-family:var(--mono);font-size:.58rem;color:var(--muted);letter-spacing:.1em;margin-bottom:14px">KEYBOARD SHORTCUTS</div>
        <div style="display:flex;flex-direction:column;gap:6px">
          ${[
            ['NAVIGATION',''],
            ['Scroll to top','Home'],
            ['Close modal','Esc'],
            ['Wrapped tabs ←/→','Arrow keys'],
            ['SECTIONS',''],
                        ['Jump to Poster','P'],
            ['Export PDF report','E'],
            ['Jump to Top Tracks','L'],
            ['MISC',''],
            ['Toggle theme','T'],
            ['This help','?'],
          ].map(([lbl,key])=> key===''
            ? `<div style="font-family:var(--mono);font-size:.55rem;color:var(--muted);letter-spacing:.1em;margin-top:8px;padding-top:8px;border-top:1px solid var(--border)">${lbl}</div>`
            : `<div style="display:flex;align-items:center;gap:10px"><span style="flex:1;font-size:.75rem;color:var(--text2)">${lbl}</span><kbd style="font-family:var(--mono);font-size:.6rem;background:var(--s3);border:1px solid var(--border2);border-radius:3px;padding:2px 8px;box-shadow:0 2px 0 var(--border2);white-space:nowrap">${key}</kbd></div>`
          ).join('')}
        </div>`;
      m.classList.add('show');
      gsap.fromTo('.ami', { opacity: 0, scale: .95, y: 18 }, { opacity: 1, scale: 1, y: 0, duration: .32, ease: 'back.out(1.5)' });
    }

    document.addEventListener('keydown', function (e) {
      const tag = document.activeElement?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      /* Esc → close modal */
      if (e.key === 'Escape') { const m = document.getElementById('amodal'); if (m.classList.contains('show')) m.classList.remove('show'); return; }
      if (typing) return;
      /* ? → shortcuts help */
      if (e.key === '?') { showShortcutsModal(); return; }
      /* Arrow keys → wrapped card tabs */
      if (!dashboardOpen) return;
      const tabs = document.querySelectorAll('.wtab');
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        let cur = [...tabs].findIndex(t => t.classList.contains('act'));
        if (e.key === 'ArrowRight') cur = Math.min(cur + 1, tabs.length - 1);
        else cur = Math.max(cur - 1, 0);
        tabs[cur].click();
      }
      /* Home → scroll to top */
      if (e.key === 'Home') { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      /* P → Poster section */
      if (e.key === 'p' || e.key === 'P') {
        const el = document.getElementById('p6PosterEl') || document.getElementById('phase6-wrap');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }

      /* L → Top Tracks list */
      if (e.key === 'l' || e.key === 'L') {
        const el = document.getElementById('top50');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    });

    /* ── debounce util ── */
    function _dbnc(fn, ms) { let t; return function(...a) { clearTimeout(t); t = setTimeout(() => fn.apply(this, a), ms); }; }

    /* ═══════════════════════════════════════
       SEARCH / FILTER TOP 50
    ═══════════════════════════════════════ */
    function filterTop50() {
      const q = document.getElementById('top50Search').value.toLowerCase().trim();
      const rows = document.querySelectorAll('#top50 .ri');
      let vis = 0;
      rows.forEach(r => {
        const name = r.querySelector('.ri-name')?.textContent?.toLowerCase() || '';
        const sub = r.querySelector('.ri-sub')?.textContent?.toLowerCase() || '';
        const show = !q || name.includes(q) || sub.includes(q);
        r.style.display = show ? '' : 'none';
        if (show) vis++;
      });
      document.getElementById('top50Count').textContent = q ? `${vis} result${vis !== 1 ? 's' : ''}` : '';
      document.getElementById('top50Clear').style.display = q ? '' : 'none';
    }
    function clearTop50Search() {
      document.getElementById('top50Search').value = '';
      filterTop50();
    }
    /* debounced wrappers — 220 ms */
    const _dbnc50 = _dbnc(filterTop50, 220);
    const _dbncSort50 = _dbnc((s, el) => setSort50(s, el), 220);
    const _dbncSort  = _dbnc((type, s, el) => setSort(type, s, el), 220);

    /* ═══════════════════════════════════════
       COLLAPSIBLE TOGGLE
    ═══════════════════════════════════════ */
    function setCollState(header, collapsed, instant) {
      const body = header.nextElementSibling;
      header.classList.toggle('collapsed', collapsed);
      header.setAttribute('aria-expanded', String(!collapsed));
      if (!body || !body.classList.contains('coll-body')) return;
      if (!instant) {
        body.classList.add('coll-anim');
        clearTimeout(body._collT);
        body._collT = setTimeout(() => body.classList.remove('coll-anim'), 420);
      }
      body.classList.toggle('collapsed', collapsed);
      body.setAttribute('aria-hidden', String(collapsed));
    }
    function toggleColl(header) {
      setCollState(header, !header.classList.contains('collapsed'));
      setTimeout(() => { if (typeof ScrollTrigger !== 'undefined') debouncedSTRefresh(); }, 420);
    }
    /* Upgrade the static collapsible markup once: row becomes a keyboard button with a
       round chevron and a panel count; body content is wrapped for the smooth open. */
    function upgradeCollapsibles() {
      const chevron = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
      document.querySelectorAll('.coll-header').forEach(h => {
        if (h.dataset.upgraded) return;
        h.dataset.upgraded = '1';
        const body = h.nextElementSibling;
        const hasBody = body && body.classList.contains('coll-body');
        if (hasBody && !body.querySelector(':scope > .coll-inner')) {
          const inner = document.createElement('div');
          inner.className = 'coll-inner';
          while (body.firstChild) inner.appendChild(body.firstChild);
          body.appendChild(inner);
        }
        const arrow = h.querySelector('.coll-arrow');
        if (arrow) { arrow.innerHTML = chevron; arrow.setAttribute('aria-hidden', 'true'); }
        if (hasBody && arrow && !h.querySelector('.coll-count')) {
          const n = body.querySelectorAll('.panel').length;
          if (n) {
            const c = document.createElement('span');
            c.className = 'coll-count';
            c.textContent = n + (n === 1 ? ' panel' : ' panels');
            h.insertBefore(c, arrow);
          }
        }
        h.setAttribute('role', 'button');
        h.setAttribute('tabindex', '0');
        h.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleColl(h); } });
        /* header and body states were out of sync for sections that start closed */
        setCollState(h, hasBody ? body.classList.contains('collapsed') : h.classList.contains('collapsed'), true);
      });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', upgradeCollapsibles);
    else upgradeCollapsibles();

    /* ═══════════════════════════════════════
       ACTIVITY CALENDAR (Streaks)
    ═══════════════════════════════════════ */
    function renderCalendar() {
      const dMap = {}; S.forEach(x => { if (!x.ts) return; const d = x.ts.slice(0, 10); dMap[d] = (dMap[d] || 0) + 1 });
      const now = new Date(); const ar = accentRgb();
      /* Build 53 weeks × 7 days going back 371 days */
      const grid = document.getElementById('calGrid'); grid.innerHTML = '';
      const cells = []; const dayMs = 86400000;
      /* Start from 371 days ago, aligned to Sunday */
      let start = new Date(now - 370 * dayMs); start.setHours(0, 0, 0, 0);
      while (start.getDay() !== 0) start = new Date(start.getTime() - dayMs);
      const vals = [];
      for (let d = new Date(start); d <= now; d = new Date(d.getTime() + dayMs)) {
        const key = d.toISOString().slice(0, 10);
        vals.push({ date: key, count: dMap[key] || 0, day: d.getDay(), month: d.getMonth() });
      }
      const maxV = Math.max(...vals.map(v => v.count), 1);
      /* Month labels */
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const calMonths = document.getElementById('calMonths'); calMonths.innerHTML = '';
      let lastMonth = -1; let weekIdx = 0;
      /* Day labels */
      const calLabels = document.getElementById('calLabels');
      calLabels.innerHTML = ['', 'Mon', '', 'Wed', '', 'Fri', ''].map(l => `<div class="cal-lbl">${l}</div>`).join('');
      /* Weeks */
      let weekEl = null;
      vals.forEach((v, i) => {
        if (v.day === 0) {
          weekEl = document.createElement('div'); weekEl.className = 'cal-week'; grid.appendChild(weekEl);
          if (v.month !== lastMonth) { const lbl = document.createElement('div'); lbl.className = 'cal-month-lbl'; lbl.textContent = monthNames[v.month]; calMonths.appendChild(lbl); lastMonth = v.month }
          else { const sp = document.createElement('div'); sp.className = 'cal-month-lbl'; sp.textContent = ''; calMonths.appendChild(sp) }
        }
        const cell = document.createElement('div'); cell.className = 'cal-cell';
        const intensity = v.count / maxV;
        if (v.count > 0) { cell.style.background = `rgba(${ar},${(.12 + intensity * .68).toFixed(2)})`; cell.style.borderColor = `rgba(${ar},${(.15 + intensity * .4).toFixed(2)})` }
        cell.onmouseenter = e => showTip(e, `${v.date}<br>${v.count} ${isYT ? 'videos' : 'streams'}`);
        cell.onmouseleave = () => hideTip();
        if (weekEl) weekEl.appendChild(cell);
      });
      /* Legend */
      const legend = document.getElementById('calLegend');
      legend.innerHTML = `<span class="cal-legend-lbl">Less</span>${[0, .25, .5, .75, 1].map(l => `<div class="cal-legend-cell" style="background:${l === 0 ? 'var(--s2)' : `rgba(${ar},${(.12 + l * .68).toFixed(2)})`};border:1px solid ${l === 0 ? 'var(--border)' : `rgba(${ar},${(.15 + l * .4).toFixed(2)})`}"></div>`).join('')}<span class="cal-legend-lbl">More</span>`;
    }

    /* ═══════════════════════════════════════
       GENRE BREAKDOWN
    ═══════════════════════════════════════ */
    const GENRE_MAP = {
  /* Pop */'Taylor Swift': 'Pop', 'Ed Sheeran': 'Pop', 'Ariana Grande': 'Pop', 'Dua Lipa': 'Pop', 'Harry Styles': 'Pop', 'Olivia Rodrigo': 'Pop', 'Billie Eilish': 'Pop', 'Selena Gomez': 'Pop', 'Shawn Mendes': 'Pop', 'Justin Bieber': 'Pop', 'Camila Cabello': 'Pop', 'Halsey': 'Pop', 'Lorde': 'Pop', 'Charli XCX': 'Pop', 'Sabrina Carpenter': 'Pop', 'Chappell Roan': 'Pop', 'Tate McRae': 'Pop', 'Benson Boone': 'Pop', 'Gracie Abrams': 'Pop', 'Troye Sivan': 'Pop', 'Carly Rae Jepsen': 'Pop', 'Katy Perry': 'Pop', 'Lady Gaga': 'Pop', 'Britney Spears': 'Pop', 'Christina Aguilera': 'Pop', 'Demi Lovato': 'Pop', 'Miley Cyrus': 'Pop', 'Sam Smith': 'Pop', 'Adele': 'Pop', 'Bruno Mars': 'Pop', 'Rihanna': 'Pop', 'P!nk': 'Pop',
  /* Hip-Hop */'Drake': 'Hip-Hop', 'Kendrick Lamar': 'Hip-Hop', 'Travis Scott': 'Hip-Hop', 'Post Malone': 'Hip-Hop', 'Kanye West': 'Hip-Hop', 'J. Cole': 'Hip-Hop', '21 Savage': 'Hip-Hop', 'Lil Uzi Vert': 'Hip-Hop', 'Future': 'Hip-Hop', 'Eminem': 'Hip-Hop', 'Tyler, The Creator': 'Hip-Hop', 'Mac Miller': 'Hip-Hop', 'Juice WRLD': 'Hip-Hop', 'Metro Boomin': 'Hip-Hop', 'Nicki Minaj': 'Hip-Hop', 'Lil Wayne': 'Hip-Hop', 'Nas': 'Hip-Hop', 'Jay-Z': 'Hip-Hop', '2Pac': 'Hip-Hop', 'The Notorious B.I.G.': 'Hip-Hop', 'Dr. Dre': 'Hip-Hop', 'Snoop Dogg': 'Hip-Hop', 'OutKast': 'Hip-Hop', 'JID': 'Hip-Hop', 'Denzel Curry': 'Hip-Hop', 'Vince Staples': 'Hip-Hop', 'Playboi Carti': 'Hip-Hop', 'Lil Baby': 'Hip-Hop', 'Gunna': 'Hip-Hop', 'Young Thug': 'Hip-Hop', 'Meek Mill': 'Hip-Hop', 'Rick Ross': 'Hip-Hop', 'A$AP Rocky': 'Hip-Hop', 'Megan Thee Stallion': 'Hip-Hop', 'Cardi B': 'Hip-Hop', 'Ice Spice': 'Hip-Hop',
  /* R&B */'The Weeknd': 'R&B', 'SZA': 'R&B', 'Frank Ocean': 'R&B', 'Daniel Caesar': 'R&B', 'Doja Cat': 'R&B', 'Summer Walker': 'R&B', 'Brent Faiyaz': 'R&B', 'Jhené Aiko': 'R&B', 'Bryson Tiller': 'R&B', 'H.E.R.': 'R&B', 'Usher': 'R&B', 'Kehlani': 'R&B', 'PartyNextDoor': 'R&B', 'dvsn': 'R&B', '6LACK': 'R&B', 'Ella Mai': 'R&B', 'Khalid': 'R&B', 'Solange': 'R&B', 'Janelle Monáe': 'R&B', 'Tinashe': 'R&B', 'Mahalia': 'R&B', 'Jorja Smith': 'R&B', 'Steve Lacy': 'R&B', 'Omar Apollo': 'R&B', 'Kali Uchis': 'R&B', 'Raye': 'R&B', 'Beyoncé': 'R&B', 'Alicia Keys': 'R&B', 'John Legend': 'R&B', 'Chris Brown': 'R&B', 'Jeremih': 'R&B', 'Snoh Aalegra': 'R&B', 'Muni Long': 'R&B', 'Tory Lanez': 'R&B', '070 Shake': 'R&B',
  /* Rock */'Arctic Monkeys': 'Rock', 'Tame Impala': 'Rock', 'Radiohead': 'Rock', 'Imagine Dragons': 'Rock', 'Foo Fighters': 'Rock', 'Red Hot Chili Peppers': 'Rock', 'Nirvana': 'Rock', 'Coldplay': 'Rock', 'Paramore': 'Rock', 'Green Day': 'Rock', 'Linkin Park': 'Rock', 'Weezer': 'Rock', 'The 1975': 'Rock', 'Pearl Jam': 'Rock', 'Soundgarden': 'Rock', 'Alice In Chains': 'Rock', 'Stone Temple Pilots': 'Rock', 'Smashing Pumpkins': 'Rock', 'Rage Against The Machine': 'Rock', 'Incubus': 'Rock', 'Deftones': 'Rock', 'System Of A Down': 'Rock', 'Tool': 'Rock', 'A Perfect Circle': 'Rock', 'Nine Inch Nails': 'Rock', 'Queens Of The Stone Age': 'Rock', 'Kings Of Leon': 'Rock', 'The Black Keys': 'Rock', 'The Strokes': 'Rock', 'The Killers': 'Rock', 'Interpol': 'Rock', 'Muse': 'Rock', 'Oasis': 'Rock', 'Blur': 'Rock', 'Gorillaz': 'Rock', 'Greta Van Fleet': 'Rock', 'Royal Blood': 'Rock', 'Highly Suspect': 'Rock', 'Nothing But Thieves': 'Rock', 'Bad Omens': 'Rock', 'Sleep Token': 'Rock', 'Bring Me The Horizon': 'Rock', 'Three Days Grace': 'Rock', 'Disturbed': 'Rock', 'Shinedown': 'Rock', 'Breaking Benjamin': 'Rock',
  /* Electronic */'The Chainsmokers': 'Electronic', 'Calvin Harris': 'Electronic', 'Marshmello': 'Electronic', 'Kygo': 'Electronic', 'Skrillex': 'Electronic', 'Deadmau5': 'Electronic', 'Martin Garrix': 'Electronic', 'Flume': 'Electronic', 'ODESZA': 'Electronic', 'Disclosure': 'Electronic', 'Avicii': 'Electronic', 'Zedd': 'Electronic', 'Illenium': 'Electronic', 'Porter Robinson': 'Electronic', 'Madeon': 'Electronic', 'San Holo': 'Electronic', 'Louis The Child': 'Electronic', 'Jai Wolf': 'Electronic', 'Kaytranada': 'Electronic', 'Flying Lotus': 'Electronic', 'Bonobo': 'Electronic', 'Jamie xx': 'Electronic', 'Four Tet': 'Electronic', 'Caribou': 'Electronic', 'Rufus Du Sol': 'Electronic', 'Fred Again..': 'Electronic', 'Swedish House Mafia': 'Electronic', 'David Guetta': 'Electronic', 'Tiësto': 'Electronic', 'Armin van Buuren': 'Electronic',
  /* Latin */'Bad Bunny': 'Latin', 'J Balvin': 'Latin', 'Rosalía': 'Latin', 'Shakira': 'Latin', 'Ozuna': 'Latin', 'Daddy Yankee': 'Latin', 'Rauw Alejandro': 'Latin', 'Karol G': 'Latin', 'Feid': 'Latin', 'Peso Pluma': 'Latin', 'Maluma': 'Latin', 'Nicky Jam': 'Latin', 'Anuel AA': 'Latin', 'Becky G': 'Latin', 'Natti Natasha': 'Latin', 'Farruko': 'Latin', 'Sech': 'Latin', 'Myke Towers': 'Latin', 'Arcángel': 'Latin', 'Rels B': 'Latin', 'Quevedo': 'Latin',
  /* K-Pop */'BTS': 'K-Pop', 'BLACKPINK': 'K-Pop', 'Stray Kids': 'K-Pop', 'TWICE': 'K-Pop', 'aespa': 'K-Pop', 'NewJeans': 'K-Pop', 'LE SSERAFIM': 'K-Pop', 'IVE': 'K-Pop', 'EXO': 'K-Pop', 'SEVENTEEN': 'K-Pop', 'NCT': 'K-Pop', 'TOMORROW X TOGETHER': 'K-Pop', 'ENHYPEN': 'K-Pop', 'ATEEZ': 'K-Pop', '(G)I-DLE': 'K-Pop', 'Red Velvet': 'K-Pop', 'IU': 'K-Pop', 'ITZY': 'K-Pop',
  /* Country */'Morgan Wallen': 'Country', 'Luke Combs': 'Country', 'Zach Bryan': 'Country', 'Chris Stapleton': 'Country', 'Luke Bryan': 'Country', 'Blake Shelton': 'Country', 'Jason Aldean': 'Country', 'Carrie Underwood': 'Country', 'Kacey Musgraves': 'Country', 'Thomas Rhett': 'Country', 'Dan + Shay': 'Country', 'Florida Georgia Line': 'Country', 'Dolly Parton': 'Country', 'Johnny Cash': 'Country', 'Willie Nelson': 'Country', 'Garth Brooks': 'Country',
  /* Indie */'Phoebe Bridgers': 'Indie', 'Mitski': 'Indie', 'Hozier': 'Indie', 'Clairo': 'Indie', 'boygenius': 'Indie', 'Bon Iver': 'Indie', 'The Neighbourhood': 'Indie', 'Glass Animals': 'Indie', 'Cigarettes After Sex': 'Indie', 'Wallows': 'Indie', 'beabadoobee': 'Indie', 'Rex Orange County': 'Indie', 'FKA twigs': 'Indie', 'Grimes': 'Indie', 'St. Vincent': 'Indie', 'Sufjan Stevens': 'Indie', 'Japanese Breakfast': 'Indie', 'The Marías': 'Indie', 'Men I Trust': 'Indie', 'Still Woozy': 'Indie', 'Mac DeMarco': 'Indie', 'Beach House': 'Indie', 'Alvvays': 'Indie', 'Snail Mail': 'Indie', 'Soccer Mommy': 'Indie', 'Weyes Blood': 'Indie', 'Big Thief': 'Indie', 'Car Seat Headrest': 'Indie',
  /* Jazz */'Miles Davis': 'Jazz', 'John Coltrane': 'Jazz', 'Bill Evans': 'Jazz', 'Duke Ellington': 'Jazz', 'Thelonious Monk': 'Jazz', 'Charlie Parker': 'Jazz', 'Kamasi Washington': 'Jazz', 'Robert Glasper': 'Jazz', 'Esperanza Spalding': 'Jazz', 'Norah Jones': 'Jazz',
  /* Classical */'Ludovico Einaudi': 'Classical', 'Max Richter': 'Classical', 'Ólafur Arnalds': 'Classical', 'Nils Frahm': 'Classical', 'Jóhann Jóhannsson': 'Classical', 'Philip Glass': 'Classical', 'Yiruma': 'Classical', 'Alexis Ffrench': 'Classical', 'Hans Zimmer': 'Classical',
  /* Metal */'Metallica': 'Metal', 'Iron Maiden': 'Metal', 'Black Sabbath': 'Metal', 'Slipknot': 'Metal', 'Pantera': 'Metal', 'Megadeth': 'Metal', 'Judas Priest': 'Metal', 'Opeth': 'Metal', 'Gojira': 'Metal', 'Mastodon': 'Metal', 'Slayer': 'Metal', 'Avenged Sevenfold': 'Metal', 'Bullet For My Valentine': 'Metal', 'Trivium': 'Metal', 'Killswitch Engage': 'Metal', 'Lamb Of God': 'Metal',
  /* Reggae */'Bob Marley': 'Reggae', 'Damian Marley': 'Reggae', 'Sean Paul': 'Reggae', 'Shaggy': 'Reggae', 'Toots & The Maytals': 'Reggae', 'Jimmy Cliff': 'Reggae',
  /* Folk */'Noah Kahan': 'Folk', 'Mumford & Sons': 'Folk', 'The Lumineers': 'Folk', 'Iron & Wine': 'Folk', 'Fleet Foxes': 'Folk', 'Gregory Alan Isakov': 'Folk', 'Caamp': 'Folk', 'First Aid Kit': 'Folk', 'Simon & Garfunkel': 'Folk', 'Bob Dylan': 'Folk', 'Joni Mitchell': 'Folk',
  /* Alternative */'Twenty One Pilots': 'Alternative', 'Panic! At The Disco': 'Alternative', 'Fall Out Boy': 'Alternative', 'My Chemical Romance': 'Alternative', 'All Time Low': 'Alternative', 'AJR': 'Alternative', 'Vampire Weekend': 'Alternative', 'Cage The Elephant': 'Alternative', 'Foster The People': 'Alternative', 'MGMT': 'Alternative', 'Alt-J': 'Alternative', 'Blink-182': 'Alternative', 'Sum 41': 'Alternative', 'Good Charlotte': 'Alternative'
    };
    const YT_GENRE_MAP = {
      'MrBeast': 'Entertainment', 'PewDiePie': 'Entertainment', 'Corridor Crew': 'Entertainment',
      'Dude Perfect': 'Entertainment', 'Mark Rober': 'Entertainment', 'Jimmy Fallon': 'Entertainment',
      'GoodMythicalMorning': 'Entertainment', 'Ryan Trahan': 'Entertainment', 'Airrack': 'Entertainment',
      'Sidemen': 'Entertainment', 'Beta Squad': 'Entertainment', 'Niko Omilana': 'Entertainment',
      'Veritasium': 'Science', '3Blue1Brown': 'Science', 'Vsauce': 'Science', 'Kurzgesagt': 'Science',
      'Nile Red': 'Science', 'SciShow': 'Science', 'MinutePhysics': 'Science', 'AsapSCIENCE': 'Science',
      'Physics Girl': 'Science', 'PBS Space Time': 'Science', 'Anton Petrov': 'Science',
      'MKBHD': 'Tech', 'Linus Tech Tips': 'Tech', 'Unbox Therapy': 'Tech', 'Dave2D': 'Tech',
      'Mrwhosetheboss': 'Tech', 'JerryRigEverything': 'Tech', 'TechLinked': 'Tech',
      'Austin Evans': 'Tech', 'iJustine': 'Tech', 'Snazzy Labs': 'Tech', 'Hardware Unboxed': 'Tech',
      'Practical Engineering': 'Engineering', 'Real Engineering': 'Engineering', 'SmarterEveryDay': 'Engineering',
      'Mark Rober': 'Engineering', 'Colin Furze': 'Engineering', 'Stuff Made Here': 'Engineering',
      'Tom Scott': 'Education', 'CGP Grey': 'Education', 'Wendover Productions': 'Education',
      'Half as Interesting': 'Education', 'TED': 'Education', 'TEDx Talks': 'Education',
      'Crash Course': 'Education', 'Khan Academy': 'Education', 'Kurzgesagt': 'Education',
      'Johnny Harris': 'Education', 'Polymatter': 'Education', 'Vox': 'Education',
      'ESPN': 'Sports', 'NBA': 'Sports', 'NFL': 'Sports', 'FIFA': 'Sports', 'MLB': 'Sports',
      'Bleacher Report': 'Sports', 'JxmyHighroller': 'Sports', 'Secret Base': 'Sports',
      'The Athletic': 'Sports', 'House of Highlights': 'Sports', 'Dude Perfect': 'Sports',
      'jacksepticeye': 'Gaming', 'Markiplier': 'Gaming', 'Dream': 'Gaming', 'Technoblade': 'Gaming',
      'GameTheory': 'Gaming', 'MatPat': 'Gaming', 'Valkyrae': 'Gaming', 'pokimane': 'Gaming',
      'xQc': 'Gaming', 'TommyInnit': 'Gaming', 'KSI': 'Gaming', 'Ludwig': 'Gaming',
      'MoistCr1TiKaL': 'Gaming', 'Sykkuno': 'Gaming', 'Corpse Husband': 'Gaming', 'Fuslie': 'Gaming',
      'Gordon Ramsay': 'Food', 'Joshua Weissman': 'Food', 'Babish Culinary Universe': 'Food',
      'Tasty': 'Food', 'Bon Appétit': 'Food', 'Ethan Chlebowski': 'Food', 'Adam Ragusea': 'Food',
      'J. Kenji López-Alt': 'Food', 'Mythical Kitchen': 'Food',
      'NowThis': 'News', 'Vice': 'News', 'CNN': 'News', 'BBC News': 'News', 'Sky News': 'News',
      'Philip DeFranco': 'News', 'The Young Turks': 'News', 'NBC News': 'News', 'ABC News': 'News',
      'The Late Show': 'Comedy', 'Saturday Night Live': 'Comedy', 'CollegeHumor': 'Comedy',
      'Key & Peele': 'Comedy', 'Channel 4 Comedy': 'Comedy', 'CalebCity': 'Comedy',
      'Noel Miller': 'Comedy', 'Cody Ko': 'Comedy', 'Drew Gooden': 'Comedy', 'Danny Gonzalez': 'Comedy',
      'Kurtis Conner': 'Comedy', 'The Try Guys': 'Comedy', 'Dropout': 'Comedy',
      'Yoga With Adriene': 'Fitness', 'Pamela Reif': 'Fitness', 'Chloe Ting': 'Fitness',
      'Athlean-X': 'Fitness', 'Jeff Nippard': 'Fitness', 'Chris Heria': 'Fitness',
      'Binging with Babish': 'Food', 'First We Feast': 'Food', 'Best Ever Food Review Show': 'Travel',
      'Nas Daily': 'Travel', 'Kara and Nate': 'Travel', 'Lost LeBlanc': 'Travel', 'Peter Santenello': 'Travel',
      'CaseyNeistat': 'Vlog', 'Emma Chamberlain': 'Vlog', 'Peter McKinnon': 'Vlog', 'Hayls World': 'Vlog',
      'NikkieTutorials': 'Beauty', 'James Charles': 'Beauty', 'Jeffree Star': 'Beauty', 'Patrick Starrr': 'Beauty',
      'Andrew Huberman': 'Health', 'Doctor Mike': 'Health', 'Medlife Crisis': 'Health', 'Dr. K': 'Health',
      'Rick Beato': 'Music', 'Adam Neely': 'Music', 'Andrew Huang': 'Music', 'RoomieOfficial': 'Music',
      'NPR Music': 'Music', 'COLORS': 'Music', 'Tiny Desk': 'Music', 'Genius': 'Music',
      'Screen Rant': 'Film', 'Nerdwriter1': 'Film', 'Every Frame a Painting': 'Film', 'Lessons from the Screenplay': 'Film',
      'Corridor': 'Film', 'Patrick H Willems': 'Film', 'The Royal Ocean Film Society': 'Film',
      'Mentour Pilot': 'Aviation', '74 Gear': 'Aviation', 'Captain Joe': 'Aviation',
      'This Old House': 'DIY', 'DIY Perks': 'DIY', 'I Like To Make Stuff': 'DIY', 'Modern Builds': 'DIY',
      'Matt D\'Avella': 'Lifestyle', 'Nathaniel Drew': 'Lifestyle', 'Ali Abdaal': 'Productivity',
      'Graham Stephan': 'Finance', 'Andrei Jikh': 'Finance', 'Meet Kevin': 'Finance', 'Patrick Boyle': 'Finance',
      'Plain Bagel': 'Finance', 'The Financial Diet': 'Finance', 'CNBC': 'Finance'
    };
    const GENRE_COLORS = ['#4ade80', '#60a5fa', '#f87171', '#fbbf24', '#c084fc', '#f472b6', '#22d3ee', '#a3e635', '#fb923c', '#94a3b8'];
    function renderGenre() {
      const genreMap = isYT ? YT_GENRE_MAP : GENRE_MAP;
      // ML-inspired keyword fallback for unmatched artists (5.4)
      function inferGenre(name) {
        const n = name.toLowerCase();
        if (/dj\b|producer|remix|edm|house|techno|trance|dubstep|electronic/.test(n)) return '\uD83E\uDD16 Electronic';
        if (/rapper|hip.?hop|trap|gang|finesse|drip|lil\b/.test(n)) return '\uD83E\uDD16 Hip-Hop';
        if (/band|guitar|rock|punk|metal|grunge|riff|drum/.test(n)) return '\uD83E\uDD16 Rock';
        if (/singer|songwriter|piano|acoustic|folk|ballad/.test(n)) return '\uD83E\uDD16 Folk';
        if (/orchestra|symphony|philharmonic|quartet|concerto|sonata/.test(n)) return '\uD83E\uDD16 Classical';
        if (/lofi|chill|ambient|meditation|sleep|zen|relax/.test(n)) return '\uD83E\uDD16 Ambient';
        if (/kpop|jpop|cpop|vpop|bts|blackpink|twice|stray/i.test(n)) return '\uD83E\uDD16 K-Pop';
        if (/tutorial|how.?to|unbox|review|test|vs\b/i.test(n)) return '\uD83E\uDD16 Tech';
        if (/gameplay|gaming|playthrough|speedrun|walkthrough/i.test(n)) return '\uD83E\uDD16 Gaming';
        if (/cooking|recipe|food|eat|mukbang/i.test(n)) return '\uD83E\uDD16 Food';
        if (/vlog|daily|life|routine/i.test(n)) return '\uD83E\uDD16 Vlog';
        return 'Other';
      }
      const gM = {};
      S.forEach(x => { const key = isYT ? (x.channel || x.artist) : (x.artist||x.artistName||''); const g = genreMap[key] || inferGenre(key); gM[g] = (gM[g] || 0) + (x.ms||x.msPlayed||x.ms_played||30000); });
      const sorted = Object.entries(gM).sort((a, b) => b[1] - a[1]);
      const colors = sorted.map((_, i) => GENRE_COLORS[i % GENRE_COLORS.length]);
      // Keep doughnut chart updated for canvas element
      if (genreCI && typeof genreCI.destroy === 'function') { try { genreCI.destroy() } catch(e){}; genreCI = null; }
      const chartCanvas = document.getElementById('genreChart');
      if (!chartCanvas) return;
      const ctx = chartCanvas.getContext('2d');
      genreCI = new Chart(ctx, { type: 'doughnut', data: { labels: sorted.map(([g])=>g), datasets: [{ data: sorted.map(([,c])=>c), backgroundColor: colors, borderColor: 'transparent', borderWidth: 3, hoverBorderColor: 'rgba(255,255,255,.2)', hoverOffset: 6 }] }, options: { responsive: true, maintainAspectRatio: false, animation: { animateRotate: true, duration: 1200 }, cutout: '65%', plugins: { legend: { display: false }, tooltip: { backgroundColor: 'rgba(20,20,20,.95)', titleFont: { family: 'Space Mono', size: 11 }, bodyFont: { family: 'Space Mono', size: 10 }, cornerRadius: 4, padding: 10 } } } });
      // Spectrum bars weighted by ms
      const totalMs = S.reduce((a,x)=>a+(x.ms||x.msPlayed||x.ms_played||30000),0)||1;
      const maxMs = sorted[0]?.[1]||1;
      document.getElementById('genreLegend').innerHTML = sorted.map(([g, ms], i) => {
        const pct = Math.round((ms / totalMs) * 100);
        const w = Math.round((ms / maxMs) * 100);
        return `<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-family:var(--mono);font-size:.62rem;margin-bottom:4px"><span style="color:var(--text2)">${g}</span><span style="color:var(--muted)">${pct}%</span></div><div style="height:6px;background:var(--s3);border-radius:3px;overflow:hidden"><div style="height:100%;width:${w}%;background:${colors[i]};border-radius:3px;transition:width 1s ease"></div></div></div>`;
      }).join('');
    }

    /* ═══════════════════════════════════════
       YOUR DAY TIMELINE
    ═══════════════════════════════════════ */
    function renderYourDay() {
      const date = document.getElementById('dayDate').value;
      const tl = document.getElementById('dayTimeline');
      const sum = document.getElementById('daySummary');
      if (!date) { tl.innerHTML = '<div class="day-empty">Select a date above</div>'; sum.textContent = ''; return }
      const fl = S.filter(x => x.ts && x.ts.startsWith(date)).sort((a, b) => a.ts.localeCompare(b.ts));
      sum.textContent = `${fl.length} ${isYT ? 'videos' : 'streams'} on ${date}`;
      if (!fl.length) { tl.innerHTML = '<div class="day-empty">No activity on this date</div>'; return }
      /* Group by hour */
      const hours = {}; fl.forEach(x => { const h = new Date(x.ts).getHours(); if (!hours[h]) hours[h] = []; hours[h].push(x) });
      let html = ''; let idx = 0;
      for (let h = 0; h < 24; h++) {
        if (!hours[h]) continue;
        hours[h].forEach(x => {
          const time = new Date(x.ts);
          const t = `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`;
          const delay = Math.min(idx * 0.04, 1.2);
          html += `<div class="day-entry" style="animation-delay:${delay.toFixed(2)}s"><div class="day-dot"></div><div class="day-time">${t}</div><div class="day-track">${x.track}</div><div class="day-artist">${x.artist}${!isYT && x.ms ? ' · ' + fmt(x.ms) : ''}</div></div>`;
          idx++;
        });
      }
      tl.innerHTML = html;
      tl.scrollTop = 0;
    }

    /* ═══════════════════════════════════════
       LISTENING JOURNEY
    ═══════════════════════════════════════ */
    function renderJourney() {
      const mMap = {};
      S.forEach(x => {
        if (!x.ts) return;
        const m = x.ts.slice(0, 7);
        if (!mMap[m]) mMap[m] = { count: 0, artists: {}, tracks: {} };
        mMap[m].count++;
        mMap[m].artists[x.artist] = (mMap[m].artists[x.artist] || 0) + 1;
        mMap[m].tracks[x.track] = (mMap[m].tracks[x.track] || 0) + 1;
      });
      const months = Object.entries(mMap).sort((a, b) => a[0].localeCompare(b[0]));
      const maxCount = Math.max(...months.map(([, v]) => v.count), 1);
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      let prevTopArtist = '';
      const scroll = document.getElementById('journeyScroll');
      scroll.innerHTML = months.map(([m, v]) => {
        const topA = Object.entries(v.artists).sort((a, b) => b[1] - a[1])[0];
        const topT = Object.entries(v.tracks).sort((a, b) => b[1] - a[1])[0];
        const isNew = topA && topA[0] !== prevTopArtist;
        if (topA) prevTopArtist = topA[0];
        const yr = m.slice(0, 4), mo = parseInt(m.slice(5));
        const pct = Math.round((v.count / maxCount) * 100);
        return `<div class="journey-card${isNew ? ' highlight' : ''}">
      ${isNew ? '<div class="journey-badge">★ NEW #1</div>' : ''}
      <div class="journey-month">${monthNames[mo - 1]} ${yr}</div>
      <div style="font-family:var(--mono);font-size:.5rem;color:var(--muted);text-transform:uppercase;letter-spacing:.08em;margin-bottom:1px">${isYT ? 'CREATOR' : 'ARTIST'}</div>
      <div class="journey-artist">${topA ? topA[0] : '—'}</div>
      <div style="font-family:var(--mono);font-size:.5rem;color:var(--muted);text-transform:uppercase;letter-spacing:.08em;margin-top:6px;margin-bottom:1px">${isYT ? 'TOP VIDEO' : 'TOP TRACK'}</div>
      <div class="journey-track">${topT ? (topT[0].length>48?topT[0].slice(0,47)+'…':topT[0]) : '—'}</div>
      <div style="font-family:var(--mono);font-size:.5rem;color:var(--muted);text-transform:uppercase;letter-spacing:.08em;margin-top:6px;margin-bottom:2px">${isYT ? 'VIDEOS WATCHED' : 'STREAMS'}</div>
      <div class="journey-count">${v.count}</div>
      <div class="journey-bar"><div class="journey-bar-fill" data-target="${pct}"></div></div>
    </div>`;
      }).join('');
    }

    /* ═══════════════════════════════════════
       COMPARE PERIODS
    ═══════════════════════════════════════ */
    function renderCompare() {
      const months = [...new Set(S.filter(x => x.ts).map(x => x.ts.slice(0, 7)))].sort();
      const selA = document.getElementById('cmpA'), selB = document.getElementById('cmpB');
      /* Populate selectors if empty */
      if (!selA.options.length) {
        const opts = months.map(m => `<option value="${m}">${m}</option>`).join('');
        selA.innerHTML = opts; selB.innerHTML = opts;
        /* Default: last month vs this month */
        if (months.length >= 2) { selA.value = months[months.length - 2]; selB.value = months[months.length - 1] }
        else if (months.length === 1) { selA.value = months[0]; selB.value = months[0] }
      }
      const pA = selA.value, pB = selB.value;
      const fA = S.filter(x => x.ts && x.ts.startsWith(pA)), fB = S.filter(x => x.ts && x.ts.startsWith(pB));
      function stats(fl) {
        const tot = fl.reduce((a, x) => a + getMs(x), 0);
        const uT = new Set(fl.map(x => x.track)).size;
        const uA = new Set(fl.map(x => x.artist)).size;
        const aM = {}; fl.forEach(x => { aM[x.artist] = (aM[x.artist] || 0) + 1 });
        const topA = Object.entries(aM).sort((a, b) => b[1] - a[1])[0];
        return { count: fl.length, time: tot, uT, uA, topA: topA ? topA[0] : '—' };
      }
      const sA = stats(fA), sB = stats(fB);
      function delta(a, b) { if (!a) return ''; const d = b - a; const pct = a ? Math.round((d / a) * 100) : 0; return d >= 0 ? `<span class="cmp-delta up">↑ ${pct}%</span>` : `<span class="cmp-delta down">↓ ${Math.abs(pct)}%</span>` }
      const unit = isYT ? 'videos' : 'streams';
      const rows = [
        { l: unit.toUpperCase(), a: fN(sA.count), b: fN(sB.count), d: delta(sA.count, sB.count) },
        { l: isYT ? 'UNIQUE VIDEOS' : 'LISTEN TIME', a: isYT ? fN(sA.uT) : fmt(sA.time), b: isYT ? fN(sB.uT) : fmt(sB.time), d: delta(isYT ? sA.uT : sA.time, isYT ? sB.uT : sB.time) },
        { l: isYT ? 'CHANNELS' : 'UNIQUE ARTISTS', a: fN(sA.uA), b: fN(sB.uA), d: delta(sA.uA, sB.uA) },
        { l: `TOP ${isYT ? 'CHANNEL' : 'ARTIST'}`, a: sA.topA, b: sB.topA, d: '' },
      ];
      document.getElementById('cmpGrid').innerHTML = rows.map(r => `
    <div class="cmp-card"><div class="cmp-label">${r.l}</div><div class="cmp-val">${r.a}</div><div style="font-family:var(--mono);font-size:.48rem;color:var(--muted);margin-top:2px">${pA}</div></div>
    <div class="cmp-card"><div class="cmp-label">${r.l}</div><div class="cmp-val">${r.b}</div>${r.d}<div style="font-family:var(--mono);font-size:.48rem;color:var(--muted);margin-top:2px">${pB}</div></div>
  `).join('');
      /* Compare chart */
      const dMapA = {}, dMapB = {};
      fA.forEach(x => { if (!x.ts) return; const d = parseInt(x.ts.slice(8, 10)) || 1; dMapA[d] = (dMapA[d] || 0) + 1 });
      fB.forEach(x => { if (!x.ts) return; const d = parseInt(x.ts.slice(8, 10)) || 1; dMapB[d] = (dMapB[d] || 0) + 1 });
      const days = Array.from({ length: 31 }, (_, i) => i + 1);
      const ac = accentColor();
      if (cmpCI) cmpCI.destroy();
      const ctx = document.getElementById('cmpChart').getContext('2d');
      cmpCI = new Chart(ctx, {
        type: 'line', data: {
          labels: days, datasets: [
            { label: pA, data: days.map(d => dMapA[d] || 0), borderColor: ac, borderWidth: 2.5, fill: false, tension: .4, pointRadius: 2, pointBackgroundColor: ac },
            { label: pB, data: days.map(d => dMapB[d] || 0), borderColor: '#5b9cf6', borderWidth: 2.5, fill: false, tension: .4, pointRadius: 2, pointBackgroundColor: '#5b9cf6', borderDash: [5, 4] }
          ]
        }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: '#888', font: { family: 'Space Mono', size: 10 } } } }, scales: { x: { ticks: { color: '#666', font: { family: 'Space Mono', size: 9 } }, grid: { color: '#1a1a1a' } }, y: { ticks: { color: '#666', font: { family: 'Space Mono', size: 9 } }, grid: { color: '#1a1a1a' }, beginAtZero: true } } }
      });
    }

    /* ═══════════════════════════════════════
       EXPORT DASHBOARD
    ═══════════════════════════════════════ */
    /* ═══════════════════════════════════════
       PHASE 1 — INDEXEDDB PERSISTENCE
    ═══════════════════════════════════════ */
    const DB_NAME = 'statify_db';
    const DB_VER = 1;
    let db = null;

    function openDB() {
      return new Promise((res, rej) => {
        const req = indexedDB.open(DB_NAME, DB_VER);
        req.onupgradeneeded = e => {
          const d = e.target.result;
          if (e.oldVersion < 1) {
            /* v0 → v1: clean slate, recreate stores */
            ['sessions'].forEach(s => {
              if (d.objectStoreNames.contains(s)) d.deleteObjectStore(s);
              d.createObjectStore(s, { keyPath: 'id' });
            });
          }
        };
        req.onsuccess = e => { db = e.target.result; res(db); };
        req.onerror = () => rej(req.error);
      });
    }

    async function saveSessionToDB() {
      if (!db) await openDB();
      const session = {
        id: 'current',
        savedAt: Date.now(),
        type: isYT ? 'youtube' : 'spotify',
        spotifyStreams: isYT ? [] : S,
        ytHistory: isYT ? S : [],
        ytSearchData, ytSubscriptions, ytComments, ytMusicData,
        ytLiveChats: isYT ? (ytLiveChats || []) : [],
        ytPlaylists: isYT ? (ytPlaylists || {}) : {},
        spotifyLibrary: isYT ? null : (lib || null),
        fileNames: window._lastFileNames || []
      };
      return new Promise((res, rej) => {
        const tx = db.transaction('sessions', 'readwrite');
        tx.objectStore('sessions').put(session);
        tx.oncomplete = res;
        tx.onerror = () => rej(tx.error);
      });
    }

    async function loadSessionFromDB() {
      if (!db) await openDB();
      return new Promise((res, rej) => {
        const tx = db.transaction('sessions', 'readonly');
        const req = tx.objectStore('sessions').get('current');
        req.onsuccess = () => res(req.result || null);
        req.onerror = () => rej(req.error);
      });
    }

    async function clearSessionDB() {
      if (!db) await openDB();
      return new Promise((res, rej) => {
        const tx = db.transaction('sessions', 'readwrite');
        tx.objectStore('sessions').delete('current');
        tx.oncomplete = res;
        tx.onerror = () => rej(tx.error);
      });
    }

    async function checkAndRestoreSession() {
      try {
        await openDB();
        const session = await loadSessionFromDB();
        if (!session) return;
        const d = new Date(session.savedAt);
        const label = d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const files = session.fileNames.length ? session.fileNames.join(', ') : 'unknown files';
        showResumeModal(label, files, session);
      } catch(e) { console.warn('DB restore failed:', e); }
    }

    function showResumeModal(label, files, session) {
      const modal = document.createElement('div');
      modal.id = 'resumeModal';
      modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:99999;display:flex;align-items:center;justify-content:center;font-family:var(--ff)';
      modal.innerHTML = `
        <div style="background:var(--s2);border:1px solid var(--border);border-radius:16px;padding:32px;max-width:420px;width:90%;text-align:center">
          <div style="font-size:2rem;margin-bottom:12px">💾</div>
          <div style="font-family:var(--mono);font-size:.65rem;color:var(--g);margin-bottom:8px;letter-spacing:.1em">SAVED SESSION FOUND</div>
          <div style="font-size:1rem;font-weight:700;margin-bottom:6px">${label}</div>
          <div style="font-family:var(--mono);font-size:.6rem;color:var(--muted);margin-bottom:24px">${escHtml(files)}</div>
          <div style="display:flex;gap:10px;justify-content:center">
            <button onclick="restoreSession(window._pendingSession)" style="background:var(--g);color:#000;border:none;padding:10px 24px;border-radius:8px;font-family:var(--mono);font-size:.72rem;font-weight:700;cursor:pointer">▶ RESUME</button>
            <button onclick="discardSession()" style="background:var(--s3);color:var(--txt);border:1px solid var(--border);padding:10px 24px;border-radius:8px;font-family:var(--mono);font-size:.72rem;cursor:pointer">✕ CLEAR</button>
          </div>
        </div>`;
      window._pendingSession = session;
      document.body.appendChild(modal);
    }

    async function restoreSession(session) {
      document.getElementById('resumeModal')?.remove();
      showLoader('RESTORING SESSION...');
      // Sessions saved by older versions were stored unsanitized: clean them on the way in
      window._lastFileNames = session.fileNames || [];
      if (session.type === 'spotify') {
        isYT = false;
        S = deepClean(session.spotifyStreams || []).map(x => ({ ...x, ts: normalizeSpotifyTs(x) }));
        lib = session.spotifyLibrary ? deepClean(session.spotifyLibrary) : null;
        showDash(false);
      } else {
        isYT = true;
        applyYTData({
          history: session.ytHistory, searchData: session.ytSearchData, subscriptions: session.ytSubscriptions,
          comments: session.ytComments, musicData: session.ytMusicData, liveChats: session.ytLiveChats, playlists: session.ytPlaylists
        });
        showYTDash(false);
      }
      showToast('Session restored ✓');
    }

    // Load YouTube data from a saved session or a .statify.json backup (sanitized, links filtered)
    function applyYTData(d) {
      S = deepClean(d.history || []);
      ytSearchData = deepClean(d.searchData || []);
      ytSubscriptions = deepClean(d.subscriptions || []).map(x => ({ ...x, url: safeUrl(x.url) }));
      ytComments = deepClean(d.comments || []);
      ytMusicData = deepClean(d.musicData || []);
      ytLiveChats = deepClean(d.liveChats || []);
      ytPlaylists = deepClean(d.playlists || {});
      Object.keys(ytPlaylists).forEach(k => { ytPlaylists[k] = (ytPlaylists[k] || []).map(v => ({ ...v, url: safeUrl(v.url) })); });
      ytWatchData = [...S];
    }

    async function discardSession() {
      document.getElementById('resumeModal')?.remove();
      await clearSessionDB();
    }

    /* ═══════════════════════════════════════
       PHASE 1 — EXPORT / IMPORT FUNCTIONS
    ═══════════════════════════════════════ */
    function toggleDataExportMenu() {
      const menu = document.getElementById('dataExportMenu');
      menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
    }

    document.addEventListener('click', e => {
      const btn = document.getElementById('dataExportBtn');
      const menu = document.getElementById('dataExportMenu');
      if (menu && btn && !btn.contains(e.target) && !menu.contains(e.target)) menu.style.display = 'none';
    });

    function exportStatifyJSON() {
      document.getElementById('dataExportMenu').style.display = 'none';
      // Precompute top stats for compare mode compatibility
      const _topArtistMap = {};
      S.forEach(x => { const a=x.artistName||x.artist||x.channel||''; _topArtistMap[a]=(_topArtistMap[a]||0)+1; });
      const topArtists = Object.entries(_topArtistMap).sort((a,b)=>b[1]-a[1]).slice(0,50).map(([name,count])=>({name,count}));
      const _topTrackMap = {};
      S.forEach(x => { const t=x.trackName||x.title||x.track||''; _topTrackMap[t]=(_topTrackMap[t]||0)+1; });
      const topTracks = Object.entries(_topTrackMap).sort((a,b)=>b[1]-a[1]).slice(0,50).map(([name,count])=>({name,count}));
      const payload = {
        version: 2,
        exportedAt: new Date().toISOString(),
        type: isYT ? 'youtube' : 'spotify',
        streams: S,
        streams_count: S.length,
        topArtists,
        topTracks,
        // streams are stored once (top-level `streams`); older backups repeated them under spotify/youtube
        spotify: {},
        youtube: isYT ? { searchData: ytSearchData, subscriptions: ytSubscriptions, comments: ytComments, musicData: ytMusicData, liveChats: ytLiveChats, playlists: ytPlaylists } : {}
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `statify-full-${new Date().toISOString().slice(0,10)}.statify.json`;
      a.click();
      showToast('JSON exported ✓');
    }

    async function exportStatifyCSV() {
      document.getElementById('dataExportMenu').style.display = 'none';
      const zip = new JSZip();

      /* Top 50 tracks */
      const trackMap = {};
      S.forEach(x => {
        const k = (x.trackName || x.title || '') + '|||' + (x.artistName || x.artist || x.channel || '');
        if (!trackMap[k]) trackMap[k] = { track: x.trackName || x.title || '', artist: x.artistName || x.artist || x.channel || '', streams: 0, ms: 0 };
        trackMap[k].streams++;
        trackMap[k].ms += (x.msPlayed || 0);
      });
      const top50rows = Object.values(trackMap).sort((a,b) => b.streams - a.streams).slice(0,50);
      let top50csv = 'Rank,Track,Artist,Streams,Minutes\n';
      top50rows.forEach((r,i) => { top50csv += `${i+1},"${r.track.replace(/"/g,'""')}","${r.artist.replace(/"/g,'""')}",${r.streams},${Math.round(r.ms/60000)}\n`; });
      zip.file('top50-tracks.csv', top50csv);

      /* Top artists */
      const artMap = {};
      S.forEach(x => {
        const a = x.artistName || x.artist || x.channel || 'Unknown';
        if (!artMap[a]) artMap[a] = { streams: 0, ms: 0 };
        artMap[a].streams++;
        artMap[a].ms += (x.msPlayed || 0);
      });
      const topArtRows = Object.entries(artMap).sort((a,b) => b[1].streams - a[1].streams).slice(0,50);
      let artCsv = 'Rank,Artist,Streams,Minutes\n';
      topArtRows.forEach(([name, v], i) => { artCsv += `${i+1},"${name.replace(/"/g,'""')}",${v.streams},${Math.round(v.ms/60000)}\n`; });
      zip.file('top-artists.csv', artCsv);

      /* Monthly breakdown */
      const monthMap = {};
      S.forEach(x => {
        const ts = x.endTime || x.ts || x.watchedAt || '';
        if (!ts) return;
        const m = ts.slice(0,7);
        if (!monthMap[m]) monthMap[m] = { streams: 0, ms: 0 };
        monthMap[m].streams++;
        monthMap[m].ms += (x.msPlayed || 0);
      });
      let monthCsv = 'Month,Streams,Minutes\n';
      Object.entries(monthMap).sort((a,b) => a[0].localeCompare(b[0])).forEach(([m, v]) => { monthCsv += `${m},${v.streams},${Math.round(v.ms/60000)}\n`; });
      zip.file('monthly-breakdown.csv', monthCsv);

      const blob = await zip.generateAsync({ type: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `statify-stats-${new Date().toISOString().slice(0,10)}.zip`;
      a.click();
      showToast('CSV exported ✓');
    }

    function exportShareableProfile() {
      document.getElementById('dataExportMenu').style.display = 'none';
      /* Compute top 50 tracks + artists from S without raw history */
      const trackMap = {};
      S.forEach(x => {
        const k = (x.trackName || x.title || '') + '|||' + (x.artistName || x.artist || x.channel || '');
        if (!trackMap[k]) trackMap[k] = { track: x.trackName || x.title || '', artist: x.artistName || x.artist || x.channel || '', streams: 0, ms: 0 };
        trackMap[k].streams++;
        trackMap[k].ms += (x.msPlayed || 0);
      });
      const top50 = Object.values(trackMap).sort((a,b) => b.streams - a.streams).slice(0,50);
      const artMap = {};
      S.forEach(x => {
        const a = x.artistName || x.artist || x.channel || 'Unknown';
        if (!artMap[a]) artMap[a] = { streams: 0, ms: 0 };
        artMap[a].streams++;
        artMap[a].ms += (x.msPlayed || 0);
      });
      const topArtists = Object.entries(artMap).sort((a,b) => b[1].streams - a[1].streams).slice(0,50).map(([name,v]) => ({ name, ...v }));
      const totalStreams = S.length;
      const totalMs = S.reduce((a,x) => a + (x.msPlayed || 0), 0);
      const _shrHours = new Array(24).fill(0); S.forEach(x=>{const h=new Date(x.ts||x.endTime||0).getHours(); _shrHours[h]++;});
      const _shrPeakHour = _shrHours.indexOf(Math.max(..._shrHours));
      const _shrSkipped = S.filter(x=>(x.ms||0)<30000).length;
      const _shrSkipRate = S.length ? _shrSkipped/S.length : 0.12;
      const payload = {
        version: 1,
        shareable: true,
        exportedAt: new Date().toISOString(),
        type: isYT ? 'youtube' : 'spotify',
        stats: { totalStreams, totalMs, peakHour: _shrPeakHour, skipRate: _shrSkipRate },
        top50Tracks: top50,
        topArtists
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `statify-profile-${new Date().toISOString().slice(0,10)}.statify.json`;
      a.click();
      showToast('Shareable profile exported ✓');
    }

    async function importStatifyJSON(file) {
      if (!file) return;
      document.getElementById('dataExportMenu').style.display = 'none';
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (!data.version) throw new Error('Not a valid .statify.json file');
        if (data.version < 2) showToast('This backup is from an older version. Some data may be incomplete.', 5000);
        if (data.shareable) { showToast('Shareable profiles for compare mode — coming in Phase 9'); return; }
        showLoader('IMPORTING SESSION...');
        if (data.type === 'spotify') {
          isYT = false;
          S = deepClean(data.spotify?.streams || data.streams || []).map(x => ({ ...x, ts: normalizeSpotifyTs(x) }));
          window._lastFileNames = [file.name];
          await saveSessionToDB();
          showDash(false);
        } else {
          isYT = true;
          applyYTData({ ...(data.youtube || {}), history: data.youtube?.history || data.streams || [] });
          window._lastFileNames = [file.name];
          await saveSessionToDB();
          showYTDash(false);
        }
        showToast('Session imported ✓');
      } catch(e) { alert('Import failed: ' + e.message); document.getElementById('loader').style.display = 'none'; document.getElementById('dropzone').style.display = 'block'; }
    }

    /* ── Toast helper ── */
    function showToast(msg) {
      const t = document.createElement('div');
      t.textContent = msg;
      t.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:var(--g);color:#000;font-family:var(--mono);font-size:.72rem;font-weight:700;padding:10px 20px;border-radius:20px;z-index:99999;pointer-events:none;opacity:0;transition:opacity .2s';
      document.body.appendChild(t);
      requestAnimationFrame(() => { t.style.opacity = '1'; setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, arguments[1] || 2200); });
    }

    /* ── Audio preview on hover (6.1) ── */
    let _previewAudio = null, _previewTimeout = null;
    function previewTrack(track, artist, e) {
      if (!SP.accessToken) return;
      clearTimeout(_previewTimeout);
      _previewTimeout = setTimeout(() => {
        fetch(`https://api.spotify.com/v1/search?q=track:${encodeURIComponent(track)}%20artist:${encodeURIComponent(artist)}&type=track&limit=1`, {
          headers: { 'Authorization': 'Bearer ' + SP.accessToken }
        }).then(r => r.json()).then(d => {
          const previewUrl = d.tracks?.items?.[0]?.preview_url;
          if (previewUrl) {
            if (_previewAudio) { _previewAudio.pause(); _previewAudio = null; }
            _previewAudio = new Audio(previewUrl); _previewAudio.volume = 0.3; _previewAudio.play();
            // Show waveform indicator near cursor
            const indicator = document.createElement('div');
            indicator.id = 'preview-indicator';
            indicator.style.cssText = `position:fixed;left:${e.clientX+12}px;top:${e.clientY-30}px;background:var(--g);color:#000;font-size:.6rem;font-family:var(--mono);padding:3px 8px;border-radius:4px;z-index:99999;pointer-events:none`;
            indicator.textContent = '▶ preview';
            document.body.appendChild(indicator);
          }
        }).catch(()=>{}); }, 400);
    }
    function stopPreview() {
      clearTimeout(_previewTimeout);
      if (_previewAudio) { _previewAudio.pause(); _previewAudio = null; }
      const ind = document.getElementById('preview-indicator'); if (ind) ind.remove();
    }

    /* ── Inline track editing (6.9) ── */
    document.addEventListener('contextmenu', function(e) {
      const el = e.target.closest('.ri-name');
      if (!el) return;
      e.preventDefault();
      const orig = el.textContent.trim();
      const input = document.createElement('input');
      input.type = 'text'; input.value = orig;
      input.style.cssText = `font:inherit;font-family:inherit;background:var(--s3);color:var(--text);border:1px solid var(--g);border-radius:3px;padding:2px 6px;width:${Math.max(orig.length*8,120)}px;position:absolute;z-index:999`;
      el.replaceWith(input); input.focus(); input.select();
      function save() {
        const newVal = input.value.trim() || orig;
        const div = document.createElement('div'); div.className = 'ri-name';
        div.textContent = newVal; div.onmouseenter = el.onmouseenter; div.onmouseleave = el.onmouseleave;
        input.replaceWith(div);
        if (newVal !== orig) {
          window._metadataOverrides = window._metadataOverrides || {};
          const ri = div.closest('.ri');
          if (ri) {
            const sub = ri.querySelector('.ri-sub');
            const key = (sub?.textContent || '') + '|||' + orig;
            window._metadataOverrides[key] = { track: newVal };
            showToast('Track name updated — refresh to apply to stats');
          }
        }
      }
      input.addEventListener('blur', save);
      input.addEventListener('keydown', ev => { if (ev.key === 'Enter') save(); if (ev.key === 'Escape') { input.value = orig; save(); } });
    });

    function exportDashboard() {
      if (!window.html2canvas) return alert('html2canvas not loaded');
      const btn = document.getElementById('exportBtn');
      btn.textContent = '⏳ Exporting...'; btn.disabled = true;
      const dash = document.getElementById('dashboard');
      html2canvas(dash, { backgroundColor: getComputedStyle(document.body).getPropertyValue('--bg').trim() || '#080808', scale: 1.5, useCORS: true, logging: false, windowWidth: dash.scrollWidth, windowHeight: dash.scrollHeight }).then(c => {
        c.toBlob(function (blob) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url; a.download = 'statify-dashboard.jpg';
          document.body.appendChild(a); a.click();
          document.body.removeChild(a); URL.revokeObjectURL(url);
          btn.textContent = '📸 Export'; btn.disabled = false;
        }, 'image/jpeg', 0.92);
      }).catch(() => { btn.textContent = '📸 Export'; btn.disabled = false; alert('Export failed') });
    }

    /* ═══════════════════════════════════════
       SHARE CARD (Social Formats)
    ═══════════════════════════════════════ */
    function shareCard(format) {
      if (!window.html2canvas) { showToast('Image library unavailable — check your connection and try again.'); return; }
      const card = document.getElementById('wcard');
      const w = format === 'story' ? 1080 : 1200, h = format === 'story' ? 1920 : 675;
      /* Create off-screen container */
      const wrap = document.createElement('div');
      const ac = accentColor(), ar = accentRgb();
      wrap.style.cssText = `position:fixed;left:-9999px;top:0;width:${w}px;height:${h}px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:linear-gradient(135deg,#080808 0%,rgba(${ar},.15) 50%,#080808 100%);padding:${format === 'story' ? '80px 60px' : '40px 60px'}`;
      /* Clone the card */
      const clone = card.cloneNode(true);
      clone.style.cssText = `width:${format === 'story' ? '860px' : '580px'};transform:scale(${format === 'story' ? 1 : .9});background:var(--s1);border:1px solid var(--border);border-radius:12px;padding:32px`;
      wrap.appendChild(clone);
      /* Branding */
      const brand = document.createElement('div');
      brand.style.cssText = `margin-top:${format === 'story' ? '40px' : '20px'};font-family:'Plus Jakarta Sans',sans-serif;font-size:${format === 'story' ? '28px' : '18px'};color:${ac};font-weight:800;letter-spacing:-.02em`;
      brand.textContent = 'STATIFY';
      wrap.appendChild(brand);
      const sub = document.createElement('div');
      sub.style.cssText = `font-family:'Space Mono',monospace;font-size:${format === 'story' ? '14px' : '11px'};color:#666;margin-top:6px`;
      sub.textContent = 'Your data, your story • statify.app';
      wrap.appendChild(sub);
      document.body.appendChild(wrap);
      html2canvas(wrap, { backgroundColor: null, scale: 2, useCORS: true, logging: false, width: w, height: h }).then(c => {
        c.toBlob(function (blob) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url; a.download = `statify-${format === 'story' ? 'instagram-story' : 'twitter-card'}.jpg`;
          document.body.appendChild(a); a.click();
          document.body.removeChild(a); URL.revokeObjectURL(url);
          document.body.removeChild(wrap);
        }, 'image/jpeg', 0.92);
      }).catch(() => { document.body.removeChild(wrap); alert('Share export failed') });
    }

    /* ═══════════════════════════════════════
       SCROLL TO TOP
    ═══════════════════════════════════════ */
    window.addEventListener('scroll', function () {
      const btn = document.getElementById('scrollTopBtn');
      btn.classList.toggle('show', window.scrollY > 400);
    }, { passive: true });

    /* ═══════════════════════════════════════
       COUNT-UP ANIMATION
    ═══════════════════════════════════════ */
    function animateCountUp() {
      document.querySelectorAll('.sc-val[data-count]').forEach(el => {
        const raw = el.getAttribute('data-count');
        // Handle compound time strings like "2h 30m", "45m", "3d" — don't mangle them
        const timeMatch = raw.match(/^(\d+)(h \d+m|h|m|d)$/);
        if (timeMatch) {
          const num = parseInt(timeMatch[1], 10), rest = timeMatch[2];
          const dur = 800, start = performance.now();
          (function step(now) {
            const p = Math.min((now - start) / dur, 1), ease = 1 - Math.pow(1 - p, 3);
            el.textContent = Math.round(num * ease) + rest;
            if (p < 1) requestAnimationFrame(step); else el.textContent = raw;
          })(performance.now());
          return;
        }
        // Plain number with optional k-suffix and trailing unit (%, /day, etc.)
        const match = raw.match(/^([0-9,]+\.?[0-9]*)(k?)([^0-9k]*)$/);
        if (!match) { el.textContent = raw; return; }
        const numStr = match[1].replace(/,/g, ''), kSuffix = match[2], rest = match[3];
        const num = parseFloat(numStr);
        if (isNaN(num)) { el.textContent = raw; return; }
        const isFloat = numStr.includes('.');
        const dur = 800, start = performance.now();
        (function step(now) {
          const p = Math.min((now - start) / dur, 1), ease = 1 - Math.pow(1 - p, 3), cur = num * ease;
          el.textContent = (isFloat ? cur.toFixed(1) : fN(Math.round(cur))) + kSuffix + rest;
          if (p < 1) requestAnimationFrame(step);
          else el.textContent = (isFloat ? num.toFixed(1) : fN(num)) + kSuffix + rest;
        })(performance.now());
      });
    }

    /* ═══════════════════════════════════════
       ACCENT COLOR PICKER
    ═══════════════════════════════════════ */
    const ACCENT_COLORS = [
      { name: 'Spotify Green', hex: '#1DB954', rgb: '29,185,84' },
      { name: 'Cyan', hex: '#06b6d4', rgb: '6,182,212' },
      { name: 'Purple', hex: '#a855f7', rgb: '168,85,247' },
      { name: 'Rose', hex: '#f43f5e', rgb: '244,63,94' },
      { name: 'Amber', hex: '#f59e0b', rgb: '245,158,11' },
      { name: 'Sky', hex: '#0ea5e9', rgb: '14,165,233' }
    ];
    function initAccentPicker() {
      const pop = document.getElementById('accentPop');
      pop.innerHTML = ACCENT_COLORS.map((c, i) => `<div class="accent-opt${i === 0 ? ' active' : ''}" style="background:${c.hex}" data-idx="${i}" onclick="setAccent(${i})" title="${c.name}"></div>`).join('');
      /* Restore saved accent */
      try {
        const saved = localStorage.getItem('statify-accent');
        if (saved) { const idx = ACCENT_COLORS.findIndex(c => c.hex === saved); if (idx >= 0) setAccent(idx, true) }
      } catch (e) { }
    }
    function toggleAccentPicker() {
      const pop = document.getElementById('accentPop');
      pop.classList.toggle('show');
    }
    function setAccent(idx, silent) {
      const c = ACCENT_COLORS[idx];
      document.documentElement.style.setProperty('--g', c.hex);
      document.documentElement.style.setProperty('--g2', c.hex);
      document.getElementById('accentSwatch').style.background = c.hex;
      /* Update active dot */
      document.querySelectorAll('.accent-opt').forEach((el, i) => el.classList.toggle('active', i === idx));
      if (!silent) { document.getElementById('accentPop').classList.remove('show') }
      try { localStorage.setItem('statify-accent', c.hex) } catch (e) { }
    }
    initAccentPicker();
    /* Close picker on outside click */
    document.addEventListener('click', function (e) {
      const btn = document.getElementById('accentBtn');
      if (btn && !btn.contains(e.target)) { document.getElementById('accentPop').classList.remove('show') }
    });
