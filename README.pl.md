# RFID Time Tracker

Desktopowa aplikacja do rejestrowania czasu sesji przy użyciu kart RFID.
Projekt przeznaczony m.in. dla sal zabaw, bawialni, klubów dziecięcych oraz podobnych miejsc, gdzie potrzebne jest proste rozliczanie czasu pobytu.

Projekt powstał jako niezależna alternatywa dla starszego oprogramowania do zarządzania salą zabaw (np. *Menadżer Sali Zabaw 2.8.0*).
Nie jest to jego oficjalna kontynuacja ani fork — aplikacja została napisana od podstaw.

---

## Funkcjonalności

* **Skanowanie RFID**
  Współpraca z czytnikami RFID typu keyboard‑wedge — wystarczy zeskanować kartę, aby rozpocząć lub zakończyć sesję.

* **Ręczne wprowadzanie numeru karty**
  Możliwość wpisania ID karty z klawiatury w przypadku braku czytnika.

* **Obsługa sesji czasowych**
  Podgląd aktywnych sesji z aktualizowanym na żywo czasem trwania.

* **Historia sesji**
  Pełna historia wejść/wyjść wraz z czasem trwania.

* **Zarządzanie kartami**
  Lista kart RFID oraz ich status.

* **Tryb offline (offline‑first)**
  Dane przechowywane lokalnie w bazie SQLite — brak zależności od Internetu.

* **Motywy interfejsu**
  Tryb jasny i ciemny.

* **Wersje językowe**
  Interfejs dostępny po polsku i angielsku.

---

## Uruchomienie i budowanie

### Tryb developerski

```bash
wails dev
```

Uruchamia aplikację z hot‑reloadem.
Backend developerski dostępny pod:

```
http://localhost:34115
```

---

### Budowanie aplikacji Windows

```bash
wails build
```

Plik wykonywalny zostanie utworzony w katalogu:

```
build/bin/
```

---

## Podstawowe użycie

1. Zeskanuj kartę RFID lub wpisz jej numer ręcznie
2. Rozpocznij sesję
3. Zakończ sesję przy wyjściu klienta
4. Przeglądaj aktywne sesje lub historię

---

## Wymagania

### Do uruchomienia

* Windows 10 lub nowszy

### Do developmentu

* Go 1.20+
* Node.js 16+
* Wails CLI

---

## Licencja i odpowiedzialność

Projekt udostępniany jest na licencji **MIT** — szczegóły znajdują się
w pliku `LICENSE.md`.

Oprogramowanie dostarczane jest w formule **„as is”**, bez jakiejkolwiek
gwarancji (wyraźnej ani dorozumianej), w tym m.in. gwarancji przydatności
handlowej lub dopasowania do konkretnego zastosowania.

Autor nie ponosi odpowiedzialności za szkody, utratę danych, przerwy
w działalności ani inne konsekwencje wynikające z korzystania
z oprogramowania.

Korzystasz z niego na własne ryzyko.
