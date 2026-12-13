#!/usr/bin/env python3
"""Put the game's achievements into Game Center (App Store Connect), so you don't type them in by hand.

Reads tools/gamecenter/achievements.json (made from js/tasks.js) and the pictures in tools/gamecenter/img/ (one per category),
then, through the App Store Connect API, for each achievement:
  - creates it if it isn't there yet (its Game Center ID is gcId, e.g. kkd.dig100), or updates its name and points if they changed
  - gives it its English name and description
  - uploads its picture (1024 x 1024) if it has none
Run it again whenever achievements are added or changed: it only touches what is new or different.

You need an App Store Connect API key (Users and Access > Integrations > App Store Connect API > Team Keys, role App Manager or Admin).
Apple gives you a .p8 file (download it once, keep it private: it stays on your Mac), a Key ID and an Issuer ID.

  pip3 install pyjwt cryptography
  python3 tools/gamecenter/upload.py --key ~/keys/AuthKey_XXXXXXXXXX.p8 --key-id XXXXXXXXXX --issuer xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx          (a dry run: says what it would do)
  python3 tools/gamecenter/upload.py --key ... --key-id ... --issuer ... --go                                                                    (does it)
"""
import argparse, json, os, sys, time, urllib.request, urllib.error

API = 'https://api.appstoreconnect.apple.com'
BUNDLE = 'com.kudoskeepdigging.app'
HERE = os.path.dirname(os.path.abspath(__file__))


def token(key_path, key_id, issuer):
    try:
        import jwt
    except ImportError:
        sys.exit('Needs PyJWT and cryptography: pip3 install pyjwt cryptography')
    now = int(time.time())
    return jwt.encode({'iss': issuer, 'iat': now, 'exp': now + 1100, 'aud': 'appstoreconnect-v1'}, open(os.path.expanduser(key_path)).read(), algorithm='ES256', headers={'kid': key_id, 'typ': 'JWT'})


class ASC:
    def __init__(self, a):
        self.a = a; self.tok = None; self.t0 = 0

    def req(self, method, path, body=None, ok404=False):
        if not self.tok or time.time() - self.t0 > 900:
            self.tok = token(self.a.key, self.a.key_id, self.a.issuer); self.t0 = time.time()
        data = json.dumps(body).encode() if body is not None else None
        r = urllib.request.Request(API + path, data=data, method=method, headers={'Authorization': 'Bearer ' + self.tok, 'Content-Type': 'application/json'})
        try:
            with urllib.request.urlopen(r) as res:
                txt = res.read().decode(); return json.loads(txt) if txt else {}
        except urllib.error.HTTPError as e:
            if ok404 and e.code == 404: return None
            msg = e.read().decode()
            sys.exit(f'\n{method} {path} failed ({e.code}):\n{msg}')

    def all(self, path):   # every page of a list
        out = []
        while path:
            r = self.req('GET', path); out += r.get('data', []); nxt = (r.get('links') or {}).get('next'); path = nxt[len(API):] if nxt else None
        return out


def main():
    p = argparse.ArgumentParser(description='Upload the achievements to Game Center')
    p.add_argument('--key', default=os.environ.get('ASC_KEY'), help='path to your AuthKey_XXXX.p8')
    p.add_argument('--key-id', default=os.environ.get('ASC_KEY_ID'))
    p.add_argument('--issuer', default=os.environ.get('ASC_ISSUER'))
    p.add_argument('--go', action='store_true', help='really do it (without it: a dry run)')
    a = p.parse_args()
    if not (a.key and a.key_id and a.issuer): p.error('give --key, --key-id and --issuer (or ASC_KEY, ASC_KEY_ID, ASC_ISSUER)')
    ach = json.load(open(os.path.join(HERE, 'achievements.json')))['achievements']
    if sum(x['points'] for x in ach) > 1000: sys.exit('Points add up to more than 1000 (Apple limit)')
    api = ASC(a); go = a.go
    print('Dry run: nothing is changed. Add --go to do it.\n' if not go else 'Uploading...\n')

    apps = api.req('GET', '/v1/apps?filter[bundleId]=' + BUNDLE).get('data') or []
    if not apps: sys.exit('No app with bundle ID ' + BUNDLE + ' on this account')
    app = apps[0]['id']
    gcd = api.req('GET', f'/v1/apps/{app}/gameCenterDetail', ok404=True)
    gcd = gcd and gcd.get('data') and gcd['data']['id']
    if not gcd:
        print('Game Center is not set up for the app yet: turning it on')
        if not go: print('\n(dry run stops here: run with --go)'); return
        gcd = api.req('POST', '/v1/gameCenterDetails', {'data': {'type': 'gameCenterDetails', 'relationships': {'app': {'data': {'type': 'apps', 'id': app}}}}})['data']['id']
    have = {x['attributes']['vendorIdentifier']: x for x in api.all(f'/v1/gameCenterDetails/{gcd}/gameCenterAchievements?limit=200')}
    made = changed = pics = 0
    for x in ach:
        gid, ref = x['gcId'], x['name']
        cur = have.get(gid)
        if not cur:
            print(f'+ {gid:<16} {x["name"]} ({x["points"]} pts)'); made += 1
            if not go: continue
            cur = api.req('POST', '/v1/gameCenterAchievements', {'data': {'type': 'gameCenterAchievements',
                'attributes': {'referenceName': ref, 'vendorIdentifier': gid, 'points': x['points'], 'showBeforeEarned': True, 'repeatable': False},
                'relationships': {'gameCenterDetail': {'data': {'type': 'gameCenterDetails', 'id': gcd}}}}})['data']
        else:
            at = cur['attributes']
            if at.get('points') != x['points'] or at.get('referenceName') != ref:
                print(f'~ {gid:<16} name/points'); changed += 1
                if go: api.req('PATCH', f'/v1/gameCenterAchievements/{cur["id"]}', {'data': {'type': 'gameCenterAchievements', 'id': cur['id'], 'attributes': {'referenceName': ref, 'points': x['points']}}})
        if not go: continue
        locs = api.all(f'/v1/gameCenterAchievements/{cur["id"]}/localizations?limit=50')
        loc = next((l for l in locs if l['attributes']['locale'] == 'en-US'), None)
        name, desc = x['name'][:30], x['desc'][:200]
        if not loc:
            loc = api.req('POST', '/v1/gameCenterAchievementLocalizations', {'data': {'type': 'gameCenterAchievementLocalizations',
                'attributes': {'locale': 'en-US', 'name': name, 'beforeEarnedDescription': desc, 'afterEarnedDescription': desc},
                'relationships': {'gameCenterAchievement': {'data': {'type': 'gameCenterAchievements', 'id': cur['id']}}}}})['data']
        elif (loc['attributes'].get('name'), loc['attributes'].get('beforeEarnedDescription')) != (name, desc):
            api.req('PATCH', f'/v1/gameCenterAchievementLocalizations/{loc["id"]}', {'data': {'type': 'gameCenterAchievementLocalizations', 'id': loc['id'],
                'attributes': {'name': name, 'beforeEarnedDescription': desc, 'afterEarnedDescription': desc}}})
        img = api.req('GET', f'/v1/gameCenterAchievementLocalizations/{loc["id"]}/gameCenterAchievementImage', ok404=True)
        if img and img.get('data'): continue
        path = os.path.join(HERE, 'img', x['cat'] + '.png'); blob = open(path, 'rb').read()
        im = api.req('POST', '/v1/gameCenterAchievementImages', {'data': {'type': 'gameCenterAchievementImages', 'attributes': {'fileName': x['id'] + '.png', 'fileSize': len(blob)},
            'relationships': {'gameCenterAchievementLocalization': {'data': {'type': 'gameCenterAchievementLocalizations', 'id': loc['id']}}}}})['data']
        for op in im['attributes'].get('uploadOperations') or []:   # Apple says where to send the bytes (maybe in parts)
            part = blob[op['offset']:op['offset'] + op['length']]
            r = urllib.request.Request(op['url'], data=part, method=op['method'], headers={h['name']: h['value'] for h in op.get('requestHeaders') or []})
            urllib.request.urlopen(r).read()
        api.req('PATCH', f'/v1/gameCenterAchievementImages/{im["id"]}', {'data': {'type': 'gameCenterAchievementImages', 'id': im['id'], 'attributes': {'uploaded': True}}})
        pics += 1; print(f'  picture for {gid}')
    print(f'\n{made} new, {changed} changed' + (f', {pics} pictures uploaded' if go else '') + ('' if go else '\n(dry run: run with --go to do it)'))


if __name__ == '__main__':
    main()
