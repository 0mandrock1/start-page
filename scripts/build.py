"""Package the shared WebExtension for Chromium and Firefox."""
import argparse
import json
import pathlib
import zipfile

root = pathlib.Path(__file__).resolve().parent.parent
parser = argparse.ArgumentParser()
parser.add_argument('--browser', choices=('chrome', 'firefox', 'all'), default='all')
args = parser.parse_args()
base = json.loads((root / 'manifest.json').read_text(encoding='utf-8'))
version = base['version']
files = ['newtab.html', 'LICENSE']
for directory in ('css', 'js', 'icons'):
    files += sorted(p.relative_to(root).as_posix()
                    for p in (root / directory).rglob('*') if p.is_file())
dist = root / 'dist'
dist.mkdir(exist_ok=True)
for browser in ('chrome', 'firefox') if args.browser == 'all' else (args.browser,):
    manifest = dict(base)
    if browser == 'firefox':
        manifest['permissions'] = [p for p in base['permissions'] if p != 'favicon']
        manifest['browser_specific_settings'] = {
            'gecko': {'id': 'start-page@mandrock.me', 'strict_min_version': '128.0'}
        }
        out = dist / f'mandrock0-start-{version}-firefox.xpi'
    else:
        # Preserve the existing Chromium artifact name.
        out = dist / f'mandrock0-start-{version}.zip'
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as archive:
        archive.writestr('manifest.json', json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
        for filename in files:
            archive.write(root / filename, filename)
    print(out)
