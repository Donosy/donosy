# Archiwum Donosów

```text
 *******        *****      **     **      *****        *****     **      **
 **     **    **     **    ***    **    **     **    **     **   **      **
 **     **    **     **    ****   **    **     **    **           **    **
 **     **    **     **    **  *  **    **     **      *****       **  **
 **     **    **     **    **   ****    **     **           **      ****
 **     **    **     **    **    ***    **     **    **     **       **
 *******        *****      **     **      *****        *****         **
```

*Donosy* (*Dziennik Liberalny*) to pierwsza polska gazeta internetowa —
biuletyn z najważniejszymi wiadomościami z kraju (z początku codzienny,
później rzadszy), pisany
hobbystycznie przez fizyków z Uniwersytetu Warszawskiego (UW) i
rozsyłany e-mailem/Usenetem od #1 (2 sierpnia 1989) do #6949 (31 lipca
2025). O samych Donosach i ich redakcji piszemy w
[`HISTORY.md`](HISTORY.md). Jest tam też wspomnienie Jerzego Michała
Pawlaka o pierwszych latach, kiedy w Polsce nie było jeszcze węzłów sieci.
Dedykacja dla Leny jest w [`DEDICATION.md`](DEDICATION.md).

**Czytaj online: <https://donosy.htsh.pl/>**

To repozytorium zbiera **wszystkie** numery, żeby nie zniknęły z sieci, i daje
do nich przeglądarkę do wygodnego czytania (patrz niżej).

Istniała też anglojęzyczna wersja Donosów dla zagranicznych czytelników.
To osobna publikacja i to archiwum jej nie obejmuje.

## Przeglądarka

`index.html` to statyczna przeglądarka archiwum, bez kroku
budowania po stronie serwera:

- **strona główna** (`#/`) — krótki opis Donosów, zdjęcia (`donosyinfo.png`,
  `timeline.png`) i wejścia do archiwum, historii i dedykacji;
- **archiwum** (`#/archive`) — kafelki lat z zakresem i liczbą numerów;
- **widok roku** (`#/year/1993`) — kalendarz roczny 3×4 z numerem pod każdym
  dniem, wyszukiwanie po numerze (także z innego roku) i przełączanie lat;
- **numer** (`#/issue/0126`) — tekst oryginału, nawigacja do sąsiednich
  numerów, pobranie TXT, kopiowanie linku, rozmiar czcionki;
- **wyszukiwanie** (`#/search/fraza`) — pełnotekstowe, z filtrem roku,
  sortowaniem (trafność / najstarsze / najnowsze) i stronicowaniem; wynik
  otwiera numer z podświetlonymi trafieniami (`#/issue/0126/find/fraza`);
- **warianty i duplikaty** (`#/variants`), **Historia**, **Skład redakcji**
  i **Dedykacja** (`#/doc/history`, `#/doc/team`, `#/doc/dedication`);
- przełącznik motywu ciemny/jasny w prawym górnym rogu.

Najprościej czytać online: <https://donosy.htsh.pl/>.

Kopia lokalna:

```sh
git clone https://github.com/donosy/donosy.git
cd donosy
python3 -m http.server
```

a potem <http://localhost:8000/>.

Wyszukiwanie działa po stronie klienta na podstawie indeksu odwróconego
(`search.json`, ~19 MB, ~6 MB po kompresji): bez rozróżniania polskich
znaków, każde słowo (bez stop-słów) ze wszystkich numerów, wyniki
rankingowane liczbą dopasowanych słów zapytania, potem liczbą wystąpień.
Wymagana jest dokładna forma słowa (bez odmiany). Fragmenty z kontekstem
trafienia przeglądarka dociąga z plików numerów. Numery specjalne z literą
(512A, 1024A, 2249A) są indeksowane razem z resztą.

## Struktura repozytorium

```text
index.html        — przeglądarka archiwum (patrz wyżej)
app.js, style.css — jej logika i style
data.json         — dane dla przeglądarki
search.json       — indeks wyszukiwania
donosyinfo.png    — zrzut ostatniej strony donosy.info (strona główna)
timeline.png      — oś czasu: Donosy na tle wydarzeń 1989–1996 (strona główna)
HISTORY.md        — historia Donosów, skład redakcji, wspomnienie J. M. Pawlaka
DEDICATION.md     — dedykacja dla Leny, jej własne słowa o Donosach
issues/           — po jednym pliku tekstowym na numer (0001.txt … 6949.txt,
                    plus warianty 512A.txt, 1024A.txt, 2249A.txt)
```

## Stan archiwum

**Wszystkie 6949** numerowanych numerów odzyskane (plus trzy numery
specjalne: jubileuszowe 512A i 1024A oraz 2249A, numer zaginiony, dosłany
z opóźnieniem między #2249 a #2250).

Źródła, w kolejności zakresu numerów:

1. **#1–#1704** — archiwum webowe Wydziału Fizyki UW
   (`oldwww.fuw.edu.pl/bin/donosy-select`).
2. **#1705–#5402** (1995–2004) — archiwum grupy `pl.gazety.donosy` z
   [usenet.nereid.pl](https://usenet.nereid.pl/), zapisane bez zmian.
   203 numery z tego zakresu nie zachowały się na Usenecie; uzupełniliśmy
   je z (1).
3. **#5403–#6191** (2012–2017) — oryginalne archiwum mailingowe pipermail
   listy `donosy-l` ([tempulin.fuw.edu.pl/mailman/listinfo/donosy-l](http://tempulin.fuw.edu.pl/mailman/listinfo/donosy-l)),
   zapisane bez zmian (czysty ASCII, bez polskich znaków diakrytycznych,
   tak jak w oryginale).
4. **#6192–#6949** (2018–2025) — `donosy.info`, które przestało istnieć bez
   publicznego archiwum numerów. Odzyskano z migawek Wayback Machine,
   snapshotów archive.today oraz (większość: 618 numerów) ze skrzynki
   pocztowej Roberta Obryka, subskrybenta listy `donosy-l` (czysty ASCII, jak wysyłała lista).
5. Ostatnie luki wypełnił sam Jerzy Michał Pawlak, współautor Donosów:
   przekazał 18 numerów z własnego archiwum (źródło `pawlak`), w tym ostatni brakujący, #6859.
   Archiwum jest kompletne.

## Podziękowania

Luka 2018–2025 została niemal w całości zasypana dzięki **Robertowi
Obrykowi**, który przez lata był subskrybentem listy
`donosy-l`, zachował swoją skrzynkę pocztową z numerami i udostępnił ją temu
archiwum: 618 numerów odzyskanych z #6192–#6949, które nie przetrwały nigdzie
indziej.

## Statystyki

Zbieramy statystyki odwiedzin strony, bez ciasteczek.

## Prawa autorskie

Archiwum publikujemy za zgodą Jerzego Michała Pawlaka. Prawa autorskie do
tekstów Donosów należą do ich autorów.
