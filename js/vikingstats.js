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
let offset = 0, view = 'all', list = [], req = 0;

// Az elemző promptok külön fájlokban vannak, feltöltés után azonnal működnek:
//   /assets/viking-prompt.txt     – teljes meccselemzés
//   /assets/csapatgol-prompt.txt  – csapatgól elemzés
const PROMPTS = { main: '/assets/viking-prompt.txt', goal: '/assets/csapatgol-prompt.txt' }, ptxt = {};
const loadPrompt = async k => {
  if (ptxt[k]) return ptxt[k];
  try { const r = await fetch(PROMPTS[k] + '?t=' + Date.now()); if (r.ok) { const t = await r.text(); if (t.trim() && !/^\s*<(!doctype|html)/i.test(t)) ptxt[k] = t; } } catch { }
  return ptxt[k] || '';
};
loadPrompt('main'); loadPrompt('goal');

document.head.insertAdjacentHTML('beforeend', `<style>
#vs{--card:rgba(11,24,42,.92);--line:rgba(148,190,235,.12);--soft:#8ea6c4;--acc:#5cc8ff;--gld:#f0b429;--ok:#34d399;max-width:760px;font-variant-numeric:tabular-nums}
#vs h1{font-size:2rem;margin:0}#vs h3{font-size:.9rem;margin:20px 0 8px;color:#dce9f8}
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

/* meccsfejléc */
.vs-hd{border:1px solid var(--line);border-radius:16px;background:linear-gradient(180deg,rgba(92,200,255,.10),rgba(11,24,42,.92) 70%);padding:14px 14px 12px}
.vs-hd-top{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:.76rem;color:var(--soft);margin-bottom:14px}
.vs-pill{font-weight:700;font-size:.7rem;padding:3px 10px;border-radius:99px;background:rgba(148,190,235,.14);color:#dce9f8;white-space:nowrap}
.vs-pill.in{background:#ff4766;color:#fff}.vs-pill.post{background:rgba(148,190,235,.1);color:var(--soft)}
.vs-head{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center;text-align:center;font-weight:700;font-size:.92rem}
.vs-head img{width:52px;height:52px;display:block;margin:0 auto 8px;object-fit:contain}.vs-head strong{font-size:1.9rem;font-family:Sora,Inter,sans-serif}
.vs-meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px 16px;margin-top:14px;padding-top:12px;border-top:1px solid var(--line)}
.vs-meta small{display:block;color:var(--soft);font-size:.7rem;margin-bottom:2px}.vs-meta span{font-size:.84rem;font-weight:600}
.vs-meta .none{color:var(--soft);font-weight:500}

/* fülek */
#vs .vs-tabs{display:flex;gap:4px;border-bottom:1px solid var(--line);margin:14px 0;overflow-x:auto;scrollbar-width:none}
#vs .vs-tabs::-webkit-scrollbar{display:none}
#vs .vs-tabs button{flex:0 0 auto;background:none;border:0;border-bottom:2px solid transparent;padding:10px 12px;color:var(--soft);font:700 .84rem Inter,sans-serif;cursor:pointer;white-space:nowrap}
#vs .vs-tabs button[aria-selected=true]{color:#fff;border-color:var(--acc)}
#vs .vs-tabs button:focus-visible{outline:2px solid var(--acc);outline-offset:-2px;border-radius:6px}

.vs-xg{display:grid;grid-template-columns:1fr 1fr;gap:10px;text-align:center;color:var(--soft);font-size:.8rem;margin:10px 0}
.vs-xg div,.vs-tip{border:1px solid var(--line);border-radius:12px;padding:12px;background:var(--card)}.vs-xg strong{display:block;font-size:2rem;color:var(--acc);font-family:Sora,Inter,sans-serif}
.vs-tip{border-color:var(--acc);margin:12px 0}.vs-tip b{display:block;font-size:1.05rem;margin-bottom:4px}
.vs-tip.no{border-color:var(--line)}.vs-tip.no b{color:var(--soft)}
.vs-m{display:grid;grid-template-columns:1fr 46px;gap:2px 10px;padding:7px 0;font-size:.84rem}.vs-m b{text-align:right}.vs-m i{grid-column:1/-1;height:4px;border-radius:4px;background:var(--line)}.vs-m u{display:block;height:4px;border-radius:4px;background:#557299}.vs-m.ok u{background:var(--ok)}.vs-m.ok b{color:var(--ok)}
.vs-l{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;font-size:.84rem}.vs-l p{display:flex;justify-content:space-between;gap:8px;margin:0;padding:7px 0;border-bottom:1px solid var(--line)}
.vs-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px}
.W{color:#22c55e}.L{color:#ff4d5e}.D{color:#f59e0b}
.vs-chips{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0 2px}.vs-chips span{min-width:26px;text-align:center;padding:3px 7px;border-radius:8px;background:rgba(148,190,235,.1);font-size:.78rem;font-weight:700}
.vs-chips span.hi{background:rgba(245,158,11,.22);color:#fbbf24}

/* bíró */
.vs-ref{display:grid;grid-template-columns:2fr 1fr;gap:10px;margin:2px 0 6px}
.vs-ref label{display:block;font-size:.72rem;color:var(--soft);margin-bottom:4px}
.vs-ref a,.vs-lnk{color:var(--acc);font-size:.78rem}

/* prompt gombok */
.vs-pr{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:18px;padding-top:14px;border-top:1px solid var(--line)}
.vs-pr input{flex:1 1 160px;width:auto!important;padding:9px 12px!important;font-size:.84rem}
.vs-pr button{flex:0 0 auto;padding:10px 16px;border-radius:10px;border:1px solid var(--acc);background:rgba(92,200,255,.12);color:#dff3ff;font:700 .84rem Inter,sans-serif;cursor:pointer}
.vs-pr button:hover{background:rgba(92,200,255,.22)}.vs-pr .msg{flex-basis:100%;font-size:.76rem;color:var(--soft);margin:0}

/* kezdő 11 */
.vs-lu-hd{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:10px}
.vs-tag{font-size:.74rem;font-weight:700;padding:4px 12px;border-radius:99px}.vs-tag.ok{background:rgba(52,211,153,.16);color:var(--ok)}.vs-tag.warn{background:rgba(240,180,41,.16);color:var(--gld)}
.vs-lu-t{display:flex;justify-content:space-between;gap:10px;font-size:.84rem;font-weight:700;margin-bottom:8px}.vs-lu-t span{display:flex;align-items:center;gap:7px;min-width:0}
.vs-lu-t i{width:10px;height:10px;border-radius:50%;flex:0 0 auto}.vs-lu-t em{font-style:normal;color:var(--soft);font-weight:600}
.vs-pitch{display:block;width:100%;max-width:440px;margin:0 auto;border-radius:14px;box-shadow:0 14px 34px rgba(0,0,0,.45)}
.vs-pitch text{font-family:Inter,sans-serif}
.vs-pl{animation:vsPop .55s cubic-bezier(.2,.9,.3,1.25) both;animation-delay:calc(var(--i)*55ms);transform-box:fill-box;transform-origin:center}
@keyframes vsPop{from{opacity:0;transform:translateY(-22px) scale(.25)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.vs-pl{animation:none}}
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

// ---------- jegyzőkönyv (summary) ----------
// ttl: meddig használható a gyorsítótár (a most következő meccsnél rövid, hogy a bíró és a kezdő megjelenjen, ha kiderül)
const sums = {};
const summary = (slug, id, ttl = Infinity) => {
  const c = sums[id]; if (c && Date.now() - c.t < ttl) return c.p;
  const p = get(`${slug}/summary?event=${id}`); sums[id] = { t: Date.now(), p };
  p.catch(() => { if (sums[id]?.p === p) delete sums[id]; });
  return p;
};
const num = v => (v == null || v === '' ? NaN : Number(v));
const stat = (t, k) => { const z = t?.statistics?.find(s => s.name === k); return z ? num(z.displayValue ?? z.value) : NaN; };

// játékvezető: a "Referee" szerepű hivatalos személy (nem a partbíró, VAR vagy negyedik játékvezető)
function refOf(s) {
  const o = s?.gameInfo?.officials || [];
  const role = x => `${x.position?.name || ''} ${x.position?.displayName || ''}`;
  const r = o.find(x => /^\s*referee\s*$/i.test(x.position?.name || '') || /^\s*referee\s*$/i.test(x.position?.displayName || ''))
    || o.find(x => x.order === 1 && !/assistant|video|var|fourth|linesm/i.test(role(x)))
    || (o.every(x => !role(x).trim()) ? o[0] : null);
  return r?.displayName || r?.fullName || '';
}

// lapok és szögletek egy meccsről, egy csapat szemszögéből
// Javítás: ha a "redCards" hiányzik, 0-nak vesszük (korábban ettől lett az egész sor "nincs adat");
// ha a sárgalap statisztika hiányzik, a meccs eseménylistájából (keyEvents) számoljuk.
function cardsOf(s, id) {
  const ts = s?.boxscore?.teams || [], ke = s?.keyEvents || [];
  const kc = (tid, re) => ke.filter(k => re.test(`${k.type?.type || ''} ${k.type?.text || ''}`) && String(k.team?.id) === String(tid)).length;
  const one = t => {
    const tid = t?.team?.id; if (!t) return { y: NaN, r: NaN, w: NaN };
    let y = stat(t, 'yellowCards'), r = stat(t, 'redCards');
    if (isNaN(y) && ke.length) y = kc(tid, /yellow/i);
    if (isNaN(r)) r = isNaN(y) ? NaN : (ke.length ? kc(tid, /red/i) : 0);
    return { y, r, w: stat(t, 'wonCorners') };
  };
  return { me: one(ts.find(t => String(t.team?.id) === String(id))), op: one(ts.find(t => String(t.team?.id) !== String(id))) };
}
const pts = t => t.y + 2 * (isNaN(t.r) ? 0 : t.r);   // büntetőpont: sárga 1, piros 2

// bírónkénti sárgalap-átlag a már letöltött meccsekből (minta)
const refAgg = {}, aggSeen = new Set();
const refKey = (slug, name) => `${slug}|${String(name).trim().toLowerCase()}`;
const store = { get: k => { try { return localStorage.getItem('vs.' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('vs.' + k, v); } catch { } } };

// ---------- kezdőcsapat ----------
const rosterOf = (s, id, ha) => {
  const R = (s?.rosters || []).find(x => String(x.team?.id) === String(id)) || (s?.rosters || []).find(x => x.homeAway === ha);
  if (!R) return null;
  const starters = (R.roster || []).filter(p => p.starter).map(p => ({
    id: String(p.athlete?.id ?? p.athlete?.displayName), name: p.athlete?.displayName || p.athlete?.shortName || '?',
    num: p.jersey ?? p.athlete?.jersey ?? '', pos: p.position?.abbreviation || '', place: Number(p.formationPlace) || 99
  }));
  return { formation: R.formation || '', starters };
};
// sor (0 kapus … 5 csatár) és oldal a poszt rövidítéséből
const lvl = a => {
  a = String(a || '').toUpperCase();
  if (a === 'G' || a === 'GK') return 0;
  if (/^(DM|CDM)/.test(a)) return 2;
  if (/^(CD|CB|SW|LB|RB|LWB|RWB|D)/.test(a)) return 1;
  if (/^(AM|CAM|SS)/.test(a)) return 4;
  if (/^(CM|LM|RM|M)/.test(a)) return 3;
  return 5;
};
// 0 bal szélső, 1 bal belső, 2 közép, 3 jobb belső, 4 jobb szélső
const lat = a => { a = String(a || '').toUpperCase(); return /^(LB|LWB|LM|LW|LF)$/.test(a) ? 0 : /-L$/.test(a) ? 1 : /^(RB|RWB|RM|RW|RF)$/.test(a) ? 4 : /-R$/.test(a) ? 3 : 2; };

// várható kezdő: az utolsó (max 5) bajnoki meccs kezdőiből, frissebb meccs többet számít; a szerkezet az utolsó meccsé
function predict(sumList, id, ha) {
  const hist = sumList.map(s => rosterOf(s, id, ha)).filter(x => x && x.starters.length === 11);
  if (!hist.length) return null;
  const pool = new Map();
  hist.forEach((h, i) => h.starters.forEach(p => { const o = pool.get(p.id) || { p, s: 0, n: 0 }; o.s += hist.length - i; o.n++; pool.set(p.id, o); }));
  const lines = {}; hist[0].starters.forEach(p => { const l = lvl(p.pos); lines[l] = (lines[l] || 0) + 1; });
  const all = [...pool.values()].sort((a, b) => b.s - a.s || b.n - a.n), pick = [];
  Object.entries(lines).forEach(([l, n]) => pick.push(...all.filter(o => lvl(o.p.pos) === +l).slice(0, n)));
  all.forEach(o => { if (pick.length < 11 && !pick.includes(o)) pick.push(o); });
  return { formation: hist[0].formation, n: hist.length, starters: pick.map(o => ({ ...o.p, freq: `${o.n}/${hist.length}` })) };
}
function layout(starters, formation) {
  let ps = starters.map(p => ({ ...p, lv: lvl(p.pos), lt: lat(p.pos) }));
  if (!starters.every(p => p.pos)) {            // nincs poszt adat: a felállás (pl. 4-2-3-1) szerint osztjuk sorokba
    const cnt = [1, ...String(formation).split('-').map(Number).filter(n => n > 0)];
    if (cnt.reduce((a, b) => a + b, 0) === starters.length) {
      const sorted = [...starters].sort((a, b) => a.place - b.place); let k = 0; ps = [];
      cnt.forEach((n, li) => { for (let j = 0; j < n; j++) ps.push({ ...sorted[k++], lv: li, lt: j }); });
    }
  }
  return [...new Set(ps.map(p => p.lv))].sort((a, b) => a - b).map(l => ps.filter(p => p.lv === l).sort((a, b) => a.lt - b.lt || a.place - b.place));
}
const short = n => { const p = String(n).trim().split(/\s+/), s = p.length > 1 ? p.slice(1).join(' ') : p[0]; return s.length > 12 ? s.slice(0, 11) + '…' : s; };
const HOMEC = '#5cc8ff', AWAYC = '#f0b429';

// a pályarajz: hazai alul, vendég fent; a játékosok sorban, a kapustól a csatárig "pattannak be" (ez az egyetlen animáció)
function pitch(rowsH, rowsA) {
  let i = 0; const g = [];
  const put = (rows, home, col) => rows.forEach((row, r) => {
    const t = rows.length > 1 ? r / (rows.length - 1) : 0, y = home ? 488 - 192 * t : 32 + 192 * t;
    row.forEach((p, c) => {
      let x = 40 + 260 * (c + .5) / row.length; if (!home) x = 340 - x;
      g.push(`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="vs-pl" style="--i:${i++}"><title>${esc(p.name)}${p.freq ? ` (${p.freq} meccsen kezdő)` : ''}</title>
<circle r="13.5" fill="${col}" stroke="#04101f" stroke-width="2"/><text y="4" text-anchor="middle" font-size="11" font-weight="800" fill="#04101f">${esc(p.num)}</text>
<text y="28" text-anchor="middle" font-size="9.5" font-weight="700" fill="#fff" stroke="#04101f" stroke-width="2.6" paint-order="stroke" stroke-linejoin="round">${esc(short(p.name))}</text></g></g>`);
    });
  });
  put(rowsH, true, HOMEC); put(rowsA, false, AWAYC);
  const ln = 'fill="none" stroke="#fff" stroke-opacity=".38" stroke-width="1.6"';
  const bands = Array.from({ length: 10 }, (_, k) => `<rect x="10" y="${10 + k * 50}" width="320" height="50" fill="${k % 2 ? '#14532d' : '#166534'}"/>`).join('');
  return `<svg class="vs-pitch" viewBox="0 0 340 520" role="img" aria-label="Kezdőcsapatok a pályán">${bands}
<rect x="10" y="10" width="320" height="500" ${ln}/><line x1="10" y1="260" x2="330" y2="260" ${ln}/><circle cx="170" cy="260" r="36" ${ln}/><circle cx="170" cy="260" r="2.4" fill="#fff" fill-opacity=".5"/>
<rect x="90" y="10" width="160" height="80" ${ln}/><rect x="135" y="10" width="70" height="28" ${ln}/><rect x="90" y="430" width="160" height="80" ${ln}/><rect x="135" y="482" width="70" height="28" ${ln}/>
${g.join('')}</svg>`;
}

async function lineupHtml(e, c) {
  const slug = c.r?.slug || e.slug; if (!slug) throw new Error('nincs bajnoki adat');
  const ids = [String(side(e, 'home').team.id), String(side(e, 'away').team.id)], ha = ['home', 'away'];
  const sm = await summary(slug, e.id, status(e).type.state === 'pre' ? 12e4 : Infinity).catch(() => null);
  const L = ids.map((id, i) => { const x = rosterOf(sm, id, ha[i]); return x && x.starters.length === 11 ? { ...x, off: true } : null; });
  await Promise.all(L.map(async (x, i) => {
    if (x) return;
    const lst = (i ? c.r?.A : c.r?.H) || [];
    const res = await Promise.allSettled(lst.slice(0, 5).map(g => summary(slug, g.id)));
    L[i] = predict(res.flatMap(z => z.value ? [z.value] : []), ids[i], ha[i]);
  }));
  c.official = L.every(x => x?.off);
  if (!L[0] && !L[1]) return '<p>A kezdőcsapathoz most nincs elég adat. A hivatalos kezdő jellemzően a meccs előtt 1 órával derül ki.</p>';
  const nm = [side(e, 'home').team.displayName, side(e, 'away').team.displayName];
  const rows = L.map(x => x ? layout(x.starters, x.formation) : []);
  const all = L.every(x => x?.off), none = L.every(x => !x?.off);
  const tag = all ? '<span class="vs-tag ok">Hivatalos kezdő</span>' : none ? '<span class="vs-tag warn">Várható kezdő</span>' : '<span class="vs-tag warn">Részben hivatalos</span>';
  const n = Math.max(...L.map(x => x?.n || 0));
  const note = all ? 'A kezdőcsapatok hivatalosak.' : `Nem hivatalos: ${n ? `a csapatok utolsó ${n} bajnoki meccsének kezdőjéből számolva` : 'becslés'}. Sérülést és eltiltást nem tartalmaz, a hivatalos kezdő jellemzően 1 órával a kezdés előtt jelenik meg.`;
  const team = (x, i, col) => `<span><i style="background:${col}"></i>${esc(nm[i])} <em>${esc(x?.formation || '')}</em></span>`;
  return `<div class="vs-lu-hd">${tag}</div><div class="vs-lu-t">${team(L[0], 0, HOMEC)}${team(L[1], 1, AWAYC)}</div>${pitch(rows[0], rows[1])}<p class="small">${note}</p>`;
}

// ---------- részletező panel ----------
const stLabel = s => s === 'pre' ? 'Kezdés előtt' : s === 'in' ? 'Élő' : 'Befejezett';
async function detail(el) {
  const e = list.find(x => x.id === el.dataset.id), box = el.querySelector('.vs-d');
  const h = side(e, 'home'), a = side(e, 'away'), hn = esc(h.team.displayName), an = esc(a.team.displayName), st = status(e).type.state;
  try {
    const [r, sm0] = await Promise.all([analyze(e), e.slug ? summary(e.slug, e.id, st === 'pre' ? 3e5 : Infinity).catch(() => null) : null]);
    const m = r.m, sm = sm0 || (r.slug ? await summary(r.slug, e.id, st === 'pre' ? 3e5 : Infinity).catch(() => null) : null);
    const refName = refOf(sm), c = ctx[e.id] = { r, sm, refName };
    const ven = e.competitions[0].venue, venue = ven?.fullName ? `${ven.fullName}${ven.address?.city ? ', ' + ven.address.city : ''}` : '';
    const logo = x => x.team.logo ? `<img src="${esc(x.team.logo)}" alt="">` : '';
    const head = `<div class="vs-hd"><div class="vs-hd-top"><span>${esc(e.lg)}</span><span class="vs-pill ${st}">${stLabel(st)}</span></div>
      <div class="vs-head"><div>${logo(h)}${hn}</div><strong>${st === 'pre' ? hm(e.date) : goals(h) + ' : ' + goals(a)}</strong><div>${logo(a)}${an}</div></div>
      <div class="vs-meta"><div><small>Kezdés</small><span>${day(e.date)} ${hm(e.date)}</span></div>
      <div><small>Játékvezető</small><span class="${refName ? '' : 'none'}">${refName ? esc(refName) : 'Még nincs kijelölve'}</span></div>
      <div><small>Helyszín</small><span class="${venue ? '' : 'none'}">${venue ? esc(venue) : 'Nincs adat'}</span></div></div></div>`;
    let goal = '<p>Nincs elég bajnoki adat az esélyek számításához.</p>', team = goal;
    if (m) {
      const two = m.cells.filter(x => !m.tip || m.tip.f(x.i, x.j)).slice(0, 2).map(x => `${x.i}–${x.j} (${pc(x.p * 100)})`).join(', ');
      goal = `<div class="vs-tip${m.tip ? '' : ' no'}"><b>FŐTIPP: ${m.tip ? `${m.tip.name}, ${m.tip.v}%` : 'Nincs ajánlott tipp'}</b>Legvalószínűbb eredmények: ${two}</div>
      <div class="vs-xg"><div><strong>${m.lh.toFixed(2)}</strong>${hn} várható gól</div><div><strong>${m.la.toFixed(2)}</strong>${an} várható gól</div></div>
      <h3>Fontos adatok</h3>${keyStats(hn, an, r.H.filter(x => x.home), r.A.filter(x => !x.home))}<h3>Esélyek</h3>${m.rows.filter(x => x.min).map(x => bar(x.name, x.v, x.st === 'megfelel')).join('')}
      <p class="small">A zöld sorok érik el a küszöböt. Minta: ${m.nh} hazai és ${m.na} idegenbeli meccs. Statisztikai becslés, nem garancia.</p>`;
      team = teamGoals(m, hn, an, r);
    }
    const form = r.H ? `<div class="vs-l">${five(hn + ' otthon', r.H.filter(x => x.home))}${five(an + ' idegenben', r.A.filter(x => !x.home))}</div>` : '<p>Nincs adat.</p>';
    const saved = refName ? store.get('ref.' + refName.toLowerCase()) : null;
    const tabs = [['g', 'Gólok'], ['t', 'Csapatgól'], ['f', 'Forma'], ['c', 'Lapok és szögletek'], ['k', 'Kezdő 11']];
    const prompt = (kind, txt) => `<div class="vs-pr"><input data-odds type="text" inputmode="decimal" placeholder="Odds, ha van (opcionális)" aria-label="Odds"><button type="button" data-copy="${kind}">${txt}</button><p class="msg" data-msg></p></div>`;
    const lg = encodeURIComponent(`eredmenyek.com ${h.team.displayName} ${a.team.displayName} játékvezető`);
    el.dataset.done = 1;
    box.innerHTML = `${head}<div class="vs-tabs" role="tablist">${tabs.map(([k, n], i) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${!i}">${n}</button>`).join('')}</div>
    <div data-p="g">${goal}${prompt('main', 'Elemző prompt másolása')}</div>
    <div data-p="t" hidden>${team}${prompt('goal', 'Csapatgól prompt másolása')}</div>
    <div data-p="f" hidden>${form}</div>
    <div data-p="c" hidden><div class="vs-ref"><div><label for="r-${esc(e.id)}">Játékvezető neve</label><input id="r-${esc(e.id)}" data-refname type="text" value="${esc(refName)}" placeholder="Még nincs kijelölve, írd be"></div>
      <div><label for="a-${esc(e.id)}">Sárga / meccs</label><input id="a-${esc(e.id)}" data-ref type="number" min="0" max="12" step="0.1" inputmode="decimal" value="${esc(saved || '')}" placeholder="átlag"></div></div>
      <p class="small" data-refnote>${refName ? 'A játékvezetőt az ESPN adatai alapján töltöttük ki.' : 'A játékvezetőt az ESPN a meccs előtt pár órával teszi közzé.'} Ha ismered az átlagát, írd be, a rendszer megjegyzi. <a class="vs-lnk" href="https://www.google.com/search?q=${lg}" target="_blank" rel="noopener">Keresés az eredmenyek.com adatai között</a></p>
      <div data-cards></div></div>
    <div data-p="k" hidden></div>`;
  } catch (x) { box.textContent = `Az elemzés adatai most nem tölthetők be (hiba: ${x.message}). Zárd be, és nyisd ki újra.`; }
}
const bar = (name, v, ok) => `<div class="vs-m${ok ? ' ok' : ''}"><span>${name}</span><b>${v}%</b><i><u style="width:${v}%"></u></i></div>`;

// csapatgól fül: csapatonkénti gólesélyek az eredményeloszlásból + a két csapat gólstatisztikája
function teamGoals(m, hn, an, r) {
  const pr = f => 100 * m.cells.filter(c => f(c.i, c.j)).reduce((s, c) => s + c.p, 0);
  const blk = (n, x, rows) => `<div><div class="vs-xg" style="grid-template-columns:1fr"><div><strong>${x.toFixed(2)}</strong>${n} várható gól</div></div>${rows.map(([t, v]) => bar(t, Math.round(v))).join('')}</div>`;
  return `<div class="vs-2">${blk(hn, m.lh, [['1+ gólt szerez', pr(i => i > 0)], ['2+ gólt szerez', pr(i => i > 1)], ['3+ gólt szerez', pr(i => i > 2)], ['Nem kap gólt', pr((i, j) => j === 0)]])}
  ${blk(an, m.la, [['1+ gólt szerez', pr((i, j) => j > 0)], ['2+ gólt szerez', pr((i, j) => j > 1)], ['3+ gólt szerez', pr((i, j) => j > 2)], ['Nem kap gólt', pr(i => i === 0)]])}</div>
  <h3>Gólstatisztika</h3>${goalStats(hn, an, r.H.filter(x => x.home), r.A.filter(x => !x.home))}
  <p class="small">Esélyek a modell eredményeloszlásából. A hazai csapat az otthoni, a vendég az idegenbeli meccsei alapján szerepel a statisztikában.</p>`;
}
function goalStats(hn, an, h, a) {
  const share = (m, f) => m.length ? Math.round(m.filter(f).length / m.length * 100) + '%' : '–';
  const avg = (m, k) => m.length ? (m.reduce((t, x) => t + x[k], 0) / m.length).toFixed(2) : '–';
  return statTable(hn, an, h, a, [['Lőtt gól / meccs', m => avg(m, 'gf')], ['Gólt szerzett', m => share(m, x => x.gf > 0)], ['2+ gólt szerzett', m => share(m, x => x.gf > 1)], ['Kapott gól / meccs', m => avg(m, 'ga')], ['Kapott gól nélkül', m => share(m, x => !x.ga)]]);
}
function statTable(hn, an, h, a, rows) {
  return `<table style="width:100%;border-collapse:collapse;font-size:.84rem;text-align:center"><tr><th style="padding:6px 0">${hn}<br><small>otthon, ${h.length} meccs</small></th><th></th><th>${an}<br><small>idegenben, ${a.length} meccs</small></th></tr>${rows.map(([n, f]) => `<tr style="border-top:1px solid var(--line)"><td style="padding:8px 0"><b>${f(h)}</b></td><td style="color:var(--soft)">${n}</td><td><b>${f(a)}</b></td></tr>`).join('')}</table>`;
}

// prompt változók: a "RENDSZER_ADATOK" a modell számait is tartalmazza
function sysText(e) {
  const c = ctx[e.id]; if (!c?.r?.m) return 'nincs';
  const { r } = c, m = r.m, h = side(e, 'home').team.displayName, a = side(e, 'away').team.displayName, L = [];
  const f5 = g => g.slice(0, 5).map(x => `${x.gf}:${x.ga}`).join(', ') || 'nincs';
  L.push(`Várható gól (modell): ${h} ${m.lh.toFixed(2)}, ${a} ${m.la.toFixed(2)}`);
  L.push(`Főtipp (modell): ${m.tip ? `${m.tip.name}, ${m.tip.v}%` : 'nincs ajánlott tipp'}`);
  m.rows.forEach(x => L.push(`${x.name}: ${x.v}%${x.min ? ` (küszöb ${x.min}%, ${x.st})` : ''}`));
  L.push(`Minta: ${m.nh} hazai és ${m.na} idegenbeli bajnoki meccs`);
  L.push(`${h} utolsó 5 meccse (lőtt:kapott): ${f5(r.H)}`); L.push(`${a} utolsó 5 meccse (lőtt:kapott): ${f5(r.A)}`);
  return L.join('\n');
}
async function copyPrompt(b) {
  const el = b.closest('details[data-id]'), e = list.find(x => x.id === el.dataset.id), msg = b.parentElement.querySelector('[data-msg]');
  const kind = b.dataset.copy, txt = await loadPrompt(kind), c = ctx[e.id] || {};
  if (!txt) { msg.textContent = `Ez a prompt még nincs feltöltve (${PROMPTS[kind]}).`; return; }
  const odds = b.parentElement.querySelector('[data-odds]').value.trim();
  const v = {
    HAZAI_CSAPAT: side(e, 'home').team.displayName, VENDEG_CSAPAT: side(e, 'away').team.displayName, BAJNOKSAG: e.lg, DATUM_IDO: `${day(e.date)} ${hm(e.date)}`,
    FELHASZNALOI_ODDS: odds || 'nincs megadva', RENDSZER_ADATOK: sysText(e), JATEKVEZETO: el.querySelector('[data-refname]')?.value.trim() || c.refName || 'nincs adat',
    HELYSZIN: e.competitions[0].venue?.fullName || 'nincs adat'
  };
  try { await navigator.clipboard.writeText(txt.replace(/\{\{(\w+)\}\}/g, (m, k) => v[k] ?? m)); msg.textContent = 'Kimásolva, illeszd be az elemzőbe.'; b.textContent = 'Kimásolva'; }
  catch { msg.textContent = 'A másolás nem sikerült, a böngésző nem engedte a vágólap használatát.'; }
}

// ---------- lapok és szögletek ----------
// csapat meccsei a jegyzőkönyvekből; a bírónkénti átlag is itt gyűlik
async function cardsCorners(e, { slug, H, A }, refManual, refName) {
  if (!slug) return { html: '<p>A pontos adat nem elérhető. NINCS TIPP.</p>' };
  const ids = [side(e, 'home'), side(e, 'away')].map(c => String(c.team.id));
  const rows = await Promise.all([[H, true], [A, false]].map(async ([g, home], i) => {
    const res = await Promise.allSettled(g.slice(0, 10).map(async x => {
      const s = await summary(slug, x.id), c = cardsOf(s, ids[i]), rn = refOf(s);
      if (rn && !aggSeen.has(x.id) && !isNaN(c.me.y) && !isNaN(c.op.y)) { aggSeen.add(x.id); const k = refKey(slug, rn), z = refAgg[k] ||= { n: 0, y: 0 }; z.n++; z.y += c.me.y + c.op.y; }
      return { split: x.home === home, y: c.me.y, own: pts(c.me), cards: pts(c.me) + pts(c.op), won: c.me.w, lost: c.op.w };
    }));
    return res.flatMap(z => z.value ? [z.value] : []);
  }));
  const avg = (m, k) => { const v = m.map(x => x[k]).filter(n => !isNaN(n)); return v.length >= 3 ? v.reduce((t, n) => t + n, 0) / v.length : NaN; };
  const f = n => isNaN(n) ? 'nem elérhető' : n.toFixed(1);
  const [h, a] = rows, hs = h.filter(x => x.split), as = a.filter(x => x.split), both = [...h, ...a];
  const line = (name, x, y) => `<div class="vs-xg"><div><strong>${f(x)}</strong>${name}, hazai otthon</div><div><strong>${f(y)}</strong>${name}, vendég idegenben</div></div>`;
  const chips = (m, thr) => `<div class="vs-chips">${m.slice(0, 8).map(x => isNaN(x.y) ? '<span>–</span>' : `<span${x.y >= thr ? ' class="hi"' : ''}>${x.y}</span>`).join('') || '<span>–</span>'}</div>`;

  // játékvezető átlaga: kézi érték, különben a mintából (min. 3 meccs)
  const ag = refName ? refAgg[refKey(slug, refName)] : null, auto = ag && ag.n >= 3 ? ag.y / ag.n : NaN;
  const ref = refManual > 0 ? refManual : auto;
  const refTxt = refManual > 0 ? `Játékvezető átlaga (megadott): ${refManual.toFixed(1)} sárga / meccs` : !isNaN(auto) ? `Játékvezető átlaga (a mintából, ${ag.n} meccs): ${auto.toFixed(1)} sárga / meccs` : ag ? `A játékvezető ${ag.n} meccse van a mintában, ez kevés az átlaghoz. Írd be kézzel az átlagát.` : 'A játékvezető átlaga nélkül a becslés csak a csapatok adataira épül.';

  const own = [avg(hs, 'own'), avg(as, 'own')], yel = [avg(hs, 'y'), avg(as, 'y')];
  let E = Math.min(own[0] + own[1], avg(both, 'cards') + 1.5);
  if (!isNaN(ref)) E = .5 * ref + .5 * (own[0] + own[1]);
  const hit = m => { const v = m.filter(x => !isNaN(x.cards)).slice(0, 8); return v.length >= 5 && v.filter(x => x.cards > 2.5).length / v.length >= .6; };
  const cardTip = E >= 3.5 && hit(h) && hit(a);
  const w = [avg(hs, 'won'), avg(as, 'won')];
  const model_ = (w[0] + avg(hs, 'lost') + w[1] + avg(as, 'lost')) / 2;
  const half = (avg(both, 'won') + avg(both, 'lost')) / 2;
  const adj = w[0] > half && w[1] > half ? .5 : w[0] < half && w[1] < half ? -1 : 0;
  const C = .7 * model_ + .3 * (avg(h.slice(0, 5), 'won') + avg(h.slice(0, 5), 'lost') + avg(a.slice(0, 5), 'won') + avg(a.slice(0, 5), 'lost')) / 2 + adj;
  const cornerTip = C - 1.5 >= 7.5;
  if (cardTip || cornerTip) tips[e.id] = true;
  const tip = (title, ok, pick, val, unit) => `<div class="vs-tip${ok ? '' : ' no'}"><b>${title}: ${isNaN(val) ? 'NINCS TIPP, nincs adat' : ok ? pick : 'NINCS TIPP'}</b>Várható ${unit}: ${f(val)}</div>`;
  const hn = esc(side(e, 'home').team.displayName), an = esc(side(e, 'away').team.displayName);
  const html = `<p class="small" style="margin:0 0 10px">${esc(refTxt)}</p>
    <h3>Sárga lapok</h3>${line('sárga lap / meccs', ...yel)}
    <div class="vs-2"><div><small class="small">${hn}, utolsó meccsek (a sárgák száma)</small>${chips(h, 3)}</div><div><small class="small">${an}, utolsó meccsek (a sárgák száma)</small>${chips(a, 3)}</div></div>
    ${tip('SÁRGALAP FŐTIPP', cardTip, 'Több mint 2,5 lap', E, 'büntetőpont (sárga 1, piros 2)')}
    <h3>Szögletek</h3>${line('kiharcolt szöglet', ...w)}${tip('SZÖGLET FŐTIPP', cornerTip, 'Több mint 7,5 szöglet', C, 'szöglet')}
    <p class="small">${h.length + a.length} bajnoki meccs alapján, a viszonyítási átlag is ezekből készült, nem a teljes ligából.</p>`;
  return { html, auto, n: ag?.n || 0 };
}
async function showCards(el) {
  const e = list.find(x => x.id === el.dataset.id), out_ = el.querySelector('[data-cards]'), c = ctx[e.id] || {};
  const name = el.querySelector('[data-refname]').value.trim(), inp = el.querySelector('[data-ref]');
  out_.innerHTML = '<p class="small">Meccsstatisztikák letöltése…</p>';
  try {
    const r = await cardsCorners(e, c.r || await analyze(e), Number(inp.value) || 0, name);
    out_.innerHTML = r.html;
    if (!isNaN(r.auto)) inp.placeholder = `minta: ${r.auto.toFixed(1)}`;
    if (tips[e.id] && !el.querySelector('.vs-badge')) el.querySelector('summary').insertAdjacentHTML('beforeend', '<span class="vs-badge">Teljes elemzés elérhető</span>');
  } catch (x) { out_.innerHTML = `<p>Nem sikerült (${esc(x.message)}).</p>`; }
}
async function showLineup(el) {
  const e = list.find(x => x.id === el.dataset.id), box = el.querySelector('[data-p="k"]'), c = ctx[e.id] ||= {};
  if (c.lu && (c.official || status(e).type.state !== 'pre' || Date.now() - c.luT < 18e4)) { box.innerHTML = c.lu; return; }   // újrarajzolás: az animáció újra lejátszik
  box.innerHTML = '<p class="small">Kezdőcsapatok betöltése…</p>';
  try { c.lu = await lineupHtml(e, c); c.luT = Date.now(); box.innerHTML = c.lu; }
  catch (x) { box.innerHTML = `<p>Nem sikerült betölteni a kezdőcsapatot (${esc(x.message)}).</p>`; }
}

root.onclick = async ev => {
  const b = ev.target.closest('button'); if (!b) return;
  if (b.dataset.tab) {
    const el = b.closest('details[data-id]');
    el.querySelectorAll('[data-tab]').forEach(t => t.setAttribute('aria-selected', t === b));
    el.querySelectorAll('[data-p]').forEach(p => p.hidden = p.dataset.p !== b.dataset.tab);
    if (b.dataset.tab === 'c' && !el.querySelector('[data-cards]').innerHTML) showCards(el);
    if (b.dataset.tab === 'k') showLineup(el);
  } else if (b.dataset.copy) copyPrompt(b);
  else if (b.dataset.d) { offset = +b.dataset.d; load(); }
  else if (b.dataset.v) { view = b.dataset.v; press(); draw(); }
};
q.oninput = draw;
root.onchange = ev => {
  const t = ev.target, el = t.closest?.('details[data-id]'); if (!el) return;
  if (t.hasAttribute('data-ref') || t.hasAttribute('data-refname')) {
    const name = el.querySelector('[data-refname]').value.trim().toLowerCase(), v = el.querySelector('[data-ref]').value;
    if (t.hasAttribute('data-ref') && name) store.set('ref.' + name, v);
    if (t.hasAttribute('data-refname')) { const sv = store.get('ref.' + name); if (sv) el.querySelector('[data-ref]').value = sv; }
    showCards(el);
  }
};
setInterval(() => { if (!document.hidden && !offset) load(true); }, 30000);

function five(title, games) {
  const m = games.slice(0, 5), sum = k => m.reduce((t, x) => t + x[k], 0);
  return `<div><h3>${title}</h3>${m.map(x => { const r = x.gf > x.ga ? ['W', 'GY'] : x.gf < x.ga ? ['L', 'V'] : ['D', 'D']; return `<p><span>${day(x.date).slice(5)} ${esc(x.op)}</span><b class="${r[0]}">${r[1]} ${x.gf}:${x.ga}</b></p>`; }).join('') || '<p>Nincs adat.</p>'}<p><span>Rúgott / kapott (${m.length} meccs)</span><b>${sum('gf')} / ${sum('ga')}</b></p></div>`;
}

function keyStats(hn, an, h, a) {
  const share = (m, f) => m.length ? Math.round(m.filter(f).length / m.length * 100) + '%' : '–';
  const avg = (m, k) => m.length ? (m.reduce((t, x) => t + x[k], 0) / m.length).toFixed(2) : '–';
  return statTable(hn, an, h, a, [['Lőtt gól / meccs', m => avg(m, 'gf')], ['Kapott gól / meccs', m => avg(m, 'ga')], ['Győzelem', m => share(m, x => x.gf > x.ga)],
    ['2,5 gól felett', m => share(m, x => x.gf + x.ga > 2)], ['Mindkét csapat gólt szerzett', m => share(m, x => x.gf && x.ga)], ['Kapott gól nélkül', m => share(m, x => !x.ga)]]);
}

load();
