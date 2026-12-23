from pathlib import Path
from playwright.sync_api import sync_playwright
import json
ROOT=Path(__file__).resolve().parents[1]
url=(ROOT/'game'/'index.html').as_uri()
shots=ROOT/'screenshots'
errors=[]
network=[]
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    context=browser.new_context(viewport={'width':1280,'height':720},device_scale_factor=1,accept_downloads=True)
    page=context.new_page()
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.on('request',lambda request:network.append(request.url) if request.url.startswith(('http://','https://')) else None)
    page.goto(url)
    assert page.locator('#arenaContent .botcard').count()==2
    assert 'SEED 20261223' in page.locator('#arenaContent .meta').inner_text()
    page.locator('#arenaContent [data-step="13"]').click()
    assert 'EVENT 13 / 60' in page.locator('#arenaContent .meta').inner_text()
    page.screenshot(path=str(shots/'1-arena.png'),animations='disabled')
    page.locator('#arenaContent [data-act="back"]').click()
    assert 'EVENT 12 / 60' in page.locator('#arenaContent .meta').inner_text()
    page.locator('#arenaContent [data-act="next"]').click()
    assert 'EVENT 13 / 60' in page.locator('#arenaContent .meta').inner_text()
    page.locator('#arenaContent [data-act="play"]').click()
    page.wait_for_timeout(800)
    page.locator('#arenaContent [data-act="play"]').click()
    assert 'EVENT 14 / 60' in page.locator('#arenaContent .meta').inner_text()
    page.locator('#arenaContent [data-act="last"]').click()
    assert 'COMPLETE' in page.locator('#arenaContent .meta').inner_text()
    page.locator('[data-tab="replay"]').click()
    page.locator('#replayContent [data-step="43"]').click()
    assert 'LEG 2/2' in page.locator('#replayContent .meta').inner_text()
    page.screenshot(path=str(shots/'2-replay.png'),animations='disabled')
    with page.expect_download() as download:
        page.locator('#exportReplay').click()
    download.value.save_as(str(ROOT/'tests'/'verified-replay.json'))
    replay=json.loads((ROOT/'tests'/'verified-replay.json').read_text())
    assert len(replay['legs'])==2 and all(len(l['steps'])==30 for l in replay['legs'])
    page.locator('[data-tab="league"]').click()
    assert page.locator('#leagueContent .table tbody tr').count()==5
    assert page.locator('#leagueContent [data-duel]').count()==10
    page.screenshot(path=str(shots/'3-leaderboard.png'),animations='disabled')
    page.locator('#leagueContent [data-duel="0"]').click()
    assert page.locator('#replay').is_visible()
    page.locator('[data-tab="compare"]').click()
    assert page.locator('#compareContent .comparegrid article').count()==2
    assert page.locator('#compareContent .comparegrid article').first.locator('tbody tr').count()==9
    page.screenshot(path=str(shots/'4-versions.png'),animations='disabled')
    page.locator('[data-tab="developer"]').click()
    page.locator('#importLog').set_input_files(str(ROOT/'tests'/'verified-replay.json'))
    page.wait_for_selector('#replay.active')
    assert replay['hash'] in page.locator('#replayContent .meta').inner_text()
    assert not errors, errors
    assert not network, network
    browser.close()
from PIL import Image
for file in sorted(shots.glob('*.png')):
    im=Image.open(file)
    im.save(file,optimize=True)
    size=file.stat().st_size
    if size>262144:
        im=im.convert('RGB')
        im.save(file.with_suffix('.jpg'),quality=92,optimize=True)
        assert file.with_suffix('.jpg').stat().st_size<=262144
        file.unlink()
    print(file.name,im.size,size)
print('UI PASS: offline, real 4 captures, new duel, transport, seat swap, league, compare, JSON export/import; no console page errors or HTTP requests.')
