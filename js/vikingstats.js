// VikingStats – meccslista és modellelemzés (adat: ESPN nem hivatalos felülete)
const BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer/';
const root = document.getElementById('vs');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const day = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Europe/Budapest' });
const ymd = d => day(d).replaceAll('-', '');
const hm = d => new Date(d).toLocaleTimeString('hu-HU', { timeZone: 'Europe/Budapest', hour: '2-digit', minute: '2-digit' });
const get = async u => { const r = await fetch(BASE + u); if (!r.ok) throw new Error(r.status); return r.json(); };
const goals = c => Number(c.score?.value ?? c.score?.displayValue ?? c.score);
const side = (e, h) => e.competitions[0].competitors.find(c => c.homeAway === h);
const status = e => e.status || e.competitions[0].status;
const LANDS = { eng: 'Anglia', esp: 'Spanyolország', ita: 'Olaszország', ger: 'Németország', fra: 'Franciaország', hun: 'Magyarország', ned: 'Hollandia', por: 'Portugália', uefa: 'Európa' };
const ORDER = Object.keys(LANDS);
let offset = 0, view = 'all', list = [], req = 0, prompt = '';
fetch('/assets/viking-prompt.txt').then(r => r.ok ? r.text() : '').then(t => prompt = t).catch(() => { });

document.head.insertAdjacentHTML('beforeend', `<style>
#vs{--card:rgba(11,24,42,.92);--line:rgba(148,190,235,.12);--soft:#8ea6c4;--acc:#5cc8ff;max-width:760px;font-variant-numeric:tabular-nums}
#vs h1{font-size:2rem;margin:0}#vs h3{font-size:.86rem;margin:18px 0 8px;color:#dce9f8}
#vs .vs-bar{display:flex;gap:6px;margin:12px 0}#vs .vs-bar button{flex:1;min-width:0;padding:9px 4px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--soft);font:600 .84rem Inter,sans-serif;cursor:pointer}
#vs .vs-bar button[aria-pressed=true]{background:#fff;border-color:#fff;color:#07121f}
#vs input{width:100%;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:11px 14px;color:#eef5ff;font:inherit}
#vs .vs-card{margin:10px 0;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--card);box-shadow:0 12px 30px rgba(0,0,0,.35)}
#vs .vs-card>summary{display:flex;justify-content:space-between;padding:11px 14px;font-weight:700;font-size:.84rem;text-transform:capitalize;cursor:pointer;background:rgba(148,190,235,.07)}
#vs .vs-card>summary small{color:var(--soft)}#vs details{border:0}
#vs .vs-card details{border-top:1px solid var(--line)}
#vs .vs-card details>summary{display:grid;grid-template-columns:48px 1fr 24px;gap:5px 12px;padding:12px 14px;cursor:pointer;list-style:none;font-size:.92rem}
#vs .vs-card details>summary:hover,#vs .vs-card details[open]>summary{background:rgba(92,200,255,.07)}
#vs .vs-t{grid-row:span 2;align-self:center;text-align:center;font-size:.8rem;color:var(--soft);border-right:1px solid var(--line);padding-right:8px}
#vs .vs-n{display:flex;align-items:center;gap:10px;min-width:0}#vs .vs-n img{width:18px;height:18px}
#vs .vs-s{text-align:right;font-weight:800}#vs .live{color:#ff4766;font-weight:700}.vs-red{width:8px;height:12px;background:#e11d48;border-radius:2px}
.vs-rt{grid-column:2/-1;color:#ff4766;font-size:.75rem}
#vs .vs-badge{grid-column:2/-1;justify-self:end;font-size:.7rem;font-weight:700;color:#07121f;background:var(--acc);border-radius:99px;padding:2px 10px}
#vs details.goal>summary{animation:vsg 1s infinite}@keyframes vsg{50%{background:#a01230}}@media(prefers-reduced-motion:reduce){#vs details.goal>summary{animation:none;background:#6d0d22}}
#vs .vs-d{padding:14px;background:rgba(3,10,20,.6)}
.vs-head{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center;text-align:center;font-weight:700;font-size:.9rem}.vs-head img{width:48px;height:48px;display:block;margin:0 auto 6px}.vs-head strong{font-size:1.8rem}
#vs .vs-tabs{display:flex;gap:18px;border-bottom:1px solid var(--line);margin:14px 0}#vs .vs-tabs button{background:none;border:0;border-bottom:2px solid transparent;padding:8px 0;color:var(--soft);font:700 .84rem Inter,sans-serif;cursor:pointer}#vs .vs-tabs button[aria-selected=true]{color:#fff;border-color:var(--acc)}
.vs-xg{display:grid;grid-template-columns:1fr 1fr;gap:10px;text-align:center;color:var(--soft);font-size:.8rem}.vs-xg div,.vs-tip{border:1px solid var(--line);border-radius:12px;padding:12px;background:var(--card)}.vs-xg strong{display:block;font-size:2rem;color:var(--acc)}
.vs-tip{border-color:var(--acc);margin:12px 0}.vs-tip b{display:block;font-size:1.05rem;margin-bottom:4px}
.vs-m{display:grid;grid-template-columns:1fr 46px;gap:2px 10px;padding:7px 0;font-size:.84rem}.vs-m b{text-align:right}.vs-m i{grid-column:1/-1;height:4px;border-radius:4px;background:var(--line)}.vs-m u{display:block;height:4px;border-radius:4px;background:#557299}.vs-m.ok u{background:#34d399}.vs-m.ok b{color:#34d399}
.vs-l{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;font-size:.84rem}.vs-l p{display:flex;justify-content:space-between;gap:8px;margin:0;padding:7px 0;border-bottom:1px solid var(--line)}
.W{color:#22c55e}.L{color:#ff4d5e}.D{color:#f59e0b}
</style>`);

root.innerHTML = `<h1>VikingStats</h1><p class="small">Meccsek és modellelemzés, magyar idő szerint.</p>
<div class="vs-bar"><button data-d="-1">Tegnap</button><button data-d="0">Ma</button><button data-d="1">Holnap</button></div>
<div class="vs-bar"><button data-v="all">Összes</button><button data-v="in">Élő</button><button data-v="pre">Következő</button><button data-v="post">Eredmények</button></div>
<input id="vsq" type="search" placeholder="Keresés csapatra vagy bajnokságra" aria-label="Keresés"><div id="vsl"></div>`;
const out = document.getElementById('vsl'), q = document.getElementById('vsq');
const press = () => root.querySelectorAll('[data-d],[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.d ? +b.dataset.d === offset : b.dataset.v === view));

async function load(quiet) {
  const id = ++req, t = Date.now() + offset * 864e5;
  press(); if (!quiet) out.innerHTML = '<p class="small">Betöltés…</p>';
  try {
    const data = await Promise.all([t - 864e5, t].map(x => get(`all/scoreboard?dates=${ymd(x)}&limit=900`)));
    if (id !== req) return;
    const lg = {}, ev = {};
    data.forEach(d => { (d.leagues || []).forEach(l => lg[l.id] = l); (d.events || []).forEach(e => ev[e.id] = e); });
    list = Object.values(ev).filter(e => day(e.date) === day(t)).sort((a, b) => a.date.localeCompare(b.date));
    list.forEach(e => {
      e.lid = e.uid?.match(/l:(\d+)/)?.[1]; const l = lg[e.lid];
      e.slug = l?.slug; const land = LANDS[e.slug?.split('.')[0]];
      e.lg = (land ? land + ': ' : '') + (l?.name || (e.season?.slug || 'Egyéb').replaceAll('-', ' '));
    });
    list.forEach(e => {
      const n = goals(side(e, 'home')) + goals(side(e, 'away'));
      if (status(e).type.state !== 'pre' && n > prev[e.id]) flash[e.id] = Date.now() + 60000;
      prev[e.id] = n;
    });
    draw(); scan();
  } catch { if (id === req && !quiet) out.innerHTML = '<p>Az adatok most nem tölthetők be. Próbáld újra később.</p>'; }
}

const label = e => {
  const s = status(e), t = s.type;
  if (t.state === 'pre') return hm(e.date);
  if (t.state === 'post') return t.completed ? 'Vége' : 'Elmaradt';
  return `<span class="live">${t.name === 'STATUS_HALFTIME' ? 'Félidő' : esc(s.displayClock)}</span>`;
};

const tips = {}, done_ = {}, opened = new Set(), seen = new Set(), prev = {}, flash = {}, ctx = {};
const MAIN = /english premier league|spanish laliga|italian serie a|german bundesliga|french ligue 1|hungarian nb|uefa champions league|uefa europa league/i;
const MAINS = ['eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1', 'hun.1', 'uefa.champions', 'uefa.europa'];
function matchRow(e) {
  const st = status(e).type.state;
  const row = c => {
    const red = (e.competitions[0].details || []).some(x => x.redCard && x.team?.id === c.team.id);
    return `<span class="vs-n">${c.team.logo ? `<img src="${esc(c.team.logo)}" alt="" loading="lazy">` : ''}<span>${c.winner ? `<b>${esc(c.team.displayName)}</b>` : esc(c.team.displayName)}</span>${red ? '<i class="vs-red" title="Piros lap"></i>' : ''}</span><span class="vs-s${st === 'in' ? ' live' : ''}">${st === 'pre' ? '-' : goals(c)}</span>`;
  };
  const reds = (e.competitions[0].details || []).filter(x => x.redCard).map(x => `Piros lap: ${x.athletesInvolved?.[0]?.displayName || (side(e, 'home').team.id === x.team?.id ? side(e, 'home') : side(e, 'away')).team.displayName} ${x.clock?.displayValue || ''}`);
  return `<details data-id="${esc(e.id)}"${flash[e.id] > Date.now() ? ' class="goal"' : ''}><summary><span class="vs-t">${label(e)}</span>${row(side(e, 'home'))}${row(side(e, 'away'))}${reds.length ? `<span class="vs-rt">${esc(reds.join(', '))}</span>` : ''}${tips[e.id] ? '<span class="vs-badge">Teljes elemzés elérhető</span>' : ''}</summary><div class="vs-d">Elemzés készül…</div></details>`;
}

function draw() {
  const s = q.value.toLowerCase(), groups = {};
  list.filter(e => (view === 'all' || status(e).type.state === view) && `${e.name} ${e.lg}`.toLowerCase().includes(s))
    .forEach(e => (groups[e.lg] ||= []).push(e));
  const keep = {};
  out.querySelectorAll('details[data-id][open]').forEach(d => keep[d.dataset.id] = d.querySelector('.vs-d'));
  Object.entries(groups).forEach(([name, ev]) => {
    if (!seen.has(name)) { seen.add(name); if (MAINS.includes(ev[0].slug) || MAIN.test(name)) opened.add(name); }
    if (ev.some(e => flash[e.id] > Date.now())) opened.add(name);
  });
  out.innerHTML = Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0], 'hu')).map(([name, ev]) => `<details class="vs-card" data-lg="${esc(name)}"${s || opened.has(name) ? ' open' : ''}><summary><span>${esc(name)}</span><small>${ev.length}</small></summary>${ev.map(matchRow).join('')}</details>`).join('') || '<p class="small">Nincs ilyen meccs.</p>';
  out.querySelectorAll('details[data-id]').forEach(d => { const box = keep[d.dataset.id]; if (box) { d.open = true; d.dataset.done = 1; d.querySelector('.vs-d').replaceWith(box); } });
  out.querySelectorAll('.vs-card').forEach(d => d.ontoggle = () => d.open ? opened.add(d.dataset.lg) : opened.delete(d.dataset.lg));
  out.querySelectorAll('details[data-id]').forEach(d => d.ontoggle = () => d.open && !d.dataset.done && detail(d));
}

// csapat meccsei a csapat szemszögéből, legújabb elöl
const games = (events, id, before) => events.filter(e => status(e).type.completed && e.date < before)
  .sort((a, b) => b.date.localeCompare(a.date)).flatMap(e => {
    const cs = e.competitions[0].competitors, me = cs.find(c => String(c.team.id) === String(id));
    if (!me) return [];
    const op = cs.find(c => c !== me);
    return [{ id: e.id, date: e.date, home: me.homeAway === 'home', op: op.team.displayName, gf: goals(me), ga: goals(op) }];
  });

// a prompt 7. és 10. szakasza
function model(H, A, LH, LV) {
  const subs = (m, home) => [m.filter(x => x.home === home), m, m.slice(0, 10), m.slice(0, 5)], W = [.5, .2, .2, .1];
  const hs = subs(H, true), as = subs(A, false), mid = (LH + LV) / 2;
  const mix = (s, k, split) => s.reduce((sum, m, i) => {
    const r = m.reduce((a, x) => a + x[k], 0) / (m.length || 1) / (i ? mid : split);
    return sum + W[i] * (m.length * r + 10) / (m.length + 10);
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
    ['Hazai győzelem (1)', (i, j) => i > j, 55], ['Döntetlen (X)', (i, j) => i === j, 55], ['Vendéggyőzelem (2)', (i, j) => i < j, 55],
    ['1X', (i, j) => i >= j], ['X2', (i, j) => i <= j], ['12', (i, j) => i !== j],
    ['Több mint 1,5 gól', (i, j) => i + j > 1, 78], ['Kevesebb mint 1,5 gól', (i, j) => i + j < 2],
    ['Több mint 2,5 gól', (i, j) => i + j > 2, 62], ['Kevesebb mint 2,5 gól', (i, j) => i + j < 3],
    ['Több mint 3,5 gól', (i, j) => i + j > 3, 50], ['Kevesebb mint 3,5 gól', (i, j) => i + j < 4, 72],
    ['BTTS igen', (i, j) => i > 0 && j > 0, 60], ['BTTS nem', (i, j) => !i || !j, 64],
    ['Hazai 1+ gól', i => i > 0], ['Hazai 2+ gól', i => i > 1], ['Vendég 1+ gól', (i, j) => j > 0], ['Vendég 2+ gól', (i, j) => j > 1]
  ].map(([name, f, min]) => {
    const mp = 100 * cells.filter(c => f(c.i, c.j)).reduce((s, c) => s + c.p, 0);
    const ep = 50 * (rate(hs, x => f(x.gf, x.ga)) + rate(as, x => f(x.ga, x.gf)));
    return { name, f, min, mp, ep };
  });
  const norm = rows[0].ep + rows[1].ep + rows[2].ep; rows.slice(0, 3).forEach(r => r.ep *= 100 / norm);
  rows.forEach(r => {
    r.v = Math.min(97, Math.max(2, Math.round(.7 * r.mp + .3 * r.ep)));
    r.gap = Math.abs(r.mp - r.ep) > 15; r.low = r.gap || n < 8;
    r.st = !r.min ? 'tájékoztató' : r.gap ? 'modell–tapasztalat eltérés' : r.low ? 'alacsony bizonyosság' : r.v >= r.min ? 'megfelel' : 'nem éri el';
  });
  const top3 = rows.slice(0, 3), diff = 100 - top3.reduce((s, r) => s + r.v, 0);
  top3.reduce((a, b) => b.v > a.v ? b : a).v += diff;
  const cand = rows.filter(r => r.st === 'megfelel').sort((a, b) => (b.v - b.min) - (a.v - a.min));
  const tip = cand.filter(r => (cand[0].v - cand[0].min) - (r.v - r.min) <= 2).sort((a, b) => b.v - a.v)[0];
  return { p, lh, la, cells, rows, tip, n, nh: hs[0].length, na: as[0].length };
}

const cache = {};
const schedule = (slug, id) => cache[slug + id] ||= get(`${slug}/teams/${id}/schedule`).then(d => d.events || []).catch(x => { delete cache[slug + id]; throw x; });
async function leagueEvents(slug, ids) {
  const found = {};
  const pull = async list => (await Promise.allSettled(list.map(id => schedule(slug, id)))).forEach(r => (r.value || []).forEach(x => found[x.id] = x));
  await pull(ids);
  const others = new Set(Object.values(found).flatMap(x => x.competitions[0].competitors.map(c => String(c.team.id))));
  await pull([...others].filter(id => !ids.includes(id)).slice(0, 40));
  return Object.values(found);
}
const pc = v => Math.round(v) + '%';
// egy meccs gólelemzése (gyorsítótárazva)
const analyze = e => done_[e.id] ||= (async () => {
  const cs = [side(e, 'home'), side(e, 'away')];
  const sch = await Promise.all(cs.map(c => schedule('all', c.team.id)));
  const slug = e.slug || sch[0].find(x => String(x.league?.id) === e.lid)?.league?.slug;
  if (!slug) return {};
  const all = await leagueEvents(slug, cs.map(c => String(c.team.id)));
  const done = all.filter(x => status(x).type.completed && x.date < e.date);
  const [H, A] = cs.map(c => games(all, c.team.id, e.date));
  if (done.length < 20 || H.length < 5 || A.length < 5) return { slug, H, A };
  const avg = w => done.reduce((t, x) => t + goals(side(x, w)), 0) / done.length;
  const m = model(H, A, avg('home'), avg('away'));
  if (m.tip) tips[e.id] = true;
  return { slug, H, A, m };
})().catch(x => { delete done_[e.id]; throw x; });

let scanning = false;
async function scan() {
  if (scanning) return; scanning = true;
  for (const e of list.filter(e => status(e).type.state === 'pre' && MAINS.includes(e.slug)).slice(0, 40)) {
    if (done_[e.id]) continue;
    try { await analyze(e); if (tips[e.id]) draw(); } catch { }
  }
  scanning = false;
}

async function detail(el) {
  const e = list.find(x => x.id === el.dataset.id), box = el.querySelector('.vs-d');
  const h = side(e, 'home'), a = side(e, 'away'), hn = esc(h.team.displayName), an = esc(a.team.displayName);
  try {
    const r = await analyze(e), m = r.m;
    const logo = c => c.team.logo ? `<img src="${esc(c.team.logo)}" alt="">` : '';
    const head = `<div class="vs-head"><div>${logo(h)}${hn}</div><strong>${status(e).type.state === 'pre' ? hm(e.date) : goals(h) + ' : ' + goals(a)}</strong><div>${logo(a)}${an}</div></div>`;
    let goal = '<p>Nincs elég bajnoki adat az esélyek számításához.</p>';
    if (m) {
      const two = m.cells.filter(c => !m.tip || m.tip.f(c.i, c.j)).slice(0, 2).map(c => `${c.i}–${c.j} (${pc(c.p * 100)})`).join(', ');
      goal = `<div class="vs-tip"><b>FŐTIPP: ${m.tip ? `${m.tip.name}, ${m.tip.v}%` : 'Nincs ajánlott tipp'}</b>Legvalószínűbb eredmények: ${two}</div>
      <div class="vs-xg"><div><strong>${m.lh.toFixed(2)}</strong>${hn} várható gól</div><div><strong>${m.la.toFixed(2)}</strong>${an} várható gól</div></div>
      <h3>Fontos adatok</h3>${keyStats(hn, an, r.H.filter(x => x.home), r.A.filter(x => !x.home))}<h3>Esélyek</h3>${m.rows.filter(x => x.min).map(x => `<div class="vs-m${x.st === 'megfelel' ? ' ok' : ''}"><span>${x.name}</span><b>${x.v}%</b><i><u style="width:${x.v}%"></u></i></div>`).join('')}
      <p class="small">A zöld sorok érik el a küszöböt. Minta: ${m.nh} hazai és ${m.na} idegenbeli meccs. Statisztikai becslés, nem garancia.</p>`;
    }
    const form = r.H ? `<div class="vs-l">${five(hn + ' otthon', r.H.filter(x => x.home))}${five(an + ' idegenben', r.A.filter(x => !x.home))}</div>` : '<p>Nincs adat.</p>';
    el.dataset.done = 1;
    box.innerHTML = `${head}<div class="vs-tabs" role="tablist">${[['g', 'Gólok'], ['f', 'Forma'], ['c', 'Lap és szöglet']].map(([k, n], i) => `<button type="button" data-tab="${k}" aria-selected="${!i}">${n}</button>`).join('')}</div>
    <div data-p="g">${goal}${prompt ? '<button type="button" class="btn ghost sm" data-copy>Elemző prompt másolása</button>' : ''}</div><div data-p="f" hidden>${form}</div>
    <div data-p="c" hidden><p class="small"><label>Játékvezető lapátlaga, ha ismered: <input data-ref type="number" min="0" max="12" step="0.1" inputmode="decimal"></label></p><div data-cards></div></div>`;
  } catch (x) { box.textContent = `Az elemzés adatai most nem tölthetők be (hiba: ${x.message}). Zárd be, és nyisd ki újra.`; }
}

async function showCards(el) {
  const e = list.find(x => x.id === el.dataset.id), out_ = el.querySelector('[data-cards]');
  out_.innerHTML = '<p class="small">Meccsstatisztikák letöltése…</p>';
  try { out_.innerHTML = await cardsCorners(e, await analyze(e), Number(el.querySelector('[data-ref]').value) || 0); if (tips[e.id] && !el.querySelector('.vs-badge')) el.querySelector('summary').insertAdjacentHTML('beforeend', '<span class="vs-badge">Teljes elemzés elérhető</span>'); }
  catch (x) { out_.innerHTML = `<p>Nem sikerült (${esc(x.message)}).</p>`; }
}

root.onclick = async ev => {
  const b = ev.target.closest('button'); if (!b) return;
  if (b.dataset.tab) {
    const el = b.closest('details[data-id]');
    el.querySelectorAll('[data-tab]').forEach(t => t.setAttribute('aria-selected', t === b));
    el.querySelectorAll('[data-p]').forEach(p => p.hidden = p.dataset.p !== b.dataset.tab);
    if (b.dataset.tab === 'c' && !el.querySelector('[data-cards]').innerHTML) showCards(el);
  } else if (b.hasAttribute('data-copy')) {
    const e = list.find(x => x.id === b.closest('details[data-id]').dataset.id);
    const v = { HAZAI_CSAPAT: side(e, 'home').team.displayName, VENDEG_CSAPAT: side(e, 'away').team.displayName, BAJNOKSAG: e.lg, DATUM_IDO: `${day(e.date)} ${hm(e.date)}`, FELHASZNALOI_ODDS: 'nincs megadva', RENDSZER_ADATOK: 'nincs' };
    try { await navigator.clipboard.writeText(prompt.replace(/\{\{(\w+)\}\}/g, (m, k) => v[k] ?? m)); b.textContent = 'Kimásolva'; } catch { b.textContent = 'A másolás nem sikerült'; }
  } else if (b.dataset.d) { offset = +b.dataset.d; load(); }
  else if (b.dataset.v) { view = b.dataset.v; press(); draw(); }
};
q.oninput = draw;
root.onchange = ev => { if (ev.target.hasAttribute('data-ref')) showCards(ev.target.closest('details[data-id]')); };
setInterval(() => { if (!document.hidden && !offset) load(true); }, 30000);
load();

function five(title, games) {
  const m = games.slice(0, 5), sum = k => m.reduce((t, x) => t + x[k], 0);
  return `<div><h3>${title}</h3>${m.map(x => { const r = x.gf > x.ga ? ['W', 'GY'] : x.gf < x.ga ? ['L', 'V'] : ['D', 'D']; return `<p><span>${day(x.date).slice(5)} ${esc(x.op)}</span><b class="${r[0]}">${r[1]} ${x.gf}:${x.ga}</b></p>`; }).join('') || '<p>Nincs adat.</p>'}<p><span>Rúgott / kapott (${m.length} meccs)</span><b>${sum('gf')} / ${sum('ga')}</b></p></div>`;
}

// lap- és szögletelemzés: a két csapat utolsó bajnoki meccseinek jegyzőkönyvéből
const sums = {};
const summary = (slug, id) => sums[id] ||= get(`${slug}/summary?event=${id}`).catch(x => { delete sums[id]; throw x; });
async function cardsCorners(e, { slug, H, A }, ref) {
  if (!slug) return '<p>A pontos adat nem elérhető. NO BET.</p>';
  const ids = [side(e, 'home'), side(e, 'away')].map(c => String(c.team.id));
  const referee = (await summary(slug, e.id).catch(() => ({}))).gameInfo?.officials?.[0]?.displayName;
  const rows = await Promise.all([[H, true], [A, false]].map(async ([g, home], i) => {
    const res = await Promise.allSettled(g.slice(0, 10).map(async x => {
      const t = (await summary(slug, x.id)).boxscore?.teams || [];
      const val = (mine, k) => { const v = t.find(y => (String(y.team.id) === ids[i]) === mine)?.statistics?.find(z => z.name === k)?.displayValue; return v == null ? NaN : Number(v); };
      const c = mine => val(mine, 'yellowCards') + 2 * val(mine, 'redCards');
      return { split: x.home === home, own: c(true), cards: c(true) + c(false), won: val(true, 'wonCorners'), lost: val(false, 'wonCorners') };
    }));
    return res.flatMap(r => r.value ? [r.value] : []);
  }));
  const avg = (m, k) => { const v = m.map(x => x[k]).filter(n => !isNaN(n)); return v.length >= 3 ? v.reduce((t, n) => t + n, 0) / v.length : NaN; };
  const f = n => isNaN(n) ? 'nem elérhető' : n.toFixed(1);
  const [h, a] = rows, hs = h.filter(x => x.split), as = a.filter(x => x.split), both = [...h, ...a];
  const line = (name, x, y) => `<div class="vs-xg"><div><strong>${f(x)}</strong>${name}, hazai otthon</div><div><strong>${f(y)}</strong>${name}, vendég idegenben</div></div>`;
  const own = [avg(hs, 'own'), avg(as, 'own')];
  let E = Math.min(own[0] + own[1], avg(both, 'cards') + 1.5);
  if (ref) E = .5 * ref + .5 * (own[0] + own[1]);
  const hit = m => { const v = m.filter(x => !isNaN(x.cards)).slice(0, 8); return v.length >= 5 && v.filter(x => x.cards > 2.5).length / v.length >= .6; };
  const cardTip = E >= 3.5 && hit(h) && hit(a);
  const w = [avg(hs, 'won'), avg(as, 'won')];
  const model_ = (w[0] + avg(hs, 'lost') + w[1] + avg(as, 'lost')) / 2;
  const half = (avg(both, 'won') + avg(both, 'lost')) / 2;
  const adj = w[0] > half && w[1] > half ? .5 : w[0] < half && w[1] < half ? -1 : 0;
  const C = .7 * model_ + .3 * (avg(h.slice(0, 5), 'won') + avg(h.slice(0, 5), 'lost') + avg(a.slice(0, 5), 'won') + avg(a.slice(0, 5), 'lost')) / 2 + adj;
  const cornerTip = C - 1.5 >= 7.5;
  if (cardTip || cornerTip) tips[e.id] = true;
  const tip = (title, ok, pick, val) => `<div class="vs-tip"><b>${title}: ${isNaN(val) ? 'NO BET, nincs adat' : ok ? pick : 'NO BET'}</b>Várható darabszám: ${f(val)}</div>`;
  return `<p class="small">Játékvezető: ${esc(referee || 'még nem elérhető')}</p><h3>Büntetőlapok</h3>${line('lap', ...own)}${tip('LAP FŐTIPP', cardTip, 'Over 2.5', E)}<h3>Szögletek</h3>${line('kiharcolt', ...w)}${tip('SZÖGLET FŐTIPP', cornerTip, 'Over 7.5', C)}<p class="small">${h.length + a.length} bajnoki meccs alapján, a viszonyítási átlag is ezekből készült, nem a teljes ligából.</p>`;
}

function keyStats(hn, an, h, a) {
  const share = (m, f) => m.length ? Math.round(m.filter(f).length / m.length * 100) + '%' : '–';
  const avg = (m, k) => m.length ? (m.reduce((t, x) => t + x[k], 0) / m.length).toFixed(2) : '–';
  const rows = [['Lőtt gól / meccs', m => avg(m, 'gf')], ['Kapott gól / meccs', m => avg(m, 'ga')], ['Győzelem', m => share(m, x => x.gf > x.ga)],
    ['2,5 gól felett', m => share(m, x => x.gf + x.ga > 2)], ['Mindkét csapat gólt szerzett', m => share(m, x => x.gf && x.ga)], ['Kapott gól nélkül', m => share(m, x => !x.ga)]];
  return `<table style="width:100%;border-collapse:collapse;font-size:.84rem;text-align:center"><tr><th style="padding:6px 0">${hn}<br><small>otthon, ${h.length} meccs</small></th><th></th><th>${an}<br><small>idegenben, ${a.length} meccs</small></th></tr>${rows.map(([n, f]) => `<tr style="border-top:1px solid var(--line)"><td style="padding:8px 0"><b>${f(h)}</b></td><td style="color:var(--soft)">${n}</td><td><b>${f(a)}</b></td></tr>`).join('')}</table>`;
}
