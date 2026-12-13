// VikingStats – meccslista és modellelemzés (adat: ESPN nem hivatalos felülete)
const BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer/';
const CORE = 'https://sports.core.api.espn.com/v2/sports/soccer/';
const LIVE_MS = 3000;   // ennyi ms-onként kérdezi le a mai meccseket; a kijelzés közben másodpercenként frissül
const root = document.getElementById('vs');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const day = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Europe/Budapest' });
const ymd = d => day(d).replaceAll('-', '');
const hm = d => new Date(d).toLocaleTimeString('hu-HU', { timeZone: 'Europe/Budapest', hour: '2-digit', minute: '2-digit' });

// kérések sorba állítva, egyszerre max 8 megy (a háttérelemzés ne fojtsa meg az oldalt)
let act = 0; const waitQ = [];
const pump = () => {
  while (act < 8 && waitQ.length) {
    const [url, ok, no] = waitQ.shift(); act++;
    fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(ok, no).finally(() => { act--; pump(); });
  }
};
const get = (u, base = BASE) => new Promise((ok, no) => { waitQ.push([base + u, ok, no]); pump(); });
const getNow = async u => { const r = await fetch(BASE + u, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return r.json(); };

const goals = c => Number(c.score?.value ?? c.score?.displayValue ?? c.score);
const side = (e, h) => e.competitions[0].competitors.find(c => c.homeAway === h);
const status = e => e.status || e.competitions[0].status;
const isFinal = e => status(e).type.state === 'post' && !!status(e).type.completed;
const LANDS = { eng: 'Anglia', esp: 'Spanyolország', ita: 'Olaszország', ger: 'Németország', fra: 'Franciaország', hun: 'Magyarország', ned: 'Hollandia', por: 'Portugália', uefa: 'Európa' };
let offset = 0, view = 'all', list = [], byId = {}, req = 0;
const store = { get: k => { try { return localStorage.getItem('vs.' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('vs.' + k, v); } catch { } } };

document.head.insertAdjacentHTML('beforeend', `<style>
#vs{--card:rgba(11,24,42,.92);--line:rgba(148,190,235,.12);--soft:#8ea6c4;--acc:#5cc8ff;--gld:#f0b429;--ok:#34d399;max-width:760px;font-variant-numeric:tabular-nums}
#vs h1{font-size:2rem;margin:0}#vs h3{font-size:.9rem;margin:20px 0 8px;color:#dce9f8}
#vs .vs-bar{display:flex;gap:6px;margin:12px 0}#vs .vs-bar button{flex:1;min-width:0;padding:9px 4px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--soft);font:600 .84rem Inter,sans-serif;cursor:pointer}
#vs .vs-bar button[aria-pressed=true]{background:#fff;border-color:#fff;color:#07121f}
#vs input{width:100%;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:11px 14px;color:#eef5ff;font:inherit}
#vs .vs-top{margin:14px 0 6px;border:1px solid var(--gld);border-radius:16px;padding:14px;background:linear-gradient(180deg,rgba(240,180,41,.16),rgba(11,24,42,.92) 75%);box-shadow:0 0 0 1px rgba(240,180,41,.25),0 14px 34px rgba(0,0,0,.4)}
#vs .vs-top h2{margin:0 0 10px;font:800 1.05rem Sora,Inter,sans-serif;color:var(--gld);letter-spacing:.04em}
#vs .vs-tt{display:grid;grid-template-columns:1fr auto;gap:2px 10px;width:100%;text-align:left;margin:6px 0;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:rgba(3,10,20,.55);color:#eef5ff;font:600 .86rem Inter,sans-serif;cursor:pointer}
#vs .vs-tt small{grid-column:1;color:var(--soft);font-weight:600;font-size:.74rem}
#vs .vs-tt b{grid-row:1/span 2;grid-column:2;align-self:center;font:800 1.2rem Sora,Inter,sans-serif;color:var(--gld)}
#vs .vs-tt em{font-style:normal;color:var(--acc);font-weight:700}
#vs .vs-card{margin:10px 0;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--card);box-shadow:0 12px 30px rgba(0,0,0,.35)}
#vs .vs-card>summary{display:flex;justify-content:space-between;padding:11px 14px;font-weight:700;font-size:.84rem;text-transform:capitalize;cursor:pointer;background:rgba(148,190,235,.07)}
#vs .vs-card>summary small{color:var(--soft)}#vs details{border:0}
#vs .vs-card details{border-top:1px solid var(--line)}
#vs .vs-card details>summary{display:grid;grid-template-columns:48px 1fr 24px;gap:5px 12px;padding:12px 14px;cursor:pointer;list-style:none;font-size:.92rem}
#vs .vs-card details>summary:hover,#vs .vs-card details[open]>summary{background:rgba(92,200,255,.07)}
#vs .vs-t{grid-row:span 2;align-self:center;text-align:center;font-size:.8rem;color:var(--soft);border-right:1px solid var(--line);padding-right:8px}
#vs .vs-n{display:flex;align-items:center;gap:6px;min-width:0}#vs .vs-n img{width:18px;height:18px;margin-right:4px}
#vs .vs-s{text-align:right;font-weight:800}#vs .live{color:#ff4766;font-weight:700}
.vs-dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:#ff4766;margin-right:4px;vertical-align:middle;animation:vsBlink 1s infinite}@keyframes vsBlink{50%{opacity:.2}}
.vs-cd{display:inline-grid;place-items:center;min-width:13px;height:18px;padding:0 2px;border-radius:3px;font:800 .66rem/1 Inter,sans-serif;font-style:normal;box-shadow:0 1px 3px rgba(0,0,0,.5);margin-left:2px;flex:0 0 auto}
.vs-cd.y{background:#facc15;color:#1b1500}.vs-cd.r{background:#e11d48;color:#fff}
.vs-bd{grid-column:2/-1;display:flex;flex-wrap:wrap;gap:5px;justify-content:flex-end;margin-top:2px}
.vs-ck{display:inline-flex;align-items:center;gap:5px;padding:2px 9px 2px 3px;border-radius:99px;font:700 .68rem Inter,sans-serif;border:1px solid var(--line);color:var(--soft);background:rgba(148,190,235,.08)}
.vs-ck i{width:15px;height:15px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:.62rem;line-height:1;background:#35506f;color:#fff}
.vs-ck i::before{content:'•'}
.vs-ck.ok{color:#34d399;border-color:rgba(52,211,153,.55);background:rgba(52,211,153,.12)}.vs-ck.ok i{background:#16a34a}.vs-ck.ok i::before{content:'✓'}
.vs-ck.no{color:#ff6b81;border-color:rgba(255,77,94,.55);background:rgba(255,77,94,.12)}.vs-ck.no i{background:#e11d48}.vs-ck.no i::before{content:'✕'}
.vs-res{display:inline-block;margin-left:8px;font-size:.74rem;font-weight:800;padding:2px 9px;border-radius:99px}
.vs-res.ok{background:rgba(52,211,153,.16);color:#34d399}.vs-res.no{background:rgba(255,77,94,.16);color:#ff6b81}
#vs details.goal>summary{animation:vsg 1s infinite}@keyframes vsg{50%{background:#a01230}}@media(prefers-reduced-motion:reduce){#vs details.goal>summary{animation:none;background:#6d0d22}}
#vs .vs-d{padding:14px;background:rgba(3,10,20,.6)}
.vs-hd{border:1px solid var(--line);border-radius:16px;background:linear-gradient(180deg,rgba(92,200,255,.10),rgba(11,24,42,.92) 70%);padding:14px 14px 12px}
.vs-hd-top{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:.76rem;color:var(--soft);margin-bottom:14px}
.vs-pill{font-weight:700;font-size:.7rem;padding:3px 10px;border-radius:99px;background:rgba(148,190,235,.14);color:#dce9f8;white-space:nowrap}
.vs-pill.in{background:#ff4766;color:#fff}.vs-pill.post{background:rgba(148,190,235,.1);color:var(--soft)}
.vs-head{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center;text-align:center;font-weight:700;font-size:.92rem}
.vs-head img{width:52px;height:52px;display:block;margin:0 auto 8px;object-fit:contain}.vs-head strong{font-size:1.9rem;font-family:Sora,Inter,sans-serif}
.vs-meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px 16px;margin-top:14px;padding-top:12px;border-top:1px solid var(--line)}
.vs-meta small{display:block;color:var(--soft);font-size:.7rem;margin-bottom:2px}.vs-meta span{font-size:.84rem;font-weight:600}
.vs-meta .none{color:var(--soft);font-weight:500}.vs-meta .vs-ravg{display:block;color:var(--acc);font-weight:600;font-size:.72rem}
#vs .vs-tabs{display:flex;gap:4px;border-bottom:1px solid var(--line);margin:14px 0;overflow-x:auto;scrollbar-width:none}
#vs .vs-tabs::-webkit-scrollbar{display:none}
#vs .vs-tabs button{flex:0 0 auto;background:none;border:0;border-bottom:2px solid transparent;padding:10px 12px;color:var(--soft);font:700 .84rem Inter,sans-serif;cursor:pointer;white-space:nowrap}
#vs .vs-tabs button[aria-selected=true]{color:#fff;border-color:var(--acc)}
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
.vs-act{font-size:.82rem;color:#dce9f8;margin:6px 0}
.vs-lu-hd{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:10px}
.vs-tag{font-size:.74rem;font-weight:700;padding:4px 12px;border-radius:99px}.vs-tag.ok{background:rgba(52,211,153,.16);color:var(--ok)}.vs-tag.warn{background:rgba(240,180,41,.16);color:var(--gld)}
.vs-lu-t{display:flex;justify-content:space-between;gap:10px;font-size:.84rem;font-weight:700;margin-bottom:8px}.vs-lu-t span{display:flex;align-items:center;gap:7px;min-width:0}
.vs-lu-t i{width:10px;height:10px;border-radius:50%;flex:0 0 auto}.vs-lu-t em{font-style:normal;color:var(--soft);font-weight:600}
.vs-pw{overflow-x:auto;border-radius:14px;box-shadow:0 14px 34px rgba(0,0,0,.45);scrollbar-width:thin}
.vs-pitch{display:block;width:100%}
.vs-pitch text{font-family:Inter,sans-serif}
.vs-pitch .grass{animation:vsFade .7s ease-out both;animation-delay:calc(var(--b)*60ms)}
.vs-pitch .ln{stroke-dasharray:2400;stroke-dashoffset:2400;animation:vsDraw 1.3s ease-out .1s forwards}
@keyframes vsDraw{to{stroke-dashoffset:0}}@keyframes vsFade{from{opacity:0}to{opacity:1}}
.vs-pl{animation:vsRun .95s cubic-bezier(.2,.85,.25,1.12) both;animation-delay:calc(.45s + var(--d));transform-origin:0 0}
@keyframes vsRun{0%{opacity:0;transform:translateX(var(--dx)) scale(.3)}30%{opacity:1}100%{opacity:1;transform:none}}
.vs-pl .ring{fill:none;stroke-width:2.5;animation:vsPing .9s ease-out both;animation-delay:calc(1.25s + var(--d));transform-origin:0 0}
@keyframes vsPing{from{opacity:.95;transform:scale(1)}to{opacity:0;transform:scale(2.4)}}
.vs-pl .nm{animation:vsFade .5s both;animation-delay:calc(1.3s + var(--d))}
.vs-pl circle.dot{transition:transform .2s}.vs-pl:hover circle.dot{transform:scale(1.18)}
.vs-ball{animation:vsBall 1.7s cubic-bezier(.25,.7,.3,1) 1.5s both}
@keyframes vsBall{from{opacity:0;transform:translateX(-300px) rotate(-900deg)}15%{opacity:1}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.vs-pl,.vs-pl .ring,.vs-pl .nm,.vs-ball,.vs-pitch .grass{animation:none}.vs-pitch .ln{animation:none;stroke-dashoffset:0}}
</style>`);

root.innerHTML = `<h1>VikingStats</h1><p class="small">Meccsek és modellelemzés, magyar idő szerint. Az adatok automatikusan frissülnek.</p>
<div class="vs-bar"><button data-d="-1">Tegnap</button><button data-d="0">Ma</button><button data-d="1">Holnap</button></div>
<div class="vs-bar"><button data-v="all">Összes</button><button data-v="in">Élő</button><button data-v="pre">Következő</button><button data-v="post">Eredmények</button></div>
<div id="vst"></div><input id="vsq" type="search" placeholder="Keresés csapatra vagy bajnokságra" aria-label="Keresés"><div id="vsl"></div>`;
const out = document.getElementById('vsl'), q = document.getElementById('vsq'), topEl = document.getElementById('vst');
const press = () => root.querySelectorAll('[data-d],[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.d ? +b.dataset.d === offset : b.dataset.v === view));

// ---------- adatok betöltése ----------
const dayStore = {}, prev = {}, flash = {};
async function pullDay(ts) {
  const d = await getNow(`all/scoreboard?dates=${ymd(ts)}&limit=900`);
  const s = dayStore[ymd(ts)] ||= { ev: {}, lg: {} };
  (d.leagues || []).forEach(l => s.lg[l.id] = l);
  (d.events || []).forEach(e => { e._at = Date.now(); s.ev[e.id] = e; });
}
function rebuild() {
  const t = Date.now() + offset * 864e5, evs = {}, lg = {};
  [t - 864e5, t].forEach(x => { const s = dayStore[ymd(x)]; if (s) { Object.assign(lg, s.lg); Object.assign(evs, s.ev); } });
  list = Object.values(evs).filter(e => day(e.date) === day(t)).sort((a, b) => a.date.localeCompare(b.date));
  byId = {};
  list.forEach(e => {
    byId[e.id] = e;
    e.lid = e.uid?.match(/l:(\d+)/)?.[1]; const l = lg[e.lid];
    e.slug = l?.slug; const land = LANDS[e.slug?.split('.')[0]];
    e.lg = (land ? land + ': ' : '') + (l?.name || (e.season?.slug || 'Egyéb').replaceAll('-', ' '));
    const n = goals(side(e, 'home')) + goals(side(e, 'away'));
    if (status(e).type.state !== 'pre' && n > prev[e.id]) flash[e.id] = Date.now() + 60000;
    prev[e.id] = n;
  });
}
let lastT = 0, lastP = 0, busy = false;
async function load(quiet) {
  const id = ++req, t = Date.now() + offset * 864e5;
  press(); if (!quiet) out.innerHTML = '<p class="small">Betöltés…</p>';
  try {
    await Promise.all([pullDay(t), pullDay(t - 864e5)]);
    if (id !== req) return;
    lastT = lastP = Date.now(); rebuild(); draw(true); scan();
  } catch { if (id === req && !quiet) out.innerHTML = '<p>Az adatok most nem tölthetők be. Próbáld újra később.</p>'; }
}
// másodpercenként: a mai nap LIVE_MS-onként, az előző nap percenként frissül, a kijelzés minden másodpercben
async function tick() {
  if (document.hidden) return;
  const now = Date.now(), t = now + offset * 864e5;
  const needT = now - lastT >= (offset === 0 ? LIVE_MS : 30000), needP = now - lastP >= 60000;
  if (!busy && (needT || needP)) {
    busy = true; const my = req;
    try {
      await Promise.all([needT && pullDay(t), needP && pullDay(t - 864e5)]);
      if (needT) lastT = Date.now(); if (needP) lastP = Date.now();
      if (my === req) { rebuild(); scan(); }
    } catch { } finally { busy = false; }
  }
  if (list.length) draw();
}

// ---------- sor kirajzolása ----------
function liveClock(e) {
  const s = status(e), raw = String(s.displayClock || ''), m = raw.match(/(\d+)'?\s*(?:\+\s*(\d+))?/);
  if (!m) return raw || 'Élő';
  let base = +m[1], add = m[2] ? +m[2] : 0; const el = Math.max(0, Math.floor((Date.now() - (e._at || Date.now())) / 6e4));
  if (el) { if (add) add += el; else { const cap = s.period === 1 ? 45 : s.period === 2 ? 90 : 0; base += el; if (cap && base > cap) { add = base - cap; base = cap; } } }
  return `${base}'${add ? '+' + add + "'" : ''}`;
}
const label = e => {
  const s = status(e), t = s.type;
  if (t.state === 'pre') return hm(e.date);
  if (t.state === 'post') return t.completed ? 'Vége' : 'Elmaradt';
  if (t.name === 'STATUS_HALFTIME') return '<span class="live">Félidő</span>';
  return `<span class="live"><i class="vs-dot"></i>${esc(liveClock(e))}</span>`;
};
// sárga / piros lap darabszám csapatonként (a scoreboard eseményeiből, ennek híján a jegyzőkönyvből)
function cardsN(e, tid) {
  const d = e.competitions[0].details || [];
  if (d.length) { const m = d.filter(x => String(x.team?.id) === String(tid)); return { y: m.filter(x => x.yellowCard).length, r: m.filter(x => x.redCard).length }; }
  return E[e.id]?.fin?.cnt?.[tid] || { y: 0, r: 0 };
}
const shG = n => n.replace(/^Több mint ([\d,]+) gól/, 'Over $1').replace(/^Kevesebb mint ([\d,]+) gól/, 'Under $1').replace('BTTS igen', 'GG').replace('BTTS nem', 'NG');
const shT = n => n.replace(/^Hazai/, 'H').replace(/^Vendég/, 'V').replace(/ gól$/, '').replace('legfeljebb', 'max');
const RESF = (n, hn, an) => ({ 'Hazai győzelem (1)': `${hn} nyer`, 'Vendéggyőzelem (2)': `${an} nyer`, '1X': `${hn} nyer vagy döntetlen`, 'X2': `${an} nyer vagy döntetlen`, '12': 'Nem lesz döntetlen', 'Hazai +1,5': `${hn} +1,5 (legfeljebb 1 góllal kap ki)`, 'Vendég +1,5': `${an} +1,5 (legfeljebb 1 góllal kap ki)` })[n] || n;
const shC = n => n.replace(/^Hazai/, 'H').replace(/^Vendég/, 'V').replace(/Több mint ([\d,]+) gól/, 'Over $1').replace(/Kevesebb mint ([\d,]+) gól/, 'Under $1');
const RESS = { 'Hazai győzelem (1)': 'Hazai', 'Vendéggyőzelem (2)': 'Vendég', 'Hazai +1,5': 'H +1,5', 'Vendég +1,5': 'V +1,5' };
const KINDS = [['res', 'Eredmény'], ['combo', 'Kombi'], ['main', 'Főtipp'], ['team', 'Csapatgól'], ['gg', 'GG/NG'], ['ou', 'Gól 2,5'], ['corners', 'Szöglet'], ['cards', 'Lap']];
const KN = Object.fromEntries(KINDS);
const savedC = {};
function saved(id) {
  if (id in savedC) return savedC[id];
  let v = null; try { v = JSON.parse(store.get('res.' + id) || 'null'); } catch { }
  return savedC[id] = v;
}
const tipsOf = e => (isFinal(e) && saved(e.id)) || E[e.id] || null;
function judge(e, x) {
  const v = {}; if (!x || !isFinal(e)) return v;
  const h = goals(side(e, 'home')), a = goals(side(e, 'away'));
  ['main', 'team', 'gg', 'ou', 'res', 'combo'].forEach(k => { if (x[k]) v[k] = x[k].ok !== undefined ? x[k].ok : x[k].f ? !!x[k].f(h, a) : undefined; });
  const f = x.fin;
  if (x.cards) v.cards = x.cards.ok !== undefined ? x.cards.ok : f && !isNaN(f.y) && x.cards.line ? (x.cards.dir === 'under' ? f.y < x.cards.line : f.y > x.cards.line) : undefined;
  if (x.corners) v.corners = x.corners.ok !== undefined ? x.corners.ok : f && !isNaN(f.corners) ? (x.corners.dir === 'under' ? f.corners < x.corners.line : f.corners > (x.corners.line || 7.5)) : undefined;
  return v;
}
function chipsHtml(e) {
  const x = tipsOf(e), sv = isFinal(e) && saved(e.id), one = t => `<span class="vs-bd"><span class="vs-ck nu"><i></i>${t}</span></span>`;
  if (!x || (!sv && !x.ready)) return one(e.slug ? 'Elemzés…' : 'Nincs adat');
  const v = judge(e, x), seen = new Set();
  const it = ['res', 'combo', 'main', 'ou', 'gg', 'team', 'cards', 'corners'].filter(k => x[k]).flatMap(k => {
    const t = x[k], w = t.short || t.txt; if (seen.has(w)) return []; seen.add(w);
    const ok = v[k], cl = ok === true ? 'ok' : ok === false ? 'no' : 'nu';
    return [`<span class="vs-ck ${cl}" title="${esc(`${KN[k]}: ${t.full || t.txt}${t.v ? ` (${t.v}%)` : ''}`)}"><i></i>${esc(w)}</span>`];
  });
  return it.length ? `<span class="vs-bd">${it.join('')}</span>` : one('Nincs tipp');
}
function sumHtml(e) {
  const st = status(e).type.state;
  const row = c => {
    const k = cardsN(e, c.team.id);
    return `<span class="vs-n">${c.team.logo ? `<img src="${esc(c.team.logo)}" alt="" loading="lazy">` : ''}<span>${c.winner ? `<b>${esc(c.team.displayName)}</b>` : esc(c.team.displayName)}</span>${k.y ? `<i class="vs-cd y" title="Sárga lap">${k.y}</i>` : ''}${k.r ? `<i class="vs-cd r" title="Piros lap">${k.r}</i>` : ''}</span><span class="vs-s${st === 'in' ? ' live' : ''}">${st === 'pre' ? '-' : goals(c)}</span>`;
  };
  return `<span class="vs-t">${label(e)}</span>${row(side(e, 'home'))}${row(side(e, 'away'))}${chipsHtml(e)}`;
}

const opened = new Set(), seen = new Set(), shtml = new WeakMap();
const MAIN = /english premier league|spanish laliga|italian serie a|german bundesliga|french ligue 1|hungarian nb|uefa champions league|uefa europa league/i;
const MAINS = ['eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1', 'hun.1', 'uefa.champions', 'uefa.europa'];
const SCANS = [...MAINS, 'uefa.europa.conf', 'eng.2', 'ger.2', 'ita.2', 'esp.2', 'fra.2', 'ned.1', 'por.1', 'tur.1', 'bel.1', 'sco.1', 'usa.1', 'bra.1', 'arg.1', 'mex.1'];
let lastSig = '';
function draw(force) {
  const s = q.value.toLowerCase(), groups = {};
  list.filter(e => (view === 'all' || status(e).type.state === view) && `${e.name} ${e.lg}`.toLowerCase().includes(s)).forEach(e => (groups[e.lg] ||= []).push(e));
  const sig = `${view}|${s}|` + Object.entries(groups).map(([n, ev]) => n + ':' + ev.map(e => e.id).join(',')).join(';');
  if (!force && sig === lastSig) return patch();
  lastSig = sig;
  const keep = {};
  out.querySelectorAll('details[data-id][open]').forEach(d => keep[d.dataset.id] = d.querySelector('.vs-d'));
  Object.entries(groups).forEach(([name, ev]) => {
    if (!seen.has(name)) { seen.add(name); if (MAINS.includes(ev[0].slug) || MAIN.test(name)) opened.add(name); }
    if (ev.some(e => flash[e.id] > Date.now())) opened.add(name);
  });
  out.innerHTML = Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0], 'hu')).map(([name, ev]) => `<details class="vs-card" data-lg="${esc(name)}"${s || opened.has(name) ? ' open' : ''}><summary><span>${esc(name)}</span><small>${ev.length}</small></summary>${ev.map(e => `<details data-id="${esc(e.id)}"><summary></summary><div class="vs-d">Elemzés készül…</div></details>`).join('')}</details>`).join('') || '<p class="small">Nincs ilyen meccs.</p>';
  out.querySelectorAll('details[data-id]').forEach(d => { const box = keep[d.dataset.id]; if (box) { d.open = true; d.dataset.done = 1; d.querySelector('.vs-d').replaceWith(box); } });
  out.querySelectorAll('.vs-card').forEach(d => d.ontoggle = () => d.open ? opened.add(d.dataset.lg) : opened.delete(d.dataset.lg));
  out.querySelectorAll('details[data-id]').forEach(d => d.ontoggle = () => d.open && !d.dataset.done && detail(d));
  patch();
}
let lastTop = '';
function topHtml() {
  const by = {};
  list.forEach(e => {
    const x = tipsOf(e); if (!x) return; const r = judge(e, x);
    ['res', 'combo', 'main', 'team', 'gg', 'ou', 'cards'].forEach(k => { const t = x[k]; if (t && t.v >= 65 && (!by[e.id] || t.v > by[e.id].t.v)) by[e.id] = { e, k, t, r: r[k] }; });
  });
  const top = Object.values(by).sort((a, b) => b.t.v - a.t.v).slice(0, 4);
  if (!top.length) return '';
  return `<div class="vs-top"><h2>A NAP TIPPJEI</h2>${top.map(({ e, k, t, r }) => `<button type="button" class="vs-tt" data-go="${esc(e.id)}"><span>${esc(hm(e.date))} ${esc(side(e, 'home').team.displayName)} – ${esc(side(e, 'away').team.displayName)}</span><b>${t.v}%</b><small>${KN[k]}: <em>${esc(t.full || t.txt)}</em>${r === true ? ' <span class="vs-res ok">✓ Bejött</span>' : r === false ? ' <span class="vs-res no">✗ Nem jött be</span>' : ''}</small></button>`).join('')}<p class="small" style="margin:8px 0 0">A legbiztosabb tippek a mai elemzésekből, meccsenként egy. Statisztikai becslés, nem garancia.</p></div>`;
}
function patch() {
  const th = topHtml(); if (th !== lastTop) { lastTop = th; topEl.innerHTML = th; }
  out.querySelectorAll('details[data-id]').forEach(d => {
    const e = byId[d.dataset.id]; if (!e) return;
    const sm = d.firstElementChild, h = sumHtml(e);
    if (shtml.get(sm) !== h) { sm.innerHTML = h; shtml.set(sm, h); }
    d.classList.toggle('goal', (flash[e.id] || 0) > Date.now());
    if (d.open && d.dataset.done) livePanel(d, e);
  });
}
const setH = (el, h) => { if (el && el.innerHTML !== h) el.innerHTML = h; };

// ---------- modell ----------
const games = (events, id, before) => events.filter(e => status(e).type.completed && e.date < before)
  .sort((a, b) => b.date.localeCompare(a.date)).flatMap(e => {
    const cs = e.competitions[0].competitors, me = cs.find(c => String(c.team.id) === String(id));
    if (!me) return [];
    const op = cs.find(c => c !== me);
    return [{ id: e.id, date: e.date, home: me.homeAway === 'home', op: op.team.displayName, gf: goals(me), ga: goals(op) }];
  });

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
  ].map(([name, f, min, grp, res]) => {
    const mp = 100 * cells.filter(c => f(c.i, c.j)).reduce((s, c) => s + c.p, 0);
    const ep = 50 * (rate(hs, x => f(x.gf, x.ga)) + rate(as, x => f(x.ga, x.gf)));
    return { name, f, min, mp, ep, grp, res };
  });
  const norm = rows[0].ep + rows[1].ep + rows[2].ep; rows.slice(0, 3).forEach(r => r.ep *= 100 / norm);
  rows.forEach(r => {
    r.v = Math.min(97, Math.max(2, Math.round(.7 * r.mp + .3 * r.ep)));
    r.gap = Math.abs(r.mp - r.ep) > 20; r.low = r.gap || n < 5;
    r.st = !r.min ? 'tájékoztató' : r.gap ? 'modell–tapasztalat eltérés' : r.low ? 'alacsony bizonyosság' : r.v >= r.min ? 'megfelel' : 'nem éri el';
  });
  const top3 = rows.slice(0, 3), diff = 100 - top3.reduce((s, r) => s + r.v, 0);
  top3.reduce((a, b) => b.v > a.v ? b : a).v += diff;
  const best = grp => {
    const cand = rows.filter(r => !!r.grp === grp && !r.res && r.st === 'megfelel').sort((a, b) => (b.v - b.min) - (a.v - a.min));
    return cand.filter(r => (cand[0].v - cand[0].min) - (r.v - r.min) <= 2).sort((a, b) => b.v - a.v)[0];
  };
  const wins = rows.filter(r => /^(Hazai győzelem|Vendéggyőzelem)/.test(r.name) && r.st === 'megfelel').sort((a, b) => b.v - a.v);
  const resTip = wins[0] && wins[0].v >= 55 ? wins[0] : rows.filter(r => r.res === 1 && r.st === 'megfelel' && !/^Döntetlen/.test(r.name)).sort((a, b) => (b.v - b.min) - (a.v - a.min))[0];
  const grpC = n => /nyer \+/.test(n) ? 0 : /^GG/.test(n) ? 1 : 2;
  const comboTip = rows.filter(r => r.res === 2 && r.st === 'megfelel').sort((a, b) => grpC(a.name) - grpC(b.name) || b.v - a.v)[0];
  const pickOf = names => rows.filter(r => names.includes(r.name) && r.st === 'megfelel').sort((a, b) => (b.v - b.min) - (a.v - a.min))[0];
  return { p, lh, la, cells, rows, tip: best(false), teamTip: best(true), resTip, comboTip, ggTip: pickOf(['BTTS igen', 'BTTS nem']), ouTip: pickOf(['Több mint 2,5 gól', 'Kevesebb mint 2,5 gól']), n, nh: hs[0].length, na: as[0].length };
}

const cache = {};
const schedule = (slug, id) => cache[slug + id] ||= get(`${slug}/teams/${id}/schedule`).then(d => d.events || []).catch(x => { delete cache[slug + id]; throw x; });
async function leagueEvents(slug, ids) {
  const found = {};
  const pull = async l => (await Promise.allSettled(l.map(id => schedule(slug, id)))).forEach(r => (r.value || []).forEach(x => found[x.id] = x));
  await pull(ids);
  const others = new Set(Object.values(found).flatMap(x => x.competitions[0].competitors.map(c => String(c.team.id))));
  await pull([...others].filter(id => !ids.includes(id)).slice(0, 40));
  return Object.values(found);
}
const pc = v => Math.round(v) + '%';
const done_ = {};
const analyze = e => done_[e.id] ||= (async () => {
  const cs = [side(e, 'home'), side(e, 'away')];
  const sch = await Promise.all(cs.map(c => schedule('all', c.team.id)));
  const slug = e.slug || sch[0].find(x => String(x.league?.id) === e.lid)?.league?.slug;
  if (!slug) return {};
  const all = await leagueEvents(slug, cs.map(c => String(c.team.id)));
  const done = all.filter(x => status(x).type.completed && x.date < e.date);
  const [H, A] = cs.map(c => games(all, c.team.id, e.date));
  if (done.length < 20 || H.length < 5 || A.length < 5) return { slug, H, A, all };
  const avg = w => done.reduce((t, x) => t + goals(side(x, w)), 0) / done.length;
  return { slug, H, A, all, m: model(H, A, avg('home'), avg('away')) };
})().catch(x => { delete done_[e.id]; throw x; });

// ---------- jegyzőkönyv (summary) ----------
// st: a meccs állapota most. Befejezett meccs jegyzőkönyve örökre gyorsítótárban marad, egyébként csak ttl ideig.
const sums = {};
const summary = (slug, id, st = 'post', ttl = 0) => {
  const c = sums[id];
  if (c && (st === 'post' ? c.fin : Date.now() - c.t < ttl)) return c.p;
  const p = get(`${slug}/summary?event=${id}`); sums[id] = { t: Date.now(), p, fin: st === 'post' };
  p.catch(() => { if (sums[id]?.p === p) delete sums[id]; });
  return p;
};
const num = v => (v == null || v === '' ? NaN : Number(v));
const stat = (t, k) => { const z = t?.statistics?.find(s => s.name === k); return z ? num(z.displayValue ?? z.value) : NaN; };

// ---------- játékvezető ----------
const isRef = x => /^\s*referee\s*$/i.test(x.position?.name || '') || /^\s*referee\s*$/i.test(x.position?.displayName || '');
function refOf(s) {
  const o = [...(s?.gameInfo?.officials || []), ...(s?.header?.competitions?.[0]?.officials || []), ...(s?.officials || [])];
  const role = x => `${x.position?.name || ''} ${x.position?.displayName || ''}`;
  const bad = /assistant|video|\bvar\b|fourth|4th|linesm|reserve|goal/i;
  const r = o.find(isRef) || o.find(x => /referee|center|centre|main|head/i.test(role(x)) && !bad.test(role(x))) || o.find(x => x.order === 1 && !bad.test(role(x))) || (o.every(x => !role(x).trim()) ? o[0] : null);
  return r?.displayName || r?.fullName || '';
}
const refFromEvent = e => { const o = e.competitions?.[0]?.officials || []; const r = o.find(isRef) || o.find(x => x.order === 1); return r?.displayName || r?.fullName || ''; };
// tartalék forrás: az ESPN core API hivatalos személyek listája
async function refCore(slug, e) {
  try {
    const l = await get(`leagues/${slug}/events/${e.id}/competitions/${e.id}/officials?lang=en&region=us`, CORE);
    let first = '';
    for (const it of (l.items || []).slice(0, 6)) {
      const o = it.$ref ? await fetch(it.$ref.replace('http://', 'https://')).then(r => r.json()).catch(() => null) : it; if (!o) continue;
      let pos = o.position?.displayName || o.position?.name || '';
      if (!pos && o.position?.$ref) pos = (await fetch(o.position.$ref.replace('http://', 'https://')).then(r => r.json()).catch(() => ({}))).displayName || '';
      const nm = o.fullName || o.displayName || ''; if (!first && o.order === 1) first = nm;
      if (/^\s*referee\s*$/i.test(pos) && nm) return nm;
    }
    return first;
  } catch { return ''; }
}
async function getRef(e, slug) {
  const x = E[e.id] ||= {}; if (x.refName) return x.refName;
  const st = status(e).type.state, gap = st === 'pre' ? 12e4 : 6e5;
  if (x.refT && Date.now() - x.refT < gap) return '';
  x.refT = Date.now();
  const sm = await summary(slug, e.id, st, 1000).catch(() => null);
  let rn = refOf(sm) || refFromEvent(e);
  if (!rn && st !== 'post') rn = await refCore(slug, e);
  if (rn) x.refName = rn;
  return rn || '';
}

// lapok és szögletek egy meccsről, egy csapat szemszögéből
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

// bírónkénti sárgalap-átlag; a böngésző megjegyzi, így minden látogatással pontosabb
const refAgg = {}, aggSeen = new Set();
const refKey = (slug, name) => `${slug}|${String(name).trim().toLowerCase()}`;
try { const z = JSON.parse(store.get('refagg') || 'null'); if (z) { Object.assign(refAgg, z.agg || {}); (z.seen || []).forEach(i => aggSeen.add(i)); } } catch { }
let saveT = 0;
const saveAgg = () => { clearTimeout(saveT); saveT = setTimeout(() => store.set('refagg', JSON.stringify({ agg: refAgg, seen: [...aggSeen].slice(-6000) })), 2500); };
function noteRef(slug, id, s) {
  const rn = refOf(s); if (!rn || aggSeen.has(String(id))) return;
  const ts = s?.boxscore?.teams || []; if (ts.length < 2) return;
  const c = cardsOf(s, ts[0].team?.id), y = c.me.y + c.op.y; if (isNaN(y)) return;
  aggSeen.add(String(id)); const z = refAgg[refKey(slug, rn)] ||= { n: 0, y: 0 }; z.n++; z.y += y; saveAgg();
}
// ha a játékvezetőnek kevés meccse van a mintában, a liga legutóbbi lejátszott meccseit átnézi
const refScan = {};
const ensureRef = (slug, all, name) => refScan[refKey(slug, name)] ||= (async () => {
  const k = refKey(slug, name); if ((refAgg[k]?.n || 0) >= 6) return;
  const comp = all.filter(x => status(x).type.completed).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 90);
  for (let i = 0; i < comp.length && (refAgg[k]?.n || 0) < 6; i += 8)
    await Promise.allSettled(comp.slice(i, i + 8).map(x => summary(slug, x.id).then(s => noteRef(slug, x.id, s))));
})();

// ---------- kezdőcsapat ----------
const rosterOf = (s, id, ha) => {
  const R = (s?.rosters || []).find(x => String(x.team?.id) === String(id)) || (s?.rosters || []).find(x => x.homeAway === ha);
  if (!R) return null;
  const starters = (R.roster || []).filter(p => p.starter).map(p => ({
    id: String(p.athlete?.id ?? p.athlete?.displayName), name: p.athlete?.displayName || p.athlete?.shortName || '?',
    num: p.jersey ?? p.athlete?.jersey ?? '', pos: p.position?.abbreviation || '', place: Number(p.formationPlace) || 99,
    img: (p.athlete?.headshot?.href || (p.athlete?.id ? `https://a.espncdn.com/i/headshots/soccer/players/full/${p.athlete.id}.png` : '')).replace('http://', 'https://')
  }));
  return { formation: R.formation || '', starters };
};
// sor (0 kapus … 5 csatár) a poszt rövidítéséből
const lvl = a => {
  a = String(a || '').toUpperCase();
  if (a === 'G' || a === 'GK') return 0;
  if (/^(DM|CDM)/.test(a)) return 2;
  if (/^(CD|CB|SW|LB|RB|LWB|RWB|D)/.test(a)) return 1;
  if (/^(AM|CAM|SS)/.test(a)) return 4;
  if (/^(CM|LM|RM|M)/.test(a)) return 3;
  return 5;
};
// 0 bal szélső … 4 jobb szélső
const lat = a => { a = String(a || '').toUpperCase(); return /^(LB|LWB|LM|LW|LF)$/.test(a) ? 0 : /-L$/.test(a) ? 1 : /^(RB|RWB|RM|RW|RF)$/.test(a) ? 4 : /-R$/.test(a) ? 3 : 2; };

function predict(sumList, id, ha) {
  const hist = sumList.map(s => rosterOf(s, id, ha)).filter(x => x && x.starters.length === 11);
  if (!hist.length) return null;
  const pool = new Map();
  hist.forEach((h, i) => h.starters.forEach(p => { const o = pool.get(p.id) || { p, s: 0, n: 0 }; o.s += hist.length - i; o.n++; pool.set(p.id, o); }));
  const lines = {}; hist[0].starters.forEach(p => { const l = lvl(p.pos); lines[l] = (lines[l] || 0) + 1; });
  const all = [...pool.values()].sort((a, b) => b.s - a.s || b.n - a.n), pick = [];
  Object.entries(lines).forEach(([l, n]) => pick.push(...all.filter(o => lvl(o.p.pos) === +l).slice(0, n)));
  all.forEach(o => { if (pick.length < 11 && !pick.includes(o)) pick.push(o); });
  return { formation: hist[0].formation, n: hist.length, starters: pick.map(o => ({ ...o.p, place: 99, freq: `${o.n}/${hist.length}` })) };
}
// sorokba rendezés: 1) a felállás (pl. 4-2-3-1) + formationPlace, 2) posztok, 3) biztos 4-4-2 tartalék – soha nem lehet minden játékos egy sorban
function layout(starters, formation) {
  const st = starters.slice(0, 11), N = st.length;
  const side_ = rows => rows.map(r => [...r].sort((a, b) => lat(a.pos) - lat(b.pos) || a.place - b.place));
  const fm = String(formation || '').split('-').map(Number).filter(n => n > 0);
  const okRows = rows => rows.length >= 3 && rows.length <= 7 && rows.every(r => r.length >= 1 && r.length <= 6) && rows[0].length === 1;
  const sorted = [...st].sort((a, b) => a.place - b.place);
  if (N === 11 && fm.length >= 2 && fm.reduce((a, b) => a + b, 0) === 10 && st.every(p => p.place < 99) && new Set(st.map(p => p.place)).size === 11) {
    const rows = []; let k = 0; [1, ...fm].forEach(n => { rows.push(sorted.slice(k, k + n)); k += n; });
    if (okRows(rows) && (!st.some(p => lvl(p.pos) === 0 && p.pos) || lvl(rows[0][0].pos) === 0 || !rows[0][0].pos)) return side_(rows);
  }
  if (st.every(p => p.pos)) {
    const g = {}; st.forEach(p => (g[lvl(p.pos)] ||= []).push(p));
    const rows = Object.keys(g).sort((a, b) => a - b).map(k => g[k]);
    if (okRows(rows)) return side_(rows);
  }
  // tartalék: kapus elöl, a többiek poszt (vagy sorszám) szerint 4-4-2-be
  const gk = st.find(p => lvl(p.pos) === 0 && p.pos) || sorted[0];
  const rest = st.filter(p => p !== gk).sort((a, b) => (a.pos && b.pos ? lvl(a.pos) - lvl(b.pos) : 0) || a.place - b.place);
  const cut = [4, 4, 2]; if (rest.length !== 10) { const rows = [[gk]]; for (let i = 0; i < rest.length; i += 4) rows.push(rest.slice(i, i + 4)); return side_(rows); }
  const rows = [[gk]]; let k = 0; cut.forEach(n => { rows.push(rest.slice(k, k + n)); k += n; });
  return side_(rows);
}
const short = n => { const p = String(n).trim().split(/\s+/), s = p.length > 1 ? p.slice(1).join(' ') : p[0]; return s.length > 10 ? s.slice(0, 9) + '…' : s; };
const HOMEC = '#5cc8ff', AWAYC = '#f0b429', HGK = '#b794f6', AGK = '#fb7185';

// fektetett pálya: a hazai balra, a vendég jobbra; a játékosok a saját kapujuktól "futnak ki" a helyükre
const PW = 640, PH = 400;
let pid = 0;
function pitch(rowsH, rowsA, fh, fa) {
  const g = [], cid = 'vsClip' + (++pid);
  const put = (rows, home, col, gcol) => rows.forEach((row, r) => {
    const t = rows.length > 1 ? r / (rows.length - 1) : 0, x0 = home ? 44 : PW - 44, x = home ? 44 + 238 * t : PW - 44 - 238 * t;
    row.forEach((p, c) => {
      let y = 34 + (PH - 68) * (c + .5) / row.length; if (!home) y = PH - y;
      const gk = r === 0, fill = gk ? gcol : col, d = r * 150 + c * 50 + (home ? 0 : 70);
      const im = p.img ? `<image href="${esc(p.img)}" x="-22" y="-22" width="44" height="44" preserveAspectRatio="xMidYMin slice" clip-path="url(#${cid})" onerror="var g=this.parentNode;g.querySelectorAll('.bd').forEach(function(z){z.remove()});var n=g.querySelector('.bn');if(n)n.removeAttribute('display');this.remove()"/>` : '';
      const bdg = p.img && String(p.num) !== '' ? `<g class="bd"><circle cx="14" cy="14" r="8.5" fill="${fill}" stroke="#04101f" stroke-width="1.6"/><text x="14" y="17.8" text-anchor="middle" font-size="10.5" font-weight="800" fill="#04101f">${esc(p.num)}</text></g>` : '';
      g.push(`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="vs-pl" style="--dx:${(x0 - x).toFixed(0)}px;--d:${d}ms"><title>${esc(p.name)}${p.freq ? ` (${p.freq} meccsen kezdő)` : ''}</title>
<circle class="ring" r="19" stroke="${fill}"/><circle class="dot" r="19" fill="${fill}" stroke="#04101f" stroke-width="2.2"/>${im}<circle r="19" fill="none" stroke="${fill}" stroke-width="3"/>${bdg}<text class="bn"${p.img ? ' display="none"' : ''} y="5.4" text-anchor="middle" font-size="15" font-weight="800" fill="#04101f">${esc(p.num)}</text>
<text class="nm" y="37" text-anchor="middle" font-size="14.5" font-weight="700" fill="#fff" stroke="#04101f" stroke-width="3.6" paint-order="stroke" stroke-linejoin="round">${esc(short(p.name))}</text></g></g>`);
    });
  });
  put(rowsH, true, HOMEC, HGK); put(rowsA, false, AWAYC, AGK);
  const ln = 'class="ln" fill="none" stroke="#fff" stroke-opacity=".42" stroke-width="2"';
  const bands = Array.from({ length: 10 }, (_, k) => `<rect class="grass" style="--b:${k}" x="${10 + k * 62}" y="10" width="62" height="380" fill="${k % 2 ? '#14532d' : '#166534'}"/>`).join('');
  const lab = (t, x, col) => t ? `<text x="${x}" y="27" text-anchor="middle" font-size="12" font-weight="800" fill="${col}" fill-opacity=".9">${esc(t)}</text>` : '';
  return `<div class="vs-pw"><svg class="vs-pitch" viewBox="0 0 ${PW} ${PH}" role="img" aria-label="Kezdőcsapatok a pályán"><defs><clipPath id="${cid}"><circle r="19"/></clipPath></defs><rect width="${PW}" height="${PH}" fill="#0c3b1f"/>${bands}
<rect ${ln} x="10" y="10" width="620" height="380"/><line ${ln} x1="320" y1="10" x2="320" y2="390"/><circle ${ln} cx="320" cy="200" r="46"/><circle cx="320" cy="200" r="3" fill="#fff" fill-opacity=".6"/>
<rect ${ln} x="10" y="95" width="104" height="210"/><rect ${ln} x="10" y="148" width="38" height="104"/><rect ${ln} x="526" y="95" width="104" height="210"/><rect ${ln} x="592" y="148" width="38" height="104"/>
<rect ${ln} x="2" y="172" width="8" height="56"/><rect ${ln} x="630" y="172" width="8" height="56"/>
${lab(fh, 80, HOMEC)}${lab(fa, 560, AWAYC)}
<g class="vs-ball"><circle cx="320" cy="200" r="7" fill="#fff" stroke="#111" stroke-width="1.5"/><path d="M320 195l4 3-1.5 5h-5l-1.5-5z" fill="#111"/></g>
${g.join('')}</svg></div>`;
}

async function lineupHtml(e, c) {
  const slug = c.r?.slug || e.slug; if (!slug) throw new Error('nincs bajnoki adat');
  const st = status(e).type.state, ids = [String(side(e, 'home').team.id), String(side(e, 'away').team.id)], ha = ['home', 'away'];
  const sm = await summary(slug, e.id, st, st === 'pre' ? 12e4 : 15e3).catch(() => null);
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
  const note = all ? 'A kezdőcsapatok hivatalosak.' : `Nem hivatalos: ${n ? `a csapatok utolsó ${n} bajnoki meccsének kezdőjéből számolva` : 'becslés'}. Sérülést és eltiltást nem tartalmaz, a hivatalos kezdő jellemzően 1 órával a kezdés előtt jelenik meg, és magától frissül.`;
  const team = (x, i, col) => `<span><i style="background:${col}"></i>${esc(nm[i])} <em>${esc(x?.formation || '')}</em></span>`;
  return `<div class="vs-lu-hd">${tag}</div><div class="vs-lu-t">${team(L[0], 0, HOMEC)}${team(L[1], 1, AWAYC)}</div>${pitch(rows[0], rows[1], L[0]?.formation, L[1]?.formation)}<p class="small">${note}</p>`;
}

// ---------- lapok és szögletek ----------
let ccv = 0;
const fl = n => String(n).replace('.', ',');
// P(X > line), ha X ~ Poisson(l)
const poisOver = (l, line) => { let c = 0, t = Math.exp(-l); for (let k = 0; k <= Math.floor(line); k++) { c += t; t *= l / (k + 1); } return 1 - c; };
// a liga bírói sárgalap-átlaga (a böngésző által már megismert bírók összesítéséből)
const lgRefAvg = slug => { let n = 0, y = 0; Object.entries(refAgg).forEach(([k, z]) => { if (k.startsWith(slug + '|')) { n += z.n; y += z.y; } }); return n >= 10 ? { avg: y / n, n } : null; };
async function cardsCorners(e, r, refName) {
  const { slug, H, A } = r;
  if (!slug) return { html: '<p>A pontos adat nem elérhető. NINCS TIPP.</p>', v: ++ccv };
  const ids = [side(e, 'home'), side(e, 'away')].map(c => String(c.team.id));
  // csapatonként: 6 saját pályán (hazai / vendég) játszott meccs + 4 a másik típusból
  const rows = await Promise.all([[H, true], [A, false]].map(async ([g, home], i) => {
    const pick = [...g.filter(x => x.home === home).slice(0, 6), ...g.filter(x => x.home !== home).slice(0, 4)];
    const res = await Promise.allSettled(pick.map(async x => {
      const s = await summary(slug, x.id), c = cardsOf(s, ids[i]); noteRef(slug, x.id, s);
      return { split: x.home === home, y: c.me.y, tot: c.me.y + c.op.y, own: pts(c.me), cards: pts(c.me) + pts(c.op), won: c.me.w, lost: c.op.w, ctot: c.me.w + c.op.w };
    }));
    return res.flatMap(z => z.value ? [z.value] : []);
  }));
  if (refName) await ensureRef(slug, r.all || [], refName).catch(() => { });
  const avg = (m, k) => { const v = m.map(x => x[k]).filter(n => !isNaN(n)); return v.length >= 3 ? v.reduce((t, n) => t + n, 0) / v.length : NaN; };
  const f = n => isNaN(n) ? 'nem elérhető' : n.toFixed(1);
  const [h, a] = rows, both = [...h, ...a];
  const hs = h.filter(x => x.split), as = a.filter(x => x.split);   // szögletekhez: az összes ilyen meccs
  const hs5 = hs.slice(0, 5), as5 = as.slice(0, 5);                  // lapokhoz: utolsó 5 hazai / utolsó 5 vendég meccs
  const line = (name, x, y) => `<div class="vs-xg"><div><strong>${f(x)}</strong>${name}, hazai otthon</div><div><strong>${f(y)}</strong>${name}, vendég idegenben</div></div>`;
  const chips = (m, k, thr) => `<div class="vs-chips">${m.slice(0, 5).map(x => isNaN(x[k]) ? '<span>–</span>' : `<span${x[k] >= thr ? ' class="hi"' : ''}>${x[k]}</span>`).join('') || '<span>–</span>'}</div>`;
  const hitTxt = (m, k, ls) => { const v = m.filter(x => !isNaN(x[k])); return v.length ? ls.map(l => `${fl(l)} felett: ${v.filter(x => x[k] > l).length}/${v.length}`).join(', ') : 'nincs adat'; };

  // játékvezető: saját átlag, ennek híján a liga bírói átlaga
  const ag = refName ? refAgg[refKey(slug, refName)] : null, auto = ag && ag.n >= 3 ? ag.y / ag.n : NaN;
  const lg = lgRefAvg(slug), lgS = avg(both, 'tot');
  const lgTxt = lg ? `A liga bírói átlaga: ${lg.avg.toFixed(1)} sárga / meccs (${lg.n} meccs alapján).` : !isNaN(lgS) ? `A két csapat meccsein az átlag: ${lgS.toFixed(1)} sárga / meccs.` : '';
  const refTxt = !isNaN(auto) ? `Játékvezető: ${refName}, átlaga ${ag.n} meccs alapján ${auto.toFixed(1)} sárga / meccs. ${lgTxt}`
    : refName ? `Játékvezető: ${refName}. Az adatait gyűjtjük${ag ? `, eddig ${ag.n} meccs van meg` : ''}. ${lgTxt} Addig a becslés a csapatok és a liga átlagára épül.`
    : `Játékvezető: még nincs kijelölve (az ESPN a meccs előtt pár órával közli, és magától megjelenik). ${lgTxt}`;

  // várható sárga lapok: a csapatok saját sárgái + a meccsek összes sárgája, a bíró átlagával keverve
  const yel = [avg(hs5, 'y'), avg(as5, 'y')], tots = [avg(hs5, 'tot'), avg(as5, 'tot')];
  let Ey = (yel[0] + yel[1]) / 2 + (tots[0] + tots[1]) / 4;
  if (!isNaN(Ey)) { if (!isNaN(auto)) Ey = .5 * auto + .5 * Ey; else if (lg) Ey = .8 * Ey + .2 * lg.avg; }
  const known = [...hs5, ...as5].map(x => x.tot).filter(n => !isNaN(n));
  const cand = [], LINES = [2.5, 3.5, 4.5, 5.5];
  if (!isNaN(Ey)) LINES.forEach(L => {
    const po = poisOver(Ey, L), ho = known.length >= 6 ? known.filter(n => n > L).length / known.length : NaN;
    [['over', po, ho, 'Több mint'], ['under', 1 - po, 1 - ho, 'Kevesebb mint']].forEach(([dir, pm, he, nm]) => {
      const v = Math.round(100 * (isNaN(he) ? pm : .65 * pm + .35 * he));
      cand.push({ dir, line: L, v, name: `${nm} ${fl(L)} sárga lap`, txt: `${nm} ${fl(L)} sárga lap`, gap: !isNaN(he) && Math.abs(pm - he) > .25 });
    });
  });
  const okC = cand.filter(c => !c.gap && c.v >= 62);
  const bestO = okC.filter(c => c.dir === 'over').sort((x, y) => y.line - x.line)[0], bestU = okC.filter(c => c.dir === 'under').sort((x, y) => x.line - y.line)[0];
  const yTip = known.length >= 6 ? [bestO, bestU].filter(Boolean).sort((x, y) => y.v - x.v)[0] || null : null;

  // szöglet (változatlan modell)
  const w = [avg(hs, 'won'), avg(as, 'won')];
  const model_ = (w[0] + avg(hs, 'lost') + w[1] + avg(as, 'lost')) / 2;
  const half = (avg(both, 'won') + avg(both, 'lost')) / 2;
  const adj = w[0] > half && w[1] > half ? .5 : w[0] < half && w[1] < half ? -1 : 0;
  const C = .7 * model_ + .3 * (avg(h.slice(0, 5), 'won') + avg(h.slice(0, 5), 'lost') + avg(a.slice(0, 5), 'won') + avg(a.slice(0, 5), 'lost')) / 2 + adj;
  const knownC = [...hs, ...as].map(x => x.ctot).filter(n => !isNaN(n)), candC = [];
  if (!isNaN(C)) [7.5, 8.5, 9.5].forEach(L => {
    const po = poisOver(C, L), ho = knownC.length >= 8 ? knownC.filter(n => n > L).length / knownC.length : NaN;
    [['over', po, ho, 'Több mint'], ['under', 1 - po, 1 - ho, 'Kevesebb mint']].forEach(([dir, pm, he, nm]) => {
      candC.push({ dir, line: L, v: Math.round(100 * (isNaN(he) ? pm * .85 : .5 * pm + .5 * he)), name: `${nm} ${fl(L)} szöglet`, gap: !isNaN(he) && Math.abs(pm - he) > .25 });
    });
  });
  const okCC = candC.filter(c => !c.gap && c.v >= 62), bO = okCC.filter(c => c.dir === 'over').sort((x, y) => y.line - x.line)[0], bU = okCC.filter(c => c.dir === 'under').sort((x, y) => x.line - y.line)[0];
  const cTip = knownC.length >= 8 ? [bO, bU].filter(Boolean).sort((x, y) => y.v - x.v)[0] || null : null;
  const tip = (title, key, ok, pick, val, unit) => `<div class="vs-tip${ok ? '' : ' no'}"><b>${title}: ${isNaN(val) ? 'NINCS TIPP, nincs adat' : ok ? pick : 'NINCS TIPP'}<span data-res="${key}"></span></b>Várható ${unit}: ${f(val)}</div>`;
  const hn = esc(side(e, 'home').team.displayName), an = esc(side(e, 'away').team.displayName);
  const yTipHtml = `<div class="vs-tip${yTip ? '' : ' no'}"><b>SÁRGALAP FŐTIPP: ${isNaN(Ey) ? 'NINCS TIPP, nincs adat' : yTip ? `${yTip.txt}, ${yTip.v}%` : 'NINCS TIPP'}<span data-res="cards"></span></b>Várható sárga lap a meccsen: ${f(Ey)}</div>`;
  const html = `<p class="small" style="margin:0 0 10px">${esc(refTxt)}</p>
    <h3>Sárga lapok</h3>${line('sárga lap / meccs (utolsó 5)', ...yel)}
    <div class="vs-2"><div><small class="small">${hn}, utolsó 5 hazai meccsén kapott sárga</small>${chips(hs5, 'y', 3)}<small class="small">${hitTxt(hs5, 'y', [1.5, 2.5, 3.5])}</small></div>
    <div><small class="small">${an}, utolsó 5 vendég meccsén kapott sárga</small>${chips(as5, 'y', 3)}<small class="small">${hitTxt(as5, 'y', [1.5, 2.5, 3.5])}</small></div></div>
    <div class="vs-2"><div><small class="small">${hn} hazai meccsei, mindkét csapat sárgái együtt</small>${chips(hs5, 'tot', 5)}<small class="small">${hitTxt(hs5, 'tot', [2.5, 3.5, 4.5, 5.5])}</small></div>
    <div><small class="small">${an} vendég meccsei, mindkét csapat sárgái együtt</small>${chips(as5, 'tot', 5)}<small class="small">${hitTxt(as5, 'tot', [2.5, 3.5, 4.5, 5.5])}</small></div></div>
    ${yTipHtml}
    ${okC.length ? `<h3>Sárga lap over / under</h3>${okC.sort((a, b) => a.line - b.line).map(c => bar(c.name, c.v, true)).join('')}` : ''}
    <h3>Szögletek</h3>${line('kiharcolt szöglet', ...w)}<div class="vs-tip${cTip ? '' : ' no'}"><b>SZÖGLET FŐTIPP: ${isNaN(C) ? 'NINCS TIPP, nincs adat' : cTip ? `${cTip.name}, ${cTip.v}%` : 'NINCS TIPP'}<span data-res="corners"></span></b>Várható szöglet a meccsen: ${f(C)}</div>
    ${okCC.length ? okCC.sort((a, b) => a.line - b.line).map(c => bar(c.name, c.v, true)).join('') : ''}
    <div class="vs-act" data-act></div>
    <p class="small">${h.length + a.length} bajnoki meccs alapján. A sárga lap becslés a két csapat utolsó 5 saját pályán játszott meccsét, a bíró átlagát és a liga átlagát keveri; csak a 62%-os küszöböt elérő sorok látszanak. Statisztikai becslés, nem garancia.</p>`;
  return { html, yTip, cornerTip: cTip, E: Ey, C, auto, n: ag?.n || 0, v: ++ccv };
}

// ---------- tippek kiértékelése (automatikus) ----------
const E = {}, gsP = {}, evP = {};
const tn = (n, hn, an) => n.replace(/^Hazai/, hn).replace(/^Vendég/, an);
const goalsStage = e => gsP[e.id] ||= (async () => {
  const x = E[e.id] ||= {}, r = x.r = await analyze(e);
  const hn = side(e, 'home').team.displayName, an = side(e, 'away').team.displayName;
  if (r.m?.tip) x.main = { txt: r.m.tip.name, short: shG(r.m.tip.name), v: r.m.tip.v, f: r.m.tip.f };
  if (r.m?.comboTip) { const t = r.m.comboTip; x.combo = { txt: tn(t.name, hn, an), short: shC(t.name), full: tn(t.name, hn, an).replace(/Több mint ([\d,]+) gól/, 'több mint $1 gól').replace(/Kevesebb mint ([\d,]+) gól/, 'kevesebb mint $1 gól'), v: t.v, f: t.f }; }
  if (r.m?.resTip) { const t = r.m.resTip; x.res = { txt: t.name, short: RESS[t.name] || t.name, full: RESF(t.name, hn, an), v: t.v, f: t.f }; }
  if (r.m?.teamTip) x.team = { txt: tn(r.m.teamTip.name, hn, an), short: shT(r.m.teamTip.name), v: r.m.teamTip.v, f: r.m.teamTip.f };
  if (r.m?.ggTip) { const g = r.m.ggTip, yes = g.name === 'BTTS igen'; x.gg = { txt: yes ? 'GG' : 'NG', short: yes ? 'GG' : 'NG', full: yes ? 'GG – mindkét csapat szerez gólt' : 'NG – nem szerez mindkét csapat gólt', v: g.v, f: g.f }; }
  if (r.m?.ouTip) { const g = r.m.ouTip; x.ou = { txt: /^Több/.test(g.name) ? 'Over' : 'Under', short: shG(g.name), full: g.name, v: g.v, f: g.f }; }
  x.ready = true; return x;
})().catch(err => { delete gsP[e.id]; throw err; });

async function ccFor(e) {
  const x = await goalsStage(e); if (!x.r?.slug) return null;
  if (x.cc) return x.cc;
  const rn = await getRef(e, x.r.slug);
  x.cc = await cardsCorners(e, x.r, x.refName || rn);
  x.cards = x.cc.yTip ? { txt: x.cc.yTip.txt, short: `Lap ${x.cc.yTip.dir === 'over' ? 'Over' : 'Under'} ${fl(x.cc.yTip.line)}`, v: x.cc.yTip.v, line: x.cc.yTip.line, dir: x.cc.yTip.dir } : null;
  x.corners = x.cc.cornerTip ? { txt: x.cc.cornerTip.name, short: `Szöglet ${x.cc.cornerTip.dir === 'over' ? 'Over' : 'Under'} ${fl(x.cc.cornerTip.line)}`, v: x.cc.cornerTip.v, line: x.cc.cornerTip.line, dir: x.cc.cornerTip.dir } : null;
  return x.cc;
}
async function settle(e) {
  const x = E[e.id]; if (!x || !isFinal(e) || x.fin) return;
  const slug = x.r?.slug || e.slug; if (!slug) return;
  x.finT = Date.now(); x.finN = (x.finN || 0) + 1;
  const sm = await summary(slug, e.id, 'post').catch(() => null); if (!sm) return;
  const hid = String(side(e, 'home').team.id), aid = String(side(e, 'away').team.id), c = cardsOf(sm, hid);
  if (isNaN(c.me.y) && isNaN(c.me.w)) return;
  x.fin = { cards: pts(c.me) + pts(c.op), corners: c.me.w + c.op.w, y: c.me.y + c.op.y, r: (c.me.r || 0) + (c.op.r || 0), cnt: { [hid]: { y: c.me.y || 0, r: c.me.r || 0 }, [aid]: { y: c.op.y || 0, r: c.op.r || 0 } } };
  const v = judge(e, x), o = {};
  KINDS.forEach(([k]) => { if (x[k]) o[k] = { txt: x[k].txt, short: x[k].short, full: x[k].full, v: x[k].v, ok: v[k] }; });
  if (Object.values(o).every(z => z.ok !== undefined)) { store.set('res.' + e.id, JSON.stringify(o)); delete savedC[e.id]; }
}
const evaluate = e => evP[e.id] ||= (async () => {
  const x = await goalsStage(e); patch();
  await ccFor(e).catch(() => { }); patch();
  await settle(e); patch(); return x;
})().catch(err => { delete evP[e.id]; throw err; });

function watchRef(e) {
  const x = E[e.id]; if (!x?.ready || x.refName || x.refBusy || !x.r?.slug || isFinal(e)) return;
  if (Date.parse(e.date) - Date.now() > 72 * 36e5) return;
  x.refBusy = 1;
  getRef(e, x.r.slug).then(async rn => { if (rn) { x.cc = null; await ccFor(e).catch(() => { }); patch(); } }).finally(() => x.refBusy = 0);
}
let scanning = false, again = false;
async function scan() {
  if (scanning) { again = true; return; } scanning = true;
  try {
    do {
      again = false;
      const rank = e => { const s = status(e).type.state, k = SCANS.indexOf(e.slug); return (k < 0 ? 20 : k < MAINS.length ? 0 : 10) + (s === 'post' ? 0 : s === 'in' ? 1 : 2); };
      const todo = list.filter(e => e.slug && !evP[e.id] && !(isFinal(e) && saved(e.id))).sort((a, b) => rank(a) - rank(b)).slice(0, 150);
      let i = 0;
      await Promise.all([0, 1, 2, 3].map(async () => { while (i < todo.length) { try { await evaluate(todo[i++]); } catch { } } }));
      for (const e of list) {
        const x = E[e.id]; if (!x?.ready) continue;
        if (isFinal(e) && !x.fin && (x.finN || 0) < 4 && Date.now() - (x.finT || 0) > 6e4) { await settle(e).catch(() => { }); patch(); }
        watchRef(e);
      }
    } while (again);
  } finally { scanning = false; }
}

// ---------- részletező panel ----------
const stLabel = s => s === 'pre' ? 'Kezdés előtt' : s === 'in' ? 'Élő' : 'Befejezett';
const resHtml = (e, k) => { const v = judge(e, tipsOf(e))[k]; return v === true ? '<span class="vs-res ok">✓ Bejött</span>' : v === false ? '<span class="vs-res no">✗ Nem jött be</span>' : ''; };
const actHtml = e => { const f = isFinal(e) && E[e.id]?.fin; return f ? `Tényleges: ${isNaN(f.y) ? '?' : f.y} sárga, ${isNaN(f.r) ? '?' : f.r} piros lap, ${isNaN(f.corners) ? '?' : f.corners} szöglet` : ''; };
function refCell(e) {
  const x = E[e.id] || {}; if (!x.refName) return '<span class="none">Még nincs kijelölve, magától megjelenik</span>';
  const c = x.cc, av = c && !isNaN(c.auto) ? `<small class="vs-ravg">Ø ${c.auto.toFixed(1)} sárga / meccs (${c.n} meccs)</small>` : '';
  return `${esc(x.refName)}${av}`;
}
function livePanel(d, e) {
  const st = status(e).type.state, h = side(e, 'home'), a = side(e, 'away'), x = E[e.id] || {};
  setH(d.querySelector('[data-sc]'), st === 'pre' ? hm(e.date) : goals(h) + ' : ' + goals(a));
  const pl = d.querySelector('[data-pill]'); if (pl) { pl.className = 'vs-pill ' + st; setH(pl, stLabel(st)); }
  d.querySelectorAll('[data-res]').forEach(s => setH(s, resHtml(e, s.dataset.res)));
  setH(d.querySelector('[data-act]'), actHtml(e));
  setH(d.querySelector('[data-refcell]'), refCell(e));
  const cb = d.querySelector('[data-cards]'); if (cb && x.cc && cb.dataset.v !== String(x.cc.v) && !cb.hidden !== undefined && cb.innerHTML) { cb.innerHTML = x.cc.html; cb.dataset.v = x.cc.v; }
  if (!isFinal(e)) watchRef(e); else evaluate(e).catch(() => { });
}
async function detail(el) {
  const e = byId[el.dataset.id], box = el.querySelector('.vs-d');
  const h = side(e, 'home'), a = side(e, 'away'), hn = esc(h.team.displayName), an = esc(a.team.displayName), st = status(e).type.state;
  try {
    const x = await goalsStage(e), r = x.r, m = r.m;
    if (r.slug) getRef(e, r.slug).then(() => patch());
    evaluate(e).catch(() => { });
    const ven = e.competitions[0].venue, venue = ven?.fullName ? `${ven.fullName}${ven.address?.city ? ', ' + ven.address.city : ''}` : '';
    const logo = z => z.team.logo ? `<img src="${esc(z.team.logo)}" alt="">` : '';
    const head = `<div class="vs-hd"><div class="vs-hd-top"><span>${esc(e.lg)}</span><span class="vs-pill ${st}" data-pill>${stLabel(st)}</span></div>
      <div class="vs-head"><div>${logo(h)}${hn}</div><strong data-sc>${st === 'pre' ? hm(e.date) : goals(h) + ' : ' + goals(a)}</strong><div>${logo(a)}${an}</div></div>
      <div class="vs-meta"><div><small>Kezdés</small><span>${day(e.date)} ${hm(e.date)}</span></div>
      <div><small>Játékvezető</small><span data-refcell>${refCell(e)}</span></div>
      <div><small>Helyszín</small><span class="${venue ? '' : 'none'}">${venue ? esc(venue) : 'Nincs adat'}</span></div></div></div>`;
    let goal = '<p>Nincs elég bajnoki adat az esélyek számításához.</p>', team = goal;
    if (m) {
      const fit = m.cells.filter(z => !m.tip || m.tip.f(z.i, z.j)); let pk = fit.slice(0, 4);
      const big = fit.find(z => z.i + z.j >= 4 && !pk.includes(z)); if (big && m.lh + m.la >= 2.9) pk = [...pk.slice(0, 3), big];
      const two = pk.map(z => `${z.i}–${z.j} (${pc(z.p * 100)})`).join(', ');
      const gg = m.ggTip, ou = m.ouTip, pv = n => m.rows.find(z => z.name === n).v;
      const rs = m.resTip, resBox = `<div class="vs-tip${rs ? '' : ' no'}"><b>EREDMÉNY FŐTIPP: ${rs ? RESF(rs.name, hn, an) + ', ' + rs.v + '%' : 'Nincs ajánlott tipp'}<span data-res="res"></span></b>Esély: ${hn} ${pv('Hazai győzelem (1)')}%, döntetlen ${pv('Döntetlen (X)')}%, ${an} ${pv('Vendéggyőzelem (2)')}%</div>`;
      const cbt = m.comboTip, comboBox = `<div class="vs-tip${cbt ? '' : ' no'}"><b>KOMBI FŐTIPP: ${cbt ? tn(cbt.name, hn, an) + ', ' + cbt.v + '%' : 'Nincs ajánlott tipp'}<span data-res="combo"></span></b>Két feltétel együtt; csak akkor ad tippet, ha a modell és a csapatok tapasztalata is eléri a küszöböt.</div>`;
      const extra = resBox + comboBox + `<div class="vs-2"><div class="vs-tip${gg ? '' : ' no'}"><b>GG / NG FŐTIPP: ${gg ? (gg.name === 'BTTS igen' ? 'GG, mindkét csapat szerez gólt' : 'NG, nem szerez mindkét csapat gólt') + ', ' + gg.v + '%' : 'Nincs ajánlott tipp'}<span data-res="gg"></span></b>GG esélye: ${pv('BTTS igen')}%</div>
      <div class="vs-tip${ou ? '' : ' no'}"><b>2,5 GÓL FŐTIPP: ${ou ? ou.name + ', ' + ou.v + '%' : 'Nincs ajánlott tipp'}<span data-res="ou"></span></b>Több mint 2,5 gól esélye: ${pv('Több mint 2,5 gól')}%</div></div>`;
      goal = `<div class="vs-tip${m.tip ? '' : ' no'}"><b>FŐTIPP: ${m.tip ? `${m.tip.name}, ${m.tip.v}%` : 'Nincs ajánlott tipp'}<span data-res="main"></span></b>Legvalószínűbb eredmények: ${two}</div>${extra}
      <div class="vs-xg"><div><strong>${m.lh.toFixed(2)}</strong>${hn} várható gól</div><div><strong>${m.la.toFixed(2)}</strong>${an} várható gól</div></div>
      <h3>Fontos adatok</h3>${keyStats(hn, an, r.H.filter(z => z.home), r.A.filter(z => !z.home))}<h3>Esélyek</h3>${(() => { const ok = m.rows.filter(z => !z.grp && z.st === 'megfelel').sort((a, b) => b.v - a.v).slice(0, 8), sh = ok.length ? ok : m.rows.filter(z => z.min && !z.grp && !z.res).sort((a, b) => b.v - a.v).slice(0, 3); return sh.map(z => bar(tn(z.name, hn, an), z.v, z.st === 'megfelel')).join(''); })()}
      <p class="small">Csak a küszöböt elérő tippek látszanak. Minta: ${m.nh} hazai és ${m.na} idegenbeli meccs. Statisztikai becslés, nem garancia.</p>`;
      team = teamGoals(m, hn, an, r);
    }
    const form = r.H ? `<div class="vs-l">${five(hn + ' otthon', r.H.filter(z => z.home))}${five(an + ' idegenben', r.A.filter(z => !z.home))}</div>` : '<p>Nincs adat.</p>';
    const tabs = [['g', 'Gólok'], ['t', 'Csapatgól'], ['f', 'Forma'], ['c', 'Lapok és szögletek'], ['k', 'Kezdő 11']];
    el.dataset.done = 1;
    box.innerHTML = `${head}<div class="vs-tabs" role="tablist">${tabs.map(([k, n], i) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${!i}">${n}</button>`).join('')}</div>
    <div data-p="g">${goal}</div><div data-p="t" hidden>${team}</div><div data-p="f" hidden>${form}</div>
    <div data-p="c" hidden><div data-cards></div></div><div data-p="k" hidden></div>`;
    livePanel(el, e);
  } catch (z) { box.textContent = `Az elemzés adatai most nem tölthetők be (hiba: ${z.message}). Zárd be, és nyisd ki újra.`; }
}
const bar = (name, v, ok) => `<div class="vs-m${ok ? ' ok' : ''}"><span>${name}</span><b>${v}%</b><i><u style="width:${v}%"></u></i></div>`;

// csapatgól fül: főtipp + csapatonkénti esélyek (nincs szükség külső promptra)
function teamGoals(m, hn, an, r) {
  const pr = f => 100 * m.cells.filter(c => f(c.i, c.j)).reduce((s, c) => s + c.p, 0);
  const rw = n => m.rows.find(z => z.name === n);
  const bl = (n, xg, names, extra) => `<div><div class="vs-xg" style="grid-template-columns:1fr"><div><strong>${xg.toFixed(2)}</strong>${n} várható gól</div></div>${names.map(k => { const z = rw(k); return bar(k.replace(/^(Hazai|Vendég)/, n), z.v, z.st === 'megfelel'); }).join('')}${extra.map(([t, v]) => bar(t, Math.round(v))).join('')}</div>`;
  const tip = m.teamTip;
  return `<div class="vs-tip${tip ? '' : ' no'}"><b>CSAPATGÓL FŐTIPP: ${tip ? `${tn(tip.name, hn, an)}, ${tip.v}%` : 'Nincs ajánlott tipp'}<span data-res="team"></span></b>${tip ? 'A modell és a csapatok tapasztalata egyaránt eléri a küszöböt.' : 'Egyik csapatgól piac sem éri el a küszöböt.'}</div>
  <div class="vs-2">${bl(hn, m.lh, ['Hazai 1+ gól', 'Hazai 2+ gól', 'Hazai legfeljebb 1 gól', 'Hazai legfeljebb 2 gól'], [['3+ gólt szerez', pr(i => i > 2)], ['Nem szerez gólt', pr(i => i === 0)], ['Nem kap gólt', pr((i, j) => j === 0)]])}
  ${bl(an, m.la, ['Vendég 1+ gól', 'Vendég 2+ gól', 'Vendég legfeljebb 1 gól', 'Vendég legfeljebb 2 gól'], [['3+ gólt szerez', pr((i, j) => j > 2)], ['Nem szerez gólt', pr((i, j) => j === 0)], ['Nem kap gólt', pr(i => i === 0)]])}</div>
  <h3>Gólstatisztika</h3>${goalStats(hn, an, r.H.filter(z => z.home), r.A.filter(z => !z.home))}
  <p class="small">A zöld sorok érik el a küszöböt. Esélyek a modell eredményeloszlásából; a hazai csapat az otthoni, a vendég az idegenbeli meccsei alapján szerepel.</p>`;
}
function goalStats(hn, an, h, a) {
  const share = (m, f) => m.length ? Math.round(m.filter(f).length / m.length * 100) + '%' : '–';
  const avg = (m, k) => m.length ? (m.reduce((t, z) => t + z[k], 0) / m.length).toFixed(2) : '–';
  return statTable(hn, an, h, a, [['Lőtt gól / meccs', m => avg(m, 'gf')], ['Gólt szerzett', m => share(m, z => z.gf > 0)], ['2+ gólt szerzett', m => share(m, z => z.gf > 1)], ['Kapott gól / meccs', m => avg(m, 'ga')], ['Kapott gól nélkül', m => share(m, z => !z.ga)]]);
}
function statTable(hn, an, h, a, rows) {
  return `<table style="width:100%;border-collapse:collapse;font-size:.84rem;text-align:center"><tr><th style="padding:6px 0">${hn}<br><small>otthon, ${h.length} meccs</small></th><th></th><th>${an}<br><small>idegenben, ${a.length} meccs</small></th></tr>${rows.map(([n, f]) => `<tr style="border-top:1px solid var(--line)"><td style="padding:8px 0"><b>${f(h)}</b></td><td style="color:var(--soft)">${n}</td><td><b>${f(a)}</b></td></tr>`).join('')}</table>`;
}
function five(title, g) {
  const m = g.slice(0, 5), sum = k => m.reduce((t, x) => t + x[k], 0);
  return `<div><h3>${title}</h3>${m.map(x => { const r = x.gf > x.ga ? ['W', 'GY'] : x.gf < x.ga ? ['L', 'V'] : ['D', 'D']; return `<p><span>${day(x.date).slice(5)} ${esc(x.op)}</span><b class="${r[0]}">${r[1]} ${x.gf}:${x.ga}</b></p>`; }).join('') || '<p>Nincs adat.</p>'}<p><span>Rúgott / kapott (${m.length} meccs)</span><b>${sum('gf')} / ${sum('ga')}</b></p></div>`;
}
function keyStats(hn, an, h, a) {
  const share = (m, f) => m.length ? Math.round(m.filter(f).length / m.length * 100) + '%' : '–';
  const avg = (m, k) => m.length ? (m.reduce((t, x) => t + x[k], 0) / m.length).toFixed(2) : '–';
  return statTable(hn, an, h, a, [['Lőtt gól / meccs', m => avg(m, 'gf')], ['Kapott gól / meccs', m => avg(m, 'ga')], ['Győzelem', m => share(m, x => x.gf > x.ga)],
    ['2,5 gól felett', m => share(m, x => x.gf + x.ga > 2)], ['Mindkét csapat gólt szerzett', m => share(m, x => x.gf && x.ga)], ['Kapott gól nélkül', m => share(m, x => !x.ga)]]);
}

async function showCards(el) {
  const e = byId[el.dataset.id], box = el.querySelector('[data-cards]');
  if (!box.innerHTML) box.innerHTML = '<p class="small">Meccsstatisztikák letöltése, ez néhány másodpercig tart…</p>';
  try {
    const cc = await ccFor(e);
    box.innerHTML = cc ? cc.html : '<p>A pontos adat nem elérhető. NINCS TIPP.</p>'; box.dataset.v = cc?.v || '';
    livePanel(el, e);
  } catch (x) { box.innerHTML = `<p>Nem sikerült (${esc(x.message)}).</p>`; }
}
async function showLineup(el) {
  const e = byId[el.dataset.id], box = el.querySelector('[data-p="k"]'), c = ctx[e.id] ||= {};
  const draw_ = () => { box.innerHTML = c.lu; };
  c.r = E[e.id]?.r || c.r;
  if (c.lu && (c.official || (status(e).type.state !== 'pre' && c.lu) && Date.now() - c.luT < 6e4 || Date.now() - c.luT < 18e4)) { draw_(); return; }
  box.innerHTML = '<p class="small">Kezdőcsapatok betöltése…</p>';
  try { c.lu = await lineupHtml(e, c); c.luT = Date.now(); draw_(); }
  catch (x) { box.innerHTML = `<p>Nem sikerült betölteni a kezdőcsapatot (${esc(x.message)}).</p>`; }
}
const ctx = {};

root.onclick = async ev => {
  const b = ev.target.closest('button'); if (!b) return;
  if (b.dataset.go) {
    const d = out.querySelector(`details[data-id="${CSS.escape(b.dataset.go)}"]`);
    if (d) { const c = d.closest('.vs-card'); if (c) c.open = true; d.open = true; d.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    return;
  }
  if (b.dataset.tab) {
    const el = b.closest('details[data-id]');
    el.querySelectorAll('[data-tab]').forEach(t => t.setAttribute('aria-selected', t === b));
    el.querySelectorAll('[data-p]').forEach(p => p.hidden = p.dataset.p !== b.dataset.tab);
    if (b.dataset.tab === 'c') showCards(el);
    if (b.dataset.tab === 'k') showLineup(el);
  } else if (b.dataset.d) { offset = +b.dataset.d; load(); }
  else if (b.dataset.v) { view = b.dataset.v; press(); draw(true); }
};
q.oninput = () => draw(true);
setInterval(tick, 1000);
load();
