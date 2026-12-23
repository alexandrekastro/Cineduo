# Changelog

## v1.16.0 (unreleased) — Movie draws, editable folders, and viewing history

- Added a portable Windows x64 package with a local CPython runtime, a double-click launcher and support for the existing phone launcher.
- Added **Sorteios** with named lists for movies you want to see. Find movies by IMDb ID, link, or title, or add them manually. Ranked movies skip future rounds.
- Added a spinning wheel with movie titles, a playable claw machine with numbered capsules, and a card game where the last movie wins.
- Fixed instant wheel results with reduced motion enabled. Both the center and the spin button now start a visible spin, and the slice under the pointer determines the winner.
- Kept the catalog available when draw scripts fail to load. Added a retry for interrupted page loads and recovery instructions for incomplete installations.
- Saved draws are included in JSON backups. Restoring older backups preserves existing draws.
- Added the optional `INICIAR_CELULAR.bat` launcher and private IPv4 links for the existing `--network` mode. The standard launcher still binds to localhost.
- Replaced the browser prompt with an in-app folder editor. Create, rename, and delete folders, add catalog movies or pending titles, and choose their position in the sequence.
- Extended editing to automatically detected collections. Removing a chapter or deleting a folder preserves the movies, ratings, and watch dates in the catalog.
- Added the 39-film MCU sequence through *Avengers: Doomsday*, immediately after *Spider-Man: Brand New Day*. An existing manual folder with the same name takes priority.
- Added **Meses premiados** with monthly movie counts, highlighted viewing days, and a separate **Filmes sem data** card. TV series are excluded.
- Added **Quando vimos** to manual entry and preserved watch dates on CSV import. JSON backups now retain folder edits and exclusions.

See [Updating CineDuo](README.md#updating-cineduo) before upgrading an existing installation.

## v1.15.0 — Backend modularization

- Split the original `app.py` backend into domain-focused Python modules.
- Retained the `python app.py` and Windows launcher entry points.
- Preserved existing HTTP endpoints, frontend, and SQLite storage layout.
- Removed unused historical update notes and obsolete cast lookup helpers.
- Added smoke tests for movie management, Top 3, sagas, actors, and exports.
- Updated GitHub Actions to validate the package and run smoke tests.

## v1.14.0 — Interface updates

- Context-sensitive actions for franchise discovery and manual folders.
- Simplified controls for rating categories and artist ranking.

Earlier versions introduced the Top 3 podium, franchise collections, cast verification, series support, and OMDb/TMDb integrations.
