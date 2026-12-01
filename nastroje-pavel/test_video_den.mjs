// Video: Den za minutu v záběru a smyčka (Pavel 2026-11-27). Vyrobí dvě krátká zkušební videa ze zkušební předvolby:
// 1. bez smyčky: během záběru od 6 do 18 h v lednu se rozední a zase setmí (jas: 6:00 tma, poledne světlo, 18:00 tma),
// 2. se smyčkou: video je o 1 s prolnutí kratší (u krátkého čtvrtinu) a poslední snímek navazuje na první.
// Smyčka první sekundu přesune do prolnutí na konci, video tedy začíná o 1 s později (tady v 9:00).
// Po sobě uklidí předvolbu; výstup nechá jen při chybě.   node nastroje-pavel/test_video_den.mjs   (běžící náhled na :8000, ffmpeg)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
const KOREN = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const JMENO = 'zkouska-den', SOUBOR = path.join(KOREN, 'nastroje-pavel', 'video', 'predvolby', `${JMENO}.json`), VYSTUP = path.join(KOREN, 'videa', JMENO);
let chyb = 0;
const ok = (v, co) => { if (!v) chyb++; console.log(v ? '✅' : '❌', co); };
const mp4 = path.join(VYSTUP, `${JMENO}-1x1-zkouska.mp4`);
function vyrob(smycka) {
  fs.writeFileSync(SOUBOR, JSON.stringify({ nazev: 'zkouška dne', druh: 'video', formaty: ['1:1'], kratsi_strana: 360, fps: 30, zvetseni: 1, titulek: false, ...(smycka ? { smycka } : {}),
    zabery: [{ obdobi: 'zima', cas: '2026-01-14T06:00:00+01:00', pocasi: 'clear', delka: 4, den: { od: 6, do: 18 },
      body: [{ t: 0, ll: [48.8487, 17.1285], m_na_px: 0.8, noc: 0 }] }] }, null, 1));
  const v = execFileSync(process.execPath, [path.join(KOREN, 'nastroje-pavel', 'video.mjs'), JMENO, '--zkouska'], { cwd: KOREN, encoding: 'utf8', timeout: 300000 });
  return { vypis: v, dur: +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4], { encoding: 'utf8' }) };
}
// jas snímku v čase t (průměr šedé 0–255)
const jas = (t) => { const raw = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', mp4, '-frames:v', '1', '-vf', 'scale=32:32,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 20 });
  return raw.length ? raw.reduce((s, x) => s + x, 0) / raw.length : NaN; };
try {
  const a = vyrob(false);
  ok(Math.abs(a.dur - 4) < 0.3, `bez smyčky: délka ${a.dur.toFixed(2)} s`);
  ok(/hodiny stránky proti videu: \+0\.0 %/.test(a.vypis), 'hodiny stránky jdou s videem');
  const r = jas(0.1), po = jas(2), ve = jas(a.dur - 0.2);
  ok(po > r + 15 && po > ve + 15, `den: jas v 6:00 ${r.toFixed(0)} → poledne ${po.toFixed(0)} → 18:00 ${ve.toFixed(0)}`);
  const b = vyrob(true);
  ok(Math.abs(b.dur - 3) < 0.3, `se smyčkou: délka ${b.dur.toFixed(2)} s (4 s − 1 s prolnutí)`);
  const prvni = jas(0), posledni = jas(b.dur - 0.17), stred = jas(b.dur - 0.6);
  // poslední snímek je o jeden krok před prvním (zkouška 6 snímků/s = v Dni za minutu půl hodiny), proto jen „výrazně blíž než střed prolnutí“
  ok(Math.abs(posledni - prvni) < Math.abs(stred - prvni) * 0.75, `smyčka: poslední snímek (${posledni.toFixed(0)}) navazuje na první (${prvni.toFixed(0)}), uprostřed prolnutí ${stred.toFixed(0)}`);
} catch (e) { ok(false, `výroba videa: ${(e.stdout || '') + (e.stderr || e.message)}`.slice(0, 600)); }
fs.rmSync(SOUBOR, { force: true });
if (!chyb) fs.rmSync(VYSTUP, { recursive: true, force: true }); else console.log(`(výstup ponechán na prohlédnutí: ${path.relative(KOREN, VYSTUP)})`);
console.log(chyb ? `\n❌ ${chyb} chyb` : '\n✅ vše prošlo');
process.exit(chyb ? 1 : 0);
