# CineDuo

CineDuo is a local Python app for tracking movies and TV series, building personal rankings, and planning movie marathons. The interface is in Brazilian Portuguese.

It started as a movie list I kept with my girlfriend in a notepad. I built CineDuo so we could rank our favorites, remember when we watched them, and see which movies we still have left in a series.

[Installation](#installation) · [Phone access](#phone-access) · [Updating CineDuo](#updating-cineduo) · [Changelog](CHANGELOG.md) · [Security and privacy](SECURITY.md)

## Features

- **Personal rankings** group titles by score from 0 to 10 or show them in a single ordered list. The Top 3 podium gives your favorites their own gold, silver, and bronze positions.
- **Movie and series details** include posters, cast, plot summaries, trailers, ratings, watch dates, and personal notes.
- **Actor rankings** show how often each performer appears in your catalog. Search by actor or title and optionally include TV series.
- **Franchise folders** track missing movies and calculate average ratings from cataloged movies with scores. You can edit both custom and automatically detected folders.
- **Monthly viewing history** groups movies by watch date and highlights the days you watched them.
- **Movie draws** save lists of movies you want to watch. Pick one with a spinning wheel, a claw machine, or a card game.

## Installation

### Portable Windows package

On Windows 10 or 11 x64, the `CineDuo-Windows-x64.zip` package includes its own Python runtime. Use **Extract All** in a writable folder, keep the files together, and double-click **CineDuo.exe**. Keep the console open while using CineDuo. Press **Ctrl+C** there to stop the server.

To bring your library to another computer, close CineDuo on both computers. Copy the entire `app_data/` folder beside `CineDuo.exe` before starting the new copy. This transfers saved draws, rankings, posters and private API keys. The two copies are independent.

GitHub's **Code → Download ZIP** contains source files. To build a portable ZIP from those files, see [Building for Windows](#building-for-windows).

### Running from source

CineDuo runs on Python 3 and a modern web browser. It uses Python's standard library, SQLite, HTML, CSS, and vanilla JavaScript. No additional Python packages are required.

Download and extract the repository ZIP, or clone it with Git.

```bash
git clone https://github.com/alexandrekastro/Cineduo.git
cd Cineduo
```

On Windows, double-click `INICIAR_WINDOWS.bat`. On macOS or Linux, run `python3 app.py` from the project folder. Open [http://127.0.0.1:8765](http://127.0.0.1:8765) if the browser doesn't open automatically.

New installations start with an empty catalog. Choose **Adicionar título → Inserir manualmente** to add your first movie. For automatic lookups, enter your own [OMDb](https://www.omdbapi.com/) and [TMDb](https://www.themoviedb.org/) keys under **Ajustes**. OMDb provides movie information, IMDb ratings, and Metascores. TMDb adds collection discovery and cast information.

## Phone access

The default launcher keeps CineDuo on your computer. To share the same catalog with a phone, use a trusted private Wi-Fi network. Anyone who can reach the server can view or change your catalog without a password.

1. Stop any running CineDuo server with `Ctrl+C`. Connect the computer and phone to the same network.
2. On the computer, run `INICIAR_CELULAR.bat` on Windows or `python3 app.py --network` on macOS or Linux. Keep the terminal open.
3. On the phone, enter the address printed under **No celular** in the browser. For example, if the computer’s IPv4 address is `192.168.1.20`, use `http://192.168.1.20:8765`. On a phone, `127.0.0.1` refers to the phone itself.
4. Press `Ctrl+C` on the computer to stop sharing. Use the regular launcher next time for computer-only access.

If multiple addresses appear or none is detected, run `ipconfig` on Windows and use the IPv4 address of the active Wi-Fi or Ethernet adapter. If prompted by Windows Firewall, allow Python only on private networks. Guest Wi-Fi may isolate devices. Never forward port 8765 on the router.

## Exploring the catalog

### Picking a movie · Sorteios

Open **Sorteios** and choose **＋ Criar sorteio**. Name the list, then search by IMDb ID (for example, `tt0816692`), IMDb link, or title. Select **Incluir** to save a result. Search uses the OMDb key in **Ajustes**. You can also use **Adicionar manualmente** without a key.

Each list has its own card. Open it to play again, use **×** to remove a movie, or choose **Excluir sorteio** to delete the list. Changes are saved automatically. CineDuo treats every movie in the ranking as watched, even without a watch date. When you rank a movie from a saved list, it stays visible there but skips future rounds.

- **Roleta** puts one title on each equal slice. Click the center or **Girar roleta** to spin. The title under the fixed pointer wins when the wheel stops. With reduced motion enabled, the wheel turns more slowly.
- **Garra** drops one numbered capsule per movie into the machine. Tap a capsule or use the arrows to aim. Press **Pegar bola** to lift it and reveal the movie inside.
- **Cartas** deals one hidden card per movie. Turn over cards to eliminate them from this round. The final card flips automatically and wins.

![A saved draw with ten numbered capsules and controls to aim the claw](docs/screenshots/movie-draw.png)

| Roleta | Cartas |
| :---: | :---: |
| ![Wheel with ten movie titles](docs/screenshots/movie-wheel.png) | ![Three movies eliminated and seven cards left](docs/screenshots/movie-cards.png) |

### Viewing history · Meses premiados

Set **Quando vimos** when adding or editing a movie. Open **Meses premiados** and select a month to see only the movies watched that month and year. The calendar highlights viewing days in yellow. **Filmes sem data** lists movies without a valid watch date. Both views exclude TV series.

![Monthly movie counts, highlighted viewing days, and a separate card for undated movies](docs/screenshots/viewing-months.png)

### Movie marathons · Sagas e trilogias

Open **Sagas e trilogias** and choose **Criar pasta** or open an existing folder. Select **Adicionar filme**, choose a movie from the catalog or enter a pending title, then use **Posição na saga** to place it in the sequence. The arrows move a movie one position at a time.

Use **Editar pasta** to rename a folder. Removing a movie from a folder or deleting the whole folder keeps your catalog entries, ratings, and watch dates intact.

<img src="docs/screenshots/edit-collection.png" width="435" alt="Adding a pending movie after Avengers: Doomsday in the MCU folder">

### Rankings and collections

![Top 3 podium](docs/screenshots/top-3-podium.png)

| Rating categories | Overall ranking |
| :---: | :---: |
| ![Movies grouped by score](docs/screenshots/movie-ratings.png) | ![Numbered overall ranking](docs/screenshots/overall-ranking.png) |
| **Actor ranking** | **Franchise collections** |
| ![Actor appearances and portraits](docs/screenshots/actor-ranking.png) | ![Franchise and saga cards](docs/screenshots/movie-collections.png) |

## Updating CineDuo

1. In **Ajustes**, download **Backup completo (.json)**. Stop the CineDuo server and make a private copy of the entire `app_data/` folder.
2. For a Git installation on `main`, run `git pull --ff-only` in the project folder. For a ZIP installation, extract the updated app into a new folder and copy your existing `app_data/` beside the new `app.py` before starting it.
3. Start CineDuo again and verify your catalog and folders. CineDuo updates the SQLite schema on startup.

The JSON backup includes movies, watch dates, folder customizations, and saved draws. Restoring a full backup replaces the catalog and draws. An older backup without a draws field preserves your lists. A backup containing only draws preserves your catalog. The full `app_data/` copy also preserves local settings, API keys, and cached posters. Keep it private.

### If the catalog does not load

If the counters stay blank and the tabs are missing, reload with **Ctrl+F5**. If the problem persists, stop CineDuo with **Ctrl+C**, make a private copy of `app_data/`, and extract the entire package beside `app.py`. Start CineDuo from the extracted folder. If only the draw scripts are missing, the rest of the catalog remains available.

## Building for Windows

Maintainers can build the Windows x64 package with Python 3.11+ and Zig 0.14.1 on the build machine. Run the following from the repository root with `zig` on PATH.

```bash
python tools/build_portable.py
```

The builder verifies the official CPython embeddable ZIP against the SHA-256 digest from Python.org, compiles the console launcher and writes `CineDuo-Windows-x64.zip`. Use `--runtime path/to/python-3.14.11-embed-amd64.zip` for an offline build. Keep the included Python license in `runtime/`. The archive contains only the application files, launcher, instructions and runtime. Build a fresh ZIP for distribution to keep personal data private.

## Running the tests

Run these commands from the repository root with Python 3.11+ and Node.js 22+. Node.js is only needed for JavaScript checks.

```bash
python -m unittest discover -s tests -v
node --check app.js
node --check draws.js
node --check draw-games.js
node --test tests/months.test.js tests/draws.test.js tests/startup.test.js
```

## Privacy and usage

CineDuo stores catalog data and API credentials locally in `app_data/`, which Git ignores. Keep databases, backups, exports, and API keys out of public commits and screenshots.

The optional local-network mode has no user authentication. Do not expose the server directly to the public internet. See [SECURITY.md](SECURITY.md) for precautions.

This is a personal, non-commercial portfolio project. Third-party movie artwork and data remain subject to their respective owners' terms. This product uses the TMDb API but is not endorsed or certified by TMDb.
