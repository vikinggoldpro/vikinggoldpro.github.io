// SpartansStats – automatikus tippközlés és eredmény-frissítés (GitHub Actions futtatja, böngésző nélkül)
import { getNow, day, ymd, hm, tms, reg, side, status, isFinal, LANDS, SCANS, goalsStage, E, parseOdds, mapKey, realOdds, youthRe } from './core.mjs';
import { buildPick, evalTip } from './markets.mjs';

const MAX = 4, NEED = 2, MIN = 68, FILL = 62;      // napi 2–4 tipp (68%-tól, szükség esetén 62%-tól)
const FROM_H = 8, TO_H = 21, EVERY = 55 * 6e4;      // közzététel: 8–22 óra között, legfeljebb óránként
const TOMORROW_H = 12;                               // a holnapi meccsekre tippet ettől az órától (budapesti idő) keres
const BUDGET = 4 * 6e4;                              // az elemzésre szánt idő: ha lejár, abból teszünk ki tippet, amit addig kiértékeltünk
const budapestHour = t => +new Date(t).toLocaleTimeString('hu-HU', { timeZone: 'Europe/Budapest', hour: '2-digit', hour12: false }).slice(0, 2);
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const NAME = 'SpartansStats';   // a tippadó neve az automatikus tippeken (a GitHub "TIPSTER" változóval felülírható)
// szorzó: valódi, ha az ESPN adja; kettős esélynél az 1X2 szorzókból számolva; különben a modell valószínűségéből becsülve (kb. 5% fogadóirodai árrés)
const estOdds = v => Math.max(1.05, Math.round(100 / v * .95 * 100) / 100);
function pickOdds(key, od, conf) {
  const r = realOdds(key, od); if (r) return { odds: r, src: 'real' };
  if (od) {
    const dc = (x, y) => x > 1 && y > 1 ? Math.round(100 / (1 / x + 1 / y)) / 100 : 0, d = key === '1X' ? dc(od.h, od.d) : key === 'X2' ? dc(od.d, od.a) : key === '12' ? dc(od.h, od.a) : 0;
    if (d > 1) return { odds: d, src: 'real' };
  }
  return { odds: estOdds(conf), src: 'model' };
}

const boards = {};
const landOf = slug => LANDS[slug?.split('.')[0]];
async function board(date) {   // egy nap meccsei: id -> esemény (bajnokság-azonosítóval és névvel)
  if (boards[date]) return boards[date];
  const out = {}, d8 = date.replaceAll('-', '');
  // 1) az összesített lista
  try {
    const d = await getNow(`all/scoreboard?dates=${d8}&limit=900`);
    const lg = {}; (d.leagues || []).forEach(l => lg[l.id] = l);
    (d.events || []).forEach(e => {
      e.lid = e.uid?.match(/l:(\d+)/)?.[1]; const l = lg[e.lid];
      e.slug = l?.slug || e.league?.slug;
      e.lg = (landOf(e.slug) ? landOf(e.slug) + ': ' : '') + (l?.name || (e.season?.slug || 'Egyéb').replaceAll('-', ' '));
      out[e.id] = e;
    });
    const withSlug = Object.values(out).filter(e => e.slug).length, scan = Object.values(out).filter(e => SCANS.includes(e.slug)).length;
    log(`${date}: összesített lista: ${Object.keys(out).length} meccs, ebből bajnokság-azonosítóval ${withSlug}, a figyeltek között ${scan}`);
  } catch (x) { log(`${date}: az összesített lista nem jött le:`, x.message); }
  // 2) ha az összesítőből nem jött ki a figyelt bajnokságok egyike sem, bajnokságonként kérdezzük le
  if (!Object.values(out).some(e => SCANS.includes(e.slug))) {
    log(`${date}: bajnokságonkénti lekérdezés`);
    let q = 0, ok = 0;
    await Promise.all([0, 1, 2, 3].map(async () => {
      while (q < SCANS.length) {
        const slug = SCANS[q++];
        try {
          const d = await getNow(`${slug}/scoreboard?dates=${d8}`); ok++;
          const name = d.leagues?.[0]?.name || slug;
          (d.events || []).forEach(e => { e.lid = d.leagues?.[0]?.id; e.slug = slug; e.lg = (landOf(slug) ? landOf(slug) + ': ' : '') + name; out[e.id] = e; });
        } catch (x) { log(`  ${slug}: ${x.message}`); }
      }
    }));
    log(`${date}: bajnokságonként ${ok}/${SCANS.length} lekérdezés sikerült, összesen ${Object.keys(out).length} meccs`);
  }
  return boards[date] = out;
}
const shift = (date, n) => day(new Date(date + 'T12:00:00Z').getTime() + n * 864e5);

export async function run(db, { now = Date.now(), tipster = process.env.TIPSTER || '' } = {}) {
  const today = day(now), tips = db.collection('tips'), name = tipster || NAME;
  const readDay = async d => (await tips.where('date', '==', d).get()).docs.map(x => ({ id: x.id, ...x.data() })).filter(t => t.auto === 'stats');

  // 1) lezárás: a befejezett meccsek tippjeinek eredménye és állapota (az elmúlt 4 napban)
  let settled = 0, open = 0, missing = 0;
  for (const d of Array.from({ length: 10 }, (_, k) => shift(today, k - 9))) {   // az elmúlt 10 nap
    for (const t of await readDay(d)) {
      try {
        if (!t.tfix) {   // egyszeri javítás: a régen kitett tippek neve és hiányzó szorzója
          const fix = { tipster: name, tfix: 1 };
          if (!(t.odds > 1) && t.conf) { fix.odds = estOdds(t.conf); fix.oddsSrc = 'model'; }
          await tips.doc(t.id).update(fix); Object.assign(t, fix); log('javítva:', t.home, '-', t.away, '→', name, fix.odds ? '@' + fix.odds : '');
        }
        if (t.status && t.status !== 'pend' && t.result) continue;   // már le van zárva
        const e = (await board(d))[t.sid] || (await board(shift(d, 1)))[t.sid];
        if (!e) { missing++; continue; }
        if (!isFinal(e)) { open++; continue; }
        const h = reg(e, side(e, 'home')), a = reg(e, side(e, 'away')); if (isNaN(h) || isNaN(a)) continue;
        const res = `${h}-${a}`; if (t.result === res && t.status && t.status !== 'pend') continue;
        const st = evalTip({ ...t, sport: 'labdarugas', result: res }); if (!st) continue;
        await tips.doc(t.id).update({ result: res, status: st }); settled++;
        log('lezárva:', t.home, '-', t.away, res, st);
      } catch (x) { log('lezárás hiba', t.id, x.message); }
    }
  }

  if (open || missing) log(`lezáratlan tipp: ${open} (a meccs még nem ért véget), ${missing} (a meccs nem található az ESPN-en)`);

  // 2) közzététel: mára (8–22 óra között) és holnapra (TOMORROW_H órától)
  const hr = budapestHour(now);
  if (hr < FROM_H || hr > TO_H) return { settled, published: 0, note: 'időablakon kívül' };
  const publishDay = async (d, label) => {
    const metaRef = db.doc(`statsAuto/${d}`), meta = (await metaRef.get()).data?.() || {};
    // a korábban kitett, még el nem kezdődött csapatgól tippeket (nem főtipp) főtippre cseréljük
    const todayEvs = await board(d), dayTips = await readDay(d);
    const team = dayTips.filter(t => (t.mk === 'tth' || t.mk === 'tta') && (!t.status || t.status === 'pend') && !t.result && todayEvs[t.sid] && status(todayEvs[t.sid]).type.state === 'pre');
    const teamIds = new Set(team.map(t => t.id));
    const ids = new Set((meta.ids || []).filter(i => !teamIds.has(i))); dayTips.forEach(t => { if (!teamIds.has(t.id)) ids.add(t.id); });
    if (team.length) log(`${label}: cserélendő csapatgól tipp:`, team.length);
    if (ids.size >= MAX) return { published: 0, note: 'a napi keret betelt' };
    if (!team.length && meta.t && now - meta.t < EVERY && ids.size >= NEED) return { published: 0, note: 'nemrég futott' };

    const todayAll = Object.values(await board(d)).filter(e => day(e.date) === d);
    const pre = todayAll.filter(e => status(e).type.state === 'pre'), late = pre.filter(e => tms(e.date) > now + 30 * 6e4), scan = late.filter(e => SCANS.includes(e.slug));
    let evs = scan.filter(e => ![side(e, 'home'), side(e, 'away')].some(c => youthRe.test(c.team.displayName)));
    log(`${label} meccs: ${todayAll.length} → még nem kezdődött: ${pre.length} → 30+ perc múlva: ${late.length} → figyelt bajnokság: ${scan.length} → ifjúsági nélkül: ${evs.length}`);
    if (!scan.length && late.length) log('nem figyelt bajnokságok:', [...new Set(late.map(e => e.slug || '?'))].slice(0, 25).join(', '));
    evs.sort((a, b) => SCANS.indexOf(a.slug) - SCANS.indexOf(b.slug) || tms(a.date) - tms(b.date));   // a nagy bajnokságok előre
    log(`${label}: elemzendő meccs:`, evs.length);
    const t0 = Date.now(); let i = 0, skipped = 0;
    await Promise.all([0, 1, 2, 3].map(async () => {
      while (i < evs.length) {
        if (Date.now() - t0 > BUDGET) { skipped = evs.length - i; i = evs.length; break; }
        const e = evs[i++]; try { await goalsStage(e); } catch (x) { log('elemzés hiba', e.id, x.message); }
      }
    }));
    if (skipped) log('időkeret lejárt, kihagyva:', skipped, 'meccs');
    log('kiértékelt meccs:', evs.filter(e => E[e.id]?.ready).length);

    // csak a főtipp kerül ki (a csapatgól tippeket nem tesszük ki)
    const cands = evs.flatMap(e => { const x = E[e.id]; return x?.ready ? ['main'].flatMap(k => x[k] && mapKey(x[k].key) ? [{ e, t: x[k] }] : []) : []; })
      .sort((a, b) => b.t.v - a.t.v).filter((z, k, all) => all.findIndex(y => y.e === z.e) === k)
      .filter(z => !ids.has('vs_' + z.e.id));
    let pick = cands.filter(z => z.t.v >= MIN).slice(0, MAX - ids.size);
    if (ids.size + pick.length < NEED) pick = cands.filter(z => z.t.v >= FILL).slice(0, NEED - ids.size);

    for (const { e, t } of pick) {
      const mp = mapKey(t.key), hn = side(e, 'home').team.displayName, an = side(e, 'away').team.displayName;
      let od = null; try { od = parseOdds(e.competitions?.[0]?.odds); } catch { }
      const po = pickOdds(t.key, od, t.v);
      const row = { sport: 'labdarugas', date: day(e.date), time: hm(e.date), league: e.lg, home: hn, away: an, mk: mp.mk, sd: mp.sd, ln: mp.ln,
        pick: buildPick({ sport: 'labdarugas', mk: mp.mk, sd: mp.sd, ln: mp.ln, home: hn, away: an }), odds: po.odds, oddsSrc: po.src, tfix: 1, tipster: name, status: 'pend', result: '',
        auto: 'stats', sid: e.id, conf: t.v, created: now };
      await tips.doc('vs_' + e.id).set(row); ids.add('vs_' + e.id);
      log('közzétéve:', hn, '-', an, '|', row.pick, `(${t.v}%) @${row.odds} (${po.src === 'real' ? 'valódi' : 'modell'} szorzó) – ${name}`);
    }
    // a csapatgól tippek helyét átvette a főtipp; ami megmaradt, azt töröljük, ha van legalább NEED főtipp (különben maradnak)
    let dropped = 0; const enough = ids.size >= NEED;
    for (const t of team) {
      if (ids.has(t.id)) continue;   // ugyanarra a meccsre már főtipp került (felülírta)
      if (enough) { await tips.doc(t.id).delete(); dropped++; log('törölve (csapatgól, nem főtipp):', t.home, '-', t.away, '|', t.pick); }
      else ids.add(t.id);
    }
    if (team.length && !enough) log('kevesebb mint', NEED, 'főtipp van, a régi tippek egyelőre maradnak');
    await metaRef.set({ ids: [...ids], t: now });
    log(`összesen ${label}:`, ids.size, 'tipp, most közzétéve:', pick.length);
    return { published: pick.length, total: ids.size, replaced: team.length, analyzed: evs.filter(e => E[e.id]?.ready).length, candidates: cands.length };
  };
  const days = { [today]: await publishDay(today, 'ma') };
  if (hr >= TOMORROW_H) { const tm = shift(today, 1); days[tm] = await publishDay(tm, 'holnap'); }
  return { settled, published: Object.values(days).reduce((n, x) => n + x.published, 0), days };
}
