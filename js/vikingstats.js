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
.vs .vs-card{background:#071a29;border:1px solid #16395a;border-radius:10px;overflow:hidden;margin:6px 0;box-shadow:0 6px 16px rgba(0,0,0,.35)}
.vs-card h2{margin:0;padding:11px 14px;background:#0b2a44;font-size:.9rem;color:#dbeafe;text-transform:capitalize}
.vs .vs-card details{border-top:1px solid #12314c;border-bottom:0}
.vs .vs-card summary{display:grid;grid-template-columns:60px 1fr 28px;gap:4px 10px;padding:10px 14px}
.vs-t{grid-row:span 2;align-self:center;text-align:center;color:var(--mu);font-size:.84rem}
.vs-n{display:flex;align-items:center;gap:9px}.vs-n img{width:18px;height:18px}
.vs-s{text-align:right;font-weight:700}.live{color:#ff3b5c;font-weight:700}
.vs-red{width:9px;height:13px;background:#e11d48;border-radius:2px}
.vs .vs-card .vs-d{margin:0;border-radius:0;background:#0a2033}
.vs-d table{width:100%;border-collapse:collapse;font-size:.8rem}.vs-d td,.vs-d th{padding:5px 4px;border-bottom:1px solid #16395a;text-align:left}
.vs .vs-card>summary{display:flex;justify-content:space-between;gap:10px;padding:8px 12px;background:#0b2a44;font-size:.82rem;font-weight:700;color:#dbeafe;text-transform:capitalize}.vs-card>summary small{color:var(--mu)}
.vs-x{overflow-x:auto}.vs-rt{grid-column:2/-1;color:#ff3b5c;font-size:.76rem}
.vs .vs-card details.goal>summary{animation:vsg 1s infinite}@keyframes vsg{50%{background:#b4112f}}
@media (prefers-reduced-motion:reduce){.vs .vs-card details.goal>summary{animation:none;background:#7a0f24}}
.W{color:#22c55e}.L{color:#ff4d5e}.D{color:#f59e0b}.vs-tip{border:1px solid var(--gold);border-radius:12px;padding:12px;margin-top:14px}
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
    draw();
  } catch { if (id === req && !quiet) out.innerHTML = '<p>Az adatok most nem tölthetők be. Próbáld újra később.</p>'; }
}

const label = e => {
  const s = status(e), t = s.type;
  if (t.state === 'pre') return hm(e.date);
  if (t.state === 'post') return t.completed ? 'Vége' : 'Elmaradt';
  return `<span class="live">${t.name === 'STATUS_HALFTIME' ? 'Félidő' : esc(s.displayClock)}</span>`;
};

const opened = new Set(), seen = new Set(), prev = {}, flash = {}, ctx = {};
const MAIN = /english premier league|spanish laliga|italian serie a|german bundesliga|french ligue 1|hungarian nb|uefa champions league|uefa europa league/i;
const MAINS = ['eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1', 'hun.1', 'uefa.champions', 'uefa.europa'];
function matchRow(e) {
  const st = status(e).type.state;
  const row = c => {
    const red = (e.competitions[0].details || []).some(x => x.redCard && x.team?.id === c.team.id);
    return `<span class="vs-n">${c.team.logo ? `<img src="${esc(c.team.logo)}" alt="" loading="lazy">` : ''}<span>${c.winner ? `<b>${esc(c.team.displayName)}</b>` : esc(c.team.displayName)}</span>${red ? '<i class="vs-red" title="Piros lap"></i>' : ''}</span><span class="vs-s${st === 'in' ? ' live' : ''}">${st === 'pre' ? '-' : goals(c)}</span>`;
  };
  const reds = (e.competitions[0].details || []).filter(x => x.redCard).map(x => `Piros lap: ${x.athletesInvolved?.[0]?.displayName || (side(e, 'home').team.id === x.team?.id ? side(e, 'home') : side(e, 'away')).team.displayName} ${x.clock?.displayValue || ''}`);
  return `<details data-id="${esc(e.id)}"${flash[e.id] > Date.now() ? ' class="goal"' : ''}><summary><span class="vs-t">${label(e)}</span>${row(side(e, 'home'))}${row(side(e, 'away'))}${reds.length ? `<span class="vs-rt">${esc(reds.join(', '))}</span>` : ''}</summary><div class="vs-d">Elemzés készül…</div></details>`;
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
    return [{ date: e.date, home: me.homeAway === 'home', op: op.team.displayName, gf: goals(me), ga: goals(op) }];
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
async function detail(el) {
  const e = list.find(x => x.id === el.dataset.id), box = el.querySelector('.vs-d');
  const h = side(e, 'home'), a = side(e, 'away'), hn = esc(h.team.displayName), an = esc(a.team.displayName);
  try {
    const sch = await Promise.all([h, a].map(c => schedule('all', c.team.id)));
    const [rh, ra] = [h, a].map((c, i) => games(sch[i], c.team.id, e.date));
    let recent = '';
    const slug = e.slug || sch[0].find(x => String(x.league?.id) === e.lid)?.league?.slug;
    let body = '<p>Nincs elég bajnoki adat, ezért nem számítható esély és nincs ajánlott tipp.</p>';
    if (slug) {
      const all = await leagueEvents(slug, [String(h.team.id), String(a.team.id)]);
      const done = all.filter(x => status(x).type.completed && x.date < e.date);
      const avg = s => done.reduce((t, x) => t + goals(side(x, s)), 0) / done.length;
      const H = games(all, h.team.id, e.date), A = games(all, a.team.id, e.date);
      recent = `<div class="vs-l">${five(hn + ': utolsó hazai bajnokik', H.filter(x => x.home))}${five(an + ': utolsó idegenbeli bajnokik', A.filter(x => !x.home))}</div>`;
      ctx[e.id] = { slug, H, A };
      if (done.length >= 20 && H.length >= 5 && A.length >= 5) {
        const LH = avg('home'), LV = avg('away'), m = model(H, A, LH, LV);
        const score = c => `${hn} ${c.i}–${c.j} ${an}: ${pc(c.p * 100)}`;
        const two = m.cells.filter(c => !m.tip || m.tip.f(c.i, c.j)).slice(0, 2);
        const why = m.tip
          ? [`A(z) ${m.tip.name} modellesélye ${pc(m.tip.mp)}, tapasztalati aránya ${pc(m.tip.ep)}.`, `A minta ${m.nh} hazai és ${m.na} idegenbeli bajnoki meccs.`, 'A kezdőcsapatok és a hiányzók nem ellenőrzöttek, ez kockázat.']
          : [`Egyik piac sem teljesíti egyszerre a küszöböt és a közepes bizonyosságot.`, `A minta ${m.nh} hazai és ${m.na} idegenbeli meccs, a kezdőcsapatok és hiányzók nem ellenőrzöttek.`, 'Ilyen adatokból tippet erőltetni megalapozatlan lenne.'];
        const rest = g => g[0] ? Math.floor((new Date(e.date) - new Date(g[0].date)) / 864e5) + ' nap' : 'nem elérhető';
        body = `<p class="small">Adatlefedettség: 60% (6/10). Liga-átlag ${done.length} meccsből: hazai ${LH.toFixed(2)}, vendég ${LV.toFixed(2)}. Pihenő: ${rest(rh)} / ${rest(ra)}.</p>
        <div class="vs-xg"><div><strong>${m.lh.toFixed(2)}</strong>${hn} várható gól</div><div><strong>${m.la.toFixed(2)}</strong>${an} várható gól</div></div>
        <p class="small">HT ${m.p.HT.toFixed(2)}, HV ${m.p.HV.toFixed(2)}, VT ${m.p.VT.toFixed(2)}, VV ${m.p.VV.toFixed(2)}, összes ${(m.lh + m.la).toFixed(2)}. Hiányzói korrekció nem alkalmazva.</p>
        <div class="vs-x"><table><tr><th>Piac</th><th>Esély</th><th>Modell</th><th>Tapaszt.</th><th>Küszöb</th><th>Státusz</th></tr>${m.rows.map(r => `<tr><td>${r.name}</td><td><b>${r.v}%</b> ±${r.low ? 12 : 7}</td><td>${pc(r.mp)}</td><td>${pc(r.ep)}</td><td>${r.min ? r.min + '%' : '–'}</td><td>${r.st}</td></tr>`).join('')}</table></div>
        <p class="small">Legvalószínűbb eredmények: ${m.cells.slice(0, 5).map(c => `${c.i}–${c.j} (${pc(c.p * 100)})`).join(', ')}, minden más együtt ${pc(100 - m.cells.slice(0, 5).reduce((s, c) => s + c.p * 100, 0))}. Odds: nem ellenőrizhető.</p>
        <div class="vs-tip"><b>FŐTIPP: ${m.tip ? `${m.tip.name}, ${m.tip.v}%, közepes bizonyosság` : 'Nincs ajánlott tipp.'}</b><br>${two.map(score).join('<br>')}<p class="small">${why.join(' ')}</p></div>`;
      }
    }
    el.dataset.done = 1;
    box.innerHTML = `${prompt ? '<button type="button" class="btn ghost sm" data-copy>Teljes elemzés promptjának másolása</button>' : ''}${recent}<h3>Gólelemzés</h3>${body}${ctx[e.id] ? '<div><button type="button" class="btn sm" data-cc>Büntetőlap és szöglet elemzése</button></div>' : ''}`;
  } catch (x) { box.textContent = `Az elemzés adatai most nem tölthetők be (hiba: ${x.message}). Zárd be, és nyisd ki újra.`; }
}

root.onclick = async ev => {
  const b = ev.target.closest('button'); if (!b) return;
  if (b.hasAttribute('data-cc')) {
    b.disabled = true; b.textContent = 'Elemzés készül…';
    const e = list.find(x => x.id === b.closest('details[data-id]').dataset.id);
    try { b.parentElement.innerHTML = await cardsCorners(e, ctx[e.id]); } catch (x) { b.disabled = false; b.textContent = `Nem sikerült (${x.message}), próbáld újra`; }
  } else if (b.hasAttribute('data-copy')) {
    const e = list.find(x => x.id === b.closest('details[data-id]').dataset.id);
    const v = { HAZAI_CSAPAT: side(e, 'home').team.displayName, VENDEG_CSAPAT: side(e, 'away').team.displayName, BAJNOKSAG: e.lg, DATUM_IDO: `${day(e.date)} ${hm(e.date)}`, FELHASZNALOI_ODDS: 'nincs megadva', RENDSZER_ADATOK: 'nincs' };
    try { await navigator.clipboard.writeText(prompt.replace(/\{\{(\w+)\}\}/g, (m, k) => v[k] ?? m)); b.textContent = 'Kimásolva'; } catch { b.textContent = 'A másolás nem sikerült'; }
  } else if (b.dataset.d) { offset = +b.dataset.d; load(); }
  else if (b.dataset.v) { view = b.dataset.v; press(); draw(); }
};
q.oninput = draw;
setInterval(() => { if (!document.hidden && !offset) load(true); }, 30000);
load();

function five(title, games) {
  const m = games.slice(0, 5), sum = k => m.reduce((t, x) => t + x[k], 0);
  return `<div><h3>${title}</h3>${m.map(x => { const r = x.gf > x.ga ? ['W', 'GY'] : x.gf < x.ga ? ['L', 'V'] : ['D', 'D']; return `<p><span>${day(x.date).slice(5)} ${esc(x.op)}</span><b class="${r[0]}">${r[1]} ${x.gf}:${x.ga}</b></p>`; }).join('') || '<p>Nincs adat.</p>'}<p><span>Rúgott / kapott (${m.length} meccs)</span><b>${sum('gf')} / ${sum('ga')}</b></p></div>`;
}

// lap- és szögletelemzés: a bajnokság meccsnapjainak eredményjelzőiből
async function cardsCorners(e, { slug, H, A }) {
  const us = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).replaceAll('-', '');
  const dates = [...new Set([...H, ...A].map(x => us(x.date)))], found = {};
  for (let i = 0; i < dates.length; i += 6) (await Promise.all(dates.slice(i, i + 6).map(d => get(`${slug}/scoreboard?dates=${d}`)))).forEach(r => (r.events || []).forEach(x => found[x.id] = x));
  const all = Object.values(found).filter(x => status(x).type.completed && x.date < e.date).sort((a, b) => b.date.localeCompare(a.date));
  const corner = c => { const v = c.statistics?.find(t => t.name === 'wonCorners')?.displayValue; return v == null ? NaN : Number(v); };
  const card = (x, id) => (x.competitions[0].details || []).filter(d => !id || d.team?.id === id).reduce((t, d) => t + (d.redCard ? 2 : d.yellowCard ? 1 : 0), 0);
  const rows = (id, home) => all.flatMap(x => {
    const me = x.competitions[0].competitors.find(c => c.team.id === id);
    if (!me) return [];
    const op = x.competitions[0].competitors.find(c => c !== me);
    return [{ home: me.homeAway === 'home', split: me.homeAway === home, won: corner(me), lost: corner(op), tot: corner(me) + corner(op), own: card(x, id), cards: card(x) }];
  });
  const h = rows(side(e, 'home').team.id, 'home'), a = rows(side(e, 'away').team.id, 'away');
  const avg = (m, k) => { const v = m.map(x => x[k]).filter(n => !isNaN(n)); return v.length ? v.reduce((t, n) => t + n, 0) / v.length : NaN; };
  const hs = h.filter(x => x.split), as = a.filter(x => x.split), f = n => isNaN(n) ? 'nem elérhető' : n.toFixed(1);
  const none = 'A pontos adat nem elérhető';
  // lapok
  let cards = `<p>${none}. NO BET.</p>`;
  const withCards = all.filter(x => x.competitions[0].details?.length);
  if (withCards.length >= 20 && hs.length >= 5 && as.length >= 5) {
    const league = withCards.reduce((t, x) => t + card(x), 0) / withCards.length;
    const E = Math.min(avg(hs, 'own') + avg(as, 'own'), league + 1.5);
    const hit = m => { const l = m.slice(0, 8); return [l.filter(x => x.cards > 2.5).length, l.length]; };
    const x = hit(h), y = hit(a), ok = E - 1 >= 2.5 && x[0] / x[1] >= .6 && y[0] / y[1] >= .6;
    cards = `<p>Lapátlag: hazai otthon ${f(avg(hs, 'own'))}, vendég idegenben ${f(avg(as, 'own'))}, liga ${f(league)} (${withCards.length} meccs). Várható lapszám: <b>${f(E)}</b>. 2,5 felett: ${x[0]}/${x[1]} és ${y[0]}/${y[1]}.</p><div class="vs-tip"><b>BÜNTETŐLAP FŐTIPP: ${ok ? 'Over 2.5 (alacsonyabb magabiztosság)' : 'NO BET'}</b></div><p class="small">A játékvezető átlaga, az egymás elleni lapok és a tét-kategória nem elérhető, ezért Under és magasabb vonal nem adható.</p>`;
  }
  // szöglet
  let corners = `<p>${none}. NO BET.</p>`;
  const cm = all.filter(x => !isNaN(x.competitions[0].competitors.reduce((t, c) => t + corner(c), 0)));
  const need = [avg(hs, 'won'), avg(hs, 'lost'), avg(as, 'won'), avg(as, 'lost'), avg(h.slice(0, 5), 'tot'), avg(a.slice(0, 5), 'tot')];
  if (cm.length >= 20 && hs.length >= 4 && as.length >= 4 && !need.some(isNaN)) {
    const league = cm.reduce((t, x) => t + x.competitions[0].competitors.reduce((n, c) => n + corner(c), 0), 0) / cm.length;
    const [hw, hl, aw, al, h5, a5] = need, per = league / 2;
    const model = (hw + al) / 2 + (aw + hl) / 2;
    const [kind, adj] = hw > per && aw > per ? ['B) nyitott', .5] : hw < per && aw < per ? ['D) zárt', -1] : ['C) normál', 0];
    const E = .7 * model + .3 * (h5 + a5) / 2 + adj;
    corners = `<p>Hazai otthon: ${f(hw)} kiharcolt / ${f(hl)} kapott. Vendég idegenben: ${f(aw)} / ${f(al)}. Utolsó 5 összes: ${f(h5)} és ${f(a5)}. Liga: ${f(league)} (${cm.length} meccs). Dinamika: ${kind}. Várható szöglet: <b>${f(E)}</b>.</p><div class="vs-tip"><b>SZÖGLET FŐTIPP: ${E - 1.5 >= 7.5 ? 'Over 7.5' : 'NO BET'}</b></div><p class="small">Odds és egymás elleni szögletek nem elérhetők, ezért Under tipp nem adható.</p>`;
  }
  return `<h3>Büntetőlap</h3>${cards}<h3>Szöglet</h3>${corners}`;
}

// üveghatású megjelenés
document.head.insertAdjacentHTML('beforeend', `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Manrope:wght@500;600;700;800&display=swap"><style>
#vs{--glass:linear-gradient(160deg,rgba(148,197,255,.14),rgba(20,44,78,.42) 38%,rgba(6,16,32,.66));--edge:rgba(170,215,255,.2);--num:'Barlow Condensed',Sora,sans-serif;font-family:Manrope,Inter,sans-serif}
#vs h1{font:800 clamp(2.6rem,9vw,4rem)/1 var(--num);letter-spacing:.01em;margin:0 0 4px;background:linear-gradient(180deg,#fff 35%,#7fc8f8 70%,#d8efff);-webkit-background-clip:text;background-clip:text;color:transparent}
#vs h3{font:700 1.2rem var(--num);color:#e6f4ff;margin:14px 0 6px}
#vs .vs-bar{display:flex;flex-wrap:nowrap;gap:4px;padding:5px;margin:10px 0;border-radius:16px;background:var(--glass);border:1px solid var(--edge);box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 10px 28px rgba(0,0,0,.35)}
#vs .vs-bar button{flex:1;min-width:0;border:0;background:transparent;border-radius:12px;padding:10px 4px;font:700 .86rem Manrope,sans-serif;color:#b9d3ee;transition:background .2s,color .2s,transform .1s}
#vs .vs-bar button:hover{background:rgba(148,197,255,.12);color:#fff}
#vs button:active{transform:scale(.97)}
#vs .vs-bar button[aria-pressed=true]{color:#03182b;background:linear-gradient(180deg,#e4f5ff,#8fd3fb 48%,#4fb3ee 52%,#7ccaf7);box-shadow:inset 0 1px 0 #fff,0 6px 18px rgba(79,179,238,.45)}
#vs button:focus-visible,#vs summary:focus-visible,#vs input:focus-visible{outline:2px solid #9fdcff;outline-offset:2px}
#vs input{background:var(--glass);border:1px solid var(--edge);border-radius:14px;padding:13px 16px;box-shadow:inset 0 2px 8px rgba(0,0,0,.35);color:#eef7ff}
#vs .vs-card{background:var(--glass);border:1px solid var(--edge);border-radius:18px;margin:10px 0;box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 16px 36px rgba(0,0,0,.45);-webkit-backdrop-filter:blur(14px) saturate(150%);backdrop-filter:blur(14px) saturate(150%)}
html.lite #vs .vs-card{-webkit-backdrop-filter:none;backdrop-filter:none}
#vs .vs-card>summary{align-items:center;padding:12px 16px;font:700 1.12rem var(--num);letter-spacing:.02em;color:#fff;background:linear-gradient(180deg,rgba(190,225,255,.2),rgba(90,160,230,.08) 50%,rgba(10,30,55,.25) 51%,rgba(60,130,200,.12))}
#vs .vs-card>summary small{min-width:28px;text-align:center;padding:1px 8px;border-radius:99px;background:rgba(159,220,255,.16);border:1px solid var(--edge);color:#d9f0ff;font:700 .78rem Manrope,sans-serif}
#vs .vs-card details{border-top:1px solid rgba(170,215,255,.11)}
#vs .vs-card details>summary{position:relative;overflow:hidden;padding:13px 16px;font-weight:600}
#vs .vs-card details>summary::after{content:'';position:absolute;top:0;bottom:0;left:-60%;width:40%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.13),transparent);pointer-events:none;transition:left .5s}
#vs .vs-card details>summary:hover::after{left:120%}
#vs .vs-card details[open]>summary{background:rgba(127,200,248,.1)}
#vs .vs-t{font:700 1rem var(--num);color:#9fc3e4;border-right:1px solid var(--edge);padding-right:8px}
#vs .vs-n{min-width:0}#vs .vs-n img{width:22px;height:22px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.6))}
#vs .vs-s{font:800 1.3rem/1.1 var(--num)}
#vs .vs-card .vs-d{background:rgba(3,11,24,.55);padding:16px;box-shadow:inset 0 10px 20px -12px #000}
#vs .vs-xg{gap:10px}#vs .vs-xg>div,#vs .vs-l>div,#vs .vs-tip{background:var(--glass);border:1px solid var(--edge);border-radius:14px;padding:12px 14px;box-shadow:inset 0 1px 0 rgba(255,255,255,.14)}
#vs .vs-xg>div{flex:1}#vs .vs-xg strong{font:800 3rem/1 var(--num);color:#bfe6ff;text-shadow:0 0 22px rgba(108,196,245,.55)}
#vs .vs-l p{padding:7px 0;border-bottom:1px solid rgba(170,215,255,.1)}
#vs .vs-l b{white-space:nowrap;padding:0 9px;border-radius:7px;font:700 1rem var(--num)}
#vs b.W{background:rgba(34,197,94,.17)}#vs b.L{background:rgba(255,77,94,.17)}#vs b.D{background:rgba(245,158,11,.17)}
#vs .vs-x{border:1px solid var(--edge);border-radius:12px;margin:10px 0}#vs th{background:rgba(148,197,255,.13);color:#dff1ff}#vs td,#vs th{padding:8px}#vs tr:nth-child(even) td{background:rgba(148,197,255,.05)}
#vs .vs-tip{border-color:rgba(159,220,255,.6);box-shadow:inset 0 1px 0 rgba(255,255,255,.2),0 0 26px rgba(79,179,238,.25)}#vs .vs-tip>b{font:800 1.3rem var(--num);color:#fff}
#vs .btn{margin:10px 0;padding:11px 18px;border-radius:12px!important;font:700 .86rem Manrope,sans-serif;background:linear-gradient(180deg,#e4f5ff,#8fd3fb 48%,#4fb3ee 52%,#7ccaf7)!important;color:#03182b!important;border:0!important;box-shadow:inset 0 1px 0 #fff,0 8px 20px rgba(79,179,238,.35)!important}
@media (prefers-reduced-motion:reduce){#vs *,#vs *::after{transition:none!important}}
</style>`);
