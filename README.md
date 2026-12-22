# Armé Runner

Et selvstendig nettleserspill inspirert av mobile army-runner-spill. Styr en blå hær over en bro, velg porter som øker styrken, og bekjemp tre røde fiendebølger – inkludert en boss.

Spillet bruker HTML, CSS, JavaScript og Canvas 2D. Det har ingen eksterne biblioteker, fonter, bilder eller andre nedlastinger.

## Kjør lokalt

Fra repositoryets rotmappe:

```bash
python3 -m http.server 8080 --bind 127.0.0.1
```

Åpne deretter `http://127.0.0.1:8080` i en moderne nettleser. Serveren binder kun til loopback og er ikke ment å eksponeres offentlig.

## Kontroller

- **Touch:** dra fingeren til venstre eller høyre
- **Mus:** hold inne og dra for å styre
- **Tastatur:** `A`/`D` eller venstre/høyre piltast
- **Pause:** `P` eller pause-knappen
- **Start på nytt:** Enter på seier/tap-skjermen

Hæren løper fremover og skyter automatisk når den når en fiende. Blå og gule porter gir tillegg eller multiplikatorer. Velg portene med omhu: en liten hær kan tape selv om den skyter kontinuerlig.

## Verifisering

Node.js 18 eller nyere kreves kun for testene, ikke for å spille.

```bash
npm run check
npm test
```

Testene dekker portlogikk, styringsgrenser, pause, kamputfallet og full gjennomspilling med både vinnende og tapende strategier.

## Filer

- `index.html` – tilgjengelig grensesnitt og spillskjermer
- `styles.css` – responsivt mobil- og desktopdesign
- `src/engine.js` – uavhengig og testbar spill-logikk
- `src/game.js` – Canvas-renderer, input, lyd og spilløkke
- `tests/engine.test.js` – automatiske tester
