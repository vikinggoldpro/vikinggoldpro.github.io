// SpartansStats – KOSÁRLABDA: mérkőzés összpont (Over/Under) elemző
// Adat: ESPN nem hivatalos felülete (NBA, WNBA, NCAA férfi/női). Modell: Spartans GOLD kosárlabda-prompt (várható pont, 13 jelzés, bizonyosság).
// Az oldal NEM frissíti magát újra: élő adatnál csak a változó számok íródnak át, a nyitott meccsek és a görgetés a helyén marad.
const BASE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/';
const root = document.getElementById('vs-bk') || document.getElementById('vs');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const day = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Europe/Budapest' });
const ymd = d => day(d).replaceAll('-', '');
const hm = d => new Date(d).toLocaleTimeString('hu-HU', { timeZone: 'Europe/Budapest', hour: '2-digit', minute: '2-digit' });
const dshort = d => new Date(d).toLocaleDateString('hu-HU', { timeZone: 'Europe/Budapest', month: 'short', day: 'numeric' });
const f1 = x => (typeof x === 'number' && isFinite(x)) ? x.toFixed(1).replace('.', ',') : '–';
const f0 = x => (typeof x === 'number' && isFinite(x)) ? String(Math.round(x)) : '–';
const store = { get: k => { try { return localStorage.getItem('bk.' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('bk.' + k, v); } catch { } } };

// len = játékperc / szakasz, per = szakaszok száma (NCAA férfi: 2 félidő), sd = összpont szórása, avg = becsült csapatátlag (ha még nincs elég mért adat)
const LG = {
  nba: { n: 'NBA', slug: 'nba', sd: 18, avg: 115, len: 12, per: 4 },
  wnba: { n: 'WNBA', slug: 'wnba', sd: 15, avg: 82, len: 10, per: 4 },
  ncaam: { n: 'NCAA férfi', slug: 'mens-college-basketball', sd: 15, avg: 73, len: 20, per: 2, q: '&groups=50&limit=400' },
  ncaaw: { n: 'NCAA női', slug: 'womens-college-basketball', sd: 14, avg: 68, len: 10, per: 4, q: '&groups=50&limit=400' }
};

// ---------- hálózat ----------
const getJ = async (u, fresh) => { const r = await fetch(u, fresh ? { cache: 'no-store' } : undefined); if (!r.ok) throw new Error(r.status); return r.json(); };
let act = 0; const waitQ = [];
const pump = () => {
  while (act < 6 && waitQ.length) {
    const [u, ok, no] = waitQ.shift(); act++;
    fetch(u).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(ok, no).finally(() => { act--; pump(); });
  }
};
const getQ = u => new Promise((ok, no) => { waitQ.push([u, ok, no]); pump(); });

// ---------- segédek ----------
const num = x => { const v = Number(x?.value ?? x?.displayValue ?? x); return isFinite(v) ? v : NaN; };
const side = (e, h) => e.competitions[0].competitors.find(c => c.homeAway === h);
const mean = a => { a = a.filter(x => typeof x === 'number' && isFinite(x)); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN; };
const sdev = a => { if (a.length < 4) return NaN; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
const cdf = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lineNum = x => { const m = String(x ?? '').match(/(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : NaN; };
function lineFrom(arr) {
  for (const o of (Array.isArray(arr) ? arr : [])) {
    if (!o) continue;
    const v = [parseFloat(o.overUnder), lineNum(o.total?.over?.close?.line), lineNum(o.total?.over?.current?.line), lineNum(o.total?.over?.open?.line)].find(x => isFinite(x) && x > 20);
    if (v) return v;
  }
  return NaN;
}
const lineOf = e => { const m = userLine[e.id]; if (isFinite(m)) return m; const a = lineFrom(e.competitions?.[0]?.odds); return isFinite(a) ? a : (isFinite(e._sl) ? e._sl : NaN); };
const userLine = {};

document.head.insertAdjacentHTML('beforeend', `<style>
#vs-bk{color:#f7f6f6;--card:rgba(10,15,37,.92);--line:rgba(194,192,189,.12);--soft:#aca9a6;--acc:#ff8a1f;--ok:#34d399;--no:#ffb56b;max-width:760px;font-variant-numeric:tabular-nums}
#vs-bk h1{font-size:2rem;margin:0}#vs-bk h3{font-size:.9rem;margin:18px 0 6px;color:#ebeae9}
#vs-bk .bk-bar{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}
#vs-bk .bk-bar button{flex:1;min-width:0;padding:9px 8px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--soft);font:600 .84rem Inter,sans-serif;cursor:pointer;white-space:nowrap}
#vs-bk .bk-bar button[aria-pressed=true]{background:#fff;border-color:#fff;color:#080a1e}
#vs-bk input[type=search],#vs-bk input[type=number]{width:100%;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:11px 14px;color:#f7f6f6;font:inherit}
#vs-bk .bk-top{margin:14px 0 6px;border:1px solid var(--acc);border-radius:16px;padding:14px;background:linear-gradient(180deg,rgba(255,138,31,.16),rgba(10,15,37,.92) 75%)}
#vs-bk .bk-top h2{margin:0 0 8px;font:800 1.02rem Sora,Inter,sans-serif;color:var(--acc);letter-spacing:.04em}
#vs-bk .bk-tt{display:grid;grid-template-columns:1fr auto;gap:2px 10px;width:100%;text-align:left;margin:6px 0;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:rgba(4,6,22,.55);color:#f7f6f6;font:600 .86rem Inter,sans-serif;cursor:pointer}
#vs-bk .bk-tt small{grid-column:1;color:var(--soft);font-weight:600;font-size:.74rem}
#vs-bk .bk-tt b{grid-row:1/span 2;grid-column:2;align-self:center;font:800 1.05rem Sora,Inter,sans-serif;color:var(--acc);text-align:right}
#vs-bk .bk-lg{margin:12px 0;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--card)}
#vs-bk .bk-lg>h4{margin:0;display:flex;justify-content:space-between;padding:10px 14px;font-size:.84rem;background:rgba(194,192,189,.07)}
#vs-bk .bk-lg>h4 small{color:var(--soft);font-weight:600}
#vs-bk details.bk-g{border-top:1px solid var(--line)}
#vs-bk details.bk-g>summary{display:grid;grid-template-columns:62px 1fr auto;gap:4px 10px;padding:11px 12px;cursor:pointer;list-style:none;font-size:.92rem;align-items:center}
#vs-bk details.bk-g>summary::-webkit-details-marker{display:none}
#vs-bk details.bk-g>summary:hover,#vs-bk details.bk-g[open]>summary{background:rgba(255,138,31,.07)}
#vs-bk .bk-t{grid-row:span 2;text-align:center;font-size:.76rem;color:var(--soft);border-right:1px solid var(--line);padding-right:8px;line-height:1.25}
#vs-bk .bk-t.live{color:#ffa347;font-weight:700}
#vs-bk .bk-n{display:flex;align-items:center;gap:6px;min-width:0;font-weight:600}#vs-bk .bk-n img{width:18px;height:18px;object-fit:contain}
#vs-bk .bk-n span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#vs-bk .bk-s{text-align:right;font:800 .98rem Sora,Inter,sans-serif;min-width:34px}
#vs-bk .bk-s.up{animation:bkF 1.2s}@keyframes bkF{0%{color:#ffa347}}
#vs-bk .bk-chip{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:flex-end;font-size:.72rem;color:var(--soft)}
#vs-bk .bk-chip:empty{display:none}
#vs-bk .bk-tp{display:inline-flex;gap:6px;align-items:center;padding:2px 9px;border-radius:99px;font:700 .72rem Inter,sans-serif;border:1px solid var(--line);background:rgba(194,192,189,.08);color:#ebeae9}
#vs-bk .bk-tp.e{border-color:rgba(52,211,153,.55);color:var(--ok);background:rgba(52,211,153,.12)}
#vs-bk .bk-tp.k{border-color:rgba(255,166,77,.55);color:var(--no);background:rgba(255,166,77,.12)}
#vs-bk .bk-tp.ok::after{content:' ✓';color:var(--ok)}#vs-bk .bk-tp.bad::after{content:' ✕';color:#ff6b6b}
#vs-bk .bk-d{padding:14px;background:rgba(4,6,22,.6)}
#vs-bk .bk-hd{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center;text-align:center;font-weight:700;font-size:.9rem;padding-bottom:10px}
#vs-bk .bk-hd img{width:46px;height:46px;display:block;margin:0 auto 6px;object-fit:contain}#vs-bk .bk-hd strong{font:800 1.7rem Sora,Inter,sans-serif}
#vs-bk table{width:100%;border-collapse:collapse;font-size:.8rem;margin:8px 0}
#vs-bk th,#vs-bk td{padding:6px 6px;border-bottom:1px solid var(--line);text-align:center}
#vs-bk th:first-child,#vs-bk td:first-child{text-align:left;color:var(--soft)}#vs-bk th{color:var(--soft);font-weight:600}
#vs-bk .bk-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin:10px 0}
#vs-bk .bk-grid div{border:1px solid var(--line);border-radius:12px;padding:10px;background:var(--card);text-align:center;font-size:.74rem;color:var(--soft)}
#vs-bk .bk-grid strong{display:block;font:800 1.35rem Sora,Inter,sans-serif;color:var(--acc)}
#vs-bk .bk-pick{border:1px solid var(--acc);border-radius:14px;padding:12px 14px;margin:10px 0;background:linear-gradient(180deg,rgba(255,138,31,.14),rgba(10,15,37,.9))}
#vs-bk .bk-pick b{font:800 1.15rem Sora,Inter,sans-serif;color:var(--acc)}#vs-bk .bk-pick small{display:block;color:var(--soft);margin-top:4px;font-size:.76rem}
#vs-bk .bk-pick.no{border-color:var(--line);background:var(--card)}#vs-bk .bk-pick.no b{color:var(--soft)}
#vs-bk .bk-sig{display:grid;grid-template-columns:1fr auto;gap:2px 10px;font-size:.8rem;padding:6px 0;border-bottom:1px solid var(--line)}
#vs-bk .bk-sig small{grid-column:1;color:var(--soft);font-size:.72rem}
#vs-bk .bk-sig i{grid-row:1/span 2;grid-column:2;align-self:center;font-style:normal;font-weight:800;min-width:56px;text-align:right}
#vs-bk .bk-sig i.o{color:#ffa347}#vs-bk .bk-sig i.u{color:#7cc4ff}#vs-bk .bk-sig i.z{color:var(--soft);font-weight:600}
#vs-bk .bk-why p{margin:6px 0;font-size:.84rem;line-height:1.45}
#vs-bk .bk-warn{margin:10px 0;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,166,77,.4);background:rgba(255,166,77,.08);font-size:.8rem}
#vs-bk .small{color:var(--soft);font-size:.78rem}
#vs-bk .bk-inj{font-size:.78rem;color:var(--soft);margin:4px 0}
</style>`);

root.innerHTML = `<h1>SpartansStats</h1><p class="small">Kosárlabda: mai meccsek (NBA, WNBA, NCAA), élő állás, negyedek és összpont (Over/Under) elemzés. Magyar idő szerint, automatikus frissítéssel.</p>
<div class="bk-bar"><button data-d="-1">Tegnap</button><button data-d="0">Ma</button><button data-d="1">Holnap</button></div>
<div class="bk-bar" id="bkl"></div>
<div class="bk-bar"><button data-v="all">Összes</button><button data-v="in">Élő</button><button data-v="pre">Következő</button><button data-v="post">Eredmények</button></div>
<div id="bkt"></div><input id="bkq" type="search" placeholder="Keresés csapatra" aria-label="Keresés"><div id="bkc"></div>
<p class="small" style="margin-top:18px">A tippek statisztikai modellből jönnek, nem garantálnak nyereményt. 18+ · Játssz felelősen.</p>`;
const out = root.querySelector('#bkc'), qEl = root.querySelector('#bkq'), topEl = root.querySelector('#bkt'), lgEl = root.querySelector('#bkl');

let offset = 0, view = store.get('view') || 'all', qs = '', lgSel = new Set(), list = [], byId = {}, req = 0;
try { (JSON.parse(store.get('lg') || '[]') || []).forEach(k => LG[k] && lgSel.add(k)); } catch { }
const dayStore = {}, prevTot = {}, flash = {}, openSet = new Set();
lgEl.innerHTML = Object.entries(LG).map(([k, l]) => `<button data-l="${k}">${esc(l.n)}</button>`).join('');
const press = () => {
  root.querySelectorAll('[data-d]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.d === offset));
  root.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === view));
  root.querySelectorAll('[data-l]').forEach(b => b.setAttribute('aria-pressed', lgSel.size === 0 || lgSel.has(b.dataset.l)));
};

// ---------- napi adatok ----------
async function pullDay(ts) {
  const key = ymd(ts), s = dayStore[key] ||= {};
  const res = await Promise.allSettled(Object.entries(LG).map(async ([k, l]) => {
    const d = await getJ(`${BASE}${l.slug}/scoreboard?dates=${key}${l.q || ''}`, true);
    (d.events || []).forEach(e => { e.lk = k; const o = s[e.id]; if (o) { e._core = o._core; e._sl = o._sl; } s[e.id] = e; });
  }));
  if (res.every(r => r.status === 'rejected')) throw new Error('nincs adat');
}
function rebuild() {
  const t = Date.now() + offset * 864e5, evs = {};
  [t - 864e5, t].forEach(x => Object.assign(evs, dayStore[ymd(x)] || {}));
  list = Object.values(evs).filter(e => day(e.date) === day(t)).sort((a, b) => a.date.localeCompare(b.date));
  byId = {};
  list.forEach(e => {
    byId[e.id] = e; e.state = e.status?.type?.state || 'pre';
    const n = num(side(e, 'home')?.score) + num(side(e, 'away')?.score);
    if (e.state !== 'pre' && n > (prevTot[e.id] ?? n)) flash[e.id] = Date.now() + 4000;
    prevTot[e.id] = n;
  });
}

// ---------- állapot-szövegek ----------
function stLabel(e) {
  const s = e.status || {}, lg = LG[e.lk], st = e.state, nm = s.type?.name || '';
  if (/POSTPONED|CANCEL|SUSPEND/.test(nm)) return 'Elhalasztva';
  if (st === 'pre') return hm(e.date);
  const p = s.period || 1;
  if (st === 'post') return p > lg.per ? 'Vége · HK' : 'Vége';
  if (/HALFTIME/.test(nm)) return 'Félidő';
  const ot = p > lg.per, pl = ot ? 'HK' + (p - lg.per > 1 ? p - lg.per : '') : (lg.per === 2 ? p + '. félidő' : p + '. negyed');
  return `${pl} ${s.displayClock || ''}`.trim();
}
function elapsed(e) {   // lejátszott percek (hosszabbításnál null)
  const lg = LG[e.lk], s = e.status || {}, p = s.period || 1;
  if (e.state === 'post') return (s.period || lg.per) > lg.per ? null : lg.per * lg.len;
  if (e.state !== 'in' || p > lg.per) return null;
  const c = String(s.displayClock || '0:00'); let left;
  if (c.includes(':')) { const [m, sec] = c.split(':'); left = (+m || 0) + (+sec || 0) / 60; } else left = (+c || 0) / 60;
  return (p - 1) * lg.len + lg.len - left;
}

// ---------- csapatmeccsek (idény) ----------
const sched = {}, lgSeen = {};
const schedule = (lk, id, season) => sched[lk + id + (season || '')] ||= getQ(`${BASE}${LG[lk].slug}/teams/${id}/schedule${season ? '?season=' + season : ''}`).then(d => d.events || []).catch(x => { delete sched[lk + id + (season || '')]; throw x; });
function parseGames(events, id, before) {
  return events.flatMap(e => {
    try {
      const c = e.competitions[0], st = c.status?.type || e.status?.type;
      if (!st?.completed || e.date >= before) return [];
      const me = c.competitors.find(x => String(x.team?.id ?? x.id) === String(id)), op = c.competitors.find(x => x !== me);
      const gf = num(me.score), ga = num(op.score);
      if (!isFinite(gf) || !isFinite(ga) || gf + ga < 20) return [];
      return [{ date: e.date, home: me.homeAway === 'home', gf, ga, tot: gf + ga, op: String(op.team?.id ?? op.id) }];
    } catch { return []; }
  }).sort((a, b) => b.date.localeCompare(a.date));
}
async function teamGames(e, id) {
  const yr = e.season?.year, before = e.date;
  const cur = parseGames(await schedule(e.lk, id), id, before);
  let prior = [];
  if (cur.length < 8 && yr) { try { prior = parseGames(await schedule(e.lk, id, yr - 1), id, before); } catch { } }
  const g = { cur, prior };
  if (cur.length >= 8) (lgSeen[e.lk] ||= {})[id] = mean(cur.map(x => x.gf));
  return g;
}
const leagueAvg = lk => { const v = Object.values(lgSeen[lk] || {}); return v.length >= 8 ? mean(v) : LG[lk].avg; };

// ---------- modell (Spartans GOLD kosárlabda-prompt) ----------
const pair = (a, b) => isFinite(a) && isFinite(b) ? (a + b) / 2 : NaN;
const seasonAvg = (g, key) => {
  const c = mean(g.cur.map(x => x[key])), p = mean(g.prior.map(x => x[key]));
  if (g.cur.length >= 5) return c; if (g.cur.length && g.prior.length >= 5) return (c + p) / 2; return isFinite(c) ? c : p;
};
async function core(e) {
  const lk = e.lk, lg = LG[lk], hs = side(e, 'home'), as = side(e, 'away');
  const [H, A] = await Promise.all([teamGames(e, hs.team.id), teamGames(e, as.team.id)]);
  const nH = H.cur.length + H.prior.length, nA = A.cur.length + A.prior.length;
  const c = { lk, nH, nA, early: H.cur.length < 5 || A.cur.length < 5, hg: H, ag: A, notes: [], lgAvg: leagueAvg(lk) };
  if (nH < 3 || nA < 3) { c.skip = `bármelyik csapatról 3 meccsnél kevesebb friss adat van (${nH} / ${nA})`; return c; }
  const hs_ = { gf: seasonAvg(H, 'gf'), ga: seasonAvg(H, 'ga') }, as_ = { gf: seasonAvg(A, 'gf'), ga: seasonAvg(A, 'ga') };
  const hh = H.cur.filter(x => x.home), aa = A.cur.filter(x => !x.home);
  const hSplit = hh.length >= 3 ? { gf: mean(hh.map(x => x.gf)), ga: mean(hh.map(x => x.ga)) } : hs_, aSplit = aa.length >= 3 ? { gf: mean(aa.map(x => x.gf)), ga: mean(aa.map(x => x.ga)) } : as_;
  const h5 = H.cur.slice(0, 5), a5 = A.cur.slice(0, 5);
  const hL = h5.length >= 3 ? { gf: mean(h5.map(x => x.gf)), ga: mean(h5.map(x => x.ga)) } : hs_, aL = a5.length >= 3 ? { gf: mean(a5.map(x => x.gf)), ga: mean(a5.map(x => x.ga)) } : as_;
  const h2 = H.cur.filter(x => x.op === String(as.team.id)).slice(0, 3);
  const h2h = h2.length ? { n: h2.length, h: mean(h2.map(x => x.gf)), a: mean(h2.map(x => x.ga)) } : null;
  c.st = { hs: hs_, as: as_, hSplit, aSplit, hL, aL, h2h, hSplitN: hh.length, aSplitN: aa.length, h5n: h5.length, a5n: a5.length };
  // várható pont: idény 40 · hazai/idegen 25 · utolsó 5: 25 · liga/H2H 10 (hiányzó elem súlya szétosztva)
  const mix = (items) => { let s = 0, w = 0; items.forEach(([v, k]) => { if (isFinite(v)) { s += v * k; w += k; } }); return w ? s / w : NaN; };
  const ehS = pair(hs_.gf, as_.ga), eaS = pair(as_.gf, hs_.ga), ehP = pair(hSplit.gf, aSplit.ga), eaP = pair(aSplit.gf, hSplit.ga), ehL = pair(hL.gf, aL.ga), eaL = pair(aL.gf, hL.ga);
  const ehG = h2h ? pair(h2h.h, c.lgAvg) : c.lgAvg, eaG = h2h ? pair(h2h.a, c.lgAvg) : c.lgAvg;
  c.comp = { S: [ehS, eaS], P: [ehP, eaP], L: [ehL, eaL], G: [ehG, eaG] };
  let eh = mix([[ehS, .4], [ehP, .25], [ehL, .25], [ehG, .1]]), ea = mix([[eaS, .4], [eaP, .25], [eaL, .25], [eaG, .1]]);
  // korrekciók (összesen max ±6 az összpontra)
  const base = eh + ea; let corr = 0; const T = new Date(e.date).getTime();
  const gaps = g => g.cur[0] ? (T - new Date(g.cur[0].date).getTime()) / 36e5 : 999;
  c.b2b = { h: gaps(H) < 30, a: gaps(A) < 30 };
  const dense = g => g.cur.filter(x => (T - new Date(x.date).getTime()) / 864e5 <= 4).length >= 2;
  if (c.b2b.h) { eh -= 2; corr -= 2; c.notes.push('hazai back-to-back (−2)'); } else if (dense(H)) { eh -= 1; corr -= 1; c.notes.push('hazai: 3 meccs 4 napon belül (−1)'); }
  if (c.b2b.a) { ea -= 2; corr -= 2; c.notes.push('vendég back-to-back (−2)'); } else if (dense(A)) { ea -= 1; corr -= 1; c.notes.push('vendég: 3 meccs 4 napon belül (−1)'); }
  eh += 1; corr += 1; c.notes.push('hazai pálya (+1)');
  if (Math.abs(eh - ea) >= 10) { corr -= 1; c.notes.push('várható kiütéses meccs, Under oldali kockázat (−1)'); }
  c.corr = clamp(corr, -6, 6); c.tot = base + c.corr;
  const dl = (c.tot - (eh + ea)) / 2; c.eh = eh + dl; c.ea = ea + dl;   // a csapatpontok összege = várható összpont
  // szórás: ligaszint + a két csapat utolsó 10 meccsének összpont-szórása
  const emp = sdev([...H.cur.slice(0, 10).map(x => x.tot), ...A.cur.slice(0, 10).map(x => x.tot)]);
  c.sd = clamp(isFinite(emp) ? (lg.sd + emp) / 2 : lg.sd, lg.sd * .75, lg.sd * 1.25);
  c.ouH = hh.slice(0, 5).map(x => x.tot); c.ouA = aa.slice(0, 5).map(x => x.tot);
  c.turn = c.tot + c.sd * 0.0376;   // az a vonal, ahol az Over 50% (hosszabbítási felárral)
  return c;
}
const coreOf = e => (e._core ||= core(e).catch(x => { delete e._core; throw x; }));

const W = [['Idény összpont átlag', 15], ['Hazai/idegenbeli bontás', 12], ['Utolsó 5 meccs összpontja', 15], ['Utolsó 5: Over/Under a vonalon', 12], ['Tempó (pace)', 12], ['Hatékonyság (ORtg/DRtg)', 10], ['Dobószázalék-trend', 6], ['Szabaddobás / faultos stílus', 4], ['Hiányzók, rotáció', 8], ['Pihenőnap, utazás', 4], ['Tét / motiváció', 4], ['H2H összpont (friss)', 4], ['Piac: vonalmozgás', 4]];
function decide(c, line) {
  if (c.skip) return { skip: c.skip };
  const scale = c.sd / 18, band = 1.5 * scale, dir = (x, b = band) => !isFinite(x) ? 0 : x - line > b ? 1 : line - x > b ? -1 : 0;
  const lbl = x => isFinite(x) ? `${f1(x)} (${x - line >= 0 ? '+' : ''}${f1(x - line)})` : 'nincs adat';
  const S = c.comp.S, P = c.comp.P, L = c.comp.L, tS = S[0] + S[1], tP = P[0] + P[1], tL = L[0] + L[1];
  const ouAll = [...c.ouH, ...c.ouA]; let o5 = 0, u5 = 0; ouAll.forEach(t => { if (t > line) o5++; else if (t < line) u5++; });
  const ouN = ouAll.length, ouDir = ouN >= 6 ? (o5 >= Math.ceil(ouN * .6) ? 1 : u5 >= Math.ceil(ouN * .6) ? -1 : 0) : 0;
  const h2t = c.st.h2h ? c.st.h2h.h + c.st.h2h.a : NaN;
  const restDir = (c.b2b.h || c.b2b.a) ? -1 : 0;
  const sg = [
    [dir(tS), true, `várható összpont ${lbl(tS)}`],
    [dir(tP), true, `${lbl(tP)}${c.st.hSplitN < 3 || c.st.aSplitN < 3 ? ' · kevés hazai/idegen meccs' : ''}`],
    [dir(tL), true, lbl(tL)],
    [ouDir, ouN >= 6, ouN ? `${o5} Over / ${u5} Under a ${ouN} meccsből (vonal ${f1(line)})` : 'nincs adat'],
    [0, false, 'nincs adat (pace)'],
    [0, false, 'nincs adat (ORtg/DRtg)'],
    [0, false, 'nincs adat (dobószázalék)'],
    [0, false, 'nincs adat (szabaddobás)'],
    [0, false, 'a kezdőötös/sérültek aznapi híre nincs a modellben – lásd Sérültek'],
    [restDir, true, c.b2b.h || c.b2b.a ? c.notes.filter(n => /back|4 napon/.test(n)).join(', ') : 'mindkét csapat pihent'],
    [0, false, 'nincs adat (tét)'],
    [c.st.h2h ? dir(h2t, 2 * scale) : 0, !!c.st.h2h, c.st.h2h ? `${c.st.h2h.n} friss egymás elleni meccs átlaga ${lbl(h2t)}` : 'nincs friss H2H'],
    [0, false, 'nincs vonalmozgás-adat']
  ].map((s, i) => ({ n: W[i][0], w: W[i][1], d: s[0], has: s[1], t: s[2] }));
  const tw = sg.reduce((a, s) => a + s.w, 0), neu = sg.filter(s => s.d === 0).reduce((a, s) => a + s.w, 0) / 2;
  const sc = { o: Math.round(100 * (sg.filter(s => s.d === 1).reduce((a, s) => a + s.w, 0) + neu) / tw), u: Math.round(100 * (sg.filter(s => s.d === -1).reduce((a, s) => a + s.w, 0) + neu) / tw) };
  const wO = sg.filter(s => s.d === 1).reduce((a, s) => a + s.w, 0), wU = sg.filter(s => s.d === -1).reduce((a, s) => a + s.w, 0);
  const pO = clamp(1 - cdf((line - c.tot) / c.sd) + .015, .01, .99), pU = 1 - pO;
  let pick = sc.o === sc.u ? (pO >= pU ? 'o' : 'u') : sc.o > sc.u ? 'o' : 'u';
  const score = sc[pick], cons = (wO + wU) ? Math.round(100 * (pick === 'o' ? wO : wU) / (wO + wU)) : 0, prob = Math.round(100 * (pick === 'o' ? pO : pU));
  const want = pick === 'o' ? 1 : -1, agree = sg.slice(0, 6).filter(s => s.d === want).length;
  let cert = null;
  if (score >= 66 && cons >= 60 && prob >= 57) cert = 'ERŐS';
  else if (score >= 56 && cons >= 52 && prob >= 53) cert = 'KÖZEPES';
  else if (score >= 50 && prob >= 51 && agree >= 2) cert = 'GYENGE';
  const quality = Math.round(100 * sg.filter(s => s.has).reduce((a, s) => a + s.w, 0) / tw);
  return { sg, sc, pO, pU, pick, score, cons, prob, cert, quality, diff: c.tot - line, agree };
}
const pickTxt = (d, line) => `${d.pick === 'o' ? 'Over' : 'Under'} ${f1(line)}`;
const certCls = c => c === 'ERŐS' ? 'e' : c === 'KÖZEPES' ? 'k' : '';
const certName = c => c === 'GYENGE' ? 'GYENGE (kis tét)' : c;

// meccsvégi ellenőrzés: eltalálta-e a tipp
function verdict(e, d, line) {
  if (e.state !== 'post' || !d?.cert) return null;
  const t = num(side(e, 'home')?.score) + num(side(e, 'away')?.score);
  if (!isFinite(t) || t === line) return null;
  return (t > line) === (d.pick === 'o');
}
// ---------- háttérelemzés (a listán megjelenő tipp-címke) ----------
const R = {};   // id -> {line, d}
let scanning = false;
async function scan() {
  if (scanning) return; scanning = true;
  try {
    const todo = list.filter(e => e.state !== 'in' && isFinite(lineOf(e)) && !(R[e.id] && R[e.id].line === lineOf(e)));
    let i = 0;
    const worker = async () => {
      while (i < todo.length) {
        const e = todo[i++];
        try { const c = await coreOf(e); R[e.id] = { line: lineOf(e), d: decide(c, lineOf(e)) }; patch(); topUpdate(); } catch { }
        await new Promise(r => setTimeout(r, 30));
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  } finally { scanning = false; }
}
const tipOf = e => { const l = lineOf(e); const r = R[e.id]; if (!r || !isFinite(l)) return null; if (r.line !== l) return null; return r.d; };

// ---------- lista ----------
const visible = () => list.filter(e => (!lgSel.size || lgSel.has(e.lk)) && (view === 'all' || e.state === view) &&
  (!qs || [side(e, 'home').team.displayName, side(e, 'away').team.displayName].some(n => n.toLowerCase().includes(qs))));
const logo = t => t.logo ? `<img src="${esc(t.logo)}" alt="" loading="lazy">` : '';
function rowHtml(e) {
  const h = side(e, 'home'), a = side(e, 'away');
  return `<details class="bk-g" data-id="${esc(e.id)}"${openSet.has(e.id) ? ' open' : ''}><summary>
<span class="bk-t" data-f="st"></span>
<span class="bk-n">${logo(h.team)}<span>${esc(h.team.displayName)}</span></span><span class="bk-s" data-f="hs"></span>
<span class="bk-n">${logo(a.team)}<span>${esc(a.team.displayName)}</span></span><span class="bk-s" data-f="as"></span>
<span class="bk-chip" data-f="chip"></span></summary><div class="bk-d"></div></details>`;
}
let lastSig = '';
function draw(force) {
  const vis = visible(), sig = [view, qs, [...lgSel].join(), vis.map(e => e.id + (view === 'all' ? '' : e.state)).join(',')].join('|');
  if (sig !== lastSig || force) {
    lastSig = sig;
    if (!list.length) { out.innerHTML = '<p class="small">Erre a napra nincs kosárlabda-meccs a támogatott ligákban.</p>'; }
    else if (!vis.length) { out.innerHTML = '<p class="small">Nincs a szűrőnek megfelelő meccs.</p>'; }
    else {
      const groups = {}; vis.forEach(e => (groups[e.lk] ||= []).push(e));
      out.innerHTML = Object.keys(LG).filter(k => groups[k]).map(k => `<section class="bk-lg"><h4>${esc(LG[k].n)} <small>${groups[k].length} meccs</small></h4>${groups[k].map(rowHtml).join('')}</section>`).join('');
      out.querySelectorAll('details.bk-g').forEach(d => { if (d.open) detail(d); });
    }
  }
  patch(); topUpdate();
}
const setT = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
const setH = (el, h) => { if (el && el._h !== h) { el.innerHTML = h; el._h = h; } };
function chipHtml(e) {
  const l = lineOf(e), d = tipOf(e), bits = [];
  if (isFinite(l)) bits.push(`Vonal: ${f1(l)}`);
  if (d && !d.skip && d.cert) { const v = verdict(e, d, l); bits.push(`<span class="bk-tp ${certCls(d.cert)}${v === true ? ' ok' : v === false ? ' bad' : ''}">${pickTxt(d, l)} · ${d.cert}</span>`); }
  return bits.join(' · ');
}
function patch() {
  out.querySelectorAll('details.bk-g').forEach(d => {
    const e = byId[d.dataset.id]; if (!e) return;
    const live = e.state === 'in', fl = (flash[e.id] || 0) > Date.now();
    const st = d.querySelector('[data-f=st]'); setT(st, stLabel(e)); st.classList.toggle('live', live);
    const hs = d.querySelector('[data-f=hs]'), as = d.querySelector('[data-f=as]'), sh = side(e, 'home').score, sa = side(e, 'away').score;
    const hv = e.state === 'pre' ? '' : String(num(sh)), av = e.state === 'pre' ? '' : String(num(sa));
    setT(hs, hv.replace('NaN', '')); setT(as, av.replace('NaN', ''));
    hs.classList.toggle('up', fl); as.classList.toggle('up', fl);
    setH(d.querySelector('[data-f=chip]'), chipHtml(e));
    if (d.open) liveUpdate(d, e);
  });
}
let lastTop = '';
function topUpdate() {
  const items = list.filter(e => e.state !== 'post').map(e => ({ e, d: tipOf(e) })).filter(x => x.d && !x.d.skip && x.d.cert)
    .sort((a, b) => b.d.score - a.d.score).slice(0, 5);
  const html = items.length ? `<div class="bk-top"><h2>Legerősebb összpont-tippek</h2>${items.map(({ e, d }) => `<button class="bk-tt" data-go="${esc(e.id)}"><span>${esc(side(e, 'home').team.displayName)} – ${esc(side(e, 'away').team.displayName)}</span><small>${esc(LG[e.lk].n)} · ${hm(e.date)} · ${d.cert}</small><b>${pickTxt(d, lineOf(e))}</b></button>`).join('')}</div>` : '';
  if (html !== lastTop) { lastTop = html; topEl.innerHTML = html; }
}

// ---------- részletek ----------
const SM = {};
const summ = e => SM[e.id] ||= getJ(`${BASE}${LG[e.lk].slug}/summary?event=${e.id}`).catch(x => { delete SM[e.id]; throw x; });
function detail(d) {
  const e = byId[d.dataset.id], box = d.querySelector('.bk-d'); if (!e || box._init) return; box._init = true;
  const h = side(e, 'home'), a = side(e, 'away');
  box.innerHTML = `<div class="bk-hd"><div>${logo(h.team)}${esc(h.team.displayName)}<small class="small" style="display:block">${esc(h.records?.[0]?.summary || '')}</small></div><strong data-f="big"></strong><div>${logo(a.team)}${esc(a.team.displayName)}<small class="small" style="display:block">${esc(a.records?.[0]?.summary || '')}</small></div></div>
<div class="bk-live"></div><div class="bk-an"><p class="small">Elemzés készül…</p></div>`;
  liveUpdate(d, e); analysis(d, e);
}
function liveUpdate(d, e) {
  const box = d.querySelector('.bk-d'); if (!box._init) return;
  const big = box.querySelector('[data-f=big]'); setT(big, e.state === 'pre' ? 'vs' : `${num(side(e, 'home').score)} : ${num(side(e, 'away').score)}`);
  const lg = LG[e.lk], hl = (side(e, 'home').linescores || []).map(x => num(x)), al = (side(e, 'away').linescores || []).map(x => num(x));
  let html = '';
  if (e.state !== 'pre' && (hl.length || al.length)) {
    const n = Math.max(hl.length, al.length), hd = i => i < lg.per ? (lg.per === 2 ? (i + 1) + '. f.' : 'Q' + (i + 1)) : 'HK' + (i - lg.per + 1 > 1 ? i - lg.per + 1 : '');
    html += `<table><tr><th></th>${Array.from({ length: n }, (_, i) => `<th>${hd(i)}</th>`).join('')}<th>Σ</th></tr>
<tr><td>${esc(side(e, 'home').team.abbreviation || 'Hazai')}</td>${Array.from({ length: n }, (_, i) => `<td>${f0(hl[i])}</td>`).join('')}<td><b>${f0(num(side(e, 'home').score))}</b></td></tr>
<tr><td>${esc(side(e, 'away').team.abbreviation || 'Vendég')}</td>${Array.from({ length: n }, (_, i) => `<td>${f0(al[i])}</td>`).join('')}<td><b>${f0(num(side(e, 'away').score))}</b></td></tr></table>`;
  }
  const el = elapsed(e), tot = num(side(e, 'home').score) + num(side(e, 'away').score), gm = lg.per * lg.len;
  if (e.state === 'in' && el && el >= gm * .2 && isFinite(tot)) {
    const proj = tot / el * gm, l = lineOf(e);
    html += `<div class="bk-grid"><div><strong>${f0(proj)}</strong>Tempó alapú végeredmény-becslés</div>${isFinite(l) ? `<div><strong>${f1(l)}</strong>Összpont vonal</div><div><strong>${proj > l ? 'Over' : 'Under'}</strong>a jelenlegi tempó szerint (${proj - l > 0 ? '+' : ''}${f1(proj - l)})</div>` : ''}</div><p class="small">A becslés a jelenlegi tempó egyszerű kivetítése, a hajrá (faultolás, kiütés) módosíthatja.</p>`;
  } else if (e.state === 'in') html += '<p class="small">Tempóbecslés a meccs ötödének lejátszása után jelenik meg.</p>';
  setH(box.querySelector('.bk-live'), html);
}
const injHtml = (e, sm) => {
  const inj = (sm?.injuries || []).map(t => `<p class="bk-inj"><b>${esc(t.team?.displayName || '')}:</b> ${(t.injuries || []).map(i => `${esc(i.athlete?.displayName || '?')} (${/out/i.test(i.status || '') ? 'kiesett' : /day/i.test(i.status || '') ? 'napi kérdéses' : esc(i.status || '?')})`).join(', ') || 'nincs jelentett'}</p>`).join('');
  return inj || '<p class="bk-inj">Nincs elérhető sérültlista.</p>';
};
async function analysis(d, e) {
  const box = d.querySelector('.bk-an');
  try {
    const c = await coreOf(e);
    let sm = null;
    if (!isFinite(lineOf(e))) { try { sm = await summ(e); const l = lineFrom(sm.pickcenter) || lineFrom(sm.odds); if (isFinite(l)) e._sl = l; } catch { } }
    if (!sm) { try { sm = await summ(e); } catch { } }
    render(box, e, c, sm);
  } catch (x) { box.innerHTML = `<p class="small">Az elemzés most nem tölthető be (${esc(x.message)}).</p>`; }
}
function render(box, e, c, sm) {
  const h = side(e, 'home').team, a = side(e, 'away').team, lg = LG[e.lk], line = lineOf(e);
  if (c.skip) { box.innerHTML = `<div class="bk-pick no"><b>❌ NINCS TIPP – KIHAGYÁS</b><small>${esc(c.skip)}</small></div>`; return; }
  const d = isFinite(line) ? decide(c, line) : null;
  const st = c.st, cell = (x, y) => `${f1(x)} / ${f1(y)}`;
  const l5 = (g) => g.slice(0, 5).map(x => f0(x.tot)).join(', ') || '–';
  let html = `<div class="bk-grid"><div><strong>${f1(c.eh)}</strong>${esc(h.abbreviation || 'Hazai')} várható</div><div><strong>${f1(c.ea)}</strong>${esc(a.abbreviation || 'Vendég')} várható</div><div><strong>${f1(c.tot)}</strong>Várható összpont</div>
<div><strong>${isFinite(line) ? f1(line) : '–'}</strong>Vonal</div><div><strong>${f1(c.turn)}</strong>Fordulópont</div>${d ? `<div><strong>${d.diff >= 0 ? '+' : ''}${f1(d.diff)}</strong>Különbség</div>` : ''}</div>`;
  if (d) {
    const v = verdict(e, d, line), pr = pickTxt(d, line);
    html += d.cert ? `<div class="bk-pick"><small>✅ FŐ TIPP</small><b>${pr}</b> · ${certName(d.cert)}${v === true ? ' · ✓ eltalálta' : v === false ? ' · ✕ nem jött be' : ''}<small>Pontszám: ${d.score}/100 · Konszenzus: ${d.cons}% · Modell-valószínűség: ${d.prob}%</small></div>`
      : `<div class="bk-pick no"><b>Nincs értékelhető tipp</b><small>A legjobb irány: ${pr} · pontszám ${d.score}/100, konszenzus ${d.cons}%, valószínűség ${d.prob}% – a GYENGE szint feltételei sem teljesülnek.</small></div>`;
  } else html += `<div class="bk-pick no"><b>Vonal hiányzik</b><small>Nincs elérhető összpont-vonal, ezért tippet nem adok. Statisztikai fordulópont: ${f1(c.turn)}. Add meg a vonalat lent, és kiszámolom.</small></div>`;
  html += `<label class="small" for="ul${esc(e.id)}">Saját vonal megadása (elsődleges):</label><input id="ul${esc(e.id)}" type="number" step="0.5" inputmode="decimal" data-line="${esc(e.id)}" placeholder="pl. ${lg.n === 'NBA' ? '224.5' : lg.n === 'WNBA' ? '165.5' : '145.5'}" value="${isFinite(userLine[e.id]) ? userLine[e.id] : ''}">`;
  html += `<h3>📊 Statisztikai alap</h3><table><tr><th>Mutató</th><th>${esc(h.abbreviation || 'Hazai')}</th><th>${esc(a.abbreviation || 'Vendég')}</th></tr>
<tr><td>Mérleg</td><td>${esc(side(e, 'home').records?.[0]?.summary || '–')}</td><td>${esc(side(e, 'away').records?.[0]?.summary || '–')}</td></tr>
<tr><td>Idény dobott / kapott</td><td>${cell(st.hs.gf, st.hs.ga)}</td><td>${cell(st.as.gf, st.as.ga)}</td></tr>
<tr><td>Hazai / idegenbeli dobott / kapott</td><td>${cell(st.hSplit.gf, st.hSplit.ga)}</td><td>${cell(st.aSplit.gf, st.aSplit.ga)}</td></tr>
<tr><td>Utolsó 5 dobott / kapott</td><td>${cell(st.hL.gf, st.hL.ga)}</td><td>${cell(st.aL.gf, st.aL.ga)}</td></tr>
<tr><td>Utolsó 5 összpont</td><td>${l5(c.hg.cur)}</td><td>${l5(c.ag.cur)}</td></tr>
<tr><td>Pihenő</td><td>${c.b2b.h ? 'back-to-back' : 'pihent'}</td><td>${c.b2b.a ? 'back-to-back' : 'pihent'}</td></tr>
<tr><td>Meccs az elemzésben</td><td>${c.nH}</td><td>${c.nA}</td></tr></table>
<p class="small">Adatminőség: ${d ? d.quality + '%' : '–'} · Liga átlag összpont: ${f1(c.lgAvg * 2)} · Szórás: ${f1(c.sd)} · Forrás: ESPN, ${dshort(Date.now())}${c.early ? ' · <b>szezon eleje: az előző idény 50% súllyal szerepel</b>' : ''}</p>`;
  if (d) {
    html += `<h3>Jelzések</h3>${d.sg.map(s => `<div class="bk-sig"><span>${esc(s.n)} <small>súly ${s.w}</small></span><i class="${s.d > 0 ? 'o' : s.d < 0 ? 'u' : 'z'}">${s.d > 0 ? 'Over' : s.d < 0 ? 'Under' : 'semleges'}</i><small>${esc(s.t)}</small></div>`).join('')}`;
    const side_ = d.pick === 'o' ? 'Over' : 'Under';
    html += `<h3>📌 Indoklás</h3><div class="bk-why"><p>1. A modell ${f1(c.tot)} várható összpontot ad (hazai ${f1(c.eh)}, vendég ${f1(c.ea)}), ez ${Math.abs(d.diff) < .05 ? 'pont a vonalon van' : f1(Math.abs(d.diff)) + ' ponttal ' + (d.diff > 0 ? 'a vonal fölött' : 'a vonal alatt') + ' van'} (${esc(lg.n)} szórás ≈ ${f1(c.sd)}).</p>
<p>2. A jelzések konszenzusa ${d.cons}% a(z) ${side_} irányába, az első hat fő jelzésből ${d.agree} egyezik; a modell-valószínűség ${d.prob}%.</p>
<p>3. Korrekciók: ${esc(c.notes.join('; ') || 'nincs')} (összesen ${c.corr >= 0 ? '+' : ''}${f1(c.corr)} pont). A hosszabbítás kb. 5–8% eséllyel az Over irányába tolja az összpontot.</p></div>
<div class="bk-warn">⚠️ KOCKÁZAT: ${c.early ? 'kevés friss adat (szezon eleje), ' : ''}${Math.abs(c.eh - c.ea) >= 8 ? 'kiütéses meccsnél a hajrá visszafoghatja az összpontot, ' : ''}az aznapi kezdőötöst és a kulcsjátékosok hiányát a modell nem látja – ellenőrizd a sérültlistát${d.pick === 'u' ? '; az Under ellen dolgozik a gyors tempó és a faultos hajrá' : '; az Over ellen dolgozik a lassú, zónázó játék'}.</div>`;
  }
  html += `<h3>Sérültek</h3>${injHtml(e, sm)}`;
  box.innerHTML = html;
}

// ---------- események ----------
root.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return;
  if (b.dataset.d !== undefined) { offset = +b.dataset.d; load(); }
  else if (b.dataset.v) { view = b.dataset.v; store.set('view', view); press(); draw(true); }
  else if (b.dataset.l) { const k = b.dataset.l; if (!lgSel.size) Object.keys(LG).forEach(x => lgSel.add(x)); lgSel.has(k) ? lgSel.delete(k) : lgSel.add(k); if (lgSel.size === Object.keys(LG).length) lgSel.clear(); store.set('lg', JSON.stringify([...lgSel])); press(); draw(true); }
  else if (b.dataset.go) { const d = out.querySelector(`details[data-id="${CSS.escape(b.dataset.go)}"]`); if (d) { d.open = true; detail(d); d.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }
});
out.addEventListener('toggle', ev => { const d = ev.target; if (!d.matches?.('details.bk-g')) return; if (d.open) { openSet.add(d.dataset.id); detail(d); } else openSet.delete(d.dataset.id); }, true);
root.addEventListener('change', ev => {
  const i = ev.target.closest?.('input[data-line]'); if (!i) return;
  const id = i.dataset.line, v = parseFloat(String(i.value).replace(',', '.'));
  if (isFinite(v)) userLine[id] = v; else delete userLine[id];
  delete R[id]; const d = out.querySelector(`details[data-id="${CSS.escape(id)}"]`), e = byId[id];
  if (d && e) { const box = d.querySelector('.bk-an'); coreOf(e).then(c => { render(box, e, c, null); summ(e).then(sm => render(box, e, c, sm)).catch(() => { }); patch(); }); }
});
qEl.oninput = () => { qs = qEl.value.trim().toLowerCase(); draw(true); };

// ---------- betöltés és frissítés ----------
let lastT = 0, lastP = 0, busy = false;
const anyLive = () => list.some(e => e.state === 'in');
async function load() {
  const id = ++req, t = Date.now() + offset * 864e5; press(); out.innerHTML = '<p class="small">Betöltés…</p>'; topEl.innerHTML = ''; lastTop = ''; lastSig = '';
  try {
    await Promise.all([pullDay(t), pullDay(t - 864e5)]);
    if (id !== req) return;
    lastT = lastP = Date.now(); rebuild(); draw(true); scan();
  } catch { if (id === req) out.innerHTML = '<p>Az adatok most nem tölthetők be. Próbáld újra később.</p>'; }
}
async function tick() {
  if (document.hidden || root.hidden || busy || !list.length && lastT === 0) return;
  const now = Date.now(), t = now + offset * 864e5, every = anyLive() ? (matchMedia('(max-width:900px)').matches ? 15000 : 8000) : 60000;
  if (now - lastT < every) return;
  busy = true; const my = req;
  try {
    await Promise.all([pullDay(t), now - lastP >= 60000 ? pullDay(t - 864e5) : 0]);
    lastT = Date.now(); if (now - lastP >= 60000) lastP = lastT;
    if (my === req) { rebuild(); draw(); scan(); }   // csak a változó számok íródnak át, a lista nem épül újra
  } catch { } finally { busy = false; }
}
setInterval(tick, 1000);
load();
