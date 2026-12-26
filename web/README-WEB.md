# Minecraft LCE — wersja przeglądarkowa (WebGL)

## Uruchomienie

```bash
cd web
python3 -m http.server 8000
```
i otwórz http://localhost:8000 w przeglądarce.

> Uwaga: nie otwieraj `index.html` przez `file://` — moduł tekstury/atlasu i localStorage
> działają poprawnie tylko przez serwer HTTP (jak powyżej).

## Co tu jest

- Działający silnik voxel napisany w JavaScript/WebGL (`main.js`), grywalny w przeglądarce:
  generowanie terenu z seedem (równiny, jeziora, góry, plaże, drzewa, kwiaty, rudy),
  kopanie i stawianie bloków, kolizje i fizyka gracza, tryb latania, dotykowe sterowanie,
  zapis świata w `localStorage`.
- Oryginalne tekstury z tego repozytorium: `assets/terrain.png` to kopia
  `Minecraft.Client/Common/res/terrain.png`. Mapowanie kafli (który blok = który kafelek atlasu)
  odwzorowane z `Minecraft.Client/PreStitchedTextureMap.cpp` — patrz stała `T` w `main.js`.
- Bloki/ID zgodne z `Minecraft.World/Tile.h` (trawa 1, kamień 1/3, ziemia 3 itd. — uproszczone).

## Czego tu NIE ma (i dlaczego jest to osobny, duży projekt)

Prawdziwe „odpalenie tego kodu źródłowego w przeglądarce” oznaczałoby skompilowanie
oryginalnego C++ (1426 plików .cpp w `Minecraft.Client` + `Minecraft.World`) do WebAssembly
i napisanie warstwy zgodności dla:

| Podsystem oryginalny | Zamiennik webowy |
|---|---|
| DirectX 9 / biblioteki `4JLibs` (render) | WebGL |
| Win32 (`Windows64/Windows64_Minecraft.cpp`, `_tWinMain`) | Emscripten `main`, pętla w `requestAnimationFrame` |
| XInput / pad Xbox | Gamepad API |
| Miles Sound System + XACT (`.xwb/.xgs`) | WebAudio |
| Iggy (UI Flash) | HTML/CSS lub własny renderer |
| Xbox 360 / PS3 / PS Vita SDK, zapisywanie na konsolach | IndexedDB / `localStorage` |

Do tego dochodzą: 4J-owe rozszerzenia platformowe (`Common/`, `Durango`, `Orbis`, `PS3`…),
sieć LAN/Xbox Live, profile, trofea itd. Taka migracja to miesiące pracy, a nie jedna sesja —
dlatego niniejszy port odtwarza rozgrywkę i używa oryginalnych assetów, ale nie jest kompilacją
oryginalnego kodu C++. Gdybyś chciał kiedyś iść drogą Emscripten 1:1, naturalnym punktem startu
jest target `Release|x64` z `MinecraftPC.sln` (najbliższy PC) i podmiana katalogu `Windows64/`
na warstwę Emscripten, zaczynając od `Common/Consoles_App`.

## Sterowanie

WASD ruch • mysz rozglądanie (pointer lock) • LPM niszcz • PPM postaw • 1–9 / kółko wybór bloku •
Spacja skok • Shift sprint (w locie: w dół) • F tryb latania • Esc menu.
Bloki do paska wybiera się klikając paletę w menu głównym.
