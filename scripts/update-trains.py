#!/usr/bin/env python3
"""Rebuild public/data/trains-index.json + trains-routes.json from real, freely licensed sources.

Primary: Indian Railways "Trains at a Glance 2026" (Railway Board PDFs at
indianrailways.gov.in), parsed dataset tag2026.json.gz from
shubhamyadav8901/railways-mcp (Apache-2.0). Official timetable, main halts.
Supplement: datameet/railways (~2016, CC0) trains not in TAG 2026, clearly
flagged source=1 (archived) in the output; the app never auto-fills times
from archived rows. Station coordinates/names: datameet (CC0), TAG names win.

No timetable is invented here: every time/day/stop is copied from a source.
Run: python3 scripts/update-trains.py
"""
import gzip, json, re, sys, urllib.request
from pathlib import Path

BASE = "https://raw.githubusercontent.com/shubhamyadav8901/railways-mcp/main/data/"
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "data" / "trains-index.json"
ROUTES_OUT = ROOT / "public" / "data" / "trains-routes.json"
DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]

def fetch(name):
    print("downloading", BASE + name)
    with urllib.request.urlopen(BASE + name, timeout=120) as r:
        return json.loads(gzip.decompress(r.read()))

def mins(t):
    if not t: return None
    h, m = t.split(":"); return int(h) * 60 + int(m)

def duration(stops):
    # Walk every stop clock, rolling past midnight when time goes backwards
    # (explicit day numbers win). The old first/last-only reading understated
    # 75 multi-day TAG trains by 1-2 whole days when day numbers were absent.
    absolute = []
    prev = None
    for s in stops:
        clock = mins(s[3] or s[2])
        if clock is None:
            absolute.append(None); continue
        if s[4] is not None and s[4] >= 1:
            value = (s[4] - 1) * 1440 + clock
            if prev is not None and value < prev and prev - value > 720:
                value += 1440
        elif prev is None:
            value = clock
        else:
            value = (prev // 1440) * 1440 + clock
            if value < prev: value += 1440
        absolute.append(value); prev = value
    timed = [a for a in absolute if a is not None]
    if len(timed) < 2: return None
    # Arrival clock of the last stop, stepped back from its departure clock.
    end = timed[-1]
    arr, dep = mins(stops[-1][2]), mins(stops[-1][3])
    if arr is not None and dep is not None:
        end -= (dep - arr) % 1440
    d = end - timed[0]
    return d if 0 < d <= 4320 else None

def norm(name):
    return re.sub(r"[^a-z0-9]", "", (name or "").lower().replace("junction", "jn").replace("terminus", "t"))

def main():
    tag, dm = fetch("tag2026.json.gz"), fetch("datameet2016.json.gz")
    stations = {}
    for code, name, state, zone, lat, lon in dm["stations"]:
        if code and not code.startswith("XX-") and lat is not None and lon is not None:
            stations[code] = [code, name.title() if name.isupper() else name, round(lat, 5), round(lon, 5), state]
    for code, name, state, zone, lat, lon in tag["stations"]:
        if code and lat is not None and lon is not None:
            stations[code] = [code, name, round(lat, 5), round(lon, 5), state]
    by_name = {}
    for s in stations.values():
        by_name.setdefault(norm(s[1]), []).append(s[0])

    def resolve(stop):
        code, name = stop[0], stop[1]
        if code and code in stations: return code
        hits = by_name.get(norm(name), [])
        return hits[0] if len(hits) == 1 else code

    trains, tag_numbers = [], set()
    for t in tag["trains"]:
        tag_numbers.add(t["n"])
        stops = [[resolve(s), s[1], s[2], s[3], s[4]] for s in t["stops"]]
        name = (t["name"] or "").strip()
        if name.endswith("Expres"): name += "s"  # TAG column truncation
        if not name: name = f"{stops[0][1]} – {stops[-1][1]}"
        trains.append({
            "n": t["n"], "name": name, "src": 0,
            "days": "".join("1" if d in (t.get("days") or []) else "0" for d in DAYS) if t.get("days") else None,
            "classes": t.get("classes"), "valid": t.get("valid"),
            "dep": stops[0][3], "arr": stops[-1][2], "dur": duration(stops),
            "stops": stops,
        })
    archived = 0
    for t in dm["trains"]:
        if t["n"] in tag_numbers: continue
        stops = [[s[0], s[1].title() if s[1].isupper() else s[1], s[2], s[3], s[4]] for s in t["stops"]]
        if len(stops) < 2: continue
        archived += 1
        trains.append({
            "n": t["n"], "name": t["name"].title() if t["name"].isupper() else t["name"], "src": 1,
            "days": None, "classes": t.get("classes"), "valid": None,
            "dep": stops[0][3], "arr": stops[-1][2], "dur": duration(stops),
            "stops": stops,
        })
    trains.sort(key=lambda t: (t["n"], t["src"]))
    referenced = {s[0] for t in trains for s in t["stops"] if s[0]}
    routes = {}
    for t in trains:
        key = f"{t['n']}|{t['src']}|{t['valid']['from'] if t.get('valid') else ''}"
        routes[key] = ";".join(
            ",".join(str(x or "") for x in [s[0], "" if s[0] in stations else s[1], s[2], s[3], s[4]])
            for s in t["stops"])
        t["from"], t["to"], t["halts"] = t["stops"][0][:2], t["stops"][-1][:2], len(t["stops"])
        del t["stops"]
    # Chunked so each file stays small for static hosting/push limits.
    for prefix in [f"{i:02d}" for i in range(100)]:
        chunk = {k: v for k, v in routes.items() if k.startswith(prefix)}
        if chunk:
            ROUTES_OUT.with_name(f"trains-routes-{prefix}.json").write_text(
                json.dumps(chunk, separators=(",", ":"), ensure_ascii=False))
    for digit in "0123456789":
        chunk_trains = [t for t in trains if t["n"].startswith(digit)]
        OUT.with_name(f"trains-{digit}.json").write_text(
            json.dumps(chunk_trains, separators=(",", ":"), ensure_ascii=False))

    out = {
        "meta": {
            "generated": "scripts/update-trains.py",
            "sources": [
                {"id": 0, "label": "Trains at a Glance 2026 (Indian Railways)", "asOf": "2026",
                 "url": "https://indianrailways.gov.in/railwayboard/uploads/directorate/coaching/TAG_2026/",
                 "via": "shubhamyadav8901/railways-mcp tag2026 (Apache-2.0)",
                 "trains": len(tag_numbers), "variants": len(tag["trains"])},
                {"id": 1, "label": "datameet/railways archived dataset", "asOf": "2016-08",
                 "url": "https://github.com/datameet/railways", "license": "CC0",
                 "trains": archived},
            ],
            "uniqueNumbers": len({t["n"] for t in trains}),
            "note": "TAG 2026 lists main halts of key trains, not every suburban/passenger service. "
                    "Archived 2016 rows are route reference only; verify times on NTES/IRCTC/your ticket.",
        },
        "stations": [stations[c] for c in sorted(referenced & stations.keys())],
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False))
    print(f"wrote {OUT} {OUT.stat().st_size/1e6:.2f} MB")
    print(json.dumps(out["meta"], indent=1))
    assert len(tag_numbers) > 3000 and archived > 3000
    assert any(t["n"] == "12621" and t["dep"] == "22:00" for t in trains)

if __name__ == "__main__":
    sys.exit(main())
