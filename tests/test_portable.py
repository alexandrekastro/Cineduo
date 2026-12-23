"""Check the Windows package manifest without downloading a runtime or compiler."""
from pathlib import Path
import re
import tempfile
import unittest

from tools.build_portable import FILES, ROOT, runtime_zip


class PortableTests(unittest.TestCase):
    def test_manifest_includes_the_frontend_and_server_only(self):
        files = set(FILES)
        self.assertTrue({'app.py', 'index.html', 'INICIAR_WINDOWS.bat', 'INICIAR_CELULAR.bat'} <= files)
        html = (ROOT / 'index.html').read_text(encoding='utf-8')
        for asset in re.findall(r'(?:src|href)="/([^"?]+\.(?:css|js|svg))["?]', html):
            self.assertIn(asset, files)
        for module in (ROOT / 'config').glob('*.py'):
            self.assertIn(module.relative_to(ROOT).as_posix(), files)
        for name in files:
            self.assertTrue((ROOT / name).is_file())
            self.assertNotIn('app_data', Path(name).parts)

    def test_invalid_runtime_is_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder) / 'runtime.zip'
            source.write_bytes(b'incomplete')
            with self.assertRaisesRegex(ValueError, 'SHA-256'):
                runtime_zip(source)
