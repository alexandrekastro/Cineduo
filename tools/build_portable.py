"""Build a Windows x64 ZIP with a private, isolated CPython runtime."""
from __future__ import annotations

import argparse
import hashlib
import io
from pathlib import Path
import subprocess
import tempfile
from urllib.request import urlopen
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
# https://www.python.org/downloads/release/python-31411/
VERSION = '3.14.11'
URL = f'https://www.python.org/ftp/python/{VERSION}/python-{VERSION}-embed-amd64.zip'
SHA256 = '52b9775fe08eb7344068fb2ea161482cd78fdccbbe921603271cd60aaaec5964'
# Only include the application. Never walk the user's installation or app_data.
FILES = (
    'app.py', 'app.js', 'index.html', 'style.css', 'draws.js', 'draw-games.js',
    'draws.css', 'favicon.svg', 'INICIAR_WINDOWS.bat', 'INICIAR_CELULAR.bat',
    'config/__init__.py', 'config/artists.py', 'config/config.py', 'config/database.py',
    'config/draws.py', 'config/library.py', 'config/providers.py', 'config/saga_data.py',
    'config/sagas.py', 'config/server.py', 'config/utils.py',
)


def runtime_zip(source):
    if source:
        data = source.read_bytes()
    else:
        with urlopen(URL, timeout=90) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != SHA256:
        raise ValueError('CPython archive does not match the published SHA-256 digest.')
    return ZipFile(io.BytesIO(data))


def build(output, source=None):
    with runtime_zip(source) as runtime, tempfile.TemporaryDirectory() as tmp:
        exe = Path(tmp) / 'CineDuo.exe'
        subprocess.run(['zig', 'cc', '-target', 'x86_64-windows-gnu', '-Os', '-s',
                        str(ROOT / 'tools/launcher.c'), '-o', str(exe)], check=True, cwd=tmp)
        with ZipFile(output, 'w', compression=ZIP_DEFLATED) as archive:
            archive.write(exe, 'CineDuo/CineDuo.exe')
            archive.write(ROOT / 'tools/LEIA-ME.txt', 'CineDuo/LEIA-ME.txt')
            for name in FILES:
                archive.write(ROOT / name, 'CineDuo/' + name)
            for name in runtime.namelist():
                data = runtime.read(name)
                if name == 'python314._pth':
                    # Allow imports from the application folder while keeping site disabled.
                    data = data.replace(b'python314.zip', b'python314.zip\r\n..', 1)
                archive.writestr('CineDuo/runtime/' + name, data)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runtime', type=Path, help='Previously downloaded official embeddable ZIP')
    parser.add_argument('--output', type=Path, default=Path('CineDuo-Windows-x64.zip'))
    args = parser.parse_args()
    build(args.output, args.runtime)
    print(args.output.resolve())
