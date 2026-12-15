# 1 vagy 0? – Számítógép architektúrák igaz/hamis gyakorló

Élő oldal: https://coldxyz1.github.io/szar_vizsga/

264 igaz/hamis állítás a megosztott Drive-mappa gyűjteményeiből (Igaz-Hamis gyűjtemény, tévesztett kérdések 1–3, mintavizsga, ZH-kidolgozás, pót-gyűjtemény), duplikátumok nélkül, a javítások magyarázatával.

- **Gyakorlás** – minden válasz után megfordul a kártya a helyes válasszal és a javítással
- **Mintavizsga** – 24 véletlen állítás, 10 perc, eredmény a végén
- **Hibáim** – a rontott állítások, kétszeri helyes válasz után lekerülnek (localStorage)
- **Olvasás** – nem kell válaszolni: minden állításnál ott a helyes válasz és a magyarázat (miért igaz/hamis), témánként, kereshetően, igaz/hamis szűrővel; az óravázlat (v5.11) alapján javított válaszok „Javítva” jelöléssel
- **Memóriatérkép** – minden állítás egy pont (zöld/piros/nem látott), témánkénti haladás; témára koppintva gyakorlás
- Okos sorrend: előbb a rontott, majd a még nem látott állítások
- Mobilra optimalizált: alsó gombsáv, húzható kártyák IGAZ/HAMIS pecséttel, rezgés, opcionális hang; telepíthető PWA, offline is megy
- Szűrés rész (I. ZH / II. ZH / Vizsga) és téma szerint; billentyűk: ←/H hamis, →/I igaz, Space tovább; mobilon húzható kártyák

Animációs technikák YouTube-tutorialok alapján: View Transitions API (Kevin Powell), egérkövető spotlight kártyák és betűkeverő szöveg (Hyperplexed), 3D flip card (Net Ninja), húzható kvízkártyák + GSAP timeline/stagger, saját konfetti részecskerendszer. Kurzor: lerp-es követőgyűrű (GSAP cursor follower), rugós csóva NYÁK-vezetékként (Frank's Laboratory / "damn satisfying cursor"), környezetfüggő állapotok, felizzó via-pontok.
