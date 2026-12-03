# One check through studio.py's interface: serve a copy of the template, then
# load, save, send and read a slide. Run: python3 test.py
import os, shutil, subprocess, sys, tempfile, time, urllib.request as u
from pathlib import Path

deck = Path(tempfile.mkdtemp())
shutil.copy('template/index.html', deck)
url = 'http://127.0.0.1:8799'
env = {**os.environ, 'STUDIO_PORT': '8799'}
srv = subprocess.Popen([sys.executable, 'studio.py', 'serve', deck], env=env, stdout=subprocess.PIPE)
srv.stdout.readline()
time.sleep(0.2)
try:
    call = lambda path, method='GET', body=None: u.urlopen(u.Request(url + path, body, method=method))
    assert b'id="stage"' in call('/').read()
    assert b'renderMathInElement' in call('/studio.js').read()
    call('/index.html', 'PUT', b'<!DOCTYPE html>saved')
    assert (deck / 'index.html').read_text() == '<!DOCTYPE html>saved'
    try:
        call('/studio.py', 'PUT', b'x'); assert False, 'only index.html may be written'
    except u.HTTPError as e:
        assert e.code == 403
    call('/send', 'POST', '--- slide 2\nHawkish means…'.encode())
    assert (deck / '.inbox').read_text() == '--- slide 2\nHawkish means…\n'
    shutil.copy('template/index.html', deck)
    out = subprocess.run([sys.executable, 'studio.py', 'slide', deck, '2'], env=env, capture_output=True, text=True).stdout
    assert out.startswith('Slide 2\nHeading Label.') and out.endswith('Script: What you say on this slide, in plain words.\n'), out
    print('ok')
finally:
    srv.kill()
