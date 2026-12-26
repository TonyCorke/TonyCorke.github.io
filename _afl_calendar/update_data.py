"""Build the static calendar dataset. Run: python update_data.py

Public sources match the supplied R script: AFL Tables (men), AFL API (women).
Raw responses are cached outside site/. HTTP validators avoid repeat bodies.
"""
from __future__ import annotations
import argparse, concurrent.futures, datetime as dt, hashlib, json, re, time
from pathlib import Path
from urllib.parse import urljoin
import requests
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parent
API = 'https://aflapi.afl.com.au/afl/v2/'

class NoCompletedGames(ValueError):
    pass

class Cache:
    def __init__(self, folder):
        self.folder = Path(folder); self.folder.mkdir(parents=True, exist_ok=True)
        self.stats = {'downloaded': 0, 'unchanged': 0, 'stale': 0}
        self.warnings = []

    def get(self, url, headers=None):
        key = hashlib.sha256(url.encode()).hexdigest()
        body, metadata = self.folder / (key + '.body'), self.folder / (key + '.json')
        meta = json.loads(metadata.read_text()) if metadata.exists() else {}
        hdr = {'User-Agent': 'AFLCalendar/1.0 (personal historical results explorer)', **(headers or {})}
        if body.exists():
            if meta.get('etag'): hdr['If-None-Match'] = meta['etag']
            if meta.get('modified'): hdr['If-Modified-Since'] = meta['modified']
        try:
            # The AFL API supplies ETags but may ignore conditional GETs.
            # Check HEAD first so an identical validator avoids its full body.
            if body.exists() and (meta.get('etag') or meta.get('modified')):
                try:
                    head = requests.head(url, headers=hdr, timeout=6, allow_redirects=True)
                except requests.RequestException:
                    # HEAD is optional. A conditional GET can still verify the cache.
                    head = None
                if head is not None:
                    same = (head.headers.get('ETag') == meta['etag'] if meta.get('etag')
                            else head.headers.get('Last-Modified') == meta.get('modified'))
                    if head.status_code == 304 or (head.status_code == 200 and same):
                        self.stats['unchanged'] += 1
                        return body.read_bytes()
            for attempt in range(3):
                try:
                    r = requests.get(url, headers=hdr, timeout=(6, 15))
                    if r.status_code not in (429, 500, 502, 503, 504) or attempt == 2:
                        break
                except (requests.Timeout, requests.ConnectionError):
                    if attempt == 2:
                        raise
                time.sleep(2 ** attempt)
            if r.status_code == 304 and body.exists():
                self.stats['unchanged'] += 1
                return body.read_bytes()
            r.raise_for_status()
            content = r.content
            self.stats['downloaded'] += 1
            if not body.exists() or body.read_bytes() != content:
                tmp = body.with_suffix('.tmp'); tmp.write_bytes(content); tmp.replace(body)
            metadata.write_text(json.dumps({'url': url, 'etag': r.headers.get('ETag'),
                'modified': r.headers.get('Last-Modified'), 'checked': dt.datetime.now(dt.timezone.utc).isoformat()}))
            return content
        except requests.RequestException as exc:
            if body.exists():
                print(f'Could not verify {url}: {type(exc).__name__}: {exc}', flush=True)
                self.stats['stale'] += 1
                self.warnings.append(f'Using cached response: {url}: {exc}')
                return body.read_bytes()
            raise

    def json(self, url, headers=None): return json.loads(self.get(url, headers))

def final_type(name):
    s = name.lower().replace('-', ' ')
    for term, label in [('wildcard', 'Wildcard Final'), ('grand', 'Grand Final'), ('prelim', 'Preliminary Final'),
                        ('qualif', 'Qualifying Final'), ('elimin', 'Elimination Final'),
                        ('semi', 'Semi Final')]:
        if term in s: return label
    return 'Other Final' if 'final' in s else ''

def score(g, b):
    if g is None or b is None: return None
    return [int(g), int(b), 6 * int(g) + int(b)]

def parse_men(content, year):
    soup = BeautifulSoup(content, 'html.parser')
    round_name = ''; games = []
    for table in soup.find_all('table'):
        if str(table.get('border')) == '2':
            first = table.find('td')
            if first: round_name = first.get_text(' ', strip=True).split('*')[0].strip()
            continue
        rows = table.find_all('tr', recursive=False)
        if len(rows) != 2: continue
        cells = [r.find_all('td', recursive=False) for r in rows]
        if any(len(c) != 4 for c in cells): continue
        if not all(c[0].find('a', href=re.compile(r'teams/')) for c in cells): continue
        date_match = re.search(r'\d{1,2}-[A-Za-z]{3}-\d{4}', cells[0][3].get_text())
        if not date_match: continue
        quarters = []
        for c in cells:
            qs = [score(g, b) for g, b in re.findall(r'(\d+)\.(\d+)', c[1].get_text())]
            quarters.append(qs)
        if any(len(q) < 4 for q in quarters):
            raise ValueError(f'Unexpected quarter scores in {year}: {cells}')
        venue = cells[0][3].find('a', href=re.compile(r'venues/'))
        link = cells[1][3].find('a', href=re.compile(r'stats/games/'))
        date = dt.datetime.strptime(date_match[0], '%d-%b-%Y').date().isoformat()
        home, away = [c[0].get_text(' ', strip=True) for c in cells]
        # Extra-time games can have more than four cumulative period scores.
        finals = [q[-1] for q in quarters]
        for c, f in zip(cells, finals):
            if int(c[2].get_text(strip=True)) != f[2]: raise ValueError(f'Score mismatch: {date}')
        games.append(dict(id=f'M-{year}-{date}-{home}-{away}', comp='M', year=year,
            season=str(year), round=round_name, finalType=final_type(round_name), date=date,
            home=home, away=away, venue=venue.get_text(strip=True) if venue else 'Unknown',
            hq=quarters[0], aq=quarters[1], hf=finals[0], af=finals[1],
            source=urljoin('https://afltables.com/afl/seas/', link['href']) if link else f'https://afltables.com/afl/seas/{year}.html'))
    if not games: raise NoCompletedGames(f'No completed games parsed for {year}')
    return games

def cumulative(team):
    periods = {int(p['periodNumber']): p['score'] for p in team.get('periodScore', [])}
    output = []; g = b = 0; missing = False
    for i in range(1, max(4, max(periods, default=4)) + 1):
        p = periods.get(i)
        if not p or p.get('goals') is None or p.get('behinds') is None: missing = True
        if missing: output.append(None)
        else:
            g += p['goals']; b += p['behinds']; output.append(score(g, b))
    return output

def parse_women(data, season):
    games = []; year = int(re.search(r'\d{4}', season['name'])[0])
    label = str(year)
    if year == 2022: label += ' S7' if 'Season 7' in season['name'] else ' S6'
    for item in data.get('items', []):
        m = item['match']
        if m.get('status') != 'CONCLUDED': continue
        s = item.get('score') or {}; h = s.get('homeTeamScore') or {}; a = s.get('awayTeamScore') or {}
        hf, af = [score(t.get('matchScore', {}).get('goals'), t.get('matchScore', {}).get('behinds')) for t in [h, a]]
        if hf is None or af is None: raise ValueError(f'Missing final score: {m["matchId"]}')
        # Venue-local date avoids moving a game across a calendar boundary.
        date = (m.get('venueLocalStartTime') or m['date'])[:10]
        rn = item['round']['name']
        games.append(dict(id=m['matchId'], comp='W', year=year, season=label, round=rn,
            finalType=final_type(rn), date=date, home=m['homeTeam']['name'], away=m['awayTeam']['name'],
            venue=item.get('venue', {}).get('name', 'Unknown'), hq=cumulative(h), aq=cumulative(a),
            hf=hf, af=af, source='https://www.afl.com.au/aflw/matches'))
    return games

def enrich(games):
    games.sort(key=lambda g: (g['date'], g['id']))
    # Some AFL API seasons label both QF and EF simply "Finals Week 1".
    # Once that week's next round has been played, a QF loser advances while
    # an EF loser is eliminated. Do not guess before the next round exists.
    for g in games:
        if g['comp'] == 'W' and g['round'] == 'Finals Week 1':
            later = [x for x in games if x['comp'] == 'W' and x['season'] == g['season']
                     and x['date'] > g['date'] and x['finalType'] == 'Semi Final']
            if len(later) >= 2 and g['hf'][2] != g['af'][2]:
                loser = g['home'] if g['hf'][2] < g['af'][2] else g['away']
                g['finalType'] = 'Qualifying Final' if any(loser in (x['home'], x['away']) for x in later) else 'Elimination Final'
                g['round'] = g['finalType']
    # Same-date debut ties all qualify: historical start times are incomplete.
    first = {}
    for g in games:
        pair = (g['comp'], *sorted((g['hf'][2], g['af'][2])))
        first.setdefault(pair, g['date'])
        g['scorigami'] = first[pair] == g['date']
        hs, aws = sum(g['hf'][:2]), sum(g['af'][:2])
        hp, ap = g['hf'][2], g['af'][2]
        g['fewerShots'] = None if hp == ap else (hs < aws if hp > ap else aws < hs)
        g['margins'] = [abs(hp - ap)] + [abs(h[2] - a[2]) if h is not None and a is not None else None for h, a in zip(g['hq'][:3], g['aq'][:3])]
        g['weekday'] = dt.date.fromisoformat(g['date']).strftime('%A')
    return games

def available_years(content, through):
    years = sorted({int(a['href'].split('/')[-1][:4]) for a in BeautifulSoup(content, 'html.parser').find_all('a', href=True)
                    if re.search(r'(?:^|/)\d{4}\.html$', a['href']) and 1897 <= int(a['href'].split('/')[-1][:4]) <= through})
    if not years or years != list(range(1897, max(years) + 1)):
        raise ValueError('Season index is incomplete or unrecognised; refusing to publish.')
    return years

def validate_history(games, previous):
    ids = [g['id'] for g in games]
    if len(ids) != len(set(ids)): raise ValueError('Duplicate match IDs')
    if not all(any(g['comp'] == c for g in games) for c in ('M', 'W')):
        raise ValueError('One competition is missing')
    # IDs encode men's dates and names, so use per-season counts to tolerate
    # source corrections while preventing an incomplete season from replacing it.
    from collections import Counter
    counts = Counter((g['comp'], g['season']) for g in games)
    old = Counter((g['comp'], g['season']) for g in previous)
    lost = [f'{key}: {count} -> {counts[key]}' for key, count in old.items() if counts[key] < count]
    if lost: raise ValueError('Historical coverage decreased: ' + '; '.join(lost))

def main():
    p = argparse.ArgumentParser(); p.add_argument('--through', type=int, default=dt.date.today().year)
    p.add_argument('--site-dir', type=Path, default=ROOT.parent / 'afl-calendar')
    p.add_argument('--strict', action='store_true', help='Fail instead of publishing stale upstream responses')
    p.add_argument('--cache', type=Path, default=ROOT / '.cache'); args = p.parse_args()
    cache = Cache(args.cache); games = []; failures = []
    site = args.site_dir
    previous = json.loads((site / 'data.json').read_text(encoding='utf-8'))['games'] if (site / 'data.json').exists() else []
    years = available_years(cache.get('https://afltables.com/afl/seas/season_idx.html'), args.through)
    def men(year):
        try:
            return parse_men(cache.get(f'https://afltables.com/afl/seas/{year}.html'), year)
        except NoCompletedGames:
            if year == dt.date.today().year and not any(g['comp'] == 'M' and g['year'] == year for g in previous):
                return []  # A newly listed season can have no completed fixtures yet.
            raise
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        jobs = {pool.submit(men, y): y for y in years}
        for f in concurrent.futures.as_completed(jobs):
            y = jobs[f]
            try: games.extend(f.result())
            except Exception as e: failures.append(f'AFLM {y}: {e}')
            if y % 10 == 0: print(f'Checked AFLM {y}', flush=True)
    try:
        seasons = cache.json(API + 'competitions/3/compseasons?pageSize=100')['compSeasons']
        r = requests.post('https://api.afl.com.au/cfs/afl/WMCTok', timeout=45); r.raise_for_status()
        headers = {'x-media-mis-token': r.json()['token']}
        for season in seasons:
            year = int(re.search(r'\d{4}', season['name'])[0])
            if not 2017 <= year <= args.through or 'Legacy' in season['name']: continue
            rounds = cache.json(API + f'compseasons/{season["id"]}/rounds?pageSize=100')['rounds']
            for rnd in rounds:
                start = rnd.get('utcStartTime')
                if not start or start[:10] > dt.datetime.now(dt.timezone.utc).date().isoformat(): continue
                data = cache.json('https://api.afl.com.au/cfs/afl/matchItems/round/' + rnd['providerId'], headers)
                games.extend(parse_women(data, season))
            print(f'Checked AFLW {season["name"]}', flush=True)
    except Exception as e: failures.append(f'AFLW: {e}')
    # Do not publish a truncated history: that would also invalidate scorigami.
    if failures:
        print('\n'.join(failures)); raise SystemExit('Update stopped. Existing site data was left intact; fix source failures and retry.')
    unique = {g['id']: g for g in games}
    games = enrich(list(unique.values()))
    validate_history(games, previous)
    if args.strict and cache.stats['stale']:
        raise SystemExit('Upstream requests failed. Strict mode retained the previous published data.')
    payload = {'schema': 1, 'checkedAt': dt.datetime.now(dt.timezone.utc).isoformat(),
               'warnings': cache.warnings, 'cacheStats': cache.stats, 'games': games}
    site.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(payload, separators=(',', ':'), ensure_ascii=False)
    # Check timestamps must not force visitors to re-download unchanged games.
    digest = hashlib.sha256(json.dumps([games, cache.warnings], sort_keys=True).encode()).hexdigest()[:16]
    (site / 'data.json').write_text(raw, encoding='utf-8')
    # Script version allows a downloaded folder to open directly without a server.
    (site / 'data.js').write_text('window.AFL_DATA=' + raw + ';', encoding='utf-8')
    (site / 'manifest.json').write_text(json.dumps({'version': digest, 'checkedAt': payload['checkedAt'], 'count': len(games)}), encoding='utf-8')
    print(f'Published {len(games):,} matches. Cache: {cache.stats}', flush=True)

def export_snapshot(site, raw):
    if not (site / 'index.html').exists(): return
    html = (site / 'index.html').read_text(encoding='utf-8')
    html = html.replace('<link rel="stylesheet" href="style.css">', '<style>' + (site / 'style.css').read_text(encoding='utf-8') + '</style>')
    html = html.replace('<script src="core.js"></script><script src="app.js"></script>',
        '<script>window.AFL_STANDALONE=true;window.AFL_DATA=' + raw.replace('</', '<\\/') + ';</script><script>'
        + (site / 'core.js').read_text(encoding='utf-8') + '</script><script>'
        + (site / 'app.js').read_text(encoding='utf-8') + '</script>')
    (ROOT / 'AFL Calendar.html').write_text(html, encoding='utf-8')

if __name__ == '__main__': main()
