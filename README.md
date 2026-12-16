# WoloGo — Miejska sieć wsparcia dla instytucji

Aplikacja webowa (frontend + backend Node.js + trwała baza JSON + aktualizacje w czasie rzeczywistym SSE) w 100% po polsku. Łączy zweryfikowane instytucje publiczne i społeczne (biblioteki, domy seniora, schroniska, ośrodki kultury, szkoły, NGO) z wolontariuszami w tej samej dzielnicy.

## Uruchomienie projektu

Wymagany jest wyłącznie **Node.js (v18+)** — aplikacja nie wymaga instalowania zewnętrznych bibliotek.

```bash
node server.js
```

Adres lokalny: **http://localhost:3000**

## Tymczasowe przyciski testowe (szybkie logowanie)

Na górnym pasku testowym oraz w sekcji głównej znajdują się 3 przyciski pozwalające jednym kliknięciem przełączyć rolę:
1. **Admin** (`admin@wologo.pl` / `admin123`) — weryfikacja instytucji, zarządzanie kontami, statystyki, rejestr wszystkich zleceń, dziennik zdarzeń i przywracanie stanu początkowego demo.
2. **Wolontariusz** (`marek@wolontariusz.pl` / `wolo123`) — przełącznik dostępności, interaktywna wektorowa mapa Warszawy, przyjmowanie zleceń, etapy realizacji (`Przyjęte -> Trasa -> Realizacja -> Koniec`) z animacją ruchu na mapie, komunikator, oceny oraz imienne zaświadczenie PDF.
3. **Instytucja (Biblioteka Publiczna im. A. Mickiewicza)** (`kontakt@biblioteka-mickiewicza.pl` / `inst123`) — publikowanie zgłoszeń z wyborem punktu spotkania na mapie, śledzenie trasy wolontariusza na żywo, czat, potwierdzanie wykonania i oceny.
