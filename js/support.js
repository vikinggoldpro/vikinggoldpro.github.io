// Spartans Gold – Támogatás szekció (főoldal)
// ============================================================
//  EZT A RÉSZT TÖLTSD KI: írd be a saját linkjeidet / adataidat.
//  Ami üres marad (''), az nem jelenik meg az oldalon.
// ============================================================
const SUPPORT = {
  revolut: '',        // pl. 'https://revolut.me/felhasznalonev'
  paypal: '',         // pl. 'https://paypal.me/felhasznalonev'
  kofi: '',           // pl. 'https://ko-fi.com/felhasznalonev'
  buymeacoffee: '',   // pl. 'https://buymeacoffee.com/felhasznalonev'
  bank: {             // banki átutalás (magyar forint)
    owner: 'Teszt Tibor',        // a számlatulajdonos neve
    iban: 'HU00 0000 0000 0000 0000 0000 0000',         // pl. 'HU42 1177 3016 1111 1018 0000 0000'
    bic: '',          // nem kötelező
    comment: 'Spartans Gold támogatás'
  },
  crypto: [           // nem kötelező, pl. { name: 'Bitcoin', address: 'bc1...' }
  ],
  goal: { target: 0, current: 0, label: 'Havi fenntartási költség' }   // target: 0 = a célmérő nem jelenik meg
};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const okUrl = u => /^https:\/\/[^\s"'<>]+$/i.test(String(u || ''));
const box = document.getElementById('supportBox');

if (box) {
  document.head.insertAdjacentHTML('beforeend', `<style>
.sp-wrap{position:relative;overflow:hidden;border-radius:24px;padding:34px 26px;border:1px solid rgba(255,138,31,.32);background:radial-gradient(circle at 0 0,rgba(255,138,31,.18),transparent 55%),radial-gradient(circle at 100% 100%,rgba(59,140,255,.16),transparent 55%),linear-gradient(160deg,rgba(14,20,48,.9),rgba(6,9,25,.95));box-shadow:0 24px 60px -26px rgba(0,0,10,.9)}
.sp-head{text-align:center;max-width:640px;margin:0 auto 24px}
.sp-heart{display:inline-block;font-size:2.4rem;animation:spBeat 1.6s ease-in-out infinite;filter:drop-shadow(0 0 14px rgba(255,90,90,.55))}
@keyframes spBeat{0%,100%{transform:scale(1)}15%{transform:scale(1.18)}30%{transform:scale(1)}45%{transform:scale(1.12)}}
.sp-head h3{font-family:var(--head,Sora,sans-serif);font-size:1.5rem;margin:6px 0}.sp-head p{margin:0;color:#c2c0bd}
.sp-goal{max-width:520px;margin:0 auto 24px}.sp-goal p{display:flex;justify-content:space-between;margin:0 0 6px;font-size:.85rem;color:#c2c0bd}
.sp-bar{height:12px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden}.sp-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#ffc48a,#ff8a1f);box-shadow:0 0 16px rgba(255,138,31,.6);transform-origin:left;animation:spBar 1.2s cubic-bezier(.2,.8,.2,1) both}
@keyframes spBar{from{transform:scaleX(0)}}
.sp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}
.sp-card{position:relative;display:flex;flex-direction:column;gap:6px;padding:18px;border-radius:18px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:inherit!important;text-decoration:none;transition:transform .2s,border-color .2s,box-shadow .2s}
a.sp-card:hover{transform:translateY(-4px);border-color:rgba(255,138,31,.7);box-shadow:0 18px 36px -16px rgba(255,138,31,.45)}
.sp-card b{font-size:1.05rem}.sp-card small{color:#aaa6a2}.sp-card .go{margin-top:auto;font-weight:800;color:#ffc48a}
.sp-ic{font-size:1.6rem}
.sp-f{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:10px;background:rgba(0,0,10,.35);font-size:.82rem;word-break:break-all}
.sp-f span{min-width:0}.sp-f small{display:block}
.sp-cp{flex:0 0 auto;padding:6px 12px;border-radius:9px;border:1px solid rgba(255,138,31,.5);background:rgba(255,138,31,.12);color:#ffc48a;font:700 .76rem Inter,sans-serif;cursor:pointer}
.sp-cp.ok{background:#16a34a;border-color:#16a34a;color:#fff}
.sp-note{margin:20px auto 0;max-width:640px;text-align:center;font-size:.8rem;color:#9e9a96}
@media(prefers-reduced-motion:reduce){.sp-heart,.sp-bar i{animation:none}}
</style>`);

  const cards = [];
  [['revolut', '💳', 'Revolut', 'Gyors, díjmentes utalás'], ['paypal', '🅿️', 'PayPal', 'Bankkártyával vagy egyenleggel'], ['kofi', '☕', 'Ko-fi', 'Egyszeri vagy havi támogatás'], ['buymeacoffee', '🥤', 'Buy Me a Coffee', 'Egy kávé ára is sokat jelent']]
    .forEach(([k, ic, n, d]) => { if (okUrl(SUPPORT[k])) cards.push(`<a class="sp-card" href="${esc(SUPPORT[k])}" target="_blank" rel="noopener noreferrer"><span class="sp-ic">${ic}</span><b>${n}</b><small>${d}</small><span class="go">Támogatom →</span></a>`); });

  const b = SUPPORT.bank || {};
  if (b.iban) {
    const f = (l, v) => v ? `<div class="sp-f"><span><small>${l}</small>${esc(v)}</span><button type="button" class="sp-cp" data-cp="${esc(v)}">Másolás</button></div>` : '';
    cards.push(`<div class="sp-card"><span class="sp-ic">🏦</span><b>Banki átutalás</b>${f('Név', b.owner)}${f('IBAN', b.iban)}${f('BIC / SWIFT', b.bic)}${f('Közlemény', b.comment)}</div>`);
  }
  (SUPPORT.crypto || []).filter(c => c && c.address).forEach(c => cards.push(`<div class="sp-card"><span class="sp-ic">🪙</span><b>${esc(c.name || 'Kripto')}</b><div class="sp-f"><span><small>Cím</small>${esc(c.address)}</span><button type="button" class="sp-cp" data-cp="${esc(c.address)}">Másolás</button></div></div>`));

  const g = SUPPORT.goal || {};
  const pct = g.target > 0 ? Math.max(0, Math.min(100, Math.round(g.current / g.target * 100))) : -1;
  const goal = pct >= 0 ? `<div class="sp-goal"><p><span>${esc(g.label || 'Cél')}</span><b>${esc(g.current)} / ${esc(g.target)} Ft · ${pct}%</b></p><div class="sp-bar"><i style="width:${pct}%"></i></div></div>` : '';

  const empty = `<div class="sp-card" style="max-width:420px;margin:0 auto;text-align:center"><span class="sp-ic">✉️</span><b>Szeretnél támogatni?</b><small>A támogatási lehetőségek hamarosan itt lesznek. Addig írj nekünk, és megmutatjuk, hogyan tudsz segíteni.</small><a class="btn" href="/elerhetosegek" style="margin-top:8px">Üzenet küldése</a></div>`;

  box.innerHTML = `<div class="sp-wrap"><div class="sp-head"><span class="sp-heart" aria-hidden="true">❤️</span><h3>Támogasd a Spartans Goldot</h3><p>Az oldal ingyenes marad. Ha hasznosnak találod, a támogatásoddal segítesz az üzemeltetésben és az új funkciók fejlesztésében. Köszönjük!</p></div>${goal}<div class="sp-grid">${cards.join('') || empty}</div><p class="sp-note">A támogatás önkéntes adomány: nem vásárlás, nem ad külön előnyt vagy hozzáférést, és nem jelent garanciát semmilyen tippre vagy eredményre.</p></div>`;

  box.addEventListener('click', async ev => {
    const bt = ev.target.closest('[data-cp]'); if (!bt) return;
    const v = bt.dataset.cp;
    try { await navigator.clipboard.writeText(v); } catch {
      const t = document.createElement('textarea'); t.value = v; document.body.append(t); t.select(); try { document.execCommand('copy'); } catch { } t.remove();
    }
    const old = bt.textContent; bt.textContent = 'Másolva ✓'; bt.classList.add('ok');
    setTimeout(() => { bt.textContent = old; bt.classList.remove('ok'); }, 1600);
  });
}s
