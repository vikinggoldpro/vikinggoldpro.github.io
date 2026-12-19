// SpartansStats – meccslista és modellelemzés (adat: ESPN nem hivatalos felülete)
const BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer/';
const CORE = 'https://sports.core.api.espn.com/v2/sports/soccer/';
const LIVE_MS = 8000;   // (már a liveEvery() dönti el: élő meccsnél 8 mp, telefonon 15 mp, különben 30 mp)
const root = document.getElementById('vs');
const LITE = matchMedia('(max-width:900px), (hover:none) and (pointer:coarse)').matches;   // telefon: kevesebb háttérmunka
const FB = window.vgStats;   // app.js adja át, csak jogosultnak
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
let offset = 0, view = 'all', list = [], byId = {}, req = 0;
const store = { get: k => { try { return localStorage.getItem('vs.' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('vs.' + k, v); } catch { } } };

document.head.insertAdjacentHTML('beforeend', `<style>
#vs{--card:rgba(14,28,64,.88);--line:rgba(140,180,255,.17);--soft:#a9bde0;--acc:#4da3ff;--gld:#ffb454;--ok:#34d399;max-width:760px;font-variant-numeric:tabular-nums}
#vs h1{font-size:2rem;margin:0}#vs h3{font-size:.9rem;margin:20px 0 8px;color:#ebeae9}
#vs .vs-bar{display:flex;gap:6px;margin:12px 0}#vs .vs-bar button{flex:1;min-width:0;padding:9px 4px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--soft);font:600 .84rem Inter,sans-serif;cursor:pointer}
#vs .vs-bar button[aria-pressed=true]{background:#fff;border-color:#fff;color:#080a1e}
#vs input{width:100%;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:11px 14px;color:#f7f6f6;font:inherit}
#vs .vs-top{margin:14px 0 6px;border:1px solid var(--gld);border-radius:16px;padding:14px;background:linear-gradient(180deg,rgba(59,140,255,.16),rgba(14,28,64,.88) 75%);box-shadow:0 0 0 1px rgba(59,140,255,.25),0 14px 34px rgba(0,0,10,.4)}
#vs .vs-top h2{margin:0 0 10px;font:800 1.05rem Sora,Inter,sans-serif;color:var(--gld);letter-spacing:.04em}
#vs .vs-tt{display:grid;grid-template-columns:1fr auto;gap:2px 10px;width:100%;text-align:left;margin:6px 0;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:rgba(10,22,52,.55);color:#f7f6f6;font:600 .86rem Inter,sans-serif;cursor:pointer}
#vs .vs-tt small{grid-column:1;color:var(--soft);font-weight:600;font-size:.74rem}
#vs .vs-tt b{grid-row:1/span 2;grid-column:2;align-self:center;font:800 1.2rem Sora,Inter,sans-serif;color:var(--gld)}
#vs .vs-tt em{font-style:normal;color:var(--acc);font-weight:700}
#vs .vs-card{margin:10px 0;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--card);box-shadow:0 12px 30px rgba(0,0,10,.35)}
#vs .vs-card>summary{display:flex;justify-content:space-between;padding:11px 14px;font-weight:700;font-size:.84rem;text-transform:capitalize;cursor:pointer;background:rgba(150,185,255,.07)}
#vs .vs-card>summary small{color:var(--soft)}#vs details{border:0}
#vs .vs-card details{border-top:1px solid var(--line)}
#vs .vs-card details>summary{display:grid;grid-template-columns:48px 1fr 24px;gap:5px 12px;padding:12px 14px;cursor:pointer;list-style:none;font-size:.92rem}
#vs .vs-card details>summary:hover,#vs .vs-card details[open]>summary{background:rgba(59,140,255,.07)}
#vs .vs-t{grid-row:span 2;align-self:center;text-align:center;font-size:.8rem;color:var(--soft);border-right:1px solid var(--line);padding-right:8px}
#vs .vs-n{display:flex;align-items:center;gap:6px;min-width:0}#vs .vs-n img{width:18px;height:18px;margin-right:4px}
#vs .vs-s{text-align:right;font-weight:800}#vs .live{color:#ffa347;font-weight:700}
.vs-dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:#ffa347;margin-right:4px;vertical-align:middle;animation:vsBlink 1s infinite}@keyframes vsBlink{50%{opacity:.2}}
.vs-cd{display:inline-grid;place-items:center;min-width:13px;height:18px;padding:0 2px;border-radius:3px;font:800 .66rem/1 Inter,sans-serif;font-style:normal;box-shadow:0 1px 3px rgba(0,0,10,.5);margin-left:2px;flex:0 0 auto}
.vs-cd.y{background:#facc15;color:#1b1500}.vs-cd.r{background:#ef4444;color:#fff}
.vs-bd{grid-column:2/-1;display:flex;flex-wrap:wrap;gap:5px;justify-content:flex-end;margin-top:2px}
.vs-ck{display:inline-flex;align-items:center;gap:5px;padding:2px 9px 2px 3px;border-radius:99px;font:700 .68rem Inter,sans-serif;border:1px solid var(--line);color:var(--soft);background:rgba(150,185,255,.08)}
.vs-ck i{width:15px;height:15px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:.62rem;line-height:1;background:#55524f;color:#fff}
.vs-ck i::before{content:'•'}
.vs-ck.ok{color:#34d399;border-color:rgba(52,211,153,.55);background:rgba(52,211,153,.12)}.vs-ck.ok i{background:#16a34a}.vs-ck.ok i::before{content:'✓'}
.vs-ck.no{color:#ffb56b;border-color:rgba(255,166,77,.55);background:rgba(255,166,77,.12)}.vs-ck.no i{background:#f59e0b}.vs-ck.no i::before{content:'✕'}
.vs-res{display:inline-block;margin-left:8px;font-size:.74rem;font-weight:800;padding:2px 9px;border-radius:99px}
.vs-res.ok{background:rgba(52,211,153,.16);color:#34d399}.vs-res.no{background:rgba(255,166,77,.16);color:#ffb56b}
#vs details.goal>summary{animation:vsg 1s infinite}@keyframes vsg{50%{background:#a05212}}@media(prefers-reduced-motion:reduce){#vs details.goal>summary{animation:none;background:#6d380d}}
#vs .vs-d{padding:14px;background:rgba(10,22,52,.62)}
.vs-hd{border:1px solid var(--line);border-radius:16px;background:linear-gradient(180deg,rgba(59,140,255,.10),rgba(14,28,64,.88) 70%);padding:14px 14px 12px}
.vs-hd-top{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:.76rem;color:var(--soft);margin-bottom:14px}
.vs-pill{font-weight:700;font-size:.7rem;padding:3px 10px;border-radius:99px;background:rgba(150,185,255,.14);color:#ebeae9;white-space:nowrap}
.vs-pill.in{background:#ffa347;color:#fff}.vs-pill.post{background:rgba(150,185,255,.1);color:var(--soft)}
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
.vs-m{display:grid;grid-template-columns:1fr 46px;gap:2px 10px;padding:7px 0;font-size:.84rem}.vs-m b{text-align:right}.vs-m i{grid-column:1/-1;height:4px;border-radius:4px;background:var(--line)}.vs-m u{display:block;height:4px;border-radius:4px;background:#7c7772}.vs-m.ok u{background:var(--ok)}.vs-m.ok b{color:var(--ok)}
.vs-l{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;font-size:.84rem}.vs-l p{display:flex;justify-content:space-between;gap:8px;margin:0;padding:7px 0;border-bottom:1px solid var(--line)}
.vs-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px}
.W{color:#22c55e}.L{color:#ffa64d}.D{color:#f59e0b}
.vs-chips{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0 2px}.vs-chips span{min-width:26px;text-align:center;padding:3px 7px;border-radius:8px;background:rgba(150,185,255,.1);font-size:.78rem;font-weight:700}
.vs-chips span.hi{background:rgba(245,158,11,.22);color:#fbbf24}
.vs-act{font-size:.82rem;color:#ebeae9;margin:6px 0}
.vs-lu-hd{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:10px}
.vs-tag{font-size:.74rem;font-weight:700;padding:4px 12px;border-radius:99px}.vs-tag.ok{background:rgba(52,211,153,.16);color:var(--ok)}.vs-tag.warn{background:rgba(59,140,255,.16);color:var(--gld)}
.vs-lu-t{display:flex;justify-content:space-between;gap:10px;font-size:.84rem;font-weight:700;margin-bottom:8px}.vs-lu-t span{display:flex;align-items:center;gap:7px;min-width:0}
.vs-lu-t i{width:10px;height:10px;border-radius:50%;flex:0 0 auto}.vs-lu-t em{font-style:normal;color:var(--soft);font-weight:600}
.vs-pw{overflow-x:auto;border-radius:14px;box-shadow:0 14px 34px rgba(0,0,10,.45);scrollbar-width:thin}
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
.vs-an{width:100%;margin:12px 0;padding:12px;border:0;border-radius:12px;background:var(--gld);color:#080a1e;font:800 .95rem Inter,sans-serif;cursor:pointer}
.vs-ev{display:grid;grid-template-columns:48px 22px 1fr;gap:8px;padding:8px 0;border-bottom:1px solid var(--line);font-size:.84rem}.vs-ev i{font-style:normal}.vs-ev small{display:block;color:var(--soft)}
.vs #vsm,#vsm{position:fixed;inset:0;margin:auto;height:fit-content;box-sizing:border-box;width:min(680px,100% - 20px);max-height:90dvh;overflow:auto;padding:0;border:1px solid rgba(59,140,255,.28);border-radius:20px;background:#0d1a38;color:#f7f6f6;box-shadow:0 30px 80px rgba(0,0,10,.65)}
#vsm::backdrop{background:rgba(4,5,19,.8);backdrop-filter:blur(5px)}
.vsm-top{position:sticky;top:0;z-index:2;padding:12px 16px 0;background:linear-gradient(180deg,#1a2d5c,#0e1c3d);border-bottom:1px solid var(--line)}
.vsm-lg{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px;font-size:.76rem;font-weight:600;color:var(--soft)}
#vsm [data-x]{margin-left:auto;width:32px;height:32px;flex:0 0 auto;border:1px solid var(--line);border-radius:50%;background:rgba(255,255,255,.06);color:#fff;cursor:pointer}
.vsm-top .vs-head img{width:44px;height:44px}.vsm-min{text-align:center;margin-top:4px;font-size:.78rem;color:var(--soft)}
#vsm .vs-tabs{margin:10px 0 0;border:0}.vsm-body{padding:14px 16px 20px;min-height:260px}
.vs-st{padding:10px 0}.vs-st p{display:grid;grid-template-columns:56px 1fr 56px;margin:0 0 6px;text-align:center;font-size:.82rem;color:var(--soft)}.vs-st p b{color:#fff;font-size:.95rem}.vs-st p b:first-child{text-align:left}.vs-st p b:last-child{text-align:right}
.vs-st div{display:flex;gap:4px;height:6px}.vs-st i{flex:1;display:flex;border-radius:6px;overflow:hidden;background:var(--line)}.vs-st i:first-child{justify-content:flex-end}.vs-st u{display:block;background:#4da3ff}.vs-st i+i u{background:#4da3ff}
.vs #vs,#vs{--card:linear-gradient(160deg,#16295a,#0e1c3d)}
#vs h1{font:800 2.3rem Sora,Inter,sans-serif;letter-spacing:-.03em;background:linear-gradient(95deg,#fff 35%,#4da3ff);-webkit-background-clip:text;background-clip:text;color:transparent}
#vs h3{font:700 .95rem Sora,Inter,sans-serif;text-align:center;margin:22px 0 10px}
#vs .vs-bar{padding:4px;gap:4px;border:1px solid var(--line);border-radius:14px;background:rgba(10,22,52,.8)}
#vs .vs-bar button{border:0;background:none}#vs .vs-bar button[aria-pressed=true]{background:linear-gradient(135deg,#5aa9ff,#1f6bff);color:#fff;box-shadow:0 4px 16px rgba(59,140,255,.35)}
#vs input{border-radius:14px;padding:13px 16px}#vs input:focus-visible,#vs button:focus-visible{outline:2px solid #4da3ff;outline-offset:2px}
#vs .vs-top{border-color:rgba(59,140,255,.55);border-radius:20px}#vs .vs-tt{border-radius:14px;padding:12px 14px;transition:border-color .2s}#vs .vs-tt:hover{border-color:var(--gld)}
#vs .vs-card{border-radius:18px;margin:14px 0}#vs .vs-card>summary{padding:14px 16px;font:700 .86rem Sora,Inter,sans-serif;border-left:3px solid var(--gld)}
#vs .vs-card>summary small{background:rgba(255,255,255,.08);border-radius:99px;padding:2px 10px}
#vs .vs-card details>summary{padding:14px 16px;row-gap:8px}#vs .vs-n img{width:22px;height:22px;object-fit:contain}#vs .vs-s{font:800 1.05rem Sora,Inter,sans-serif}
#vs .vs-d{padding:12px}.vs-hd{border-radius:18px;padding:16px;background:radial-gradient(circle at 0 0,rgba(59,140,255,.22),transparent 55%),radial-gradient(circle at 100% 0,rgba(59,140,255,.2),transparent 55%),#112448}
.vs-head strong{padding:4px 14px;border-radius:12px;background:rgba(0,0,10,.35);border:1px solid var(--line);white-space:nowrap}
.vs-an{padding:14px;border-radius:14px;background:linear-gradient(135deg,#5aa9ff,#1f6bff);box-shadow:0 8px 24px rgba(59,140,255,.3)}
.vs-ev{display:grid;grid-template-columns:1fr 54px 1fr;align-items:center;gap:8px;padding:4px 0;border:0}
.vs-ev>b{grid-column:2;grid-row:1;text-align:center;font-size:.74rem;padding:4px 0;border-radius:99px;background:#1a2d5c}
.vs-ev>div{grid-row:1;padding:8px 10px;border-radius:12px;background:var(--card);border:1px solid var(--line)}
.vs-ev.h>div{grid-column:1;text-align:right;border-right:3px solid #4da3ff}.vs-ev.a>div{grid-column:3;border-left:3px solid #4da3ff}
.vs-ev.n>div{grid-column:1/-1;grid-row:2;text-align:center;border-color:rgba(183,148,246,.5)}
#vsm .vs-tabs{gap:6px;padding-bottom:12px}#vsm .vs-tabs button{border:1px solid var(--line);border-radius:99px;padding:8px 14px}#vsm .vs-tabs button[aria-selected=true]{background:#fff;border-color:#fff;color:#080a1e}
.vs-tip,.vs-tip.no{display:flex;align-items:center;gap:14px;padding:14px;border-radius:16px;border:1px solid var(--line)}
.vs-tip:not(.no){border-color:rgba(59,140,255,.45)}.vs-tip small{display:block;font-size:.72rem;font-weight:700;color:var(--gld)}.vs-tip b{font:800 1.05rem Sora,Inter,sans-serif;margin:2px 0}.vs-tip em{display:block;font-style:normal;font-size:.76rem;color:var(--soft)}
.vs-ring{flex:0 0 62px;height:62px;display:grid;place-items:center;border-radius:50%;background:conic-gradient(#4da3ff calc(var(--v)*1%),rgba(150,185,255,.14) 0)}
.vs-ring>span{display:grid;place-items:center;width:50px;height:50px;border-radius:50%;background:#112448;font:800 .9rem Sora,Inter,sans-serif}
.vs-sc{display:grid;grid-template-columns:1fr 1fr;gap:10px;text-align:center}.vs-sc div{padding:14px 8px;border-radius:16px;border:1px solid var(--line);background:radial-gradient(circle at 50% 0,rgba(59,140,255,.22),transparent 70%),#112448}
.vs-sc div:first-child{border-color:var(--gld)}.vs-sc strong{display:block;font:800 2.2rem Sora,Inter,sans-serif}.vs-sc span{font-size:.82rem;font-weight:700;color:var(--gld)}
.vs-l>div{padding:4px 14px;border:1px solid var(--line);border-radius:16px;background:var(--card)}
.vs-st i{height:8px}.vs-st{padding:12px 0}
#vsm[open]{animation:vsIn .28s cubic-bezier(.2,.8,.2,1)}@keyframes vsIn{from{opacity:0;transform:translateY(18px) scale(.97)}}
#vsm{scrollbar-width:thin;border-color:rgba(59,140,255,.35)}
.vsm-top{padding-top:14px;background:repeating-linear-gradient(90deg,rgba(255,255,255,.028) 0 44px,transparent 44px 88px),radial-gradient(ellipse at 50% -30%,rgba(59,140,255,.35),transparent 70%),#0f1f45}
.vsm-top .vs-head img,.vs-hd .vs-head img{width:60px;height:60px;padding:8px;box-sizing:border-box;border-radius:50%;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14)}
.vsm-top .vs-head strong{font-size:2.2rem;color:#fff;box-shadow:inset 0 -3px 0 #4da3ff}
.vsm-min{margin-top:8px;font-weight:700}
#vs .vs-card details>summary{transition:background .2s,box-shadow .2s}#vs .vs-card details>summary:hover{box-shadow:inset 3px 0 0 #4da3ff}
#vs .vs-t{font-weight:700;color:#e3e2e1}#vs .vs-n{font-weight:600}
#vs table{border:1px solid var(--line);border-radius:16px;border-collapse:separate!important;overflow:hidden;background:var(--card);margin-top:10px}
#vs table td,#vs table th{padding:10px 8px!important;border-top:1px solid var(--line)}#vs table th{border:0;background:rgba(255,255,255,.04)}#vs table td:first-child,#vs table td:last-child{font:800 .95rem Sora,Inter,sans-serif}
.vs-l p{align-items:center}.vs-l p b.W,.vs-l p b.D,.vs-l p b.L{min-width:52px;text-align:center;padding:4px 8px;border-radius:8px;background:color-mix(in srgb,currentColor 16%,transparent)}
.vs-st{padding:12px 14px;margin-bottom:8px;border:1px solid var(--line);border-radius:14px;background:var(--card)}.vs-st u{transition:width .6s}
.vs-sc div{position:relative;box-shadow:0 10px 28px rgba(0,0,10,.35)}.vs-sc strong{font-size:2.5rem;letter-spacing:.02em}
.vs-ev>div{box-shadow:0 6px 16px rgba(0,0,10,.25)}
.vs-adm{padding:14px;border:1px dashed rgba(59,140,255,.5);border-radius:16px}
@media(max-width:480px){.vsm-top .vs-head img,.vs-hd .vs-head img{width:48px;height:48px}.vsm-top .vs-head strong{font-size:1.7rem}.vs-ev{grid-template-columns:1fr 44px 1fr;gap:5px;font-size:.78rem}}
@media(prefers-reduced-motion:reduce){#vsm[open]{animation:none}.vs-st u{transition:none}}
.vs-hist{background:var(--card)!important;color:#f7f6f6!important;border:1px solid var(--line)!important;box-shadow:none!important;margin-top:0}

/* ===== SpartansStats – kék design v5 ===== */
@property --p{syntax:'<number>';inherits:false;initial-value:0}
#vsbg{position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden;background:radial-gradient(1200px 700px at 10% -8%,#1c3c8f 0%,transparent 60%),radial-gradient(1000px 650px at 106% 6%,#0f62ad 0%,transparent 58%),linear-gradient(180deg,#081634 0%,#0b1f47 48%,#0a1a3b 100%)}
#vsbg i{position:absolute;border-radius:50%;will-change:transform}
#vsbg .o1{width:640px;height:640px;left:-170px;top:6%;background:radial-gradient(circle,rgba(56,140,255,.40),transparent 68%);animation:vsO1 26s ease-in-out infinite alternate}
#vsbg .o2{width:580px;height:580px;right:-150px;top:34%;background:radial-gradient(circle,rgba(34,211,238,.24),transparent 68%);animation:vsO2 32s ease-in-out infinite alternate}
#vsbg .o3{width:500px;height:500px;left:28%;bottom:-200px;background:radial-gradient(circle,rgba(255,180,84,.13),transparent 68%);animation:vsO3 38s ease-in-out infinite alternate}
#vsbg .gr{position:absolute;inset:-60px;background-image:linear-gradient(rgba(130,180,255,.055) 1px,transparent 1px),linear-gradient(90deg,rgba(130,180,255,.055) 1px,transparent 1px);background-size:56px 56px;-webkit-mask-image:radial-gradient(ellipse at 50% 18%,#000 18%,transparent 78%);mask-image:radial-gradient(ellipse at 50% 18%,#000 18%,transparent 78%);animation:vsGrid 40s linear infinite}
#vsbg svg{position:absolute;right:-9%;top:7%;width:780px;max-width:92vw;opacity:.10}
#vsbg svg .rg{transform-origin:200px 200px;animation:vsSpin 90s linear infinite}
#vsbg svg .pl{transform-origin:200px 200px;animation:vsPulse 6s ease-out infinite}
#vsbg .vg{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 38%,transparent 52%,rgba(3,8,24,.6) 100%)}
@keyframes vsO1{to{transform:translate(200px,140px) scale(1.18)}}@keyframes vsO2{to{transform:translate(-220px,-120px) scale(1.12)}}@keyframes vsO3{to{transform:translate(160px,-90px) scale(1.2)}}
@keyframes vsGrid{to{transform:translate(56px,56px)}}@keyframes vsSpin{to{transform:rotate(360deg)}}@keyframes vsPulse{0%{transform:scale(.5);opacity:0}25%{opacity:1}100%{transform:scale(1.25);opacity:0}}
@keyframes vsUp{from{opacity:0;transform:translateY(16px)}}@keyframes vsDrop{from{opacity:0;transform:translateY(-8px)}}
@keyframes vsGlow{50%{box-shadow:0 0 0 1px rgba(255,180,84,.4),0 14px 44px rgba(255,180,84,.18)}}
@keyframes vsSheen{0%,55%{transform:translateX(-130%)}100%{transform:translateX(130%)}}
@keyframes vsBar{from{transform:scaleX(0)}}@keyframes vsRing{from{--p:0}to{--p:var(--v)}}@keyframes vsShine{to{background-position:220% 0}}
#vs h1{background:linear-gradient(95deg,#fff 30%,#7db8ff 62%,#22d3ee 85%,#fff);background-size:220% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:vsShine 7s linear infinite}
#vs>p.small{color:#a9bde0}
.vs-cnt{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 4px}.vs-cnt:empty{display:none}
.vs-cnt span{display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:99px;font:700 .76rem Inter,sans-serif;color:#d6e4ff;background:rgba(80,140,255,.14);border:1px solid rgba(130,175,255,.28);backdrop-filter:blur(6px)}
.vs-cnt span.lv{color:#ffd9a8;background:rgba(255,150,40,.14);border-color:rgba(255,170,70,.45)}
#vs .vs-bar{background:rgba(12,28,66,.62);border-color:rgba(130,175,255,.22);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 10px 28px -14px rgba(2,8,28,.8)}
#vs .vs-bar button{transition:transform .18s,background .2s,color .2s;color:#b7c9ea}#vs .vs-bar button:hover{color:#fff;transform:translateY(-1px)}
#vs .vs-bar button[aria-pressed=true]{background:linear-gradient(135deg,#5aa9ff,#1f6bff);color:#fff;box-shadow:0 6px 20px rgba(45,120,255,.5),inset 0 1px 0 rgba(255,255,255,.35)}
#vs input{background:rgba(12,28,66,.7);border-color:rgba(130,175,255,.26);transition:border-color .2s,box-shadow .2s}#vs input:focus{border-color:#5aa9ff;box-shadow:0 0 0 3px rgba(77,163,255,.22)}
#vs .vs-card{background:linear-gradient(160deg,rgba(26,50,106,.78),rgba(12,28,64,.84));backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(130,175,255,.2);box-shadow:0 18px 40px -18px rgba(2,8,28,.85),inset 0 1px 0 rgba(255,255,255,.07);animation:vsUp .55s cubic-bezier(.2,.8,.2,1) both}
#vs .vs-card:nth-child(2){animation-delay:.05s}#vs .vs-card:nth-child(3){animation-delay:.1s}#vs .vs-card:nth-child(4){animation-delay:.15s}#vs .vs-card:nth-child(5){animation-delay:.2s}#vs .vs-card:nth-child(n+6){animation-delay:.25s}
#vs .vs-card>summary{background:linear-gradient(90deg,rgba(77,163,255,.20),rgba(77,163,255,.04));border-left:3px solid #4da3ff;color:#eaf2ff}
#vs .vs-card details>summary:hover,#vs .vs-card details[open]>summary{background:linear-gradient(90deg,rgba(77,163,255,.14),transparent)}
#vs .vs-card details[open]>.vs-d{animation:vsDrop .3s ease both}
#vs .vs-top{background:linear-gradient(180deg,rgba(255,180,84,.14),rgba(14,28,64,.9) 78%);border-color:rgba(255,180,84,.55);animation:vsGlow 4s ease-in-out infinite}
#vs .vs-top h2{color:#ffc978}#vs .vs-tt{background:rgba(10,22,52,.6);transition:transform .18s,border-color .2s}#vs .vs-tt:hover{transform:translateX(3px);border-color:#ffb454}#vs .vs-tt b{color:#ffc978}#vs .vs-tt em{color:#ffc978}
.vs-hd{background:radial-gradient(circle at 0 0,rgba(59,140,255,.30),transparent 55%),radial-gradient(circle at 100% 0,rgba(255,180,84,.16),transparent 55%),#102347;border-color:rgba(130,175,255,.25);box-shadow:0 14px 34px -16px rgba(2,8,28,.9)}
.vs-an{background:linear-gradient(135deg,#5aa9ff,#1f6bff);color:#fff;box-shadow:0 10px 26px rgba(45,120,255,.4),inset 0 1px 0 rgba(255,255,255,.3);transition:transform .18s,box-shadow .2s}.vs-an:hover{transform:translateY(-2px);box-shadow:0 14px 32px rgba(45,120,255,.55),inset 0 1px 0 rgba(255,255,255,.3)}
.vs-hist{background:rgba(20,40,90,.7)!important;color:#eaf2ff!important;border:1px solid rgba(130,175,255,.3)!important;box-shadow:none!important}.vs-hist:hover{border-color:#5aa9ff!important}
.vs-ring{background:conic-gradient(#4da3ff calc(var(--p)*1%),rgba(150,185,255,.16) 0);--p:var(--v);animation:vsRing 1.1s .15s cubic-bezier(.2,.8,.2,1) both;box-shadow:0 0 18px rgba(77,163,255,.28)}
.vs-ring>span{background:#0f2147}.vs-tip:not(.no){border-color:rgba(77,163,255,.5);background:linear-gradient(160deg,rgba(40,80,170,.35),rgba(12,28,64,.8))}.vs-tip small{color:#ffc978}
.vs-sc div{background:radial-gradient(circle at 50% 0,rgba(77,163,255,.32),transparent 70%),#112448}.vs-sc div:first-child{border-color:#4da3ff;box-shadow:0 0 24px rgba(77,163,255,.25)}.vs-sc span{color:#8fc4ff}
.vs-xg div,.vs-tip,.vs-l>div{background:linear-gradient(160deg,rgba(26,50,106,.6),rgba(12,28,64,.7))}.vs-xg strong{color:#7db8ff}
.vs-st u{background:linear-gradient(90deg,#3b8cff,#22d3ee);transform-origin:left;animation:vsBar .9s cubic-bezier(.2,.8,.2,1) both}.vs-st i:first-child u{transform-origin:right}.vs-st i+i u{background:linear-gradient(90deg,#ffb454,#ff8a1f)}
.vs-st{background:linear-gradient(160deg,rgba(26,50,106,.55),rgba(12,28,64,.7))}
.vs-ev>b{background:#1a2d5c;color:#cfe0ff}.vs-ev.h>div{border-right-color:#4da3ff}.vs-ev.a>div{border-left-color:#ffb454}
.vs-tag.warn{background:rgba(255,180,84,.16);color:#ffc978}
#vsm{background:linear-gradient(#0d1a38,#0d1a38) padding-box,linear-gradient(135deg,rgba(110,175,255,.85),rgba(110,175,255,.08) 38%,rgba(255,180,84,.5)) border-box;border:1px solid transparent;box-shadow:0 40px 100px rgba(1,6,24,.8),0 0 60px rgba(60,130,255,.18);border-radius:22px}
#vsm::backdrop{background:radial-gradient(circle at 50% 30%,rgba(30,70,160,.35),rgba(3,8,24,.86));backdrop-filter:blur(9px);-webkit-backdrop-filter:blur(9px)}
#vsm[open]{animation:vsIn .34s cubic-bezier(.2,.9,.2,1)}
.vsm-top{z-index:6;isolation:isolate;background-color:#0d1d42;overflow:hidden;background-image:repeating-linear-gradient(90deg,rgba(255,255,255,.03) 0 44px,transparent 44px 88px),radial-gradient(ellipse at 50% -30%,rgba(59,140,255,.5),transparent 70%),linear-gradient(180deg,#14295c,#0d1d42);border-bottom:1px solid rgba(130,175,255,.25);box-shadow:0 10px 24px -8px rgba(2,8,28,.9)}
.vsm-top::after{content:"";position:absolute;inset:0;background:linear-gradient(110deg,transparent 42%,rgba(255,255,255,.09) 50%,transparent 58%);transform:translateX(-130%);animation:vsSheen 6s ease-in-out infinite;pointer-events:none}
.vsm-top .vs-head strong{box-shadow:inset 0 -3px 0 #4da3ff;background:rgba(5,14,40,.5)}
#vsm [data-x]{transition:transform .2s,background .2s}#vsm [data-x]:hover{background:rgba(77,163,255,.3);transform:rotate(90deg)}
#vsm .vs-tabs button{color:#b7c9ea;transition:background .2s,transform .18s}#vsm .vs-tabs button:hover{background:rgba(77,163,255,.18);color:#fff}
#vsm .vs-tabs button[aria-selected=true]{background:linear-gradient(135deg,#5aa9ff,#1f6bff);border-color:transparent;color:#fff;box-shadow:0 6px 18px rgba(45,120,255,.45)}
.vsm-body{background:radial-gradient(ellipse at 50% 0,rgba(59,140,255,.10),transparent 60%)}.vsm-body{position:relative;z-index:0}.vsm-body>div:not([hidden]){animation:vsDrop .3s ease both}
#vsm{scrollbar-color:#3b6fd0 transparent}
@media(max-width:900px){#vs .vs-card,#vs .vs-bar,.vs-cnt span,#vsm::backdrop{backdrop-filter:none;-webkit-backdrop-filter:none}#vsbg .o3,#vsbg svg{display:none}#vsbg .gr{animation:none}}
@media(prefers-reduced-motion:reduce){#vsbg *,#vs *,#vsm *{animation:none!important}.vs-ring{--p:var(--v)}}
.vs-auto{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:6px 0 4px;padding:9px 14px;border-radius:14px;font-size:.8rem;color:#d6e4ff;background:rgba(255,180,84,.10);border:1px solid rgba(255,180,84,.4)}
.vs-auto:empty{display:none}.vs-auto b{color:#ffc978}.vs-auto button{margin-left:auto;padding:5px 12px;border-radius:99px;border:1px solid rgba(255,180,84,.6);background:rgba(255,180,84,.15);color:#ffc978;font:700 .74rem Inter,sans-serif;cursor:pointer}
.vs-auto.off{background:rgba(150,185,255,.08);border-color:rgba(150,185,255,.3)}.vs-auto small{flex-basis:100%;color:#f0b4b4}
</style>`);

if (!document.getElementById('vsbg')) document.body.insertAdjacentHTML('afterbegin', '<div id="vsbg" aria-hidden="true"><i class="o1"></i><i class="o2"></i><i class="o3"></i><span class="gr"></span><svg viewBox="0 0 400 400" fill="none" stroke="#9cc4ff" stroke-width="2"><circle class="rg" cx="200" cy="200" r="150" stroke-dasharray="6 10"/><circle cx="200" cy="200" r="96"/><circle class="pl" cx="200" cy="200" r="150"/><circle cx="200" cy="200" r="5" fill="#9cc4ff"/><path d="M200 30v340M30 200h340" stroke-opacity=".5"/></svg><span class="vg"></span></div>');
root.innerHTML = `<h1>SpartansStats</h1><p class="small">Meccsek és modellelemzés, magyar idő szerint. Az adatok automatikusan frissülnek.</p><div class="vs-cnt" id="vsc"></div><div class="vs-auto" id="vsa"></div>
<div class="vs-bar"><button data-d="-1">Tegnap</button><button data-d="0">Ma</button><button data-d="1">Holnap</button></div>
<div class="vs-bar"><button data-v="all">Összes</button><button data-v="in">Élő</button><button data-v="pre">Következő</button><button data-v="post">Eredmények</button></div>
<div id="vst"></div><input id="vsq" type="search" placeholder="Keresés csapatra vagy bajnokságra" aria-label="Keresés"><div id="vsl"></div>`;
const out = document.getElementById('vsl'), q = document.getElementById('vsq'), topEl = document.getElementById('vst'), cntEl = document.getElementById('vsc'), autoEl = document.getElementById('vsa');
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
let lastT = 0, lastP = 0, busy = false, lastDraw = 0, refreshed = false, pt = 0;
const liveEvery = () => list.some(e => status(e).type.state === 'in') ? (LITE ? 15000 : 8000) : 30000;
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
  const needT = now - lastT >= (offset === 0 ? liveEvery() : 30000), needP = now - lastP >= 60000;
  if (!busy && (needT || needP)) {
    busy = true; const my = req;
    try {
      await Promise.all([needT && pullDay(t), needP && pullDay(t - 864e5)]);
      if (needT) lastT = Date.now(); if (needP) lastP = Date.now();
      if (my === req) { rebuild(); scan(); refreshed = true; }
      autoSettle();
    } catch { } finally { busy = false; }
  }
  if (list.length) { if (refreshed || now - lastDraw >= 5000) { refreshed = false; lastDraw = now; draw(); } else patch(); }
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
  return { y: 0, r: 0 };
}
const tipsOf = e => E[e.id] || null;
// true = bejött, false = nem jött be, null = még nem eldönthető (a meccs nem ért véget / nincs tipp)
const verdict = (e, t) => {
  if (!t?.f || !isFinal(e)) return null;
  const h = reg(e, side(e, 'home')), a = reg(e, side(e, 'away'));
  return isNaN(h) || isNaN(a) ? null : !!t.f(h, a);   // elmaradt / hiányzó eredménynél nincs pipa és nincs X sem
};
const chipsHtml = e => {
  const x = isFinal(e) && E[e.id]; if (!x?.ready) return '';
  const c = [['Főtipp', 'main'], ['Kombi', 'combo'], ['Csapatgól', 'team']].flatMap(([n, k]) => { const r = verdict(e, x[k]); return r == null ? [] : [`<span class="vs-ck ${r ? 'ok' : 'no'}" title="${esc(x[k].txt)}"><i></i>${n}</span>`]; }).join('');
  return c ? `<span class="vs-bd">${c}</span>` : '';
};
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
  out.querySelectorAll('.vs-card').forEach(d => d.ontoggle = () => { if (d.open) { opened.add(d.dataset.lg); clearTimeout(pt); pt = setTimeout(() => patch(true), 250); } else opened.delete(d.dataset.lg); });
  out.querySelectorAll('details[data-id]').forEach(d => d.ontoggle = () => d.open && !d.dataset.done && detail(d));
  patch(true);
}
let lastTop = '';
function topHtml() {
  const top = list.filter(e => !isFinal(e)).flatMap(e => ['main', 'team'].flatMap(k => E[e.id]?.[k]?.v >= 68 ? [{ e, t: E[e.id][k] }] : []))
    .sort((a, b) => b.t.v - a.t.v).filter((z, i, all) => all.findIndex(y => y.e === z.e) === i).slice(0, 4);
  return top.length ? `<div class="vs-top"><h2>A NAP TIPPJEI</h2>${top.map(({ e, t }) => `<button type="button" class="vs-tt" data-go="${esc(e.id)}"><span>${esc(hm(e.date))} ${esc(side(e, 'home').team.displayName)} – ${esc(side(e, 'away').team.displayName)}</span><small><em>${esc(t.txt)}</em></small><b>${t.v}%</b></button>`).join('')}</div>` : '';
}
let lastFull = 0;
// másodpercenként csak az élő meccsek sorai frissülnek; az összes sor 15 másodpercenként (vagy kérésre)
function patch(full) {
  const now = Date.now(), all = full || now - lastFull > 15000; if (all) lastFull = now;
  if (all) {
    const th = topHtml(); if (th !== lastTop) { lastTop = th; topEl.innerHTML = th; }
    const live = list.filter(e => status(e).type.state === 'in').length, fin = list.filter(isFinal).length;
    autoUi();
    setH(cntEl, list.length ? `<span>⚽ ${list.length} meccs</span>${live ? `<span class="lv"><i class="vs-dot"></i>${live} élő</span>` : ''}<span>✓ ${fin} befejezett</span>` : '');
  }
  out.querySelectorAll('details[data-id]').forEach(d => {
    const e = byId[d.dataset.id]; if (!e) return;
    if (!all) {
      if (status(e).type.state !== 'in' && !((flash[e.id] || 0) > now)) return;
      const card = d.parentElement; if (card && card.classList.contains('vs-card') && !card.open) return;
    }
    const sm = d.firstElementChild, h = sumHtml(e);
    if (shtml.get(sm) !== h) { sm.innerHTML = h; shtml.set(sm, h); }
    d.classList.toggle('goal', (flash[e.id] || 0) > now);
    if (d.open && d.dataset.done) livePanel(d, e);
  });
  liveDlg();
}
const setH = (el, h) => { if (el && el.innerHTML !== h) el.innerHTML = h; };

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

// ---------- jegyzőkönyv (summary) ----------
// st: a meccs állapota most. Befejezett meccs jegyzőkönyve örökre gyorsítótárban marad, egyébként csak ttl ideig.
const sums = {};
const hasStats = d => (d?.boxscore?.teams || []).some(t => (t.statistics || []).length);
// Befejezett meccs jegyzőkönyve csak akkor marad örökre a gyorsítótárban, ha már van benne statisztika (a meccs végén az ESPN néha késve tölti fel)
const summary = (slug, id, st = 'post', ttl = 0) => {
  const c = sums[id], age = c ? Date.now() - c.t : Infinity;
  if (c && (st === 'post' ? (c.fin || (c.st === 'post' && age < 45e3)) : age < ttl)) return c.p;
  const p = get(`${slug}/summary?event=${id}`), n = sums[id] = { t: Date.now(), p, st, fin: false };
  p.then(d => { n.fin = st === 'post' && hasStats(d); }, () => { if (sums[id] === n) delete sums[id]; });
  return p;
};
// ha az adott bajnokság-azonosítóval nem érhető el a jegyzőkönyv, a többi ismert azonosítóval is megpróbáljuk
const sumAny = async (slugs, id, st, ttl) => {
  let err; for (const sl of [...new Set(slugs.filter(Boolean))]) { try { return await summary(sl, id, st, ttl); } catch (x) { err = x; } }
  throw err || new Error('nincs jegyzőkönyv');
};
const num = v => (v == null || v === '' ? NaN : Number(v));
const stat = (t, k) => { const z = t?.statistics?.find(s => s.name === k); return z ? num(z.displayValue ?? z.value) : NaN; };

// csapatnév összehasonlításhoz: ékezet, szóköz, írásjel nélkül
const nrm = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const teamKeys = t => [t?.displayName, t?.shortDisplayName, t?.name, t?.location, t?.abbreviation].map(nrm).filter(k => k.length > 1);
// melyik csapaté a szöveg szerinti név (-1 = nem eldönthető)
function pickTeam(name, teams) {
  const k = nrm(name); if (!k) return -1;
  let hit = teams.map((t, i) => t.keys.includes(k) ? i : -1).filter(i => i > -1);
  if (hit.length !== 1) hit = teams.map((t, i) => t.keys.some(x => x.length > 3 && k.length > 3 && (k.includes(x) || x.includes(k))) ? i : -1).filter(i => i > -1);
  return hit.length === 1 ? hit[0] : -1;
}
// a szöglet sorából a szögletet kiharcoló csapat: "Corner, Csapat. Conceded by ..." (a névben lehet pont, pl. St. Pauli)
const cornerName = txt => { const m = /^\s*Corner[,:]?\s*(.+?)\.\s+Conceded\b/i.exec(txt || '') || /^\s*Corner[,:]?\s*(.+?)\.?\s*$/i.exec(txt || ''); return m ? m[1].trim() : null; };
// szögletek száma csapatonként a közvetítői szövegből (ha a statisztikában nincs) – { csapatId: db } vagy null
function commCorners(s, teams) {
  const out = {}, seen = new Set(); let any = false;
  teams.forEach(t => out[t.id] = 0);
  for (const c of s?.commentary || []) {
    const nm = cornerName(c.text); if (!nm) continue;
    const seq = c.sequence ?? c.play?.sequenceNumber; if (seq != null) { if (seen.has(seq)) continue; seen.add(seq); }
    const i = pickTeam(nm, teams); if (i < 0) continue;
    out[teams[i].id]++; any = true;
  }
  return any ? out : null;
}
// lapok és szögletek egy meccsről, egy csapat szemszögéből
function cardsOf(s, id) {
  const ts = s?.boxscore?.teams || [], ke = s?.keyEvents || [];
  // (a "red" szöveg a "scored" szóban is benne van, ezért kifejezetten a piros lapot keressük)
  const kc = (tid, re) => ke.filter(k => re.test(`${k.type?.type || ''} ${k.type?.text || ''}`) && String(k.team?.id) === String(tid)).length;
  const cc = commCorners(s, ts.map(t => ({ id: String(t.team?.id), keys: teamKeys(t.team) })));
  const one = t => {
    const tid = t?.team?.id; if (!t) return { y: NaN, r: NaN, w: NaN };
    let y = stat(t, 'yellowCards'), r = stat(t, 'redCards'), w = stat(t, 'wonCorners');
    if (isNaN(y) && ke.length) y = kc(tid, /yellow/i);
    if (isNaN(r)) r = isNaN(y) ? NaN : (ke.length ? kc(tid, /red[\s_-]?card|yellow[\s_-]?red/i) : 0);
    if (isNaN(w) && cc) w = cc[String(tid)] ?? NaN;
    return { y, r, w };
  };
  return { me: one(ts.find(t => String(t.team?.id) === String(id))), op: one(ts.find(t => String(t.team?.id) !== String(id))) };
}
const pts = t => t.y + 2 * (isNaN(t.r) ? 0 : t.r);   // büntetőpont: sárga 1, piros 2

const fl = n => String(n).replace('.', ',');
// P(X > line), ha X ~ Poisson(l)
const poisOver = (l, line) => { let c = 0, t = Math.exp(-l); for (let k = 0; k <= Math.floor(line); k++) { c += t; t *= l / (k + 1); } return 1 - c; };
// P(X > line), ha X negatív binomiális (átlag m, szórásnégyzet = m·k, k > 1): a lap/szöglet jobban szór, mint a Poisson
const nbOver = (m, line, k = 1.4) => { if (!(m > 0)) return NaN; if (k <= 1.001) return poisOver(m, line); const r = m / (k - 1), p = r / (r + m); let t = Math.pow(p, r), c = 0; for (let x = 0; x <= Math.floor(line); x++) { c += t; t *= (x + r) / (x + 1) * (1 - p); } return 1 - c; };
const rosterOf = (s, id, ha) => {
  const R = (s?.rosters || []).find(x => String(x.team?.id) === String(id)) || (s?.rosters || []).find(x => x.homeAway === ha);
  if (!R) return null;
  const starters = (R.roster || []).filter(p => p.starter).map(p => ({
    id: String(p.athlete?.id ?? p.athlete?.displayName), name: p.athlete?.displayName || p.athlete?.shortName || '?',
    num: p.jersey ?? p.athlete?.jersey ?? '', pos: p.position?.abbreviation || '', place: Number(p.formationPlace) || 99,
    aid: /^\d+$/.test(String(p.athlete?.id ?? '')) ? String(p.athlete.id) : '',
    imgs: [p.athlete?.headshot?.href, ...(p.athlete?.id ? [`https://a.espncdn.com/i/headshots/soccer/players/full/${p.athlete.id}.png`, `https://a.espncdn.com/combiner/i?img=/i/headshots/soccer/players/full/${p.athlete.id}.png&w=200&h=146`] : [])]
      .filter(Boolean).map(u => u.replace('http://', 'https://')).filter((u, i, a) => a.indexOf(u) === i)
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
const HOMEC = '#4da3ff', AWAYC = '#ffb454', HGK = '#b9a8ff', AGK = '#ffe08a';

// fektetett pálya: a hazai balra, a vendég jobbra; a játékosok a saját kapujuktól "futnak ki" a helyükre
const PW = 640, PH = 400;
let pid = 0;
// játékoskép: sorban próbálja a forrásokat, utána az ESPN játékos-adatlapját; ha egyik sem jó, a sziluett marad
window.vsImg = im => {
  const q = (im.dataset.c || '').split('|').filter(Boolean);
  if (q.length) { im.dataset.c = q.slice(1).join('|'); im.setAttribute('href', q[0]); return; }
  const id = im.dataset.id; im.removeAttribute('onerror');
  if (!id || im.dataset.api) return im.remove();
  im.dataset.api = '1';
  fetch(`${CORE}athletes/${id}?lang=en`).then(r => r.ok ? r.json() : Promise.reject()).then(d => {
    const u = String(d?.headshot?.href || '').replace('http://', 'https://');
    if (u && im.isConnected) { im.setAttribute('onerror', 'this.remove()'); im.setAttribute('href', u); } else im.remove();
  }).catch(() => im.remove());
};
function pitch(rowsH, rowsA, fh, fa) {
  const g = [], cid = 'vsClip' + (++pid);
  const put = (rows, home, col, gcol) => rows.forEach((row, r) => {
    const t = rows.length > 1 ? r / (rows.length - 1) : 0, x0 = home ? 44 : PW - 44, x = home ? 44 + 238 * t : PW - 44 - 238 * t;
    row.forEach((p, c) => {
      let y = 34 + (PH - 68) * (c + .5) / row.length; if (!home) y = PH - y;
      const gk = r === 0, fill = gk ? gcol : col, d = r * 150 + c * 50 + (home ? 0 : 70);
      const alt = (p.imgs || []).slice(1).join('|');
      const im = p.imgs?.length ? `<image href="${esc(p.imgs[0])}" data-c="${esc(alt)}" data-id="${esc(p.aid || '')}" x="-22" y="-22" width="44" height="44" preserveAspectRatio="xMidYMin slice" clip-path="url(#${cid})" referrerpolicy="no-referrer" style="opacity:0" onload="this.style.opacity=1" onerror="vsImg(this)"/>` : '';
      const sil = `<g clip-path="url(#${cid})"><circle cx="0" cy="-5" r="7.5" fill="#070a1c" fill-opacity=".55"/><ellipse cx="0" cy="17" rx="14" ry="11" fill="#070a1c" fill-opacity=".55"/></g>`;
      const bdg = String(p.num) !== '' ? `<g class="bd"><circle cx="14" cy="14" r="8.5" fill="${fill}" stroke="#070a1c" stroke-width="1.6"/><text x="14" y="17.8" text-anchor="middle" font-size="10.5" font-weight="800" fill="#070a1c">${esc(p.num)}</text></g>` : '';
      g.push(`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="vs-pl" style="--dx:${(x0 - x).toFixed(0)}px;--d:${d}ms"><title>${esc(p.name)}${p.freq ? ` (${p.freq} meccsen kezdő)` : ''}</title>
<circle class="ring" r="19" stroke="${fill}"/><circle class="dot" r="19" fill="${fill}" stroke="#070a1c" stroke-width="2.2"/>${sil}${im}<circle r="19" fill="none" stroke="${fill}" stroke-width="3"/>${bdg}
<text class="nm" y="37" text-anchor="middle" font-size="14.5" font-weight="700" fill="#fff" stroke="#070a1c" stroke-width="3.6" paint-order="stroke" stroke-linejoin="round">${esc(short(p.name))}</text></g></g>`);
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
  const slug = c.r?.slug || e.slug || 'all';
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
async function cardsCorners(e, r, ref) {
  const thin = !(r.H && r.H.length >= 6 && r.A && r.A.length >= 6);
  const H = thin ? (r.HX || r.H || []) : r.H, A = thin ? (r.AX || r.A || []) : r.A, slug = (!thin && r.slug) || 'all';
  if (!H.length || !A.length) return null;
  const ids = [side(e, 'home'), side(e, 'away')].map(c => String(c.team.id));
  // csapatonként: 6 saját pályán (hazai / vendég) játszott meccs + 4 a másik típusból
  const rows = await Promise.all([[H, true], [A, false]].map(async ([g, home], i) => {
    const pick = [...g.filter(x => x.home === home).slice(0, 6), ...g.filter(x => x.home !== home).slice(0, 4)];
    const res = await Promise.allSettled(pick.map(async x => {
      const c = cardsOf(await sumAny([x.slug, r.slug, e.slug, slug], x.id), ids[i]);
      return { split: x.home === home, y: c.me.y, tot: c.me.y + c.op.y, own: pts(c.me), cards: pts(c.me) + pts(c.op), won: c.me.w, lost: c.op.w, ctot: c.me.w + c.op.w };
    }));
    return res.flatMap(z => z.value ? [z.value] : []);
  }));
  const avg = (m, k) => { const v = m.map(x => x[k]).filter(n => !isNaN(n)); return v.length >= 3 ? v.reduce((t, n) => t + n, 0) / v.length : NaN; };
  const f = n => isNaN(n) ? 'nem elérhető' : n.toFixed(1);
  const [h, a] = rows, both = [...h, ...a];
  const hs = h.filter(x => x.split), as = a.filter(x => x.split);   // szögletekhez: az összes ilyen meccs
  const hs5 = hs.slice(0, 5), as5 = as.slice(0, 5);                  // lapokhoz: utolsó 5 hazai / utolsó 5 vendég meccs
  const line = (name, x, y) => `<div class="vs-xg"><div><strong>${f(x)}</strong>${name}, hazai otthon</div><div><strong>${f(y)}</strong>${name}, vendég idegenben</div></div>`;
  const chips = (m, k, thr) => `<div class="vs-chips">${m.slice(0, 5).map(x => isNaN(x[k]) ? '<span>–</span>' : `<span${x[k] >= thr ? ' class="hi"' : ''}>${x[k]}</span>`).join('') || '<span>–</span>'}</div>`;
  const hitTxt = (m, k, ls) => { const v = m.filter(x => !isNaN(x[k])); return v.length ? ls.map(l => `${fl(l)} felett: ${v.filter(x => x[k] > l).length}/${v.length}`).join(', ') : 'nincs adat'; };

  // legjobb vonal: a modell és a korábbi meccsek egyetértenek, és a valószínűség nem "túl szép"
  // (a 80% fölötti tipp ára 1,25 alatti, és ott a modell a legmagabiztosabb – az ilyen vonalak buknak a leggyakrabban)
  const pickLine = (c, minV, maxV) => {
    const ok = c.filter(x => !x.gap && x.v >= minV); if (!ok.length) return null;
    const mid = ok.filter(x => x.v <= maxV);
    return (mid.length ? mid.sort((p, q) => q.v - p.v) : ok.sort((p, q) => p.v - q.v))[0];
  };

  // várható sárga lapok: a csapatok saját sárgái + a meccsek összes sárgája; bíróval 60% bíró / 40% csapatok
  const yel = [avg(hs5, 'y'), avg(as5, 'y')], tots = [avg(hs5, 'tot'), avg(as5, 'tot')];
  const teamE = (yel[0] + yel[1]) / 2 + (tots[0] + tots[1]) / 4;
  const YP = 4.3;   // átlagos sárgalapszám / meccs – kevés adatnál ide húzzuk vissza a becslést
  const Ey = ref ? .6 * ref.avg + .4 * (isNaN(teamE) ? ref.avg : teamE) : isNaN(teamE) ? NaN : YP + .7 * (teamE - YP);
  const known = [...hs5, ...as5].map(x => x.tot).filter(n => !isNaN(n));
  const cand = [], LINES = [2.5, 3.5, 4.5, 5.5, 6.5];
  const refGap = ref && !isNaN(teamE) && Math.abs(ref.avg - teamE) > 2.4;   // a bíró és a csapatok nagyon mást mutatnak
  if (!isNaN(Ey) && !refGap) LINES.filter(L => Math.abs(L - Ey) <= 1.6).forEach(L => {
    const po = nbOver(Ey, L, 1.6), ho = known.length >= 6 ? known.filter(n => n > L).length / known.length : NaN;
    [['over', po, ho, 'Több mint'], ['under', 1 - po, 1 - ho, 'Kevesebb mint']].forEach(([dir, pm, he, nm]) => {
      const v = Math.min(ref ? 85 : 78, Math.round(100 * (isNaN(he) ? pm * .85 : (ref ? .6 : .5) * pm + (ref ? .4 : .5) * he)));
      cand.push({ dir, line: L, v, he, name: `${nm} ${fl(L)} sárga lap`, gap: isNaN(he) || Math.abs(pm - he) > .25 || he < .55 });
    });
  });
  const yTip = known.length >= 6 ? pickLine(cand, ref ? 62 : 60, 80) : null;

  // szöglet: a modell (hazai/vendég szögletek + kapott szögletek), de a becslést a ligaátlag felé húzzuk
  // (6–12 meccsből az átlag zajos, a szélsőséges becslések visszahúzódnak az átlag felé)
  const w = [avg(hs, 'won'), avg(as, 'won')];
  const model_ = (w[0] + avg(hs, 'lost') + w[1] + avg(as, 'lost')) / 2;
  const half = (avg(both, 'won') + avg(both, 'lost')) / 2;
  const adj = w[0] > half && w[1] > half ? .5 : w[0] < half && w[1] < half ? -1 : 0;
  const C0 = .7 * model_ + .3 * (avg(h.slice(0, 5), 'won') + avg(h.slice(0, 5), 'lost') + avg(a.slice(0, 5), 'won') + avg(a.slice(0, 5), 'lost')) / 2 + adj;
  const C = isNaN(C0) ? NaN : 10 + .65 * (C0 - 10);
  const knownC = [...hs, ...as].map(x => x.ctot).filter(n => !isNaN(n)), candC = [];
  if (!isNaN(C)) [7.5, 8.5, 9.5, 10.5, 11.5, 12.5].filter(L => Math.abs(L - C) <= 2.6).forEach(L => {
    const po = nbOver(C, L, 1.6), ho = knownC.length >= 8 ? knownC.filter(n => n > L).length / knownC.length : NaN;
    [['over', po, ho, 'Több mint'], ['under', 1 - po, 1 - ho, 'Kevesebb mint']].forEach(([dir, pm, he, nm]) => {
      candC.push({ dir, line: L, he, v: Math.min(85, Math.round(100 * (isNaN(he) ? pm * .85 : .55 * pm + .45 * he))), name: `${nm} ${fl(L)} szöglet`, gap: isNaN(he) || Math.abs(pm - he) > .25 || he < .55 });
    });
  });
  const cTip = knownC.length >= 8 ? pickLine(candC, 62, 80) : null;
  const t = z => z && { txt: z.name, v: z.v };
  const hist = z => z && !isNaN(z.he) ? ` · utóbbi meccsek: ${Math.round(100 * z.he)}%-ban` : '';
  let act = null;   // befejezett meccsnél a tényleges lapok / szögletek
  if (isFinal(e)) try { const c = cardsOf(await sumAny([r.slug, e.slug, slug], e.id), ids[0]); act = { y: c.me.y + c.op.y, c: c.me.w + c.op.w }; } catch { }
  const vd = (z, v) => z && act && !isNaN(v) ? (z.dir === 'over' ? v > z.line : v < z.line) : null;
  const html = `${tipBox('SÁRGALAP FŐTIPP', t(yTip), (ref ? `${esc(ref.name)}: ${ref.avg} lap / meccs. ` : 'Bíró nélkül, a két csapat utolsó meccsei alapján. ') + `Várható sárga: ${f(Ey)}${hist(yTip)}${yTip ? '' : ' · nincs elég biztos tipp'}`, vd(yTip, act?.y))}
    ${line('sárga lap / meccs (utolsó 5)', ...yel)}
    ${tipBox('SZÖGLET FŐTIPP', t(cTip), `Várható szöglet: ${f(C)}${hist(cTip)}${cTip ? '' : ' · nincs elég biztos tipp'}`, vd(cTip, act?.c))}${line('kiharcolt szöglet', ...w)}`;
  return { html };
}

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

const evaluate = e => evP[e.id] ||= goalsStage(e).then(patch).catch(err => { delete evP[e.id]; throw err; });

let scanning = false, again = false;
async function scan() {
  if (scanning) { again = true; return; } scanning = true;
  try {
    do {
      again = false;
      const rank = e => { const s = status(e).type.state, k = SCANS.indexOf(e.slug); return (k < 0 ? 20 : k < MAINS.length ? 0 : 10) + (s === 'post' ? 0 : s === 'in' ? 1 : 2); };
      const todo = list.filter(e => e.slug && !evP[e.id] && (!LITE || SCANS.indexOf(e.slug) > -1 && SCANS.indexOf(e.slug) < 12)).sort((a, b) => rank(a) - rank(b)).slice(0, LITE ? 24 : 60);
      const idle = () => new Promise(r => 'requestIdleCallback' in window ? requestIdleCallback(() => r(), { timeout: 1500 }) : setTimeout(r, 60));
      let i = 0;
      await Promise.all([0, 1].map(async () => { while (i < todo.length && !document.hidden) { try { await evaluate(todo[i++]); } catch { } await idle(); } }));
    } while (again);
  } finally { scanning = false; autoPublish(); }
}

// ---------- részletező panel ----------
const stLabel = s => s === 'pre' ? 'Kezdés előtt' : s === 'in' ? 'Élő' : 'Befejezett';
const refD = {};
async function refData(id, force) {
  if (!force && id in refD) return refD[id];
  try { const d = await FB.getDoc(FB.doc(FB.db, 'refStats', String(id))); return refD[id] = d.exists() ? d.data() : null; } catch { return refD[id] ?? null; }
}
const refCell = e => { const z = refD[e.id]; return z ? `${esc(z.name)}<small class="vs-ravg">${z.avg} lap / meccs</small>` : '<span class="none">Még nincs beírva</span>'; };

// ---------- meccstörténet ----------
const PER = { 1: '1. félidő', 2: '2. félidő', 3: 'Hosszabbítás, 1. rész', 4: 'Hosszabbítás, 2. rész', 5: 'Büntetőpárbaj' };
async function loadStory(el, e) {
  const box = el.querySelector('[data-story]'), st = status(e).type.state; if (!box) return;
  if (st === 'pre') { box.innerHTML = '<p class="small">A meccs még nem kezdődött el.</p>'; return; }
  try {
    const sm = await summary(E[e.id]?.r?.slug || e.slug || 'all', e.id, st, 15000);
    const hid = String(side(e, 'home').team.id), sc = [0, 0], ev = [], seqSeen = new Set(), tk = [side(e, 'home'), side(e, 'away')].map(z => ({ id: String(z.team.id), keys: teamKeys(z.team) }));
    for (const k of sm.keyEvents || []) {
      const t = `${k.type?.type || ''} ${k.type?.text || ''}`.toLowerCase(), who = (k.participants || []).map(p => p.athlete?.displayName).filter(Boolean);
      const miss = /missed|saved/.test(t), goal = !miss && (k.scoringPlay || /\bgoal\b|penalty.*scored/.test(t));
      let ic, txt;
      if (goal) { ic = '⚽'; txt = /own/.test(t) ? 'Öngól' : /penalty/.test(t) ? 'Gól tizenegyesből' : 'Gól'; }
      else if (/red.?card/.test(t)) { ic = '🟥'; txt = /yellow/.test(t) ? 'Kiállítás (2. sárga)' : 'Kiállítás'; }
      else if (/yellow/.test(t)) { ic = '🟨'; txt = 'Sárga lap'; }
      else if (miss && /penalty/.test(t)) { ic = '❌'; txt = 'Kihagyott tizenegyes'; }
      else continue;
      const per = k.period?.number || 1;
      if (goal && per < 5) sc[String(k.team?.id) === hid ? 0 : 1]++;
      ev.push({ s: String(k.team?.id) === hid ? 'h' : 'a', per, at: k.clock?.value || 0, min: k.clock?.displayValue || '', ic, txt: goal && per < 5 ? `${txt} (${sc[0]}–${sc[1]})` : txt,
        who: who[0] || '', team: k.team?.displayName || '' });
    }
    for (const c of sm.commentary || []) {
      const cn_ = cornerName(c.text);
      if (cn_) {
        const seq = c.sequence ?? c.play?.sequenceNumber; if (seq != null) { if (seqSeen.has(seq)) continue; seqSeen.add(seq); }
        const ti = pickTeam(cn_, tk);
        ev.push({ s: ti < 0 ? '' : ti ? 'a' : 'h', per: c.play?.period?.number || (parseInt(c.time?.displayValue) > 45 ? 2 : 1), at: c.time?.value || 0, min: c.time?.displayValue || '', ic: '🚩', txt: 'Szöglet', who: '', team: cn_ });
        continue;
      }
      if (!/\bVAR\b|disallowed|overturned|ruled out/i.test(c.text || '')) continue;
      const at = c.time?.value || 0;
      ev.push({ per: c.play?.period?.number || (parseInt(c.time?.displayValue) > 45 ? 2 : 1), at, min: c.time?.displayValue || '', ic: '📺',
        txt: /no goal|disallowed|overturned|ruled out/i.test(c.text) ? 'VAR: érvénytelenítés / megváltoztatott ítélet' : 'VAR-vizsgálat', who: c.text, team: '' });
    }
    ev.sort((a, b) => a.per - b.per || a.at - b.at);
    const cn = [0, 0]; ev.forEach(x => { if (x.ic === '🚩' && x.s) { cn[x.s === 'h' ? 0 : 1]++; x.txt = `Szöglet (${cn[0]}–${cn[1]})`; } });
    const pers = [...new Set([1, ...(ev.some(x => x.per > 1) || st === 'post' ? [2] : []), ...ev.map(x => x.per)])].sort();
    const html = pers.map(p => `<h3>${PER[p] || p}</h3>${ev.filter(x => x.per === p).map(x => `<div class="vs-ev ${x.s || 'n'}"><b>${esc(x.min)}</b><div><i>${x.ic}</i> <strong>${x.txt}</strong> ${esc(x.who)}<small>${esc(x.team)}</small></div></div>`).join('') || '<p class="small">Nincs rögzített esemény.</p>'}`).join('');
    if (box._h !== html) box.innerHTML = box._h = html;
    el.dataset.story = st;
  } catch { box.innerHTML = '<p class="small">A meccstörténet most nem tölthető be.</p>'; }
}
function livePanel(d, e) {
  const st = status(e).type.state;
  setH(d.querySelector('[data-sc]'), st === 'pre' ? hm(e.date) : goals(side(e, 'home')) + ' : ' + goals(side(e, 'away')));
  const pl = d.querySelector('[data-pill]'); if (pl) { pl.className = 'vs-pill ' + st; setH(pl, stLabel(st)); }
  setH(d.querySelector('[data-refcell]'), refCell(e));
}
function headHtml(e) {
  const h = side(e, 'home'), a = side(e, 'away'), st = status(e).type.state, ven = e.competitions[0].venue;
  const team = z => `<div>${z.team.logo ? `<img src="${esc(z.team.logo)}" alt="">` : ''}${esc(z.team.displayName)}</div>`;
  return `<div class="vs-hd"><div class="vs-hd-top"><span>${esc(e.lg)}</span><span class="vs-pill ${st}" data-pill>${stLabel(st)}</span></div>
    <div class="vs-head">${team(h)}<strong data-sc>${st === 'pre' ? hm(e.date) : goals(h) + ' : ' + goals(a)}</strong>${team(a)}</div>
    <div class="vs-meta"><div><small>Kezdés</small><span>${day(e.date)} ${hm(e.date)}</span></div><div><small>Játékvezető</small><span data-refcell>${refCell(e)}</span></div>
    <div><small>Helyszín</small><span>${esc(ven?.fullName || 'Nincs adat')}</span></div></div></div>`;
}
async function detail(el) {
  const e = byId[el.dataset.id]; el.dataset.done = 1;
  await refData(e.id, true);
  el.querySelector('.vs-d').innerHTML = `${headHtml(e)}<button type="button" class="vs-an" data-an="${esc(e.id)}">Elemzés</button><button type="button" class="vs-an vs-hist" data-hist="${esc(e.id)}">Meccstörténet</button>`;
}
// ---------- odds ----------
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
const oddsP = {};
// a fogadóirodai odds: előbb a meccslistából, aztán a meccs részleteiből; ha nincs, null
const oddsOf = e => oddsP[e.id] ||= (async () => {
  let o = null;
  try { o = parseOdds(e.competitions?.[0]?.odds); } catch { }
  if (o) return o;
  try {
    const sm = await summary(E[e.id]?.r?.slug || e.slug || 'all', e.id, status(e).type.state, 6e5);
    o = parseOdds(sm.odds) || parseOdds(sm.pickcenter);
  } catch { }
  if (!o) setTimeout(() => { delete oddsP[e.id]; }, 12e4);   // később újra próbáljuk
  return o;
})();
const dcOdds = (a, b) => a > 1 && b > 1 ? 1 / (1 / a + 1 / b) : NaN;
const fmtO = x => x.toFixed(2);
// egy tipp odds-a: valódi (ha a piac elérhető) + a modell szerinti fair odds
function oddsHtml(key, v, o) {
  const fair = 100 / Math.max(1, v), k = String(key || '');
  let real = NaN, approx = false;
  if (o) {
    if (/^Hazai győzelem/.test(k)) real = o.h; else if (/^Döntetlen/.test(k)) real = o.d; else if (/^Vendéggyőzelem/.test(k)) real = o.a;
    else if (k === '1X') { real = dcOdds(o.h, o.d); approx = true; } else if (k === 'X2') { real = dcOdds(o.d, o.a); approx = true; } else if (k === '12') { real = dcOdds(o.h, o.a); approx = true; }
    else { const m = k.match(/^(Több|Kevesebb) mint (\d+(?:,\d+)?) gól$/); if (m && Math.abs(parseFloat(m[2].replace(',', '.')) - o.line) < .01) real = m[1] === 'Több' ? o.over : o.under; }
  }
  if (!isNaN(real) && real > 1) {
    const val = real * v / 100 >= 1.05 ? '<i class="vs-val">érték</i>' : '';
    return `<span class="vs-od real"><b>${approx ? '~' : ''}${fmtO(real)}</b><small>odds${o.p ? ' · ' + esc(o.p) : ''}</small>${val}</span><span class="vs-od fair"><b>${fmtO(fair)}</b><small>fair (modell)</small></span>`;
  }
  return `<span class="vs-od fair only"><b>${fmtO(fair)}</b><small>fair odds (modell)</small></span>`;
}
async function fillOdds(root, e) {
  const o = await oddsOf(e).catch(() => null); if (!o || !root?.isConnected) return;
  root.querySelectorAll('.vs-od-w[data-v]').forEach(w => { w.innerHTML = oddsHtml(w.dataset.k, +w.dataset.v, o); });
}
const tipBox = (title, t, why, r) => `<div class="vs-tip${t ? '' : ' no'}"><span class="vs-ring" style="--v:${t ? t.v : 0}"><span>${t ? t.v + '%' : '–'}</span></span><div><small>${title}</small><b>${t ? esc(t.txt) : 'Nincs tipp'}</b>${r == null ? '' : `<span class="vs-res ${r ? 'ok' : 'no'}">${r ? '✓ Bejött' : '✕ Nem jött be'}</span>`}${why ? `<em>${why}</em>` : ''}${t ? `<span class="vs-od-w" data-k="${esc(t.key || t.txt)}" data-v="${t.v}">${oddsHtml(t.key || t.txt, t.v, null)}</span>` : ''}</div></div>`;
// a két legvalószínűbb végeredmény, a főtippel összhangban
const scoreBox = m => {
  const ok = m.cells.filter(z => !m.tip || m.tip.f(z.i, z.j));
  const sum = f => m.cells.filter(f).reduce((t, z) => t + z.p, 0);
  const fav = [z => z.i > z.j, z => z.i === z.j, z => z.i < z.j].sort((a, b) => sum(b) - sum(a))[0];
  const dist = z => Math.hypot(z.i - m.lh, z.j - m.la);
  // 1.: az esélyesebb kimenetel leggyakoribb eredménye, 2.: ami a várható gólokhoz a legközelebb van
  const one = ok.find(fav) || ok[0];
  const two = ok.filter(z => z !== one && fav(z)).sort((a, b) => dist(a) - dist(b))[0] || ok.find(z => z !== one);
  return `<h3>Várható végeredmény</h3><div class="vs-sc">${[one, two].filter(Boolean).map(z => `<div><strong>${z.i}–${z.j}</strong><span>${(z.p * 100).toFixed(1).replace('.', ',')}%</span></div>`).join('')}</div>`;
};
const dlg = document.createElement('dialog'); dlg.id = 'vsm'; root.append(dlg);
dlg.onclick = ev => { if (ev.target === dlg) dlg.close(); };   // háttérre kattintva bezárul
const X = '<button type="button" data-x aria-label="Bezárás">✕</button>';
const STATS = [['possessionPct', 'Labdabirtoklás', '%'], ['totalShots', 'Lövések'], ['shotsOnTarget', 'Kaput eltaláló lövések'], ['wonCorners', 'Szögletek'], ['foulsCommitted', 'Szabálytalanságok'], ['yellowCards', 'Sárga lapok'], ['redCards', 'Piros lapok'], ['offsides', 'Lesek'], ['saves', 'Védések']];
async function loadStats(e) {
  const box = dlg.querySelector('[data-p="s"]'), st = status(e).type.state; if (!box || box.hidden || st === 'pre') return;
  try {
    const sm = await sumAny([E[e.id]?.r?.slug, e.slug, 'all'], e.id, st, 15000);
    const team = w => (sm.boxscore?.teams || []).find(t => String(t.team?.id) === String(side(e, w).team.id));
    const h = team('home'), a = team('away');
    const cf = cardsOf(sm, String(side(e, 'home').team.id)), FB_ = { yellowCards: 'y', redCards: 'r', wonCorners: 'w' };
    const html = STATS.map(([k, n, u = '']) => {
      let x = stat(h, k), y = stat(a, k);
      if (FB_[k]) { if (isNaN(x)) x = cf.me[FB_[k]]; if (isNaN(y)) y = cf.op[FB_[k]]; }   // lapok, szögletek: az események / közvetítői szöveg alapján
      if (isNaN(x) || isNaN(y)) return '';
      const max = u ? 100 : Math.max(x, y) || 1;
      return `<div class="vs-st"><p><b>${x}${u}</b><span>${n}</span><b>${y}${u}</b></p><div><i><u style="width:${x / max * 100}%"></u></i><i><u style="width:${y / max * 100}%"></u></i></div></div>`;
    }).join('') || '<p class="small">Ehhez a meccshez még nincs statisztika.</p>';
    if (box._h !== html) box.innerHTML = box._h = html;
  } catch { if (!box._h) box.innerHTML = '<p class="small">A statisztika most nem tölthető be.</p>'; }
}
function liveDlg() {
  const e = byId[dlg.dataset.id]; if (!dlg.open || !e) return;
  const st = status(e).type.state;
  if (dlg.dataset.mode === 'story') { const b = dlg.querySelector('[data-story]'); if (b && (st === 'in' || !b._h)) loadStory(dlg, e); }
  setH(dlg.querySelector('[data-sc]'), st === 'pre' ? hm(e.date) : goals(side(e, 'home')) + ' : ' + goals(side(e, 'away')));
  setH(dlg.querySelector('[data-min]'), st === 'pre' ? day(e.date) : label(e));
  loadStats(e);
}
const dlgTeam = (e, w) => { const t = side(e, w).team; return `<div>${t.logo ? `<img src="${esc(t.logo)}" alt="">` : ''}${esc(t.displayName)}</div>`; };
function openStory(id) {
  const e = byId[id]; if (!e) return;
  dlg.dataset.id = id; dlg.dataset.mode = 'story';
  dlg.innerHTML = `<div class="vsm-top"><div class="vsm-lg"><span>${esc(e.lg)} · Meccstörténet</span>${X}</div>
    <div class="vs-head">${dlgTeam(e, 'home')}<strong data-sc></strong>${dlgTeam(e, 'away')}</div><div class="vsm-min" data-min></div></div>
    <div class="vsm-body"><div data-story><p class="small">Betöltés…</p></div></div>`;
  dlg.showModal(); liveDlg();
}
async function openAnalysis(id) {
  const e = byId[id]; if (!e) return;
  dlg.dataset.id = id; dlg.dataset.mode = 'an'; dlg.innerHTML = `<div class="vsm-body">${X}<p class="small">Elemzés készül…</p></div>`; dlg.showModal();
  try {
    const x = await goalsStage(e).catch(() => ({ r: {} })), r = x.r, m = r.m, hn = esc(side(e, 'home').team.displayName), an = esc(side(e, 'away').team.displayName);
    if (dlg.dataset.id !== id) return;
    const none = '<p>Nincs elég bajnoki adat.</p>';
    const body = {
      s: '<p class="small">Statisztika betöltése…</p>',
      f: r.H || r.HX ? formTab(hn, an, r) : none,
      g: m ? `${m.cross ? '<p class="small">⚠️ A két csapat bajnoki formája nem hasonlítható össze megbízhatóan (különböző osztály, kupameccs vagy kevés adat), ezért győzelmi, eredmény és csapatgól tippet nem adok, csak gólszám-piacot.</p>' : scoreBox(m)}${tipBox('FŐTIPP', x.main, m.fallback ? 'Összesített (minden sorozat) forma alapján – a bajnokságból kevés adat van' : m.useX ? 'Bajnoki + összesített (minden sorozat) forma alapján' : 'Csak bajnoki forma alapján', verdict(e, x.main))}${tipBox('KOMBI TIPP', x.combo, '', verdict(e, x.combo))}<div class="vs-xg"><div><strong>${m.lh.toFixed(2)}</strong>${hn} várható gól</div><div><strong>${m.la.toFixed(2)}</strong>${an} várható gól</div></div>${keyStats(hn, an, r.H.filter(z => z.home), r.A.filter(z => !z.home))}<p class="small vs-odnote">Az odds tájékoztató jellegű, a fogadóirodák saját oddsa eltérhet. A „fair” odds a modell valószínűségéből számolt érték (100 / %).</p>` : none,
      t: m ? tipBox('CSAPATGÓL FŐTIPP', x.team, '', verdict(e, x.team)) + goalStats(hn, an, r.H.filter(z => z.home), r.A.filter(z => !z.home)) : none,
      l: '<div data-lt><p class="small">Tabella betöltése…</p></div>', c: '<div data-cards></div>', k: ''
    };
    const tabs = [...(status(e).type.state === 'pre' ? [] : [['s', 'Statisztika']]), ['f', 'Forma'], ...(r.slug ? [['l', 'Tabella']] : []), ['g', 'Gólok'], ['t', 'Csapatgól'], ['c', 'Lapok és szögletek'], ['k', 'Kezdő 11']];
    const team = w => { const t = side(e, w).team; return `<div>${t.logo ? `<img src="${esc(t.logo)}" alt="">` : ''}${esc(t.displayName)}</div>`; };
    dlg.innerHTML = `<div class="vsm-top"><div class="vsm-lg"><span>${esc(e.lg)}</span>${X}</div>
      <div class="vs-head">${team('home')}<strong data-sc></strong>${team('away')}</div><div class="vsm-min" data-min></div>
      <div class="vs-tabs" role="tablist">${tabs.map(([k, n], i) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${!i}">${n}</button>`).join('')}</div></div>
      <div class="vsm-body">${tabs.map(([k], i) => `<div data-p="${k}"${i ? ' hidden' : ''}>${body[k]}</div>`).join('')}</div>`;
    liveDlg();
    fillOdds(dlg, e);
  } catch (z) { dlg.innerHTML = `<div class="vsm-body">${X}<p>Nem sikerült betölteni (${esc(z.message)}).</p></div>`; }
}

function goalStats(hn, an, h, a) {
  const share = (m, f) => m.length ? Math.round(m.filter(f).length / m.length * 100) + '%' : '–';
  const avg = (m, k) => m.length ? (m.reduce((t, z) => t + z[k], 0) / m.length).toFixed(2) : '–';
  return statTable(hn, an, h, a, [['Lőtt gól / meccs', m => avg(m, 'gf')], ['Gólt szerzett', m => share(m, z => z.gf > 0)], ['2+ gólt szerzett', m => share(m, z => z.gf > 1)], ['Kapott gól / meccs', m => avg(m, 'ga')], ['Kapott gól nélkül', m => share(m, z => !z.ga)]]);
}
function statTable(hn, an, h, a, rows) {
  return `<table style="width:100%;border-collapse:collapse;font-size:.84rem;text-align:center"><tr><th style="padding:6px 0">${hn}<br><small>otthon, ${h.length} meccs</small></th><th></th><th>${an}<br><small>idegenben, ${a.length} meccs</small></th></tr>${rows.map(([n, f]) => `<tr style="border-top:1px solid var(--line)"><td style="padding:8px 0"><b>${f(h)}</b></td><td style="color:var(--soft)">${n}</td><td><b>${f(a)}</b></td></tr>`).join('')}</table>`;
}
function five(title, g, mark) {
  const m = g.slice(0, 5), sum = k => m.reduce((t, x) => t + x[k], 0), av = k => m.length ? (sum(k) / m.length).toFixed(2) : '–';
  return `<div><h3>${title}</h3>${m.map(x => { const r = x.gf > x.ga ? ['W', 'GY'] : x.gf < x.ga ? ['L', 'V'] : ['D', 'D']; return `<p><span>${day(x.date).slice(5)} ${mark ? (x.home ? 'H ' : 'V ') : ''}${esc(x.op)}${mark && x.lg ? ` <small>(${esc(x.lg)})</small>` : ''}</span><b class="${r[0]}">${r[1]} ${x.gf}:${x.ga}</b></p>`; }).join('') || '<p>Nincs adat.</p>'}<p><span>Rúgott / kapott (${m.length} meccs)</span><b>${sum('gf')} / ${sum('ga')}</b></p><p><span>Átlag / meccs</span><b>${av('gf')} / ${av('ga')}</b></p></div>`;
}
// összesítő: rúgott / kapott gól a bajnokságban és minden sorozatban együtt
function formSummary(hn, an, r) {
  const t = m => { m = m.slice(0, 5); const f = k => m.reduce((s, x) => s + x[k], 0); return m.length ? `<b>${f('gf')} / ${f('ga')}</b> <small>(${(f('gf') / m.length).toFixed(1)} / ${(f('ga') / m.length).toFixed(1)} meccsenként, ${m.length} meccs)</small>` : '–'; };
  const H = r.H || [], A = r.A || [], XH = r.XH || [], XA = r.XA || [];
  const rows = [['Bajnokság, utolsó 5 meccs', t(H), t(A)], ['Bajnokság, utolsó 5 otthon / idegenben', t(H.filter(z => z.home)), t(A.filter(z => !z.home))],
    ['Minden sorozat, utolsó 5 meccs', t(XH), t(XA)], ['Minden sorozat, utolsó 5 otthon / idegenben', t(XH.filter(z => z.home)), t(XA.filter(z => !z.home))]];
  return `<table style="width:100%;border-collapse:collapse;font-size:.84rem;text-align:center"><tr><th style="padding:6px 0">${hn}</th><th></th><th>${an}</th></tr>${rows.map(([n, a, b]) => `<tr style="border-top:1px solid var(--line)"><td style="padding:8px 0">${a}</td><td style="color:var(--soft)">${n}</td><td>${b}</td></tr>`).join('')}</table>`;
}
function formTab(hn, an, r) {
  const H = r.H, A = r.A, XH = r.XH || [], XA = r.XA || [];
  return `${H && !r.onlyX ? `<h3>Bajnoki forma</h3><div class="vs-l">${five(hn + ' otthon', H.filter(z => z.home))}${five(an + ' idegenben', A.filter(z => !z.home))}</div>` : ''}
    <h3>Összesített forma (minden sorozat)</h3><div class="vs-l">${five(hn + ' otthon', XH.filter(z => z.home), 1)}${five(an + ' idegenben', XA.filter(z => !z.home), 1)}</div>
    <h3>Rúgott / kapott gólok összesítve</h3>${formSummary(hn, an, r)}
    <h3>Utolsó 5 mérkőzés – minden sorozat, hazai és vendég együtt</h3><div class="vs-l">${five(hn, XH, 1)}${five(an, XA, 1)}</div>
    <p class="small">A főtipp a bajnoki és az összesített (minden sorozatos) forma együttes figyelembevételével készül. H = hazai, V = vendég pályán.</p>`;
}
function keyStats(hn, an, h, a) {
  const share = (m, f) => m.length ? Math.round(m.filter(f).length / m.length * 100) + '%' : '–';
  const avg = (m, k) => m.length ? (m.reduce((t, x) => t + x[k], 0) / m.length).toFixed(2) : '–';
  return statTable(hn, an, h, a, [['Lőtt gól / meccs', m => avg(m, 'gf')], ['Kapott gól / meccs', m => avg(m, 'ga')], ['Győzelem', m => share(m, x => x.gf > x.ga)],
    ['2,5 gól felett', m => share(m, x => x.gf + x.ga > 2)], ['Mindkét csapat gólt szerzett', m => share(m, x => x.gf && x.ga)], ['Kapott gól nélkül', m => share(m, x => !x.ga)]]);
}

// ---------- tabella (ESPN standings) ----------
const standP = {};
const standings = slug => standP[slug] ||= get('standings', `https://site.api.espn.com/apis/v2/sports/soccer/${slug}/`).catch(x => { delete standP[slug]; throw x; });
async function showTable(el) {
  const e = byId[el.dataset.id], box = el.querySelector('[data-lt]'), slug = E[e.id]?.r?.slug;
  if (!box) return;
  if (!slug) { box.innerHTML = '<p>Ehhez a mérkőzéshez nincs tabella.</p>'; return; }
  try {
    const d = await standings(slug), ids = [String(side(e, 'home').team.id), String(side(e, 'away').team.id)];
    const groups = (d.children?.length ? d.children : [d]).map(g => ({ name: d.children?.length ? g.name : '', en: g.standings?.entries || [] })).filter(g => g.en.length);
    const mine = groups.filter(g => g.en.some(x => ids.includes(String(x.team?.id))));
    const show = mine.length ? mine : groups.length === 1 ? groups : [];
    if (!show.length) { box.innerHTML = '<p>Ehhez a sorozathoz nincs tabella.</p>'; return; }
    const sv = (x, n) => { const v = x.stats?.find(z => z.name === n)?.value; return v == null || isNaN(v) ? '' : v; };
    const bg = id => id === ids[0] ? 'rgba(77,163,255,.24)' : id === ids[1] ? 'rgba(255,180,84,.2)' : 'transparent';
    const th = 'padding:6px 4px;color:var(--soft);font-weight:600';
    box.innerHTML = show.map(g => {
      const rows = [...g.en].sort((a, b) => (sv(a, 'rank') || 99) - (sv(b, 'rank') || 99));
      return `${g.name ? `<h3>${esc(g.name)}</h3>` : ''}<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:.8rem;text-align:center"><tr><th style="${th}">#</th><th style="${th};text-align:left">Csapat</th><th style="${th}">M</th><th style="${th}">GY</th><th style="${th}">D</th><th style="${th}">V</th><th style="${th}">Gól</th><th style="${th}">GK</th><th style="${th}">P</th></tr>${rows.map(x => {
        const id = String(x.team?.id), hit = ids.includes(id), diff = sv(x, 'pointDifferential');
        return `<tr data-me="${hit ? 1 : ''}" style="border-top:1px solid var(--line);background:${bg(id)};${hit ? 'font-weight:800' : ''}"><td style="padding:7px 4px">${sv(x, 'rank')}</td><td style="text-align:left;white-space:nowrap">${esc(x.team?.displayName || x.team?.name || '')}</td><td>${sv(x, 'gamesPlayed')}</td><td>${sv(x, 'wins')}</td><td>${sv(x, 'ties')}</td><td>${sv(x, 'losses')}</td><td>${sv(x, 'pointsFor')}:${sv(x, 'pointsAgainst')}</td><td>${diff > 0 ? '+' + diff : diff}</td><td><b>${sv(x, 'points')}</b></td></tr>`;
      }).join('')}</table></div>`;
    }).join('') + `<p class="small"><span style="color:${HOMEC}">■</span> ${esc(side(e, 'home').team.displayName)} &nbsp; <span style="color:${AWAYC}">■</span> ${esc(side(e, 'away').team.displayName)}. M = meccs, GY = győzelem, D = döntetlen, V = vereség, GK = gólkülönbség, P = pont. A tabella a jelenlegi állást mutatja.</p>`;
  } catch (x) { box.innerHTML = `<p>A tabella most nem tölthető be (${esc(x.message)}).</p>`; }
}
async function showCards(el) {
  const e = byId[el.dataset.id], box = el.querySelector('[data-cards]');
  box.innerHTML = '<p class="small">Meccsstatisztikák letöltése…</p>';
  try {
    const x = await goalsStage(e), z = await refData(e.id, true);
    const cc = (x.r.H || x.r.HX) ? await cardsCorners(e, x.r, z) : null;
    const form = FB.isAdmin ? `<div class="vs-adm"><input data-rn placeholder="Játékvezető neve" value="${esc(z?.name || '')}"><input data-ra type="number" step="0.1" min="0" max="15" placeholder="Lapátlag / meccs" value="${z?.avg ?? ''}"><button type="button" data-save>Mentés</button><small data-msg></small></div>` : '';
    box.innerHTML = form + (cc ? cc.html : '<p>Nincs elég adat.</p>'); fillOdds(box, e);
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
  if ('auto' in b.dataset) { store.set('auto', store.get('auto') === '0' ? '1' : '0'); autoUi(); autoPublish(); return; }
  if (b.dataset.an) return openAnalysis(b.dataset.an);
  if (b.dataset.hist) return openStory(b.dataset.hist);
  if ('x' in b.dataset) return dlg.close();
  if ('save' in b.dataset) {
    const name = dlg.querySelector('[data-rn]').value.trim(), avg = parseFloat(dlg.querySelector('[data-ra]').value.replace(',', '.')), id = dlg.dataset.id;
    if (!name || !(avg >= 0 && avg <= 15)) { dlg.querySelector('[data-msg]').textContent = 'Írd be a nevet és a lapátlagot.'; return; }
    try { await FB.setDoc(FB.doc(FB.db, 'refStats', id), { name, avg, t: Date.now() }); patch(); await showCards(dlg); }
    catch (x) { dlg.querySelector('[data-msg]').textContent = 'Nem sikerült menteni: ' + (x.code || x.message); }
    return;
  }
  if (b.dataset.go) {
    const d = out.querySelector(`details[data-id="${CSS.escape(b.dataset.go)}"]`);
    if (d) { const c = d.closest('.vs-card'); if (c) c.open = true; d.open = true; d.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    return;
  }
  if (b.dataset.tab) {
    const el = dlg;
    el.querySelectorAll('[data-tab]').forEach(t => t.setAttribute('aria-selected', t === b));
    el.querySelectorAll('[data-p]').forEach(p => p.hidden = p.dataset.p !== b.dataset.tab);
    if (b.dataset.tab === 'l') showTable(el);
    if (b.dataset.tab === 'c') showCards(el);
    if (b.dataset.tab === 'k') showLineup(el);
    if (b.dataset.tab === 's') liveDlg();
  } else if (b.dataset.d) { offset = +b.dataset.d; load(); }
  else if (b.dataset.v) { view = b.dataset.v; press(); draw(true); }
};
q.oninput = () => draw(true);

// ---------- automatikus tippközlés a Tippek oldalra (csak admin, amíg az oldal nyitva van) ----------
const AUTO = { pub: [], loaded: 0, busy: false, err: '' };
const AUTO_MIN = 68, AUTO_FILL = 62, AUTO_MAX = 4, AUTO_NEED = 2;   // napi 2–4 tipp, 68%-tól (ha kevés van, 62%-tól tölti fel kettőig)
const autoOk = () => !!(FB?.isAdmin && FB.getDocs && FB.query && FB.where && FB.collection && FB.updateDoc && FB.setDoc);
const autoOn = () => autoOk() && store.get('auto') === '1';   // a szerver (GitHub Actions) csinálja; ez csak tartalék, alapból ki van kapcsolva
let mkP = null; const markets = () => mkP ||= import('/js/markets.js');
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
const findEv = id => { for (const d of Object.values(dayStore)) if (d.ev[id]) return d.ev[id]; return null; };
async function autoLoad(force) {
  if (!force && Date.now() - AUTO.loaded < 6e5) return;
  const days = [day(Date.now() - 864e5), day(Date.now())];
  const res = await Promise.all(days.map(d => FB.getDocs(FB.query(FB.collection(FB.db, 'tips'), FB.where('date', '==', d)))));
  AUTO.pub = res.flatMap(s => s.docs.map(d => ({ id: d.id, ...d.data() }))).filter(t => t.auto === 'stats');
  AUTO.loaded = Date.now();
}
function autoCands() {
  const now = Date.now();
  return list.flatMap(e => {
    const x = E[e.id];
    if (!x?.ready || status(e).type.state !== 'pre' || tms(e.date) < now + 15 * 6e4 || !SCANS.includes(e.slug)) return [];
    if ([side(e, 'home'), side(e, 'away')].some(c => youthRe.test(c.team.displayName))) return [];
    return ['main', 'team'].flatMap(k => x[k] && mapKey(x[k].key) ? [{ e, t: x[k] }] : []);
  }).sort((a, b) => b.t.v - a.t.v).filter((z, i, all) => all.findIndex(y => y.e === z.e) === i);
}
async function autoPublish() {
  if (!autoOn() || offset !== 0 || AUTO.busy || !list.length) return; AUTO.busy = true;
  try {
    await autoLoad();
    const today = day(Date.now()), mine = AUTO.pub.filter(t => t.date === today), sk = 'pub.' + today;
    const gone = new Set(JSON.parse(store.get(sk) || '[]'));   // amit már közzétettünk (ha az admin törölte, nem tesszük vissza)
    if (mine.length >= AUTO_MAX) return;
    const free = autoCands().filter(z => !gone.has('vs_' + z.e.id) && !mine.some(t => t.sid === z.e.id));
    let pick = free.filter(z => z.t.v >= AUTO_MIN).slice(0, AUTO_MAX - mine.length);
    if (mine.length + pick.length < AUTO_NEED) pick = free.filter(z => z.t.v >= AUTO_FILL).slice(0, AUTO_NEED - mine.length);
    if (!pick.length) return;
    const { buildPick } = await markets();
    for (const { e, t } of pick) {
      const mp = mapKey(t.key), hn = side(e, 'home').team.displayName, an = side(e, 'away').team.displayName, od = await oddsOf(e).catch(() => null);
      const row = { sport: 'labdarugas', date: day(e.date), time: hm(e.date), league: e.lg, home: hn, away: an, mk: mp.mk, sd: mp.sd, ln: mp.ln, pick: buildPick({ sport: 'labdarugas', mk: mp.mk, sd: mp.sd, ln: mp.ln, home: hn, away: an }),
        odds: realOdds(t.key, od), tipster: FB.name || 'SpartansStats', status: 'pend', result: '', auto: 'stats', sid: e.id, conf: t.v, created: Date.now() };
      await FB.setDoc(FB.doc(FB.db, 'tips', 'vs_' + e.id), row);
      AUTO.pub.push({ id: 'vs_' + e.id, ...row }); gone.add('vs_' + e.id); store.set(sk, JSON.stringify([...gone]));
    }
    AUTO.err = '';
  } catch (x) { AUTO.err = 'Nem sikerült közzétenni: ' + (x.code || x.message); }
  finally { AUTO.busy = false; autoUi(); }
}
let lastSettle = 0;
// ha egy meccs véget ér (vagy javul a végeredmény), a közzétett tipp eredménye és állapota frissül
async function autoSettle() {
  if (!autoOn() || Date.now() - lastSettle < 45e3) return; lastSettle = Date.now();
  try {
    await autoLoad();
    const { evalTip } = await markets();
    for (const t of AUTO.pub) {
      const e = findEv(t.sid); if (!e || !isFinal(e)) continue;
      const h = reg(e, side(e, 'home')), a = reg(e, side(e, 'away')); if (isNaN(h) || isNaN(a)) continue;
      const res = `${h}-${a}`; if (t.result === res && t.status && t.status !== 'pend') continue;
      const st = evalTip({ ...t, sport: 'labdarugas', result: res }); if (!st) continue;
      await FB.updateDoc(FB.doc(FB.db, 'tips', t.id), { result: res, status: st });
      t.result = res; t.status = st;
    }
    AUTO.err = '';
  } catch (x) { AUTO.err = 'Az eredmény frissítése nem sikerült: ' + (x.code || x.message); }
  autoUi();
}
function autoUi() {
  if (!autoEl || !autoOk()) return;
  const on = autoOn(), n = AUTO.pub.filter(t => t.date === day(Date.now())).length, w = AUTO.pub.filter(t => t.status === 'win').length, l = AUTO.pub.filter(t => t.status === 'loss').length;
  autoEl.classList.toggle('off', !on);
  setH(autoEl, `<span>🤖 Böngészős tartalék-közzététel: <b>${on ? 'BE' : 'KI'}</b> · ma ${n}/${AUTO_MAX} tipp a Tippek oldalon${w + l ? ` · lezárt: ${w} nyert, ${l} vesztett` : ''}</span><button type="button" data-auto>${on ? 'Szüneteltetés' : 'Bekapcsolás'}</button>${AUTO.err ? `<small>${esc(AUTO.err)}</small>` : ''}`);
}
setInterval(tick, 1000);
load();
