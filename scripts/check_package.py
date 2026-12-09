"""Verify both browser packages contain the same runtime and correct permissions."""
import json
import pathlib
import zipfile

root = pathlib.Path(__file__).resolve().parent.parent
base = json.loads((root / 'manifest.json').read_text())
version = base['version']
with zipfile.ZipFile(root / 'dist' / f'mandrock0-start-{version}.zip') as chrome, \
     zipfile.ZipFile(root / 'dist' / f'mandrock0-start-{version}-firefox.xpi') as firefox:
    c, f = [json.loads(z.read('manifest.json')) for z in (chrome, firefox)]
    assert c == base
    assert f['permissions'] == [p for p in c['permissions'] if p != 'favicon']
    assert f['browser_specific_settings']['gecko']['id']
    assert f['chrome_url_overrides'] == c['chrome_url_overrides']
    assert set(chrome.namelist()) == set(firefox.namelist())
    for name in chrome.namelist():
        if name != 'manifest.json':
            assert chrome.read(name) == firefox.read(name), name
    assert 'js/browser-api.js' in chrome.namelist()
    assert chrome.testzip() is None and firefox.testzip() is None
    print(f'PASS: {len(chrome.namelist())} files per package, browser manifests and shared payload')
