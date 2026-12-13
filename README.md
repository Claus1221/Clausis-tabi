# Clausis-tabi
KI-Japanisch-Lern-App

## Zwischen Rechnern synchronisieren

Am Anfang einer Sitzung `pwsh -File sync.ps1 pull`, am Ende
`pwsh -File sync.ps1 push`. Dieses Repo ist öffentlich (GitHub Pages), deshalb
gibt es hier bewusst **keine** `.sync-files` und kein `local.enc`: die Schlüssel
aus `.env.local` (Google TTS, Azure Speech) liegen nur in Bitwarden, als sichere
Notiz „clausis-tabi · .env.local“. Dasselbe Skript liegt in `clan-app` und
`trainings-app` — Einzelheiten in `clan-app/START.md`.
