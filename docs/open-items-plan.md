# Offene Punkte nach dem Audit (Stand v1.6.9)

Jede Phase ist ein eigener Commit mit eigenem Release. Reihenfolge: geringes Risiko zuerst.

| Phase | Inhalt | Risiko | Status |
|---|---|---|---|
| 1 | Laden: Schriften selbst hosten, Bundle aufteilen, totes CSS | gering | released in v1.6.10 |
| 2 | API-Keys aus den Anfrage-URLs nehmen (Header statt Query) | gering | released in v1.6.10 |
| 3 | Rolly auf Englisch (Erkennung zweisprachig, Gemini antwortet in UI-Sprache) | mittel | released in v1.6.11 |
| 4 | Sync über Durable Objects (kein Datenverlust bei gleichzeitigem Schreiben) | hoch: Infrastruktur, Migration aus KV | Beta-Zwei-Geräte-Test bestanden; Teil von v1.7.0 |
| 5 | Electron: fester Origin statt Port (inkl. Übernahme des `localStorage`) | hoch: Desktop-Daten | Standard-Origin ab v1.7.1 portunabhängig, auf macOS mit vorhandenem Profil getestet; Windows-Laufzeittest und Wiederherstellung von alten Zufallsports offen |

## Fertig, wenn

1. Keine Anfrage an Google Fonts, Build grün, keine CSP-Verstöße, Darstellung unverändert.
2. Kein `tmdbKey`, `omdbKey` oder `key` mehr in einer URL; ältere Clients funktionieren weiter.
3. Englische Chips und Fragen liefern dieselben Treffer wie die deutschen.
4. Zwei parallele Schreiber verlieren nichts; bestehende Vaults werden beim ersten Zugriff übernommen.
5. Belegter Port führt nicht mehr zu einer leer wirkenden App; vorhandene Daten bleiben erhalten.

Phase 4 und 5 brauchen vor dem Release einen Test mit echten Daten bzw. auf einem echten Gerät.
