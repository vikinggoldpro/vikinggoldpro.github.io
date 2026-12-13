// VikingStats – élő adatok az ESPN nyilvános (nem hivatalos) felületéről
const API = 'https://site.api.espn.com/apis/site/v2/sports/soccer/all';
const root = document.getElementById('vs');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const day = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Europe/Budapest' });
const hm = d => new Date(d).toLocaleTimeString('hu-HU', { timeZone: 'Europe/Budapest', hour: '2-digit', minute: '2-digit' });
const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); };
const goals = c => Number(c.score?.value ?? c.score?.displayValue ?? c.score);
const side = (e, h) => e.competitions[0].competitors.find(c => c.homeAway === h);
const state = e => (e.status || e.competitions[0].status).type;
let offset = 0, view = 'pre', list = [], req = 0;

root.innerHTML = `<h1>VikingStats</h1><p class="small">Meccsek, eredmények és várható gól becslés. Magyar idő szerint.</p>
<div class="vs-bar">${[['d', -1, 'Tegnap'], ['d', 0, 'Ma'], ['d', 1, 'Holnap']].map(([, v, l]) => `<button data-d="${v}">${l}</button>`).join('')}</div>
<div class="vs-bar"><button data-v="pre">Meccsek</button><button data-v="post">Eredmények</button></div>
<input id="vsq" type="search" placeholder="Keresés csapatra vagy bajnokságra" aria-label="Keresés"><div id="vsl"></div>`;
const out = document.getElementById('vsl'), q = document.getElementById('vsq');
const press = () => root.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.d ? +b.dataset.d === offset : b.dataset.v === view));

async function load() {
  const id = ++req, t = Date.now() + offset * 864e5;
  press(); out.innerHTML = '<p class="small">Betöltés…</p>';
  try {
    // az ESPN amerikai naptár szerint listáz, ezért két napot kérünk le
    const data = await Promise.all([t - 864e5, t].map(x => get(`${API}/scoreboard?dates=${day(x).replaceAll('-', '')}&limit=900`)));
    if (id !== req) return;
    const lg = {}, ev = {};
    data.forEach(d => { (d.leagues || []).forEach(l => lg[l.id] = l.name); (d.events || []).forEach(e => ev[e.id] = e); });
    list = Object.values(ev).filter(e => day(e.date) === day(t)).sort((a, b) => a.date.localeCompare(b.date));
    list.forEach(e => e.lg = lg[e.uid?.match(/l:(\d+)/)?.[1]] || (e.season?.slug || 'Egyéb').replaceAll('-', ' '));
    draw();
  } catch { if (id === req) out.innerHTML = '<p>Az adatok most nem tölthetők be. Frissítsd az oldalt kicsit később.</p>'; }
}

function draw() {
  const s = q.value.toLowerCase(), groups = {};
  list.filter(e => (view === 'post' ? state(e).state === 'post' : state(e).state !== 'post') && `${e.name} ${e.lg}`.toLowerCase().includes(s))
    .forEach(e => (groups[e.lg] ||= []).push(e));
  out.innerHTML = Object.entries(groups).map(([name, ev]) => `<h2>${esc(name)}</h2>` + ev.map(e => {
    const h = side(e, 'home'), a = side(e, 'away'), st = state(e);
    return `<details data-id="${esc(e.id)}"><summary><time>${st.state === 'in' ? 'ÉLŐ' : hm(e.date)}</time><b>${esc(h.team.displayName)}</b><span class="sc">${st.state === 'pre' ? '–' : goals(h) + ' : ' + goals(a)}</span><b>${esc(a.team.displayName)}</b></summary><div class="vs-d">Számolás…</div></details>`;
  }).join('')).join('') || '<p class="small">Nincs ilyen meccs ezen a napon.</p>';
  out.querySelectorAll('details').forEach(d => d.ontoggle = () => d.open && !d.dataset.done && detail(d));
}

async function last7(teamId, before) {
  const d = await get(`${API}/teams/${teamId}/schedule`);
  return (d.events || []).filter(e => state(e).completed && e.date < before)
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7).map(e => {
      const me = e.competitions[0].competitors.find(c => String(c.team.id) === String(teamId));
      const op = e.competitions[0].competitors.find(c => c !== me);
      return { date: day(e.date).slice(5), op: op.team.displayName, gf: goals(me), ga: goals(op) };
    }).filter(m => !isNaN(m.gf) && !isNaN(m.ga));
}

const pois = (k, l) => { let p = Math.exp(-l); for (let i = 1; i <= k; i++) p *= l / i; return p; };

async function detail(el) {
  const e = list.find(x => x.id === el.dataset.id), box = el.querySelector('.vs-d');
  const h = side(e, 'home'), a = side(e, 'away');
  try {
    const [H, A] = await Promise.all([last7(h.team.id, e.date), last7(a.team.id, e.date)]);
    el.dataset.done = 1;
    const avg = (m, k) => m.reduce((s, x) => s + x[k], 0) / m.length;
    let top = '<p>Kevés a korábbi meccs a becsléshez.</p>';
    if (H.length >= 5 && A.length >= 5) {
      const xh = (avg(H, 'gf') + avg(A, 'ga')) / 2, xa = (avg(A, 'gf') + avg(H, 'ga')) / 2;
      let w = 0, x = 0, l = 0, over = 0, both = 0, best = [0, ''];
      for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
        const p = pois(i, xh) * pois(j, xa);
        if (i > j) w += p; else if (i < j) l += p; else x += p;
        if (i + j > 2) over += p;
        if (i && j) both += p;
        if (p > best[0]) best = [p, `${i} : ${j}`];
      }
      const n = w + x + l, pc = v => Math.round(v / n * 100) + '%';
      top = `<div class="vs-xg"><div><strong>${xh.toFixed(2)}</strong>hazai várható gól</div><div><strong>${xa.toFixed(2)}</strong>vendég várható gól</div></div>
      <div class="vs-p"><i style="width:${pc(w)};background:var(--gold)"></i><i style="width:${pc(x)};background:var(--mu2)"></i><i style="width:${pc(l)};background:var(--gold2)"></i></div>
      <p>Hazai ${pc(w)}, döntetlen ${pc(x)}, vendég ${pc(l)}<br>2,5 gól felett ${pc(over)}, mindkét csapat szerez gólt ${pc(both)}, legvalószínűbb eredmény ${best[1]}</p>
      <p class="small">Becslés az utolsó meccsek gólátlagaiból (Poisson-modell). Nem veszi figyelembe a sérülteket és az ellenfelek erejét, és nem garancia.</p>`;
    }
    box.innerHTML = top + `<div class="vs-l">${[[h, H], [a, A]].map(([c, m]) => `<div><h3>${esc(c.team.displayName)}: utolsó ${m.length}</h3>${m.map(x => `<p><span>${x.date} ${esc(x.op)}</span><b>${x.gf > x.ga ? 'Gy' : x.gf < x.ga ? 'V' : 'D'} ${x.gf}:${x.ga}</b></p>`).join('')}</div>`).join('')}</div>`;
  } catch { box.textContent = 'A korábbi meccsek most nem tölthetők be. Zárd be, és nyisd ki újra.'; }
}

root.onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.d) { offset = +b.dataset.d; load(); } else { view = b.dataset.v; press(); draw(); }
};
q.oninput = draw;
load();
