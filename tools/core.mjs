// SpartansStats – a modell szerver oldali (Node) változata. FIGYELEM: a js/vikingstats.js megfelelő részeiből generálva, ne szerkeszd kézzel.
const LITE = false;
const BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer/';
const CORE = 'https://sports.core.api.espn.com/v2/sports/soccer/';
const day = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Europe/Budapest' });
const ymd = d => day(d).replaceAll('-', '');
const hm = d => new Date(d).toLocaleTimeString('hu-HU', { timeZone: 'Europe/Budapest', hour: '2-digit', minute: '2-digit' });
// hálózat: böngészőszerű fejléc, időkorlát és újrapróbálás (a GitHub szerverei néha lassú / hibás választ kapnak az ESPN-től)
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; SpartansStats/1.0)', accept: 'application/json' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function fetchJson(url, tries = 3) {
  let err;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r.json();
      err = new Error(r.status);
      if (r.status >= 400 && r.status < 500 && r.status !== 429) throw err;   // 404 stb.: nincs értelme újrapróbálni
    } catch (x) { err = x; if (/^4\d\d$/.test(x.message) && x.message !== '429') throw x; }
    await sleep(700 * (i + 1));
  }
  throw err;
}
let act = 0; const waitQ = [];
const pump = () => {
  while (act < 8 && waitQ.length) {
    const [url, ok, no] = waitQ.shift(); act++;
    fetchJson(url, 2).then(ok, no).finally(() => { act--; pump(); });
  }
};
const get = (u, base = BASE) => new Promise((ok, no) => { waitQ.push([base + u, ok, no]); pump(); });
const getNow = u => fetchJson(BASE + u, 3);
const goals = c => Number(c.score?.value ?? c.score?.displayValue ?? c.score);
const tms = d => { const t = Date.parse(d); return isNaN(t) ? 0 : t; };   // dátumok összehasonlítása időbélyegként (a szöveges összehasonlítás eltérő formátumnál téved)
// 90 perces eredmény: a tippek piacai a hosszabbítás és a tizenegyesek nélkül értendők
const reg = (e, c) => {
  const ls = c.linescores, per = Number(e.status?.period ?? e.competitions?.[0]?.status?.period) || 0;
  if (Array.isArray(ls) && ls.length >= 2 && (ls.length > 2 || per > 2)) {
    const v = ls.slice(0, 2).map(x => Number(x?.value ?? x?.displayValue));
    if (v.every(n => !isNaN(n))) return v[0] + v[1];
  }
  return goals(c);
};
const side = (e, h) => e.competitions[0].competitors.find(c => c.homeAway === h);
const status = e => e.status || e.competitions[0].status;
const isFinal = e => status(e).type.state === 'post' && !!status(e).type.completed;
const LANDS = { eng: 'Anglia', esp: 'Spanyolország', ita: 'Olaszország', ger: 'Németország', fra: 'Franciaország', hun: 'Magyarország', ned: 'Hollandia', por: 'Portugália', uefa: 'Európa' };
const MAINS = ['eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1', 'hun.1', 'uefa.champions', 'uefa.europa'];
const SCANS = [...MAINS, 'uefa.europa.conf', 'eng.2', 'ger.2', 'ita.2', 'esp.2', 'fra.2', 'ned.1', 'por.1', 'tur.1', 'bel.1', 'sco.1', 'usa.1', 'bra.1', 'arg.1', 'mex.1'];
// ---------- modell ----------
const doneEv = e => { try { return !!status(e).type.completed; } catch { return false; } };
const games = (events, id, before) => events.filter(e => doneEv(e) && tms(e.date) < tms(before))
  .sort((a, b) => tms(b.date) - tms(a.date)).flatMap(e => {
    try {
      const cs = e.competitions[0].competitors, me = cs.find(c => String(c.team.id) === String(id));
      if (!me) return [];
      const op = cs.find(c => c !== me), gf = goals(me), ga = goals(op);
      if (!op || isNaN(gf) || isNaN(ga)) return [];
      return [{ id: e.id, date: e.date, home: me.homeAway === 'home', op: op.team.displayName, gf, ga, lg: e.league?.abbreviation || e.league?.name || '', slug: e.league?.slug || '' }];
    } catch { return []; }
  });

function model(H, A, LH, LV, XH = [], XA = [], cross = false, vol = 1) {
  // H/A: bajnoki meccsek, XH/XA: minden sorozat (bajnokság + kupák + nemzetközi) összesítve
  const useX = XH.length >= 3 && XA.length >= 3;
  const subs = (m, x, home) => [m.filter(z => z.home === home), m, m.slice(0, 10), m.slice(0, 5), ...(useX ? [x.filter(z => z.home === home).slice(0, 5), x.slice(0, 5)] : [])];
  const W = useX ? [.35, .15, .15, .10, .15, .10] : [.5, .2, .2, .1], isSplit = i => i === 0 || i === 4;
  const hs = subs(H, XH, true), as = subs(A, XA, false), mid = (LH + LV) / 2;
  const mix = (s, k, split) => s.reduce((sum, m, i) => {
    const r = m.reduce((a, x) => a + x[k], 0) / (m.length || 1) / (isSplit(i) ? split : mid);
    return sum + W[i] * (m.length * r + 5) / (m.length + 5);
  }, 0);
  const p = { HT: mix(hs, 'gf', LH), HV: mix(hs, 'ga', LV), VT: mix(as, 'gf', LV), VV: mix(as, 'ga', LH) };
  const lh = LH * p.HT * p.VV, la = LV * p.VT * p.HV, rho = -.1;
  const pois = (k, l) => { let v = Math.exp(-l); for (let i = 1; i <= k; i++) v *= l / i; return v; };
  const tau = { '0:0': 1 - lh * la * rho, '0:1': 1 + lh * rho, '1:0': 1 + la * rho, '1:1': 1 - rho };
  const cells = [];
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) cells.push({ i, j, p: pois(i, lh) * pois(j, la) * (tau[i + ':' + j] ?? 1) });
  const total = cells.reduce((s, c) => s + c.p, 0); cells.forEach(c => c.p /= total); cells.sort((a, b) => b.p - a.p);
  const rate = (s, f) => { let v = 0, w = 0; s.forEach((m, i) => { if (m.length) { v += W[i] * m.filter(f).length / m.length; w += W[i]; } }); return v / w; };
  const n = Math.min(hs[0].length, as[0].length);
  const rows = [
    ['Hazai győzelem (1)', (i, j) => i > j, 52, 0, 1], ['Döntetlen (X)', (i, j) => i === j, 55, 0, 1], ['Vendéggyőzelem (2)', (i, j) => i < j, 52, 0, 1],
    ['1X', (i, j) => i >= j, 72, 0, 1], ['X2', (i, j) => i <= j, 72, 0, 1], ['12', (i, j) => i !== j, 78, 0, 1], ['Hazai +1,5', (i, j) => i - j >= -1, 82, 0, 1], ['Vendég +1,5', (i, j) => j - i >= -1, 82, 0, 1],
    ['Hazai nyer + Több mint 1,5 gól', (i, j) => i > j && i + j > 1, 66, 0, 2], ['Vendég nyer + Több mint 1,5 gól', (i, j) => j > i && i + j > 1, 64, 0, 2],
    ['Hazai nyer + Több mint 2,5 gól', (i, j) => i > j && i + j > 2, 58, 0, 2], ['Vendég nyer + Több mint 2,5 gól', (i, j) => j > i && i + j > 2, 58, 0, 2],
    ['GG + Több mint 2,5 gól', (i, j) => i > 0 && j > 0 && i + j > 2, 62, 0, 2],
    ['Hazai +1,5 + Több mint 1,5 gól', (i, j) => i - j >= -1 && i + j > 1, 74, 0, 2], ['Vendég +1,5 + Több mint 1,5 gól', (i, j) => j - i >= -1 && i + j > 1, 74, 0, 2],
    ['Hazai +1,5 + Több mint 2,5 gól', (i, j) => i - j >= -1 && i + j > 2, 56, 0, 2], ['Vendég +1,5 + Több mint 2,5 gól', (i, j) => j - i >= -1 && i + j > 2, 56, 0, 2],
    ['Hazai +1,5 + Kevesebb mint 3,5 gól', (i, j) => i - j >= -1 && i + j < 4, 70, 0, 2], ['Vendég +1,5 + Kevesebb mint 3,5 gól', (i, j) => j - i >= -1 && i + j < 4, 70, 0, 2],
    ['1X + Kevesebb mint 3,5 gól', (i, j) => i >= j && i + j < 4, 68, 0, 2], ['X2 + Kevesebb mint 3,5 gól', (i, j) => i <= j && i + j < 4, 68, 0, 2],
    ['Több mint 1,5 gól', (i, j) => i + j > 1, 76], ['Kevesebb mint 1,5 gól', (i, j) => i + j < 2, 68],
    ['Több mint 2,5 gól', (i, j) => i + j > 2, 62], ['Kevesebb mint 2,5 gól', (i, j) => i + j < 3, 58],
    ['Több mint 3,5 gól', (i, j) => i + j > 3, 50], ['Kevesebb mint 3,5 gól', (i, j) => i + j < 4, 72],
    ['BTTS igen', (i, j) => i > 0 && j > 0, 60], ['BTTS nem', (i, j) => !i || !j, 64],
    // csapatgól piacok (külön főtippet adnak)
    ['Hazai 1+ gól', i => i > 0, 74, 1], ['Hazai 2+ gól', i => i > 1, 52, 1], ['Hazai legfeljebb 1 gól', i => i < 2, 68, 1], ['Hazai legfeljebb 2 gól', i => i < 3, 85, 1],
    ['Vendég 1+ gól', (i, j) => j > 0, 74, 1], ['Vendég 2+ gól', (i, j) => j > 1, 52, 1], ['Vendég legfeljebb 1 gól', (i, j) => j < 2, 68, 1], ['Vendég legfeljebb 2 gól', (i, j) => j < 3, 85, 1]
  ].filter(r => !/\+1,5/.test(r[0])).map(([name, f, min, grp, res]) => {
    const mp = 100 * cells.filter(c => f(c.i, c.j)).reduce((s, c) => s + c.p, 0);
    const ep = 50 * (rate(hs, x => f(x.gf, x.ga)) + rate(as, x => f(x.ga, x.gf)));
    return { name, f, min, mp, ep, grp, res };
  });
  const norm = rows[0].ep + rows[1].ep + rows[2].ep; rows.slice(0, 3).forEach(r => r.ep *= 100 / norm);
  rows.forEach(r => {
    // kalibráció: az 50% fölötti gól-piacok valószínűségét az 50% felé húzzuk (kevés meccs, ifjúsági / tartalékcsapat = erősebben), és 85% fölé nem engedjük
    let v0 = .7 * r.mp + .3 * r.ep; if (r.res !== 1 && v0 > 50) v0 = 50 + (n < 10 ? .8 : .88) * vol * (v0 - 50);
    r.v = Math.min(r.res !== 1 ? 85 : 97, Math.max(2, Math.round(v0)));
    r.gap = Math.abs(r.mp - r.ep) > 20; r.low = r.gap || n < 5;
    r.st = !r.min ? 'tájékoztató' : r.gap ? 'modell–tapasztalat eltérés' : r.low ? 'alacsony bizonyosság' : r.v >= r.min ? 'megfelel' : 'nem éri el';
  });
  const top3 = rows.slice(0, 3), diff = 100 - top3.reduce((s, r) => s + r.v, 0);
  top3.reduce((a, b) => b.v > a.v ? b : a).v += diff;
  const best = grp => {
    const ok = r => r.st === 'megfelel' && r.ep >= r.min - 8;
    const pick = cand => {   // a legnagyobb tartalékú tipp; hasonló tartalék esetén a valószínűbb
      cand = cand.sort((a, b) => (b.v - b.min) - (a.v - a.min)); if (!cand.length) return undefined;
      return cand.filter(r => (cand[0].v - cand[0].min) - (r.v - r.min) <= 2).sort((a, b) => b.v - a.v)[0];
    };
    const base = rows.filter(r => !!r.grp === grp && !r.res && ok(r));
    if (grp) return pick(base);
    // főtipp: győzelem (1 / 2), Több/Kevesebb 2,5 / 3,5, BTTS stb.; a "mindig bejövő" Több mint 1,5 és Kevesebb mint 3,5 csak végszükségben
    const wide = rows.filter(r => !r.grp && (!r.res || (!cross && /^(Hazai győzelem|Vendéggyőzelem)/.test(r.name))) && ok(r) && !/^(Több mint 1,5 gól|Kevesebb mint 3,5 gól)$/.test(r.name));
    return pick(wide.length ? wide : base);
  };
  const wins = rows.filter(r => /^(Hazai győzelem|Vendéggyőzelem)/.test(r.name) && r.st === 'megfelel').sort((a, b) => b.v - a.v);
  const resTip = cross ? undefined : wins[0] && wins[0].v >= 55 ? wins[0] : rows.filter(r => r.res === 1 && r.st === 'megfelel' && !/^Döntetlen/.test(r.name)).sort((a, b) => (b.v - b.min) - (a.v - a.min))[0];
  const grpC = n => /nyer \+/.test(n) ? 0 : /^GG/.test(n) ? 1 : 2;
  const comboTip = cross ? undefined : rows.filter(r => r.res === 2 && r.st === 'megfelel').sort((a, b) => grpC(a.name) - grpC(b.name) || b.v - a.v)[0];
  const pickOf = names => rows.filter(r => names.includes(r.name) && r.st === 'megfelel').sort((a, b) => (b.v - b.min) - (a.v - a.min))[0];
  return { cross, p, lh, la, cells, rows, tip: best(false), teamTip: best(true), resTip, comboTip, ggTip: pickOf(['BTTS igen', 'BTTS nem']), ouTip: pickOf(['Több mint 2,5 gól', 'Kevesebb mint 2,5 gól']), useX, n, nh: hs[0].length, na: as[0].length };
}

const cache = {};
const schedule = (slug, id) => cache[slug + id] ||= get(`${slug}/teams/${id}/schedule`).then(d => d.events || []).catch(x => { delete cache[slug + id]; throw x; });
const schedS = (slug, id, season) => cache[slug + id + '#' + season] ||= get(`${slug}/teams/${id}/schedule?season=${season}`).then(d => d.events || []).catch(x => { delete cache[slug + id + '#' + season]; throw x; });
// egy csapat MINDEN sorozatban lejátszott meccse; ha kevés van (szezon eleje / vége), az előző és az aktuális szezont is lekérjük
async function fullSchedule(id) {
  const found = {}; let ok = 0;
  const add = r => { if (r.status === 'fulfilled') { ok++; (r.value || []).forEach(x => found[x.id] = x); } };
  add((await Promise.allSettled([schedule('all', id)]))[0]);
  if (Object.values(found).filter(doneEv).length < 8) {
    const y = new Date().getFullYear();
    (await Promise.allSettled([schedS('all', id, y - 1)])).forEach(add);
  }
  if (!ok) throw new Error('nem érhető el a menetrend');
  return Object.values(found);
}
// a bajnokság azonosítója: a meccsé, vagy a két csapat közös, legtöbbet játszott sorozata
function findSlug(e, sch) {
  if (e.slug) return e.slug;
  const evs = sch.flat(), by = evs.find(x => String(x.league?.id) === String(e.lid) && x.league?.slug);
  if (by) return by.league.slug;
  const cnt = sch.map(l => { const c = {}; l.filter(x => x.league?.slug && !/^(uefa|fifa|conmebol|concacaf|caf|afc)\./.test(x.league.slug) && !/friendly/.test(x.league.slug)).forEach(x => c[x.league.slug] = (c[x.league.slug] || 0) + 1); return c; });
  return Object.keys(cnt[0] || {}).filter(k => cnt[1]?.[k]).sort((a, b) => (cnt[0][b] + cnt[1][b]) - (cnt[0][a] + cnt[1][a]))[0];
}
async function leagueEvents(slug, ids) {
  const found = {};
  const pull = async l => (await Promise.allSettled(l.map(id => schedule(slug, id)))).forEach(r => (r.value || []).forEach(x => found[x.id] = x));
  await pull(ids);
  const others = new Set(Object.values(found).flatMap(x => x.competitions[0].competitors.map(c => String(c.team.id))));
  await pull([...others].filter(id => !ids.includes(id)).slice(0, 40));
  return Object.values(found);
}
// a csapat saját bajnoksága (leggyakoribb belföldi bajnoki sorozat, pl. eng.1) – a kupameccsek nem számítanak
const homeLg = g => { const c = {}; g.forEach(x => { if (/^[a-z]+\.\d+$/.test(x.slug || '')) c[x.slug] = (c[x.slug] || 0) + 1; }); return Object.keys(c).sort((a, b) => c[b] - c[a])[0]; };
// ugyanabból az országból, de más osztályból (pl. Premier League – League Two) -> true
function crossDiv(HX, AX) { const a = homeLg(HX), b = homeLg(AX); return !!(a && b && a !== b && a.split('.')[0] === b.split('.')[0]); }
const pc = v => Math.round(v) + '%';
const done_ = {};
const analyze = e => done_[e.id] ||= (async () => {
  const cs = [side(e, 'home'), side(e, 'away')];
  const sch = await Promise.all(cs.map(c => fullSchedule(c.team.id)));
  const [HX, AX] = cs.map((c, i) => games(sch[i], c.team.id, e.date));   // minden sorozat, legutóbbi elöl
  const XH = HX, XA = AX;   // a form-fül XH/XA néven olvassa
  const slug = findSlug(e, sch);
  const youth = cs.some(c => /(^|\s)(jong|u-?\d{2}|ii|iii|reserves?|youth)(\s|$)/i.test(c.team.displayName) || /\sB$/.test(c.team.displayName)) ? .85 : 1;   // ifjúsági / tartalék csapat: szórtabb eredmények
  const cross = crossDiv(HX, AX);   // különböző osztályú csapatok: a formájuk nem hasonlítható össze
  // tartalék: nincs elég bajnoki adat -> a modell az összesített (minden sorozatos) formából számol
  const fallback = () => {
    if (HX.length < 8 || AX.length < 8) return null;   // kevés adatból nem számolunk
    const seen = {}; [...HX, ...AX].forEach(g => seen[g.id] = g);
    const gs = Object.values(seen), n = gs.length;
    const LH = (gs.reduce((t, g) => t + (g.home ? g.gf : g.ga), 0) + 1.4 * 5) / (n + 5), LV = (gs.reduce((t, g) => t + (g.home ? g.ga : g.gf), 0) + 1.15 * 5) / (n + 5);
    const m = model(HX, AX, Math.max(.6, LH), Math.max(.5, LV), HX, AX, true, youth); m.fallback = true; return m;   // bajnoki viszonyítás nélkül (kupa / kevés adat) győzelmi tipp nincs
  };
  if (!slug) return { H: HX, A: AX, HX, AX, XH, XA, onlyX: true, m: fallback() || undefined };
  const all = await leagueEvents(slug, cs.map(c => String(c.team.id))).catch(() => []);
  const done = all.filter(x => doneEv(x) && tms(x.date) < tms(e.date) && String(x.id) !== String(e.id));
  const [H, A] = cs.map(c => games(all, c.team.id, e.date));
  if (done.length < 20 || H.length < 5 || A.length < 5) {
    const m = fallback();
    return { slug, H: H.length ? H : HX, A: A.length ? A : AX, all, HX, AX, XH, XA, onlyX: !H.length && !A.length, m: m || undefined };
  }
  const avg = w => done.reduce((t, x) => t + goals(side(x, w)), 0) / done.length;
  return { slug, H, A, all, HX, AX, XH, XA, m: model(H, A, avg('home'), avg('away'), HX, AX, cross, youth) };
})().catch(x => { delete done_[e.id]; throw x; });
// ---------- tippek kiértékelése (automatikus) ----------
const E = {}, gsP = {}, evP = {};
const tn = (n, hn, an) => n.replace(/^Hazai győzelem/, hn + ' győzelem').replace(/^Vendéggyőzelem/, an + ' győzelem').replace(/^Hazai/, hn).replace(/^Vendég/, an);
const goalsStage = e => gsP[e.id] ||= (async () => {
  const x = E[e.id] ||= {}, r = x.r = await analyze(e);
  const hn = side(e, 'home').team.displayName, an = side(e, 'away').team.displayName;
  const m = r.m;
  if (m) {
    const pr = f => m.cells.filter(c => f(c.i, c.j)).reduce((t, c) => t + c.p, 0);
    // a csapatgól tipp nem mondhat ellent a főtippnek
    m.teamTip = m.cross ? undefined : m.rows.filter(z => z.grp === 1 && z.st === 'megfelel' && z.ep >= z.min - 8 && (!m.tip || pr((i, j) => m.tip.f(i, j) && z.f(i, j)) / pr(m.tip.f) >= .65))
      .sort((a, b) => (b.v - b.min) - (a.v - a.min))[0];
    const cb = m.comboTip;
    if (cb && cb.ep >= cb.min - 8 && (!m.tip || pr((i, j) => m.tip.f(i, j) && cb.f(i, j)) / pr(cb.f) >= .65)) x.combo = { txt: tn(cb.name, hn, an), key: cb.name, v: cb.v, f: cb.f };
    if (m.tip) x.main = { txt: tn(m.tip.name, hn, an), key: m.tip.name, v: m.tip.v, f: m.tip.f };
    if (m.teamTip) x.team = { txt: tn(m.teamTip.name, hn, an), key: m.teamTip.name, v: m.teamTip.v, f: m.teamTip.f };
  }
  x.ready = true; return x;
})().catch(err => { delete gsP[e.id]; throw err; });

// amerikai (+150 / -165) vagy tizedes (1.85) formátumból tizedes odds
const am2dec = v => {
  if (v == null || v === '') return NaN; const t = String(v).trim().toUpperCase();
  if (t === 'EVEN' || t === 'EV') return 2;
  const n = parseFloat(t.replace('+', '')); if (isNaN(n)) return NaN;
  if (/^[+-]/.test(t) || Math.abs(n) >= 100) return n > 0 ? 1 + n / 100 : 1 + 100 / Math.abs(n);
  return n > 1 ? n : NaN;
};
const firstN = (...v) => v.find(x => typeof x === 'number' && !isNaN(x)) ?? NaN;
function parseOdds(arr) {
  const o = (Array.isArray(arr) ? arr : []).find(x => x && (x.moneyline || x.homeTeamOdds || x.total || x.overUnder != null));
  if (!o) return null;
  const ml = k => { const a = o.moneyline?.[k]; return am2dec(a?.close?.odds ?? a?.current?.odds ?? a?.open?.odds); };
  const tm = k => o[k + 'TeamOdds'] || {}, lnum = x => { const m = String(x ?? '').match(/(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : NaN; };
  const ov = o.total?.over?.close || o.total?.over?.current || o.total?.over?.open || {}, un = o.total?.under?.close || o.total?.under?.current || o.total?.under?.open || {};
  const r = {
    p: o.provider?.name || '',
    h: firstN(ml('home'), am2dec(tm('home').moneyLine), am2dec(tm('home').current?.moneyLine?.value)),
    d: firstN(ml('draw'), am2dec(o.drawOdds?.moneyLine), am2dec(o.drawOdds?.current?.moneyLine?.value)),
    a: firstN(ml('away'), am2dec(tm('away').moneyLine), am2dec(tm('away').current?.moneyLine?.value)),
    line: firstN(lnum(ov.line), lnum(un.line), parseFloat(o.overUnder)),
    over: firstN(am2dec(ov.odds), am2dec(o.overOdds)), under: firstN(am2dec(un.odds), am2dec(o.underOdds))
  };
  return [r.h, r.d, r.a, r.over, r.under].some(x => !isNaN(x)) ? r : null;
}
const youthRe = /(^|\s)(jong|u-?\d{2}|ii|iii|reserves?|youth)(\s|$)|\sB$/i;
// a modell piacnevéből a Tippek oldal piaca (így az oldal maga is ki tudja értékelni)
function mapKey(k) {
  const M = { 'Hazai győzelem (1)': ['1x2', 'h'], 'Döntetlen (X)': ['1x2', 'x'], 'Vendéggyőzelem (2)': ['1x2', 'a'], '1X': ['dc', '1x'], 'X2': ['dc', 'x2'], '12': ['dc', '12'], 'BTTS igen': ['btts', 'y'], 'BTTS nem': ['btts', 'n'] };
  if (M[k]) return { mk: M[k][0], sd: M[k][1], ln: null };
  let m;
  if ((m = /^(Több|Kevesebb) mint (\d+),(\d+) gól$/.exec(k))) return { mk: 'tot', sd: m[1] === 'Több' ? 'o' : 'u', ln: +(m[2] + '.' + m[3]) };
  if ((m = /^(Hazai|Vendég) ([12])\+ gól$/.exec(k))) return { mk: m[1] === 'Hazai' ? 'tth' : 'tta', sd: 'o', ln: +m[2] - .5 };
  if ((m = /^(Hazai|Vendég) legfeljebb ([12]) gól$/.exec(k))) return { mk: m[1] === 'Hazai' ? 'tth' : 'tta', sd: 'u', ln: +m[2] + .5 };
  return null;
}
// valódi odds csak ott, ahol pontosan ugyanaz a piac (kettős esélynél nem becslünk)
function realOdds(k, o) {
  if (!o) return 0; let r = NaN, m;
  if (/^Hazai győzelem/.test(k)) r = o.h; else if (/^Döntetlen/.test(k)) r = o.d; else if (/^Vendéggyőzelem/.test(k)) r = o.a;
  else if ((m = k.match(/^(Több|Kevesebb) mint (\d+(?:,\d+)?) gól$/)) && Math.abs(parseFloat(m[2].replace(',', '.')) - o.line) < .01) r = m[1] === 'Több' ? o.over : o.under;
  return r > 1 ? Math.round(r * 100) / 100 : 0;
}
export { BASE, day, ymd, hm, get, getNow, goals, tms, reg, side, status, isFinal, LANDS, MAINS, SCANS, analyze, goalsStage, E, parseOdds, mapKey, realOdds, youthRe, doneEv };
