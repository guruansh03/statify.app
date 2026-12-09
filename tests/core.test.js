/* Statify core tests — Vitest
   These run the REAL functions from js/*.js (extracted by name and evaluated in a sandbox),
   not copies, so a regression in the app makes them fail. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

import { readdirSync } from 'node:fs';
const jsDir = new URL('../js/', import.meta.url);
const html = [readFileSync(new URL('../index.html', import.meta.url), 'utf8'),
  ...readdirSync(jsDir).filter(f => f.endsWith('.js')).sort().map(f => readFileSync(new URL(f, jsDir), 'utf8'))].join('\n');

// Pull `function name(...) { ... }` out of index.html with brace matching that skips strings,
// template literals, regex literals and comments.
function extract(name) {
  const re = new RegExp(`(?:async\\s+)?function ${name}\\s*\\(`);
  const m = re.exec(html);
  if (!m) throw new Error(`function ${name} not found in index.html or js/`);
  let i = html.indexOf('{', m.index), depth = 0;
  for (; i < html.length; i++) {
    const c = html[i];
    if (c === '"' || c === "'" || c === '`') {
      const q = c;
      for (i++; i < html.length && html[i] !== q; i++) if (html[i] === '\\') i++;
      continue;
    }
    if (c === '/' && html[i + 1] === '/') { i = html.indexOf('\n', i); continue; }
    if (c === '/' && html[i + 1] === '*') { i = html.indexOf('*/', i) + 1; continue; }
    if (c === '/' && /[=(,:!&|?{};]\s*$/.test(html.slice(Math.max(0, i - 20), i))) {
      for (i++; i < html.length && html[i] !== '/'; i++) {
        if (html[i] === '\\') i++;
        else if (html[i] === '[') { while (html[++i] !== ']') if (html[i] === '\\') i++; }
      }
      continue;
    }
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return html.slice(m.index, i + 1);
  }
  throw new Error(`could not find end of ${name}`);
}

function sandbox(names, globals = {}) {
  const ctx = vm.createContext({ console, ...globals });
  vm.runInContext(names.map(extract).join('\n') + '\n' +
    `this.__fns = { ${names.join(', ')} };`, ctx);
  return { ctx, ...ctx.__fns };
}

const helpers = ['escHtml', 'cleanText', 'deepClean', 'safeUrl'];

describe('safety helpers', () => {
  const { escHtml, cleanText, deepClean, safeUrl } = sandbox(helpers);

  it('escHtml escapes markup and quotes, handles numbers and null', () => {
    expect(escHtml('<b a="1">\'&')).toBe('&lt;b a=&quot;1&quot;&gt;&#39;&amp;');
    expect(escHtml(0)).toBe('0');
    expect(escHtml(null)).toBe('');
  });

  it('cleanText removes every markup-breaking character', () => {
    const out = cleanText(`<img src=x onerror="a('b')">\`\\`);
    expect(out).not.toMatch(/[<>"'`\\]/);
  });

  it('cleanText keeps a plain ampersand but defuses entities', () => {
    expect(cleanText('Simon & Garfunkel')).toBe('Simon & Garfunkel');
    expect(cleanText('x &#39; y')).not.toContain('&#39;');
  });

  it('deepClean cleans nested values and keys', () => {
    const r = deepClean({ '<k>': [{ t: '"x"' }], n: 5 });
    expect(Object.keys(r)[0]).not.toMatch(/[<>]/);
    expect(r[Object.keys(r)[0]][0].t).not.toContain('"');
    expect(r.n).toBe(5);
  });

  it('safeUrl only allows http(s)', () => {
    expect(safeUrl('https://youtube.com/watch?v=1')).toBe('https://youtube.com/watch?v=1');
    expect(safeUrl('javascript:alert(1)')).toBe('');
    expect(safeUrl(undefined)).toBe('');
  });
});

describe('Spotify import', () => {
  function run(files) {
    const { ctx, parseFiles } = sandbox([...helpers, 'normalizeSpotifyTs', 'parseFiles'], { S: [], lib: null });
    vm.runInContext('var S = [], lib = null;', ctx);
    parseFiles(files);
    return vm.runInContext('S', ctx);
  }

  it('reads the old account-data format as UTC', () => {
    const S = run([{ name: 'StreamingHistory_music_0.json', ok: true,
      data: [{ endTime: '2024-03-01 23:30', artistName: 'A', trackName: 'T', msPlayed: 1000 }] }]);
    expect(S[0].ts).toBe('2024-03-01T23:30:00Z');
  });

  it('skips podcast/video rows, removes duplicates and sorts by time', () => {
    const row = (ts, t) => ({ ts, master_metadata_track_name: t, master_metadata_album_artist_name: 'A', ms_played: 5 });
    const S = run([{ name: 'Streaming_History_Audio_2024.json', ok: true, data: [
      row('2024-02-01T00:00:00Z', 'B'), row('2024-01-01T00:00:00Z', 'A'), row('2024-01-01T00:00:00Z', 'A'),
      { ts: '2024-01-05T00:00:00Z', master_metadata_track_name: null, episode_name: 'Ep', ms_played: 9 }
    ] }]);
    expect(S.map(x => x.track)).toEqual(['A', 'B']);
  });

  it('neutralizes markup in track and artist names', () => {
    const S = run([{ name: 'Streaming_History_Audio_2024.json', ok: true, data: [
      { ts: '2024-01-01T00:00:00Z', master_metadata_track_name: '<img onerror=x>', master_metadata_album_artist_name: "a'b", ms_played: 1 }
    ] }]);
    expect(S[0].track).not.toMatch(/[<>]/);
    expect(S[0].artist).not.toContain("'");
  });
});

describe('CSV parser', () => {
  const { parseCSVRows } = sandbox(['parseCSVRows']);

  it('handles quoted commas, escaped quotes and multi-line fields', () => {
    const rows = parseCSVRows('a,b\n"x, y","line1\nline2 ""q"""\r\nz,w\n');
    expect(rows).toEqual([{ a: 'x, y', b: 'line1\nline2 "q"' }, { a: 'z', b: 'w' }]);
  });
});
