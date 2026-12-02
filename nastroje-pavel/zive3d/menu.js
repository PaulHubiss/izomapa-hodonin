// ---------- levé menu 3D mapy (nastroje-pavel/zive3d/menu.js) ----------
// sestav.py ho vloží do zive.js místo značky „// @menu.js“ (sdílí VZ, pouzij, nastavKameru, ridic, chuze, AUTA…).
// Návrh: navrhy/menu3d.html, 2. kolo „A + B“ (Pavel 2026-12-01): prohlížení jako menu 2D izomapy (lišta + panel),
// pěšky a za volantem herní lišta a ukazatele přes mapu. Míry a barvy převzaté z web/nase.css (lišta 66 px, panel
// 320 px, okraj 16 px, sklo, zlatá vybraná volba, nadpisy sekcí #92dcf8); 2D izomapa se nemění (PROJEKT.md).
// Do 3D zatím nepatří nic z 2D (Místa, Vrstvy, Hledat…), jen to, co je ve 3D (Pavel 2026-12-01).
const MENU_CSS = document.createElement('style');
MENU_CSS.textContent = `
  :root{--nb-sklo:rgba(20,30,44,.5);--nb-plocha:rgba(255,255,255,.08);--nb-plocha-2:rgba(255,255,255,.16);--nb-hrana:rgba(255,255,255,.22);
    --nb-rozmaz:blur(18px) saturate(1.5) brightness(.55);--nb-lesk:linear-gradient(160deg,rgba(255,255,255,.14),rgba(255,255,255,0) 45%);
    --nb-odlesk:inset 0 1px 1px rgba(255,255,255,.38),inset 0 -1px 1px rgba(255,255,255,.08);--nb-stin:0 1px 2px rgba(10,20,30,.22),0 6px 18px -4px rgba(10,20,30,.32);
    --nb-akcent:#92dcf8;--nb-zlata:#f2c66d;--nb-na-zlate:#101a26;--nb-r:10px;--nb-r2:6px;--nb-okraj:16px;--nb-lista:66px;--nb-panel:320px;--muted:#d2dbe4}
  .m3,.m3 *{box-sizing:border-box}
  .m3{font:15px/1.4 'Source Sans 3',system-ui,-apple-system,sans-serif;color:#fff;-webkit-user-select:none;user-select:none}
  .m3 button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}
  .m3 svg{width:18px;height:18px;flex:none;display:block}
  .m3 [hidden],.m3[hidden]{display:none!important}
  .m3 .listuj{display:grid;grid-template-columns:34px 1fr 34px;gap:4px}
  .m3 .listuj button{min-height:34px;border-radius:var(--nb-r2);background:var(--nb-plocha);border:1px solid var(--nb-hrana);display:grid;place-items:center;font-size:14px}
  .m3 .listuj button:hover{background:var(--nb-plocha-2)}
  .m3 .listuj .nazev{font-weight:700}
  .m3 .listuj .nazev.vlastni{font-weight:400;color:var(--muted)}
  .m3-sklo{background:var(--nb-lesk),var(--nb-sklo);border:1px solid var(--nb-hrana);border-radius:var(--nb-r);-webkit-backdrop-filter:var(--nb-rozmaz);backdrop-filter:var(--nb-rozmaz);box-shadow:var(--nb-odlesk),var(--nb-stin)}
  .m3-rail{position:fixed;z-index:6;top:var(--nb-okraj);bottom:var(--nb-okraj);left:var(--nb-okraj);width:var(--nb-lista);padding:8px 6px;display:flex;flex-direction:column;gap:4px}
  .m3-rail>button{display:grid;justify-items:center;gap:2px;padding:8px 0 6px;border-radius:var(--nb-r2);font-size:11.5px;line-height:1.2;text-align:center;position:relative}
  .m3-rail>button:hover{background:var(--nb-plocha)}
  .m3-rail>button.on,.m3-rail>button.on:hover{background:var(--nb-zlata);color:var(--nb-na-zlate);font-weight:700}
  .m3-rail>button svg{width:21px;height:21px}
  .m3-rail .logo{display:grid;place-items:center;padding:2px 0 8px;margin-bottom:4px;border-bottom:1px solid var(--nb-hrana)}
  .m3-rail .logo img{width:34px;height:34px;border-radius:var(--nb-r2);display:block}
  .m3-rail .vice{margin-top:auto}
  .m3-rail .novy{position:absolute;top:5px;right:9px;width:7px;height:7px;border-radius:50%;background:var(--nb-zlata);box-shadow:0 0 0 2px rgba(20,30,44,.8)}
  .m3-rail>button.konec{color:#ffb3a8}
  .m3-panel{position:fixed;z-index:6;top:var(--nb-okraj);left:calc(var(--nb-okraj) + var(--nb-lista) + 10px);width:var(--nb-panel);max-height:calc(100% - 2*var(--nb-okraj));padding:14px;display:grid;gap:12px;align-content:start;overflow:auto;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.3) transparent;-webkit-overflow-scrolling:touch}
  .m3-head{display:flex;align-items:flex-start;gap:10px;padding-bottom:8px;border-bottom:1px solid transparent;border-image:linear-gradient(90deg,rgba(255,255,255,.34),rgba(255,255,255,.14) 60%,rgba(255,255,255,0)) 1}
  .m3-head>div{flex:1;min-width:0}
  .m3-head h1{margin:0;font-weight:400;font-size:24px;line-height:1.1}
  .m3-head h1 span{font-weight:700}
  .m3-head .sub{margin:3px 0 0;font-size:14px;color:var(--muted)}
  .m3-panel.zavreny{width:auto;padding:9px 14px;cursor:pointer}
  .m3-panel.zavreny .m3-head{padding:0;border:0;align-items:center}
  .m3-panel.zavreny h1{font-size:20px;white-space:nowrap}
  .m3-panel.zavreny .sub{margin:0;font-size:14px}
  .m3-panel.zavreny .m3-head>div{display:flex;align-items:baseline;gap:10px}
  .m3-panel.zavreny .ikb,.m3-panel.zavreny .m3-pane{display:none}
  .m3-panel.zavreny:hover{background:var(--nb-lesk),rgba(20,30,44,.62)}
  .m3 .ikb{width:34px;height:34px;display:grid;place-items:center;border-radius:var(--nb-r2);background:var(--nb-plocha);border:1px solid var(--nb-hrana);flex:none}
  .m3 .ikb:hover{background:var(--nb-plocha-2)}
  .m3-pane{display:grid;gap:14px;align-content:start}
  .m3 .label{margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--nb-akcent);display:flex;gap:6px}
  .m3 .label em{margin-left:auto;font-style:normal;letter-spacing:0;text-transform:none;color:var(--muted);font-weight:400}
  .m3 .chips{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:3px;background:var(--nb-plocha);border-radius:var(--nb-r2);padding:3px}
  .m3 .chips button{min-height:30px;padding:4px 0;border-radius:4px;font-size:14px;text-align:center}
  .m3 .chips button:hover{background:var(--nb-plocha-2)}
  .m3 .chips button.on{background:var(--nb-zlata);color:var(--nb-na-zlate);font-weight:700}
  .m3 input.den{-webkit-appearance:none;appearance:none;width:100%;height:6px;border-radius:3px;margin:8px 0 4px;cursor:pointer;
    background:linear-gradient(90deg,#2b3b6b,#f29a5b 27%,#ffe7a3 36%,#ffe7a3 64%,#f29a5b 72%,#2b3b6b)}
  .m3 input.den::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.4)}
  .m3 input.den::-moz-range-thumb{width:18px;height:18px;border:0;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.4)}
  .m3 .ends{display:flex;justify-content:space-between;font-size:12px;color:var(--muted)}
  .m3 .sw{display:flex;align-items:center;gap:8px;font-size:14px;cursor:pointer;padding:1px 0;min-height:26px}
  .m3 .sw .t{flex:1}
  .m3 .sw .t small{color:var(--muted);font-size:12.5px;margin-left:4px}
  .m3 .sw svg{width:16px;height:16px;color:var(--nb-akcent)}
  .m3 .sw i{width:34px;height:20px;border-radius:10px;background:var(--nb-plocha-2);position:relative;flex:none;transition:background .15s}
  .m3 .sw i::after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.3);transition:left .15s}
  .m3 .sw i.on{background:var(--nb-akcent)}
  .m3 .sw i.on::after{left:16px}
  .m3 .radek{display:grid;grid-template-columns:74px 1fr;align-items:center;gap:8px;font-size:14px}
  .m3 .radek>span{color:var(--muted)}
  .m3 .radek+.radek{margin-top:6px}
  .m3 .popis{margin:6px 0 0;font-size:12.5px;color:var(--muted)}
  .m3 .cipy{display:flex;flex-wrap:wrap;gap:6px}
  .m3 .cip{padding:5px 10px;border-radius:999px;background:var(--nb-plocha);border:1px solid var(--nb-hrana);font-size:13.5px}
  .m3 .cip:hover{background:var(--nb-plocha-2)}
  .m3 .cip.on{background:var(--nb-zlata);color:var(--nb-na-zlate);font-weight:700;border-color:var(--nb-zlata)}
  .m3 .seznam{display:grid;gap:4px}
  .m3 .seznam button{display:flex;align-items:center;gap:10px;padding:7px 8px;border-radius:var(--nb-r2);text-align:left;font-size:14px;background:var(--nb-plocha);border:1px solid transparent}
  .m3 .seznam button:hover{background:var(--nb-plocha-2)}
  .m3 .seznam button.on{border-color:var(--nb-zlata);background:rgba(242,198,109,.14)}
  .m3 .seznam button:disabled{cursor:default;opacity:.62}
  .m3 .seznam button svg{width:20px;height:20px;color:var(--nb-akcent)}
  .m3 .seznam button.on svg{color:var(--nb-zlata)}
  .m3 .seznam small{display:block;color:var(--muted);font-size:12.5px}
  .m3 .seznam .nove{margin-left:auto;font-size:11px;font-weight:700;color:var(--nb-na-zlate);background:var(--nb-zlata);border-radius:4px;padding:0 5px}
  .m3 .vykon{display:flex;align-items:center;gap:6px;color:var(--muted);font-size:12.5px;font-variant-numeric:tabular-nums}
  .m3 .vykon svg{width:14px;height:14px;color:#7fe0a0}
  .m3 .tabulka{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:13.5px}
  .m3 .tabulka>span:nth-child(even){color:var(--muted)}
  .m3 kbd{display:inline-grid;place-items:center;min-width:26px;height:26px;padding:0 6px;border-radius:5px;font:700 12px/1 'Source Sans 3',system-ui,sans-serif;
    background:linear-gradient(#ffffff26,#ffffff10);border:1px solid var(--nb-hrana);border-bottom-width:3px;color:#fff}
  .m3 kbd.siroka{min-width:86px}
  .m3 kbd.drzi{background:var(--nb-zlata);color:var(--nb-na-zlate);border-color:#b48b3a}
  .m3 .klavesy{display:grid;grid-template-columns:auto 1fr;gap:6px 10px;align-items:center;font-size:13.5px}
  .m3 .klavesy>div:nth-child(odd){display:flex;gap:3px}
  .m3 .klavesy>div:nth-child(even){color:var(--muted)}
  .m3 .wasd{display:grid;grid-template-columns:repeat(3,26px);gap:3px}
  .m3 .wasd kbd:first-child{grid-column:2}
  .m3 .zalozky{display:flex;gap:3px;background:var(--nb-plocha);border-radius:var(--nb-r2);padding:3px;margin-bottom:8px}
  .m3 .zalozky button{flex:1;display:flex;align-items:center;justify-content:center;gap:5px;min-height:28px;border-radius:4px;font-size:13px}
  .m3 .zalozky button svg{width:15px;height:15px}
  .m3 .zalozky button.on{background:var(--nb-zlata);color:var(--nb-na-zlate);font-weight:700}
  .m3 svg.pad{width:100%;height:auto;max-height:124px}
  .m3 svg.dotyk{width:100%;height:auto}
  .m3 .legenda{list-style:none;margin:4px 0 0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:3px 10px;font-size:13px}
  .m3 .legenda b{display:inline-grid;place-items:center;width:17px;height:17px;border-radius:50%;background:var(--nb-zlata);color:var(--nb-na-zlate);font-size:11px;margin-right:5px}
  .m3 .tacho{display:flex;align-items:center;gap:14px}
  .m3 .tacho svg{width:104px;height:80px}
  .m3 .tacho .cisla{display:grid;gap:2px;font-size:13px;color:var(--muted)}
  .m3 .tacho .cisla b{color:#fff;font-size:15px;font-variant-numeric:tabular-nums}
  .m3 .akce{display:flex;gap:6px}
  .m3 .akce button{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;min-height:34px;border-radius:var(--nb-r2);background:var(--nb-plocha);border:1px solid var(--nb-hrana);font-size:13.5px;font-weight:600}
  .m3 .akce button:hover{background:var(--nb-plocha-2)}
  .m3 .akce kbd{min-width:0;height:18px;font-size:10.5px;border-bottom-width:2px;padding:0 4px}
  .m3-ovl{position:fixed;z-index:6;right:var(--nb-okraj);bottom:var(--nb-okraj);display:grid;padding:4px;gap:2px}
  .m3-ovl button{width:38px;height:38px;display:grid;place-items:center;border-radius:var(--nb-r2)}
  .m3-ovl button:hover{background:var(--nb-plocha)}
  .m3-hud-tacho{position:fixed;z-index:6;right:var(--nb-okraj);bottom:var(--nb-okraj);padding:10px 14px}
  .m3-hud-mise{position:fixed;z-index:6;top:var(--nb-okraj);left:50%;transform:translateX(-50%);padding:7px 14px;display:flex;align-items:center;gap:8px;font-size:14px;white-space:nowrap}
  .m3-hud-mise svg{color:var(--nb-zlata)}
  .m3-hud-mise b{color:var(--nb-zlata)}
  .m3-hud-mise small{color:var(--muted);font-size:14px;font-variant-numeric:tabular-nums}
  .m3-hud-klavesy{position:fixed;z-index:6;bottom:var(--nb-okraj);left:50%;transform:translateX(-50%);padding:8px 12px;display:flex;align-items:center;gap:14px;font-size:13px;color:var(--muted);white-space:nowrap}
  .m3-hud-klavesy span{display:flex;align-items:center;gap:5px}
  .m3-hud-klavesy kbd{height:22px;min-width:22px;font-size:11px}
  @media (max-width:640px){.m3-hud-klavesy{display:none!important}}
  @media (pointer:coarse){.m3-hud-tacho{top:var(--nb-okraj);bottom:auto}.m3-hud-mise{top:auto;bottom:calc(var(--nb-okraj) + 120px)}}`;
document.head.appendChild(MENU_CSS);
{ const f = document.createElement('link'); f.rel = 'stylesheet'; f.href = 'https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;600;700&display=swap'; document.head.appendChild(f); }

// ---- ikony: Lucide (ISC), čára 2 px ----
const IKI = (s) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${s}</svg>`;
const IKP = (...d) => d.map((x) => `<path d="${x}"/>`).join('');
const IK = {
  vzhled: IKI('<circle cx="12" cy="12" r="4"/>' + IKP('M12 2v2', 'M12 20v2', 'm4.93 4.93 1.41 1.41', 'm17.66 17.66 1.41 1.41', 'M2 12h2', 'M20 12h2', 'm6.34 17.66-1.41 1.41', 'm19.07 4.93-1.41 1.41')),
  pohled: IKI('<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>'),
  mesto: IKI(IKP('M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z', 'M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2', 'M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2', 'M10 6h4', 'M10 10h4', 'M10 14h4', 'M10 18h4')),
  hra: IKI(IKP('M6 11h4', 'M8 9v4', 'M15 12h.01', 'M18 10h.01', 'M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z')),
  vice: IKI('<circle cx="12" cy="12" r="10"/>' + IKP('M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3', 'M12 17h.01')),
  zavrit: IKI(IKP('M18 6 6 18', 'm6 6 12 12')),
  volna: IKI('<circle cx="12" cy="12" r="3"/>' + IKP('M3 12a9 4 0 0 0 18 0', 'M3 12a9 4 0 0 1 18 0')),
  dron: IKI(IKP('M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z')),
  ulice: IKI(IKP('M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0') + '<circle cx="12" cy="12" r="3"/>'),
  chuze: IKI('<circle cx="12" cy="5" r="1"/>' + IKP('m9 20 3-6 3 6', 'm6 8 6 2 6-2', 'M12 10v4')),
  auto: IKI(IKP('M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2') + '<circle cx="7" cy="17" r="2"/>' + IKP('M9 17h6') + '<circle cx="17" cy="17" r="2"/>'),
  klav: IKI('<rect width="20" height="16" x="2" y="4" rx="2"/>' + IKP('M6 8h.001', 'M10 8h.001', 'M14 8h.001', 'M18 8h.001', 'M8 12h.001', 'M12 12h.001', 'M16 12h.001', 'M7 16h10')),
  mobil: IKI('<rect width="14" height="20" x="5" y="2" rx="2"/>' + IKP('M12 18h.01')),
  stopky: IKI(IKP('M10 2h4', 'M12 14l3-3') + '<circle cx="12" cy="14" r="8"/>'),
  parking: IKI('<rect width="18" height="18" x="3" y="3" rx="2"/>' + IKP('M9 17V7h4a3 3 0 0 1 0 6H9')),
  ferko: IKI('<circle cx="10" cy="7" r="4"/>' + IKP('M10.3 15H7a4 4 0 0 0-4 4v2', 'm21 21-1.9-1.9') + '<circle cx="17" cy="17" r="3"/>'),
  silnice: IKI(IKP('M4 19 8 5', 'm16 5 4 14', 'M12 6v2', 'M12 11v2', 'M12 16v2')),
  lide: IKI(IKP('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75') + '<circle cx="9" cy="7" r="4"/>'),
  voda: IKI(IKP('M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1', 'M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1', 'M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1')),
  plus: IKI(IKP('M5 12h14', 'M12 5v14')), minus: IKI(IKP('M5 12h14')),
  domu: IKI(IKP('M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8', 'M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z')),
  kompas: IKI('<circle cx="12" cy="12" r="10"/><g class="jehla"><polygon points="12 4 14.5 12 9.5 12" fill="#ff8a7a" stroke="none"/><polygon points="12 20 14.5 12 9.5 12" fill="currentColor" stroke="none" fill-opacity=".55"/></g>'),
  vykon: IKI(IKP('M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2')),
  zpet: IKI(IKP('M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5')),
  konec: IKI(IKP('m16 17 5-5-5-5', 'M21 12H9', 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4')),
  foto: IKI(IKP('M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z') + '<circle cx="12" cy="13" r="3"/>'),
};

// ---- stav menu ----
const OBDOBI = { spring: 'Jaro', summer: 'Léto', autumn: 'Podzim', winter: 'Zima' };
const MENU_ST = (() => { try { return JSON.parse(sessionStorage.getItem(`${KLIC}:menu`) || 'null'); } catch { return null; } })() || { sekce: 'vzhled', otevreny: true, herni: 'jizda', zal: 'klav' };
const VIDEL = (() => { try { return new Set(JSON.parse(localStorage.getItem('zive3d:videl') || '[]')); } catch { return new Set(); } })();
const ulozMenu = () => { try { sessionStorage.setItem(`${KLIC}:menu`, JSON.stringify(MENU_ST)); localStorage.setItem('zive3d:videl', JSON.stringify([...VIDEL])); } catch { /* soukromé okno */ } };
const herniRezim = () => VZ.kamera === 'auto' || VZ.kamera === 'chuze';

// ---- denní doba: posuvník 0–24 h → slunce, noc a hodina (VZ.slunce může být číslo = hodina) ----
const hodinaTed = () => VZ.hodina === 'plyne' ? HODINA.value : VZ.noc ? +VZ.hodina : typeof VZ.slunce === 'number' ? VZ.slunce : SLUNCE[VZ.slunce] ?? 14;
function nastavHodinu(h) {
  h = ((h % 24) + 24) % 24;
  VZ.hodina = h; VZ.slunce = Math.min(18.6, Math.max(6.4, h));
  VZ.noc = h < 7.9 || h > 15.6 ? 1 : 0;                         // soumrak a rozednívání počítá kresli() plynule (nocF)
}
const casSlovy = (h) => {
  const t = `${Math.floor(h)}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;
  const d = h < 4.5 ? 'noc' : h < 8 ? 'svítání' : h < 11 ? 'dopoledne' : h < 13 ? 'poledne' : h < 16 ? 'odpoledne' : h < 18 ? 'podvečer' : h < 22 ? 'večer' : 'noc';
  return `${t} · ${d}`;
};

// ---- stavební kameny ----
const chips = (klic, volby) => `<div class="chips">${volby.map(([v, t]) => `<button data-k="${klic}" data-v="${v}" class="${String(klic === 'sezona' ? SEASON : VZ[klic]) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
const sw = (klic, text, ik, pozn) => `<label class="sw" data-sw="${klic}">${ik ? IK[ik] : ''}<span class="t">${text}${pozn ? `<small>${pozn}</small>` : ''}</span><i class="${VZ[klic] ? 'on' : ''}"></i></label>`;
const sek = (nadpis, obsah, em = '') => `<div><p class="label">${nadpis}${em ? `<em>${em}</em>` : ''}</p>${obsah}</div>`;
const radek = (popisek, obsah) => `<div class="radek"><span>${popisek}</span>${obsah}</div>`;
const VYP = [[0, 'Ne'], [1, 'Ano']];
const KAMERY = [['volna', 'Volně', 'otáčet, posouvat a přiblížit myší'], ['dron', 'Dron', 'krouží nad městem sám'], ['ulice', 'Z ulice', 'nízko nad místem, kam se díváš'],
  ['chuze', 'Pěšky', 'procházka ve výšce očí'], ['auto', 'Za volantem', 'auto po městě, hry']];
const HRY = [['volna_jizda', 'silnice', 'Volná jízda', 'jezdi, kam chceš', 1], ['zavod', 'stopky', 'Závod s časem', 'připravujeme'], ['zaparkuj', 'parking', 'Zaparkuj', 'připravujeme'], ['ferko', 'ferko', 'Chytni Ferka', 'připravujeme']];
const KLAV = {
  shora: [['Tah', 'otáčet'], ['Pravé tlačítko', 'posun'], ['Kolečko', 'přiblížení'], ['Dvojklik', 'otáčet kolem místa'], ['<kbd>←</kbd><kbd>→</kbd>', 'předvolby'], ['<kbd>P</kbd>', 'velikost pixelu'], ['<kbd>R</kbd>', 'výchozí pohled']],
  dotyk: [['1 prst', 'otáčet'], ['2 prsty', 'přiblížení a posun'], ['Dvě klepnutí', 'otáčet kolem místa']],
};
const klavAuto = `<div class="klavesy"><div><div class="wasd"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div></div><div>plyn · zatáčení · brzda<br>(nebo šipky)</div>
  <div><kbd class="siroka">mezerník</kbd></div><div>ruční brzda, smyk</div><div><kbd>Enter</kbd></div><div>zpět na silnici</div><div><kbd>Esc</kbd></div><div>menu</div><div><kbd>R</kbd></div><div>konec jízdy</div></div>`;
const klavPesky = `<div class="klavesy"><div><div class="wasd"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div></div><div>chůze a úkrok<br>(šipky ← → otáčí)</div>
  <div><kbd class="siroka">Shift</kbd></div><div>běh</div><div><b style="font-weight:600">Tah myší</b></div><div>rozhlížení</div><div><b style="font-weight:600">Dvojklik</b></div><div>přejít tam</div><div><kbd>Esc</kbd></div><div>menu</div><div><kbd>R</kbd></div><div>konec procházky</div></div>`;
const padSvg = `<svg class="pad" viewBox="0 0 300 150" fill="none" stroke="rgba(255,255,255,.75)" stroke-width="2">
  <path d="M78 22h144c22 0 36 14 40 34l12 58c4 20-8 30-22 30-12 0-18-8-26-18l-10-12H86l-10 12c-8 10-14 18-26 18-14 0-26-10-22-30l12-58c4-20 18-34 38-34z" fill="rgba(255,255,255,.06)"/>
  <rect x="58" y="8" width="44" height="14" rx="6"/><rect x="198" y="8" width="44" height="14" rx="6"/><circle cx="96" cy="64" r="15"/><circle cx="186" cy="96" r="13"/>
  <circle cx="214" cy="52" r="6"/><circle cx="228" cy="66" r="6"/><circle cx="200" cy="66" r="6"/><circle cx="214" cy="80" r="6"/><path d="M114 92h20M124 82v20"/>
  <g fill="#f2c66d" stroke="none"><circle cx="96" cy="64" r="8"/><circle cx="220" cy="15" r="8"/><circle cx="80" cy="15" r="8"/><circle cx="214" cy="80" r="7"/><circle cx="228" cy="66" r="7"/></g>
  <g fill="#101a26" stroke="none" font-family="Source Sans 3, sans-serif" font-weight="700" font-size="11" text-anchor="middle"><text x="96" y="68">1</text><text x="220" y="19">2</text><text x="80" y="19">3</text><text x="214" y="84">4</text><text x="228" y="70">5</text></g></svg>
  <ul class="legenda"><li><b>1</b>zatáčení</li><li><b>2</b>plyn (RT)</li><li><b>3</b>brzda (LT)</li><li><b>4</b>ruční (A)</li><li><b>5</b>na silnici (B)</li></ul>
  <p class="popis">Ovladač přes Bluetooth zatím mapa nepozná, připravujeme.</p>`;
const dotykSvg = `<svg class="dotyk" viewBox="0 0 300 130" fill="none" stroke="rgba(255,255,255,.75)" stroke-width="2"><rect x="10" y="6" width="280" height="118" rx="16" fill="rgba(255,255,255,.06)"/>
  <g fill="rgba(255,255,255,.16)"><rect x="24" y="80" width="34" height="34" rx="8"/><rect x="64" y="80" width="34" height="34" rx="8"/><rect x="200" y="80" width="34" height="34" rx="8"/><rect x="240" y="80" width="34" height="34" rx="8"/><rect x="240" y="52" width="34" height="22" rx="6"/></g>
  <g fill="#fff" stroke="none" font-family="Source Sans 3, sans-serif" font-size="11" font-weight="700" text-anchor="middle"><text x="41" y="101">◀</text><text x="81" y="101">▶</text><text x="217" y="101">Brzda</text><text x="257" y="101">Plyn</text><text x="257" y="67">Ruční</text></g></svg>
  <p class="popis">Na telefonu tlačítka u spodních rohů obrazovky.</p>`;
const ovladani = () => `<div class="zalozky">${[['klav', 'Klávesnice'], ['hra', 'Ovladač'], ['mobil', 'Dotyk']].map(([k, t]) => `<button data-zal="${k}" class="${k === MENU_ST.zal ? 'on' : ''}">${IK[k]}${t}</button>`).join('')}</div>
  ${MENU_ST.zal === 'klav' ? (VZ.kamera === 'chuze' ? klavPesky : klavAuto) : MENU_ST.zal === 'hra' ? padSvg : dotykSvg}`;
function tachoSvg(kmh) {
  const f = Math.min(1, kmh / 110), a = (225 - 270 * f) * Math.PI / 180, x = 52 + 40 * Math.cos(a), y = 48 - 40 * Math.sin(a);
  return `<svg viewBox="0 0 104 80"><path d="M23.7 76.3A40 40 0 1 1 80.3 76.3" stroke="rgba(255,255,255,.2)" stroke-width="7" fill="none" stroke-linecap="round"/>
    ${f > 0.005 ? `<path d="M23.7 76.3A40 40 0 ${f > 0.68 ? 1 : 0} 1 ${x.toFixed(1)} ${y.toFixed(1)}" stroke="#f2c66d" stroke-width="7" fill="none" stroke-linecap="round"/>` : ''}
    <text x="52" y="54" text-anchor="middle" fill="#fff" font-family="Source Sans 3, sans-serif" font-size="26" font-weight="700">${Math.round(kmh)}</text>
    <text x="52" y="68" text-anchor="middle" fill="#d2dbe4" font-family="Source Sans 3, sans-serif" font-size="10">km/h</text></svg>`;
}
const JIZDA = { ujeto: 0 };                                       // metry v této jízdě (pro ukazatele)
const ujetoSlovy = () => JIZDA.ujeto < 1000 ? `${Math.round(JIZDA.ujeto)} m` : `${(JIZDA.ujeto / 1000).toFixed(1).replace('.', ',')} km`;

// ---- sekce panelu ----
const SEKCE = {
  vzhled: () => {
    const h = hodinaTed();
    return `
    ${sek('Roční období', chips('sezona', Object.entries(OBDOBI)))}
    ${sek('Denní doba', `<input class="den" type="range" min="0" max="24" step="0.25" value="${h}" aria-label="Denní doba"><div class="ends"><span>0:00</span><span>12:00</span><span>24:00</span></div>
      ${sw('realny', 'Podle skutečného času')}<label class="sw" data-sw="plyne"><span class="t">Den za minutu</span><i class="${VZ.hodina === 'plyne' ? 'on' : ''}"></i></label>`, `<span data-cas>${casSlovy(h)}</span>`)}
    ${sek('Počasí', chips('pocasi', [['jasno', 'Jasno'], ['mraky', 'Mraky'], ['dest', 'Déšť'], ['snih', 'Sníh']]) + `<div style="margin-top:8px">${radek('Mlha', chips('mlha', [[0, 'Žádná'], [1, 'Opar'], [2, 'Mlha']]))}</div>`)}
    ${(() => {                                                    // předvolby: jeden řádek ‹ název › (11 čipů zabralo 5 řádků)
      const k = Object.keys(PREDVOLBY).find(jePredvolba), n = Object.keys(PREDVOLBY).length, i = Object.keys(PREDVOLBY).indexOf(k) + 1;
      return sek('Předvolba', `<div class="listuj"><button data-listuj="-1" title="Předchozí (←)" aria-label="Předchozí předvolba">‹</button>
        <button data-listuj="1" class="nazev${k ? '' : ' vlastni'}" title="Další (→)">${k ? PREDVOLBY[k].nazev : 'Vlastní nastavení'}</button>
        <button data-listuj="1" title="Další (→)" aria-label="Další předvolba">›</button></div>`, `${k ? `${i} z ${n}` : ''}${herniRezim() ? '' : ' · ← →'}`);
    })()}
    ${sek('Kresba', radek('Pixel', chips('pix', [[1, '1×'], [2, '2×'], [3, '3×'], [4, '4×']])) + radek('Obrysy', chips('obrysy', [[0, 'Žádné'], [1, 'Jemné'], [2, 'Výrazné']]))
      + `<div style="margin-top:6px">${sw('kouty', 'Stín v koutech')}${sw('kreslene', 'Kreslené barvy')}</div>`, '<kbd style="height:18px;min-width:18px;font-size:10.5px;border-bottom-width:2px">P</kbd> pixel')}
    ${sek('Barvy a efekty', `<div class="cipy" style="margin-bottom:8px">${Object.entries(BARVY).map(([k, b]) => `<button class="cip${VZ.barvy === k ? ' on' : ''}" data-k="barvy" data-v="${k}">${b.nazev}</button>`).join('')}</div>`
      + radek('Maketa', chips('maketa', [[0, 'Ne'], [1, 'Slabá'], [2, 'Silná']])) + radek('Film', chips('film', [[0, 'Ne'], [1, 'Jemný'], [2, 'Výrazný']])))}`;
  },
  pohled: () => `
    ${sek('Pohled', `<div class="seznam">${KAMERY.map(([k, t, s]) => `<button data-kamera="${k}" class="${VZ.kamera === k ? 'on' : ''}">${IK[k]}<span>${t}<small>${s}</small></span>${(k === 'chuze' || k === 'auto') && !VIDEL.has(k) ? '<span class="nove">nové</span>' : ''}</button>`).join('')}</div>`)}
    ${sek('Ovládání', `<div class="tabulka">${(DOTYK ? KLAV.dotyk : KLAV.shora).map(([a, b]) => `<span>${a}</span><span>${b}</span>`).join('')}</div>`, DOTYK ? 'dotyk' : 'myš')}`,
  mesto: () => `
    ${sek('Život ve městě', sw('zivot', 'Lidé a zvířata', 'lide') + sw('auta', 'Auta', 'auto', AUTA ? String(AUTA.cars.length) : '') + sw('vlny', 'Vlnky na vodě', 'voda'))}
    ${sek('Stromy', chips('stromy', [['3d', '3D'], ['obrazky', 'Obrázky']]) + '<p class="popis">3D jsou jemnější, obrázky jako ve 2D mapě. Ve větru se houpou, na podzim padá listí, v zimě sníh z větví.</p>')}`,
  hra: () => `
    ${sek('Hry', `<div class="seznam">${HRY.map(([k, ik, t, s, ok]) => `<button data-hra="${k}" ${ok ? '' : 'disabled'} class="${ok && VZ.kamera === 'auto' ? 'on' : ''}">${IK[ik]}<span>${t}<small>${s}</small></span></button>`).join('')}</div>`)}
    ${sek('Ovládání', ovladani())}`,
  jizda: () => `
    ${sek('Jízda', `<div class="tacho">${tachoSvg(0)}<div class="cisla"><span>Volná jízda</span><span>Ujeto <b data-ujeto>${ujetoSlovy()}</b></span><span>Rekord <b>—</b></span></div></div>`)}
    <div class="akce"><button data-akce="silnice">${IK.zpet}Na silnici <kbd>Enter</kbd></button><button data-akce="konec">${IK.konec}Konec <kbd>R</kbd></button></div>`,
  ovladani: () => sek('Ovládání', ovladani()),
  vice: () => `
    ${sek('3D Hodonín', '<p class="popis" style="margin:0">Zkouška 3D mapy z izomapy: výřez 600 × 600 m u náměstí, stejná data jako 2D mapa. Zatím jen na tomhle počítači.</p>')}
    ${sek('Výkon', '<div class="vykon" data-vykon style="white-space:pre-line;align-items:flex-start"></div>')}
    <div class="akce"><button data-akce="foto">${IK.foto}Uložit obrázek</button></div>
    ${sek('Klávesy', `<div class="tabulka"><span><kbd>Esc</kbd></span><span>otevřít a zavřít menu</span><span><kbd>←</kbd><kbd>→</kbd></span><span>předvolby</span><span><kbd>P</kbd></span><span>velikost pixelu</span><span><kbd>R</kbd></span><span>výchozí pohled</span></div>`)}`,
};
const RAIL = {
  prohlizeni: [['vzhled', 'vzhled', 'Vzhled'], ['pohled', 'pohled', 'Pohled'], ['mesto', 'mesto', 'Město'], ['hra', 'hra', 'Hra']],
  auto: [['jizda', 'auto', 'Jízda'], ['hra', 'hra', 'Hra'], ['ovladani', 'klav', 'Ovládání'], ['vzhled', 'vzhled', 'Vzhled'], ['konec', 'konec', 'Konec']],
  chuze: [['ovladani', 'klav', 'Ovládání'], ['pohled', 'pohled', 'Pohled'], ['vzhled', 'vzhled', 'Vzhled'], ['konec', 'konec', 'Konec']],
};
const NADPIS = { vzhled: 'Vzhled', pohled: 'Pohled', mesto: 'Město', hra: 'Hra', jizda: 'Jízda', ovladani: 'Ovládání', vice: 'Více' };
// tečka u položky, kterou člověk ještě neotevřel (Pohled a Hra mají novinky)
const NOVE = new Set(['pohled', 'hra']);

// ---- prvky ----
const m3 = (tag, cls, html = '') => { const e = document.createElement(tag); e.className = `m3 ${cls}`; e.innerHTML = html; document.body.appendChild(e); return e; };
const rail = m3('nav', 'm3-rail m3-sklo');
const panel = m3('aside', 'm3-panel m3-sklo');
const ovl = m3('div', 'm3-ovl m3-sklo', [['plus', 'Přiblížit'], ['minus', 'Oddálit'], ['kompas', 'Natočit na sever'], ['domu', 'Výchozí pohled (R)']].map(([k, t]) => `<button data-ovl="${k}" title="${t}" aria-label="${t}">${IK[k]}</button>`).join(''));
const hudMise = m3('div', 'm3-hud-mise m3-sklo');
const hudTacho = m3('div', 'm3-hud-tacho m3-sklo');
const hudKlavesy = m3('div', 'm3-hud-klavesy m3-sklo');
const vRezimu = () => (VZ.kamera === 'auto' ? 'auto' : VZ.kamera === 'chuze' ? 'chuze' : 'prohlizeni');

function kresliRail() {
  const r = vRezimu(), sek = r === 'prohlizeni' ? MENU_ST.sekce : MENU_ST.herni;
  rail.innerHTML = `<span class="logo"><img src="site/favicon.svg" alt=""></span>`
    + RAIL[r].map(([k, ik, t]) => `<button data-sekce="${k}" class="${k === sek && MENU_ST.otevreny ? 'on' : ''}${k === 'konec' ? ' konec' : ''}">${IK[ik]}${t}${r === 'prohlizeni' && NOVE.has(k) && !VIDEL.has('menu:' + k) ? '<span class="novy" title="Novinka"></span>' : ''}</button>`).join('')
    + `<button class="vice${sek === 'vice' && MENU_ST.otevreny ? ' on' : ''}" data-sekce="vice">${IK.vice}Více</button>`;
}
function kresliPanel() {
  const r = vRezimu(), sek = r === 'prohlizeni' ? MENU_ST.sekce : MENU_ST.herni;
  const sub = r === 'auto' ? 'za volantem' : r === 'chuze' ? 'pěšky' : 'Město z otevřených dat, ve 3D';
  panel.classList.toggle('zavreny', !MENU_ST.otevreny);
  panel.innerHTML = `<div class="m3-head"><div><h1>Izometrický <span>Hodonín</span></h1><p class="sub">${MENU_ST.otevreny ? (r === 'prohlizeni' ? sub : `${NADPIS[sek] || ''} · ${sub}`) : sub}</p></div>
    <button class="ikb" data-zavrit title="Zavřít (Esc)" aria-label="Zavřít">${IK.zavrit}</button></div>
    <div class="m3-pane">${MENU_ST.otevreny ? (SEKCE[sek] || SEKCE.vzhled)() : ''}</div>`;
  menuVykon();
}
function kresliHud() {
  const r = vRezimu();
  ovl.hidden = r !== 'prohlizeni';
  ovl.querySelectorAll('[data-ovl="plus"],[data-ovl="minus"]').forEach((b) => { b.hidden = VZ.kamera === 'ulice'; });
  hudMise.hidden = r !== 'auto'; hudTacho.hidden = r !== 'auto';
  hudKlavesy.hidden = r === 'prohlizeni' || DOTYK;
  hudMise.innerHTML = `${IK.silnice}<b>Volná jízda</b><small data-ujeto>· ujeto ${ujetoSlovy()}</small>`;
  hudKlavesy.innerHTML = r === 'auto'
    ? '<span><kbd>W</kbd><kbd>S</kbd> plyn, brzda</span><span><kbd>A</kbd><kbd>D</kbd> zatáčení</span><span><kbd>␣</kbd> smyk</span><span><kbd>Enter</kbd> na silnici</span><span><kbd>Esc</kbd> menu</span>'
    : '<span><kbd>W</kbd><kbd>S</kbd> chůze</span><span><kbd>A</kbd><kbd>D</kbd> úkrok</span><span><kbd>Shift</kbd> běh</span><span>tah myší: rozhlížení</span><span><kbd>Esc</kbd> menu</span>';
}
// znovu vykreslit menu (dřív oznac() starého panelu; volá ho i zkouška)
function oznac() { kresliRail(); kresliPanel(); kresliHud(); ulozMenu(); }
// změna kamery (volá nastavKameru): herní režimy začínají se zavřeným panelem
let rezimMenu = null;
function menuKamera() {
  const r = vRezimu();
  if (rezimMenu && r !== rezimMenu) { MENU_ST.otevreny = r === 'prohlizeni'; MENU_ST.herni = r === 'auto' ? 'jizda' : 'ovladani'; JIZDA.ujeto = 0; }
  rezimMenu = r;
  oznac();
}

// ---- ovládání ----
const prepni = (klic, v) => {
  if (klic === 'sezona') return prepniObdobi(v);
  VZ[klic] = /^-?\d+(\.\d+)?$/.test(v) ? +v : v;
  oznac(); pouzij();
};
function otevriSekci(k) {
  if (k === 'konec') { VZ.kamera = 'volna'; pouzij(); return; }
  const r = vRezimu(), mam = r === 'prohlizeni' ? 'sekce' : 'herni';
  if (MENU_ST[mam] === k && MENU_ST.otevreny) MENU_ST.otevreny = false; else { MENU_ST[mam] = k; MENU_ST.otevreny = true; }
  VIDEL.add('menu:' + k);
  oznac();
}
rail.addEventListener('click', (e) => { const b = e.target.closest('[data-sekce]'); if (b) otevriSekci(b.dataset.sekce); });
panel.addEventListener('click', (e) => {
  if (panel.classList.contains('zavreny')) { MENU_ST.otevreny = true; oznac(); return; }
  const t = e.target;
  if (t.closest('[data-zavrit]')) { MENU_ST.otevreny = false; oznac(); return; }
  const c = t.closest('[data-k]'); if (c) return prepni(c.dataset.k, c.dataset.v);
  const s = t.closest('[data-sw]');
  if (s) {
    e.preventDefault();
    const k = s.dataset.sw;
    if (k === 'plyne') { if (VZ.hodina === 'plyne') nastavHodinu(HODINA.value); else { VZ.hodina = 'plyne'; VZ.noc = 1; VZ.realny = 0; } }
    else if (k === 'realny') { VZ.realny = VZ.realny ? 0 : 1; if (VZ.realny) { const d = new Date(); nastavHodinu(d.getHours() + d.getMinutes() / 60); } }
    else VZ[k] = VZ[k] ? 0 : 1;
    oznac(); pouzij(); return;
  }
  const p = t.closest('[data-predvolba]'); if (p) return pouzijPredvolbu(p.dataset.predvolba);
  const l = t.closest('[data-listuj]'); if (l) return listuj(+l.dataset.listuj);
  const kam = t.closest('[data-kamera]');
  if (kam) { VIDEL.add(kam.dataset.kamera); VZ.kamera = kam.dataset.kamera; pouzij(); return; }
  const h = t.closest('[data-hra]'); if (h && !h.disabled) { VZ.kamera = 'auto'; pouzij(); return; }
  const z = t.closest('[data-zal]'); if (z) { MENU_ST.zal = z.dataset.zal; oznac(); return; }
  const a = t.closest('[data-akce]');
  if (a) {
    if (a.dataset.akce === 'konec') { VZ.kamera = 'volna'; pouzij(); }
    if (a.dataset.akce === 'silnice' && ridic) ridic.zacni(ridic.poz.x, ridic.poz.y);
    if (a.dataset.akce === 'foto') ulozObrazek();
  }
});
// posuvník denní doby: táhnutí ukazuje hodinu, slunce a noc se nastaví hned (stínová mapa až po puštění)
panel.addEventListener('input', (e) => {
  if (!e.target.classList.contains('den')) return;
  VZ.realny = 0; nastavHodinu(+e.target.value);
  const l = panel.querySelector('[data-cas]'); if (l) l.textContent = casSlovy(+e.target.value);
  pouzij.slunceOdlozene = true;
});
panel.addEventListener('change', (e) => { if (e.target.classList.contains('den')) { pouzij.slunceOdlozene = false; oznac(); pouzij(); } });
ovl.addEventListener('click', (e) => {
  const b = e.target.closest('[data-ovl]'); if (!b) return;
  const k = b.dataset.ovl;
  if (k === 'domu') { VZ.kamera = 'volna'; pouzij(); controls.reset(); return; }
  if (k === 'kompas') return naSever();
  if (aktivni === cam) { cam.zoom = Math.max(controls.minZoom, Math.min(controls.maxZoom, cam.zoom * (k === 'plus' ? 1.4 : 1 / 1.4))); cam.updateProjectionMatrix(); controls.update(); }
});
function naSever() {                                               // plynule otočit kameru tak, aby sever byl nahoře
  const c = actl, o = aktivni, d0 = o.position.clone().sub(c.target), r = Math.hypot(d0.x, d0.z);
  const a0 = Math.atan2(d0.x, d0.z), t0 = performance.now();
  let da = -a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  const krok = () => {
    const f = Math.min(1, (performance.now() - t0) / 500), e = f * f * (3 - 2 * f), a = a0 + da * e;
    o.position.set(c.target.x + Math.sin(a) * r, c.target.y + d0.y, c.target.z + Math.cos(a) * r); c.update();
    if (f < 1) requestAnimationFrame(krok);
  };
  krok();
}
function ulozObrazek() {
  kresli();                                                       // čerstvý snímek do plátna (preserveDrawingBuffer)
  renderer.domElement.toBlob((blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `hodonin-3d-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'image/png');
}
// předvolba je vybraná, když nastavení (a případně období) odpovídá přesně jí
const jePredvolba = (p) => { const v = predvolbaVZ(p), s = PREDVOLBY[p].sezona; return (!s || s === SEASON) && Object.keys(ZAKLAD).every((k) => VZ[k] === v[k]); };
function listuj(d) {                                             // o jednu předvolbu dál / zpět, dokola
  const k = Object.keys(PREDVOLBY), i = k.findIndex(jePredvolba);
  pouzijPredvolbu(k[i < 0 ? (d > 0 ? 0 : k.length - 1) : (i + d + k.length) % k.length]);
}
function pouzijPredvolbu(p) {
  Object.assign(VZ, predvolbaVZ(p)); VZ.realny = 0;
  const s = PREDVOLBY[p].sezona;
  if (s && s !== SEASON) return prepniObdobi(s);
  oznac(); pouzij();
}
function prepniObdobi(s) {
  if (s === SEASON) return;
  const k = { p: cam.position.toArray(), t: controls.target.toArray(), z: cam.zoom };   // z ulice se vrací svrchní kamera
  try { sessionStorage.setItem(KLIC, JSON.stringify({ vz: { ...VZ, kamera: ['ulice', 'chuze', 'auto'].includes(VZ.kamera) ? 'volna' : VZ.kamera }, kam: k })); } catch { /* soukromé okno */ }
  ulozMenu();
  const q = new URLSearchParams(location.search); q.set('season', s);
  location.replace(`${location.pathname}?${q}`);
}
// výkon do sekce Více (volá smyčka jednou za sekundu)
let VYKON_TEXT = '';
function menuVykon(t) { if (t != null) VYKON_TEXT = t; const e = panel.querySelector('[data-vykon]'); if (e) e.textContent = VYKON_TEXT; }
// každý snímek: ukazatele jízdy, kompas, skutečný čas
let posl = null, poslKmh = -1, poslAz = 1e9, poslMin = -1;
function menuKrok() {
  if (VZ.kamera === 'auto' && ridic) {
    if (posl) JIZDA.ujeto += Math.hypot(ridic.poz.x - posl[0], ridic.poz.y - posl[1]);
    posl = [ridic.poz.x, ridic.poz.y];
    const kmh = Math.round(Math.hypot(ridic.vx, ridic.vy) * 3.6);
    if (kmh !== poslKmh) {
      poslKmh = kmh; hudTacho.innerHTML = `<div class="tacho">${tachoSvg(kmh)}</div>`;
      for (const e of document.querySelectorAll('[data-ujeto]')) e.textContent = (e.closest('.m3-hud-mise') ? '· ujeto ' : '') + ujetoSlovy();
      const t = panel.querySelector('.tacho svg'); if (t) t.outerHTML = tachoSvg(kmh);
    }
  } else posl = null;
  const az = Math.atan2(camDir.x, camDir.z);
  if (Math.abs(az - poslAz) > 0.01) { poslAz = az; const j = ovl.querySelector('.jehla'); if (j) j.setAttribute('transform', `rotate(${(az * 180 / Math.PI).toFixed(1)} 12 12)`); }
  if (VZ.realny) { const d = new Date(), m = d.getHours() * 60 + d.getMinutes(); if (m !== poslMin) { poslMin = m; nastavHodinu(m / 60); pouzij(); } }
}
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { MENU_ST.otevreny = !MENU_ST.otevreny; oznac(); }
});
