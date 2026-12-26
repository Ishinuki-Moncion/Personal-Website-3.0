#!/usr/bin/env python3
"""The cloud map for the site's Earth (images/live/clouds.json).

Run by the timed job of the PUBLISHED repository (.github/workflows/clouds.yml there, with this file beside it as
.github/scripts/clouds-refresh.py); kept and tested here (tools/clouds/).

The owner's decision of 26 December 2026: EUMETSAT is the source, NOAA's satellite mosaic the backup, and the job
ENDS AS A FAILURE when the picture the site shows is older than the site will show, so that a stuck source is seen.
(Until then the job read a third party's ready picture; that stood still for three days and the job said "success".)

Each run:
  1. asks the first source for the time of its newest picture (its map service's own list of times, for its layer);
  2. if that is newer than the picture held: fetches it, checks it, gives it the look the site's cloud lines were
     tuned on, shrinks it to 256 x 128 grey and writes the file;
  3. if the first source is behind, silent, sends a bad picture, or sends THE SAME PICTURE under a new time (told by
     a coarse likeness, not by its bytes): the same with the backup, and no more often than every three hours;
  4. reads, on EVERY run, the copy of the file the SITE serves (--live): if the site never took the file this run
     found, or does not give a file at all, a new build of the site is asked for and it is the site's copy the alarm
     goes by;
  5. raises the alarm, on EVERY run while it lasts, when the picture is older than the site shows (MAX_AGE_H); and
     once a day when the first source has given nothing for three days and only the backup serves.
The site never serves fetched bytes: every picture is decoded and encoded again here.

usage: refresh.py <path to clouds.json> [--live <https address of the site's copy>] [--exit-zero]
                  [--now 2026-12-26T04:00:00Z] [--only eumetsat|noaa] [--force]
  --live       the address at which the site serves the file (the workflow gives it)
  --exit-zero  for the workflow: end with 0 and say "alarm=1" in $GITHUB_OUTPUT; a later step fails the run after
               the file is published. Without it an alarm is exit code 2.
  --only       ask one source alone (trials, pictures for the owner)
  --force      write even if the picture is not newer than the one held
Needs Python 3.8 or later and Pillow. No other package.
"""
import base64
import datetime as dt
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

MAX_AGE_H = 9          # js/scene/clouds-data.mjs hides a file older than this: keep the two the same
WARN_AGE_H = 6         # a warning in the run's summary from here on
BACKUP_STEP_H = 3      # the backup writes no more often than the first source does
FUTURE_SLACK_H = 1     # a time later than this from now is not believed (the site's own slack)
FIRST_OUT_H = 72       # the first source has given nothing this long and the backup serves: the owner is told
TELL_EVERY_H = 24      # ... once in this many hours (the file remembers when: "told")
LIVE_LAG_MIN = 30      # the site's copy may trail the repository's by this much (a build, a cache)
SIG_W, SIG_H = 16, 8   # the coarse likeness of a stored picture: the means of 16 x 8 blocks
SAME_MAX = 1.0         # two pictures whose block means differ by less (grey levels, on average) are the same picture:
                       # real pictures three hours apart differ by 2.9 to 3.6, one picture encoded anew by 0.1 to 0.2
KEEP = 2               # so many of each source's last pictures are remembered
RUN_BUDGET_S = 150     # all requests of one run together: the run always reaches the alarm
TRY_S = 25             # one request waits no longer than this
IN_W, IN_H = 1024, 512
OUT_W, OUT_H = 256, 128
NODATA = 250           # grey at or above this is "no picture here": both services paint it white (the poles)
LOW_NODATA = 5         # grey at or below this is no picture either (no real picture has more than 0.1 % of it)
TOP = 237              # what white no-data becomes: the brightest value of the look
BAND = (0.18, 0.82)    # rows between about 57 N and 57 S, where both sources always hold a picture
MIN_VALID = 0.90       # the share of that band that must hold a picture
MIN_SPREAD = 30        # grey levels between the 10 % and the 90 % point there: a flat picture is no cloud map
FLAT_MAX = 0.16        # no four neighbouring greys may hold more of the band (real pictures: 0.06 to 0.09)
COLOUR_MAX = 8         # the mean difference of red from blue and from green: these are grey pictures (real ones: 0.0)
MIN_BYTES, MAX_BYTES = 1500, 40000   # the stored JPEG, as the job of November had it
LIMIT = 2_000_000      # no answer larger than this is read
UA = 'cloud-map-job/2'

SOURCES = (
    # EUMETSAT's ring of weather satellites in infrared, every 3 hours. Data Policy (amended 25 November 2025):
    # image products are "Core", free under CC BY 4.0; the credit stands in the site's footer.
    dict(name='eumetsat', fresh_h=6, layer='worldcloudmap_ir108',
         caps='https://view.eumetsat.int/geoserver/mumi/worldcloudmap_ir108/ows?service=WMS&version=1.3.0&request=GetCapabilities',
         map='https://view.eumetsat.int/geoserver/ows?service=WMS&request=GetMap&version=1.3.0&layers=mumi:worldcloudmap_ir108'
             '&styles=&format=image/jpeg&crs=EPSG:4326&bbox=-90,-180,90,180&width=1024&height=512&time={time}'),
    # NOAA's hourly mosaic of the same kind of satellites (GMGSI, longwave), a work of the US government.
    dict(name='noaa', fresh_h=5, layer='global_longwave_imagery_mosaic',
         caps='https://nowcoast.noaa.gov/geoserver/satellite/global_longwave_imagery_mosaic/ows?service=WMS&version=1.3.0&request=GetCapabilities',
         map='https://nowcoast.noaa.gov/geoserver/ows?service=WMS&request=GetMap&version=1.3.0&layers=satellite:global_longwave_imagery_mosaic'
             '&styles=&format=image/jpeg&crs=EPSG:4326&bbox=-90,-180,90,180&width=1024&height=512&time={time}'),
)

# THE LOOK. How the grey values are spread, between 57 N and 57 S, in the pictures the site's cloud lines were tuned on
# (measured on four days of EUMETSAT's picture brought to that look: 28 November, 23 and 26 December 2026).
# REF_CDF[u] = the share of those pixels at or below grey u. Every new picture's own values are spread the same way
# (histogram matching), whichever source it comes from: NOAA's picture is 0.998 like EUMETSAT's after it, and a
# source that sends its picture a little lighter or darker one day changes nothing.
REF_CDF = (
    0.0014, 0.0016, 0.0017, 0.0018, 0.0022, 0.0042, 0.0051, 0.0051, 0.0051, 0.0056, 0.0056, 0.0061, 0.0061, 0.0064, 0.0064, 0.0064,
    0.0064, 0.0067, 0.0067, 0.0067, 0.0070, 0.0074, 0.0077, 0.0083, 0.0088, 0.0091, 0.0095, 0.0098, 0.0124, 0.0124, 0.0141, 0.0141,
    0.0141, 0.0165, 0.0165, 0.0216, 0.0216, 0.0216, 0.0307, 0.0307, 0.0432, 0.0973, 0.1187, 0.1187, 0.1401, 0.1401, 0.1401, 0.1401,
    0.1594, 0.1594, 0.1594, 0.1594, 0.1594, 0.1788, 0.1788, 0.1788, 0.1788, 0.1788, 0.1788, 0.1788, 0.1981, 0.1981, 0.1981, 0.1981,
    0.1981, 0.1981, 0.1981, 0.2174, 0.2174, 0.2174, 0.2174, 0.2174, 0.2174, 0.2174, 0.2356, 0.2356, 0.2356, 0.2356, 0.2356, 0.2356,
    0.2356, 0.2356, 0.2536, 0.2536, 0.2536, 0.2536, 0.2536, 0.2536, 0.2536, 0.2700, 0.2700, 0.2700, 0.2700, 0.2700, 0.2700, 0.2870,
    0.2870, 0.2870, 0.2870, 0.2870, 0.2870, 0.2870, 0.3034, 0.3034, 0.3034, 0.3034, 0.3034, 0.3034, 0.3186, 0.3186, 0.3186, 0.3186,
    0.3186, 0.3186, 0.3186, 0.3332, 0.3332, 0.3332, 0.3332, 0.3332, 0.3332, 0.3477, 0.3477, 0.3477, 0.3477, 0.3477, 0.3477, 0.3610,
    0.3610, 0.3610, 0.3610, 0.3610, 0.3743, 0.3743, 0.3743, 0.3743, 0.3743, 0.3874, 0.3874, 0.3874, 0.3874, 0.3874, 0.4003, 0.4003,
    0.4003, 0.4003, 0.4003, 0.4137, 0.4137, 0.4137, 0.4137, 0.4137, 0.4264, 0.4264, 0.4264, 0.4264, 0.4392, 0.4392, 0.4392, 0.4392,
    0.4392, 0.4522, 0.4522, 0.4522, 0.4522, 0.4522, 0.4657, 0.4657, 0.4657, 0.4657, 0.4785, 0.4785, 0.4785, 0.4785, 0.4925, 0.4925,
    0.4925, 0.4925, 0.5066, 0.5066, 0.5209, 0.5209, 0.5344, 0.5344, 0.5471, 0.5471, 0.5591, 0.5591, 0.5591, 0.5707, 0.5707, 0.5707,
    0.5819, 0.5819, 0.5926, 0.5926, 0.5926, 0.5926, 0.6034, 0.6034, 0.6034, 0.6145, 0.6145, 0.6250, 0.6250, 0.6352, 0.6352, 0.6464,
    0.6464, 0.6562, 0.6562, 0.6658, 0.6746, 0.6746, 0.6836, 0.6836, 0.6928, 0.7017, 0.7112, 0.7112, 0.7198, 0.7198, 0.7291, 0.7380,
    0.7470, 0.7470, 0.7555, 0.7642, 0.7727, 0.7808, 0.7964, 0.8042, 0.8185, 0.8253, 0.8463, 0.8649, 0.8826, 1.0000, 1.0000, 1.0000,
    1.0000, 1.0000, 1.0000, 1.0000, 1.0000, 1.0000, 1.0000, 1.0000, 1.0000, 1.0000, 1.0000, 1.0000, 1.0000, 1.0000, 1.0000, 1.0000,
)


class Bad(Exception):
    """A source, a picture or a file that cannot be used this run; the message says why."""


class Refused(Bad):
    """An address that answered, with an error (404 and the like): not the same as no answer."""

    def __init__(self, message, code):
        super().__init__(message)
        self.code = code


class Budget:
    """The seconds one run may spend asking the network."""

    def __init__(self, seconds=RUN_BUDGET_S):
        self.end = time.monotonic() + seconds

    def left(self):
        return self.end - time.monotonic()


def parse_time(s):
    m = re.fullmatch(r'(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?Z', str(s).strip())
    if not m:
        raise Bad(f'not a UTC time: {str(s)[:40]!r}')
    y, mo, d, h, mi, sec = (int(x) if x else 0 for x in m.groups())
    try:
        return dt.datetime(y, mo, d, h, mi, sec, tzinfo=dt.timezone.utc)
    except ValueError:
        raise Bad(f'not a UTC time: {str(s)[:40]!r}')


def iso(t):
    return t.strftime('%Y-%m-%dT%H:%M:%SZ')


def hours(delta):
    return delta.total_seconds() / 3600


class _HttpsOnly(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not str(newurl).startswith('https://'):
            raise Bad('sent on to an address that is not https')
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url, budget=None, tries=2):
    """The bytes at an https address, or Bad. Tried twice (these are map services with bad minutes), and never past
    the run's budget: a service that hangs must not keep the run from reaching its alarm."""
    if not url.startswith('https://'):
        raise Bad('not an https address')
    budget = budget or Budget()
    opener = urllib.request.build_opener(_HttpsOnly)
    last = None
    for i in range(tries):
        wait = min(TRY_S, budget.left())
        if wait < 2:
            raise Bad('out of time for this run' + (f' (before that: {type(last).__name__})' if last else ''))
        try:
            with opener.open(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=wait) as r:
                data = r.read(LIMIT + 1)
            if len(data) > LIMIT:
                raise Bad('an answer larger than expected')
            return data
        except Bad:
            raise
        except Exception as e:   # no answer, a refusal, a broken line
            last = e
            if i + 1 < tries:
                time.sleep(min(3, max(0, budget.left() - 2)))
    if isinstance(last, urllib.error.HTTPError):
        raise Refused(f'answered {last.code}', last.code)
    raise Bad(f'no answer ({type(last).__name__}: {str(last)[:100]})')


def latest_time(xml, layer):
    """The newest time a map service lists FOR ITS LAYER: (time, the service's own spelling of it).
    Both forms are read: a list of moments, and start/end/step. Another layer's list is never taken for it."""
    text = xml.decode('utf-8', 'replace') if isinstance(xml, (bytes, bytearray)) else str(xml)
    name = re.search(r'<Name>\s*(?:[\w.-]+:)?' + re.escape(layer) + r'\s*</Name>', text)
    if not name:
        raise Bad(f'the service does not list the layer {layer}')
    rest = text[name.end():]
    stop = re.search(r'<Layer\b|</Layer>', rest)
    block = rest[:stop.start()] if stop else rest
    m = re.search(r'<Dimension[^>]*\bname="time"[^>]*>(.*?)</Dimension>', block, flags=re.S)
    if not m:
        raise Bad('the service lists no times for the layer')
    best = None
    for item in re.sub(r'\s+', '', m.group(1)).split(','):
        if not item:
            continue
        parts = item.split('/')
        raw = parts[1] if len(parts) >= 2 else parts[0]
        t = parse_time(raw)
        if best is None or t > best[0]:
            best = (t, raw)
    if best is None:
        raise Bad('the service lists no times for the layer')
    return best


def prepare(data):
    """Fetched bytes -> (the stored picture as base64 JPEG, what was measured). Bad if it is not a cloud map."""
    from PIL import Image, ImageChops, ImageOps
    try:
        im = Image.open(io.BytesIO(data))
        im.load()
    except Exception as e:
        raise Bad(f'not a picture ({type(e).__name__}: {str(e)[:100]})')
    if im.format != 'JPEG' or im.size != (IN_W, IN_H):
        raise Bad(f'not the {IN_W} x {IN_H} JPEG that was asked for: {im.format} {im.size[0]} x {im.size[1]}')
    if im.mode == 'RGB':
        red, green, blue = im.split()
        tint = max(sum(i * c for i, c in enumerate(ImageChops.difference(red, other).histogram())) / (IN_W * IN_H) for other in (blue, green))
        if tint > COLOUR_MAX:
            raise Bad(f'a picture in colour (its channels differ by {tint:.0f} on average)')
    elif im.mode != 'L':
        raise Bad(f'not a grey picture ({im.mode})')
    g = ImageOps.grayscale(im)
    # an edge column without a picture (NOAA's has one at the date line) takes its neighbour's values
    top, bot = int(IN_H * BAND[0]), int(IN_H * BAND[1])
    for x, neighbour in ((0, 1), (IN_W - 1, IN_W - 2)):
        column = g.crop((x, top, x + 1, bot))
        if sum(column.tobytes()) / (bot - top) >= NODATA:
            g.paste(g.crop((neighbour, 0, neighbour + 1, IN_H)), (x, 0))
    small = g.resize((OUT_W, OUT_H), Image.LANCZOS)
    r0, r1 = int(OUT_H * BAND[0]), int(OUT_H * BAND[1])
    hist = small.crop((0, r0, OUT_W, r1)).histogram()   # a grey picture: 256 counts
    in_band, valid = sum(hist), sum(hist[LOW_NODATA + 1:NODATA])   # neither black nor white
    if valid < in_band * MIN_VALID:
        raise Bad(f'only {valid * 100 // in_band} % of the middle of the map holds a picture')
    flat = max(sum(hist[i:i + 4]) for i in range(LOW_NODATA + 1, NODATA - 3)) / valid
    if flat > FLAT_MAX:
        raise Bad(f'a picture with a flat patch ({flat * 100:.0f} % of the middle of the map in four greys)')
    cdf, run = [0.0] * 256, 0
    for v in range(LOW_NODATA + 1, NODATA):
        run += hist[v]
        cdf[v] = run / valid
    p10 = next(v for v in range(LOW_NODATA + 1, NODATA) if cdf[v] >= 0.10)
    p90 = next(v for v in range(LOW_NODATA + 1, NODATA) if cdf[v] >= 0.90)
    if p90 - p10 < MIN_SPREAD:
        raise Bad(f'a flat picture (its greys run from {p10} to {p90} only)')
    lut, u = [], 0
    for v in range(256):
        if v >= NODATA:
            lut.append(TOP)
        elif v <= LOW_NODATA:
            lut.append(0)
        else:
            while u < 255 and REF_CDF[u] < cdf[v]:
                u += 1
            lut.append(u)
    out = small.point(lut)
    buf = io.BytesIO()
    out.save(buf, 'JPEG', quality=60, optimize=True)
    jpg = buf.getvalue()
    if not MIN_BYTES < len(jpg) < MAX_BYTES:
        raise Bad(f'the stored picture would be {len(jpg)} bytes')
    mean = sum(out.tobytes()) / (OUT_W * OUT_H) / 255
    return base64.b64encode(jpg).decode('ascii'), dict(bytes=len(jpg), mean=round(mean, 3), valid=round(valid / in_band, 3), flat=round(flat, 3), p10=p10, p90=p90)


def signature(jpg):
    """The coarse likeness of a stored picture (base64 JPEG): the means of its 16 x 8 blocks, as hex."""
    from PIL import Image, ImageOps
    im = ImageOps.grayscale(Image.open(io.BytesIO(base64.b64decode(jpg))))
    return im.resize((SIG_W, SIG_H), Image.BOX).tobytes().hex()


def same_picture(a, b):
    """Are two likenesses those of one picture? Exact bytes are not asked for: a service may encode it anew."""
    try:
        x, y = bytes.fromhex(a), bytes.fromhex(b)
    except (ValueError, TypeError):
        return False
    return len(x) == len(y) == SIG_W * SIG_H and sum(abs(p - q) for p, q in zip(x, y)) / len(x) < SAME_MAX


def check_doc(doc):
    """The site's own rules for the file (readClouds in js/scene/clouds-data.mjs), and its times. Bad says which fails."""
    if not isinstance(doc, dict):
        raise Bad('not an object')
    if doc.get('v') != 1:
        raise Bad('an unknown version')
    t = parse_time(doc.get('t'))
    w, h, jpg = doc.get('w'), doc.get('h'), doc.get('jpg')
    if not (isinstance(w, int) and isinstance(h, int) and 16 <= w <= 4096 and 8 <= h <= 2048 and w == 2 * h):
        raise Bad('w and h are not a 2:1 picture')
    if not (isinstance(jpg, str) and len(jpg) >= 100 and re.fullmatch(r'[A-Za-z0-9+/]+={0,2}', jpg) and jpg.startswith('/9j/')):
        raise Bad('jpg is not a base64 JPEG')
    try:
        o = parse_time(doc['o']) if 'o' in doc else t   # a file of the old job has no time of the picture itself
    except Bad:
        o = t
    return t, o


def read_file(path):
    """(the file held, None) or (None, why it cannot be used). '_t': when it was written; '_o': the picture's own time."""
    if not os.path.exists(path):
        return None, 'there is no file yet'
    try:
        with open(path, encoding='utf-8') as f:
            doc = json.load(f)
        doc['_t'], doc['_o'] = check_doc(doc)
    except (OSError, ValueError, KeyError, TypeError, Bad) as e:
        return None, f'it cannot be read ({type(e).__name__}: {str(e)[:80]})'
    return doc, None


def run(path, now, only=None, force=False, live=None, budget=None):
    """One run. Returns what happened: wrote, notes, ages, site, too_old, heads_up, alarm, warn, rebuild."""
    budget = budget or Budget()
    slack = dt.timedelta(hours=FUTURE_SLACK_H)
    held, why = read_file(path)
    notes = [f'the file held: {why}'] if why else []
    held_o = held['_o'] if held else None
    held_t = held['_t'] if held else None     # when the file this run found was written: the site should serve that one
    if held_o is not None and held_o > now + slack:
        notes.append(f'the file held is dated in the future ({iso(held_o)}): its time is not believed')
        held_o = None
    # each source's last pictures, as coarse likenesses (a memory in another form, from an earlier version, is dropped)
    last = {}
    if held and isinstance(held.get('last'), dict):
        last = {k: [s for s in v if isinstance(s, str)][-KEEP:] for k, v in held['last'].items() if isinstance(v, list)}
    wrote, facts, first_bad, heads_up = None, None, False, False
    for index, src in enumerate(SOURCES):
        name = src['name']
        if only and name != only:
            continue
        backup = index > 0

        def no(reason):
            nonlocal first_bad
            notes.append(f'{name}: {reason}')
            first_bad = first_bad or not backup

        try:
            latest, spelling = latest_time(fetch(src['caps'], budget=budget), src['layer'])
        except Bad as e:
            no(e)
            continue
        age_h = hours(now - latest)
        if age_h < -FUTURE_SLACK_H:
            no(f'its newest picture is dated in the future ({iso(latest)})')
            continue
        if age_h > src['fresh_h']:
            no(f'behind, its newest picture is {age_h:.1f} h old ({iso(latest)})')
            continue
        if held_o is not None and not force:
            gain_h = hours(latest - held_o)
            if gain_h <= 0:
                notes.append(f'{name}: nothing newer than the picture held ({iso(held_o)})')
                if not backup:
                    break   # the first source is well and has nothing new: the backup is not asked
                continue
            if backup and gain_h < BACKUP_STEP_H:
                notes.append(f'{name}: its picture is {gain_h:.1f} h newer; the backup writes every {BACKUP_STEP_H} h')
                continue
        try:
            jpg, facts = prepare(fetch(src['map'].format(time=spelling), budget=budget))
            mark = signature(jpg)
            if not force and any(same_picture(mark, m) for m in last.get(name, [])):
                raise Bad(f'the same picture as one of its last, under a new time ({iso(latest)})')
        except Bad as e:
            no(e)
            continue
        last[name] = (last.get(name, []) + [mark])[-KEEP:]
        doc = {'v': 1, 't': iso(now), 'w': OUT_W, 'h': OUT_H, 'jpg': jpg, 'o': iso(latest), 'src': name, 'last': last}
        if not backup:
            doc['first'] = iso(latest)            # the last picture the first source gave
        else:
            since = held.get('first') if held else None
            try:
                first_at = parse_time(since) if since else now   # a file with no such memory: the count starts now
            except Bad:
                first_at = now
            doc['first'] = iso(first_at)
            told = None
            try:
                told = parse_time(held['told']) if held and held.get('told') else None
            except Bad:
                told = None
            if hours(now - first_at) > FIRST_OUT_H and (told is None or hours(now - told) >= TELL_EVERY_H):
                heads_up, told = True, now
            if told is not None:
                doc['told'] = iso(told)
        folder = os.path.dirname(path)
        if folder:
            os.makedirs(folder, exist_ok=True)
        with open(path + '.new', 'w', encoding='utf-8') as f:
            json.dump(doc, f, indent=2)
            f.write('\n')
        os.replace(path + '.new', path)
        wrote = name
        facts = dict(facts, observed=iso(latest), source=name)
        notes.append(f'{name}: wrote its picture of {iso(latest)} ({facts["bytes"]} bytes, mean {facts["mean"]}, '
                     f'picture in {facts["valid"] * 100:.0f} % of the middle, flattest four greys {facts["flat"] * 100:.0f} %)')
        if heads_up:
            notes.append(f'{SOURCES[0]["name"]} has given nothing since {doc["first"]}; only the backup serves')
        break

    written_at = now if wrote else held_t
    age = None if written_at is None else hours(now - written_at)
    # THE COPY THE SITE SERVES, on every run. site: None (not asked), 'ok', 'behind' (it never took the file this run
    # found), 'unusable' (it answered, without a cloud file), 'silent' (no answer: its fault, not the clouds')
    live_age, rebuild, site = None, False, None
    if live:
        had_time = held_t is not None and hours(now - held_t) * 60 > LIVE_LAG_MIN   # for the file this run found
        why = None
        try:
            raw = fetch(live, budget=budget)
        except Refused as e:
            site, why = ('unusable' if 400 <= e.code < 500 else 'silent'), str(e)
        except Bad as e:
            site, why = 'silent', str(e)
        else:
            try:
                shown_t, _ = check_doc(json.loads(raw.decode('utf-8', 'replace')))
            except (Bad, ValueError) as e:
                site, why = 'unusable', f'not a cloud file ({str(e)[:60]})'
            else:
                site, live_age = 'ok', hours(now - shown_t)
                if had_time and shown_t < held_t:
                    site, rebuild = 'behind', True
                    notes.append(f"the site still serves the file of {iso(shown_t)}, not the one of {iso(held_t)} that it has had "
                                 f"{hours(now - held_t):.1f} h to take: its build did not happen; a new one is asked for")
        if why:
            notes.append(f"the site's own copy could not be read: {why}")
        if site == 'unusable' and had_time:
            rebuild = True   # visitors get no cloud file at all: ask for a build, and judge as if there were none
    if site == 'behind':
        judged = max(age, live_age)
    elif site == 'unusable' and rebuild:
        judged = None
    else:
        judged = age
    too_old = judged is None or judged > MAX_AGE_H or judged < -FUTURE_SLACK_H
    alarm = too_old or heads_up
    used_backup = wrote is not None and wrote != SOURCES[0]['name']
    warn = not alarm and ((judged is not None and judged > WARN_AGE_H) or first_bad or used_backup or site in ('behind', 'unusable', 'silent'))
    return dict(wrote=wrote, facts=facts, notes=notes, age_h=None if age is None else round(age, 2),
                live_age_h=None if live_age is None else round(live_age, 2), judged_h=None if judged is None else round(judged, 2),
                site=site, file=('none' if held is None and not wrote else 'ok'), too_old=too_old, heads_up=heads_up, alarm=alarm, warn=warn, rebuild=rebuild)


def main(argv):
    args, path, now, only, force, live, exit_zero = list(argv), None, None, None, False, None, False
    try:
        while args:
            a = args.pop(0)
            if a == '--now':
                now = parse_time(args.pop(0))
            elif a == '--only':
                only = args.pop(0)
                if only not in [s['name'] for s in SOURCES]:
                    raise Bad(f'no such source: {only}')
            elif a == '--live':
                live = args.pop(0)
            elif a == '--force':
                force = True
            elif a == '--exit-zero':
                exit_zero = True
            elif path is None and not a.startswith('--'):
                path = a
            else:
                raise Bad(f'what is {a!r}?')
        if not path:
            raise Bad('which file?')
    except (Bad, IndexError) as e:
        print(e)
        print(__doc__)
        return 64
    out = os.environ.get('GITHUB_OUTPUT')
    if exit_zero and not out:
        print('--exit-zero is for the workflow: without $GITHUB_OUTPUT an alarm would be lost')
        return 64
    now = now or dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
    r = run(path, now, only=only, force=force, live=live)
    for n in r['notes']:
        print(' ', n)
    if r['age_h'] is None:
        age = 'there is no file that can be used'
    elif r['site'] == 'behind':
        age = f"the picture the site serves is {r['live_age_h']} h old"
    else:
        age = f"the file is {r['age_h']} h old"
    if out:
        with open(out, 'a', encoding='utf-8') as f:
            f.write(f"wrote={r['wrote'] or ''}\nrebuild={1 if r['rebuild'] else 0}\nalarm={1 if r['alarm'] else 0}\n")
    told = ' | '.join(r['notes'])
    if r['too_old']:
        if r['site'] == 'behind':
            cause = "the repository holds a newer one, but the site's build did not happen"
        elif r['site'] == 'unusable' and r['rebuild']:
            cause, age = 'visitors get no clouds', 'the site does not give the cloud file'
        else:
            cause = 'no source gave a newer picture'
        print(f"::error title=The Earth's clouds are stuck::{age}: the site shows none past {MAX_AGE_H} h, and {cause}. {told}")
    elif r['heads_up']:
        print(f"::error title=The Earth's clouds come from the backup alone::The first source has given nothing for more than {FIRST_OUT_H} h. The site still has clouds. {told}")
    elif r['warn']:
        print(f"::warning title=The Earth's clouds: something to look at::{age}. {told}")
    print(f"wrote: {r['wrote'] or 'nothing'}; {age}")
    return 2 if r['alarm'] and not exit_zero else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
