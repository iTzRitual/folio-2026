# Folio 2026 — plan optymalizacji i przekazanie pracy

Stan wyjściowy to `31d763ff` na `master`. Publiczny punkt odniesienia to [wersja na Vercelu](https://folio-2026-development.vercel.app/). Alias zmienia się po wdrożeniach. Do porównań zapisz SHA i adres konkretnego deploymentu.

## Cel Natana i kolejność prac

Priorytetem jest płynność na telefonie w trakcie całej wizyty oraz szybki dostęp do treści. Desktop działa dziś dość płynnie i stanowi wzorzec jakości. Zachowaj WebGL, wygięcie i odsłanianie tekstu, czytelność, materiały, wideo i charakter przejść. Zmierz koszt konkretnego efektu przed zmianą. Zmniejszenie rozdzielczości całej strony albo skrócenie animacji loadera nie rozwiąże obu problemów.

1. Utrwal powtarzalny pomiar wersji bazowej i nagrania referencyjne. Najpierw zbadaj przewijanie na telefonie oraz co blokuje pierwszą interakcję. Przy braku sprzętu wykonaj dostępną część i oznacz braki.
2. Usuń wymuszony przystanek na modelu telefonu. Sprawdź ruch w obie strony. Ta zmiana ma własne kryteria odbioru niezależne od FPS.
3. Rozdziel ładowanie portfolio, biurka i funkcji uruchamianych na żądanie. Po każdej zmianie sprawdź szybki skrót do studia i pierwszy wjazd na biurko.
4. Usuń największe źródła długich klatek z pomiaru. Jeśli ślad wskaże konkretny problem podczas zwykłego scrolla, zajmij się nim już po kroku 1. Powtórz test po rozgrzaniu telefonu.
5. Przygotuj naturalny chwyt w poziomie, porównaj kadry i sprawdź koszt nowego modelu. Zamknij pracę raportem przed i po, z osobną listą rzeczy wymagających oceny Natana.

## Dane wejściowe

Lokalne materiały na Macu są w `~/.codex/visualizations/2026/12/23/01a2a4bd-4f2c-7180-abbb-519cbfcc0988/Materialy/`. Najważniejsze są `Audyt-20b9270/Audyt.pdf` (s. 11–13 i 17–18, F-03), `Studio-CRT/Plan-przed-Awwwards.md` oraz starszy `Audyt-564fdbf/Audyt.pdf`. W repo są [metoda wcześniejszego profilowania desktopu](production-profile-baseline.md) i [kontrola jakości](quality-verification.md). Wyniki ze starego komputera nie opisują bieżącego mobile.

| Źródło | Środowisko | Czas | Transfer |
|---|---|---:|---:|
| Audyt s. 13, `564fdbf` | lokalne next start, mediana 3 prób | 10,36 s | 12,44 MB |
| Audyt s. 13, `20b9270` | ten sam protokół | 10,56 s | 13,52 MB |
| Rozpoznanie `31d763ff` | publiczny Vercel, 1 próba | 15,81 s | 14,80 MB |

W tabeli użyto profilu 390 × 844, DPR 2, 10 Mb/s, opóźnienie 80 ms, bez sztucznego spowalniania CPU. Osobna próba audytu przy 1,64 Mb/s i 150 ms trwała 50,81 s. Nie wyliczaj regresji między lokalnym testem a Vercel. Potrzeba świeżego porównania w tych samych warunkach.

Pomiar publiczny to Chrome headless, emulacja dotyku, świeży kontekst, cache wyłączony, CDP z wysyłaniem 5 Mb/s. W chwili gotowości renderera, braku loadera i obecności przycisku studia odczytano 123 zakończone wpisy navigation i resource, łącznie 14 800 355 B według `transferSize`. Po 8 s suma była taka sama. Metoda pomija niezakończone żądania i może zaniżać transfer z innych domen. To sygnał gotowości UI. Osobno sprawdź, kiedy strona faktycznie reaguje na dotyk.

| Co widać w tej próbie | Co sprawdzić najpierw |
|---|---|
| GLB 6,75 MB, w tym `hands-e/paper.glb` 2,75 MB i `hands-e/phone.glb` 0,48 MB | Papier to dłoń CV. Odłóż ją osobno od telefonu. |
| Edifier 0,92 MB, szafka 0,79 MB, deskorolka 0,53 MB, monitor 0,40 MB | Ustal najwcześniejszą widoczną klatkę i czas przygotowania każdego obiektu. |
| WebP 4,46 MB, w tym półka 0,61 MB i dwie grafiki kursów razem 0,65 MB | Ładuj przed wejściem sekcji, zachowaj ostrość widocznych okładek. |
| `wallpaper.jpeg` 2 × 517 551 B i `natan-mokrzycki.webp` 2 × 259 444 B | Porównaj pełny URL, inicjator, tryb żądania i cache w normalnej sesji. Możliwe 0,78 MB nadmiaru przy wyłączonym cache. |
| JS 1,14 MB w transferze | Zmierz parsowanie, wykonanie i inicjalizację funkcji docelowych. |

## Protokół przed i po

- Zbuduj każdą rewizję produkcyjnie w odizolowanym katalogu. Zostaw aktywny serwer deweloperski i jego `.next` w spokoju. Sprawdź wolne miejsce. Zapisz wersje Node, przeglądarki, system, GPU, zasilanie, temperaturę w miarę dostępności, orientację, DPR ekranu i faktyczne rozmiary buforów WebGL. Przy porównaniu Vercela używaj dwóch przypiętych wdrożeń i tego samego regionu.
- Na każdą rewizję i profil wykonaj po 5 zimnych startów w nowym kontekście i 3 powtórne z normalną pamięcią podręczną. Użyj obu profili sieci z audytu. Oddziel test diagnostyczny z wyłączonym cache. Zapisz wszystkie liczby, medianę oraz najgorszą próbę. Bez otwierania DevTools podczas serii czasowej. Ciężki trace nagraj w oddzielnej próbie.
- Zbieraj od nawigacji do pierwszej czytelnej klatki, zniknięcia loadera, pierwszego obsłużonego gestu i gotowości studia. Obserwuj `.js-only-app[data-renderer-status="ready"]`, brak `[aria-label="Loading portfolio"]` i `[data-loader-count]` oraz `[data-passage=studio]:not([hidden])` na stronie głównej. Potwierdź gest ruchem treści na kolejnej klatce. Dla bezpośrednich wejść użyj konkretnej interakcji w widoku docelowym. Zachowaj waterfall z inicjatorami i transferem do każdego punktu oraz po pełnym przejściu trasy.
- Na rzeczywistym iPhonie w Safari i średnim Androidzie w Chrome zrób po 3 jednakowe przejazdy w obu orientacjach. Tablet i desktop traktuj jako kontrolę. W emulacji testuj logikę, układ i sieć. Nie wnioskuj z niej o wydajności mobilnego GPU. Jeśli brakuje sprzętu, wskaż dokładne próby do wykonania na nim.
- Dla każdej fazy zapisz czasy między klatkami p50/p95/p99, odsetek powyżej 33,3 ms, liczbę powyżej 50 i 100 ms oraz najdłuższy zastój. Oddziel pierwsze użycie od powtórki. Zestaw rAF z klatkami faktycznie pokazanymi, długimi zadaniami, GC, dekodowaniem, kompilacją shaderów, liczbą renderów, draw calls i tekstur. Przy wielu przebiegach sumuj statystyki za całą klatkę. Nie mierz bezczynności jak aktywnego przewijania.

**Proponowane kryteria**. Na 10 Mb/s mediana pierwszej interakcji do 6 s zgodnie z wcześniejszym planem. W 6 s mieści się teoretycznie 7,5 MB, więc zacznij od budżetu 5–6 MB do interakcji z zapasem na opóźnienia i CPU. Dla 60 Hz celuj w 16,7 ms na klatkę i poniżej 5% odstępów ponad 33,3 ms podczas ruchu. Przy 120 Hz raportuj też budżet 8,3 ms. Usuń powtarzalne zatrzymania ponad 100 ms na granicach sekcji. Odrzuć poprawę, która przenosi zacięcie na pierwszy gest, pogarsza desktop poza rozrzut prób lub obniża jakość obrazu.

## Przejście przez telefon

**Ruch**. W `src/components/RecordContact/settleScroll.ts` funkcje `sceneStops` i `phoneLanding` wybierają pośredni cel przy `PHONE.REST = .51`. W `deskStop.ts` w tym samym katalogu limity `touchMin` i `touchMax` zatrzymują również trwający gest. Usuń oba mechanizmy przechwytywania telefonu. Zostaw pełną długość animacji od Bio do biurka, zależną od postępu gestu. Krótki gest można przerwać lub odwrócić. Długi gest ma przejechać przez cały telefon bez dokładania drugiego swipe. Sprawdź też, czy po puszczeniu nie wraca na 51%.

Przejrzyj `Contact.tsx` pod kątem kotwic po zmianie rozmiaru, inert i `holdingPhone`. Zachowaj świadome przystanki biurka i CV oraz powrót CRT → biurko. Oddziel statyczne kadry dla ograniczonego ruchu w `src/lib/phoneReveal.ts` i `src/context/HeroTransitionProvider.tsx` od celu przewijania. Nie rozciągaj hero `progressRef`. Przejście korzysta z `revealProgressRef`.

Najpierw zastąp asercje starego zachowania w `scripts/check-details-layout.ts` i `scripts/check-mobile-browser.mjs` (obecnie „The first swipe settles on the phone”). Sprawdź wolny ruch, szybki flick, cofnięcie w połowie, zmianę orientacji przy 25/50/75%, powrót przez Safari, odświeżenie i ograniczony ruch. Zapisz przebieg scrollY i reveal w czasie oraz nagranie obu kierunków.

**Chwyt w poziomie**. `portraitDesk` w `src/lib/mobileComposition.ts` obejmuje też małe poziome ekrany dotykowe. `phonePose` dla aspect > 1 obraca zestaw o ćwierć obrotu. Sprawdź `src/components/Mobile/PhoneReveal.tsx`, `PhoneDevice.tsx`, `src/components/Hands/grip.ts` i `useGrip.ts` oraz źródło `hands-e/phone.glb`. Oceń osobno orientację wyświetlacza i położenie nadgarstków.

Jako pierwszy wariant przygotuj chwyt oburącz za krótsze boki, z nadgarstkami od dolnych narożników, palcami za obudową i kciukami przy ramkach. Porównaj z realnym trzymaniem telefonu. Sprawdź anatomię, styki, przenikanie, ciągłość opuszczania i czy dłoń nie zasłania strony. Zachowaj dobry chwyt pionowy. Nie pobieraj obu modeli na każdy start. Pokaż porównanie początku, 25%, połowy, 75% i końca przejścia oraz film w normalnej prędkości. Skontroluj `scripts/check-hands.ts` i `scripts/check-workstation.mjs`.

## Eksperymenty wydajnościowe

1. W `src/components/Scene.tsx` sprawdź preloading na poziomie modułu, montowanie `WorkstationScene` w Suspense i zależności gotowości w `src/app/page.tsx`. Samo usunięcie preload może nie zmienić żądań wywołanych przez zamontowane hooki. Rozpisz co czeka na sieć, co na dekodowanie i co na pierwsze renderowanie. Weryfikuj rzeczywiste pliki z `scripts/pack-workstation.mjs` po buildzie.
2. Na zwykłym wejściu nadaj pierwszeństwo fontom, hero i pierwszej widocznej treści. Kolejne sekcje przygotowuj z wyprzedzeniem zależnym od prędkości przewijania i zmierzonego czasu dekodowania. Dla wejścia przez czaszkę, `/#studio`, przywróconej pozycji i bezpośredniego case study od razu priorytetyzuj cel. Użytkownik nie może wjechać w pusty ekran. Osobno przygotuj telefon, studio, CV, kolekcję, aplikacje CRT i gry. Sprawdź granice Suspense, błędy zasobów i współdzielone cache.
3. Na kopii diagnostycznej zmieniaj jedną rzecz na próbę. Porównaj niższy koszt render targetów, wyłączenie pojedynczego przebiegu, pauzę niewidocznego wideo i brak ponownego rysowania niezmienionego pulpitu. Zbadaj `WorkstationScene.tsx`, `WorkstationRedraw`, postprocessing, `useFrame`, synchronizację DOM z WebGL i koszt tekstu. Jeśli pomaga redukcja liczby pikseli, najpierw ogranicz zbędne przebiegi i rozmiar buforów poza ekranem. Przy adaptacyjnym DPR unikaj oscylacji i ciągłej realokacji. Jeśli dominuje CPU, szukaj odczytów układu po zapisie, alokacji, renderów React i pracy ukrytych widoków.
4. Po 5 pętlach studio → CRT → gra → kolekcja → CV → portfolio porównaj pamięć, aktywne dekodery, liczbę tekstur, programów i listenerów. Sprawdź powrót z tła oraz utratę kontekstu. Zablokuj żądanie Edifier, zasymuluj powolny transfer. Brak opcjonalnego głośnika nie może unieruchomić strony. Oceń ścieżkę „Read portfolio” z istniejącym `NoJs` przy włączonym JS, z jednym dostępnym drzewem treści.

## Odbiór i organizacja

Trasa kontrolna obejmuje hero → projekty → Folio 2026 → powrót do tej samej klatki wideo → sekcje tekstowe i Education → Bio → telefon → studio. Dodatkowo sprawdź skrót z czaszki, `/projects/folio-2026`, `/#studio`, reload, obie wersje kolorystyczne, Tab oraz dotyk. Z biurka i CRT użyj skrótu Portfolio, wróć przez Safari bez dodatkowego oddalenia kamery i przerwij powrót gestem. Sprawdź ostrość półki, winyle, Finder z PDF, CV, NULL i deskorolkę. Porównuj te same kadry i pozycje DOM po załadowaniu fontów.

Wykorzystaj `npm run profile:portfolio` po sprawdzeniu selektorów i scenariuszy w `scripts/profile-portfolio-browser.mjs` i `scripts/portfolio-profile-probe.js`. Profil desktopowy uzupełnij o gesty mobile. Dla gotowego serwera produkcyjnego przykładowy przebieg to `node scripts/check-browser.mjs --url http://127.0.0.1:4300 --native-gpu --mobile`. Osobno uruchom tryby `--loading`, `--keyboard`, `--layout`, `--recovery` i `--loops --site`. Testy korzystające z tras laboratoryjnych uruchom na serwerze z włączonymi trasami lab. Przed publikacją wykonaj lint, typecheck, testy i build według AGENTS.md. Nie używaj obejścia loadera do pomiarów.

Czytaj aktualny AGENTS.md. W chwili przekazania lokalnie zmienione były AGENTS.md, assets/workstation-blockout/README.md i src/config/constants.ts. Zachowaj cudze zmiany także podczas selektywnego dodawania plików. Każdy etap zamykaj osobnym sprawdzonym commitem, zgodnie z regułami repo. Push master uruchamia wdrożenie. Sprawdź publiczną wersję po wdrożeniu i posprzątaj tylko własne zasoby.

Raportuj każdy eksperyment w jednym wierszu. Dołącz ślady lub nagrania, listę niesprawdzonych urządzeń oraz decyzję o utrzymaniu lub cofnięciu zmiany.

| SHA i urządzenie | Trasa i warunki | Zmiana | Interakcja i MB przed → po | p95 i klatki >50 ms przed → po | Obraz i regresje | Decyzja |
|---|---|---|---|---|---|---|
