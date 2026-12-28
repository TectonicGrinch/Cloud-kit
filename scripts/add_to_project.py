"""Puts the weather into a wallpaper: clouds, rain, storms, day and night. Usually started by "Add weather to a wallpaper.bat".

  python add_to_project.py PROJECTFOLDER [--horizon 0.25] [--detail 1.0] [--clock clock|loop]

Works out by itself whether it is a 3D scene, a flat scene or a web page. A copy of every file it changes is kept next to it
(... before weather). Running it again brings a project up to date and leaves your own changes to the script alone."""
import argparse
import json
import math
import os
import re
import shutil
import sys

KIT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
v = lambda *a: " ".join(f"{x:.5f}" for x in a)
nums = lambda s: [float(x) for x in str(s["value"] if isinstance(s, dict) else s).split()]
plain = lambda x, other: x if isinstance(x, (int, float)) else (x.get("value", other) if isinstance(x, dict) else other)
MARK = re.compile(r"// ===== WEATHER: START.*// ===== WEATHER: END =====", re.S)
read = lambda p: open(p, encoding="utf-8-sig").read()

PROPERTIES = {
    "timemode": {"text": "Time of day", "type": "combo", "value": "clock", "options": [
        {"label": "Follow my PC clock", "value": "clock"}, {"label": "Day and night loop", "value": "loop"}, {"label": "Stay at one hour", "value": "hour"}]},
    "daylength": {"text": "Length of one full day (minutes)", "type": "slider", "value": 12, "min": 6, "max": 60, "step": 1, "fraction": False, "editable": True, "condition": "timemode.value == 'loop'"},
    "hour": {"text": "Hour", "type": "slider", "value": 12, "min": 0, "max": 24, "step": .25, "precision": 2, "fraction": True, "editable": True, "condition": "timemode.value == 'hour'"},
    "weather": {"text": "Weather", "type": "combo", "value": "auto", "options": [
        {"label": "Changes by itself", "value": "auto"}, {"label": "Always sunny", "value": "sunny"}, {"label": "Cloudy", "value": "cloudy"},
        {"label": "Rain", "value": "rain"}, {"label": "Thunderstorm", "value": "storm"}]},
    "rainevery": {"text": "Minutes between showers", "type": "slider", "value": 12, "min": 2, "max": 60, "step": 1, "fraction": False, "editable": True, "condition": "weather.value == 'auto'"},
    "lightning": {"text": "Lightning in storms", "type": "bool", "value": True, "condition": "weather.value == 'auto' || weather.value == 'storm'"}}


def write(path, text):
    """Keeps the first version of every file it changes."""
    if os.path.exists(path):
        name, end = os.path.splitext(path)
        keep = f"{name} before weather{end}"
        if not os.path.exists(keep):
            shutil.copy2(path, keep)
    with open(path, "w", encoding="utf8", newline="\n") as f:
        f.write(text)


def settings(project, clock):
    """The choices in Wallpaper Engine's panel. Ones the project already has under the same name are kept and shared."""
    have = project.setdefault("general", {}).setdefault("properties", {})
    at = max([p.get("order", 100) for p in have.values() if isinstance(p, dict)] + [100]) + 1
    for i, (n, p) in enumerate(PROPERTIES.items()):
        if n not in have:
            have[n] = {"order": at + i, "index": at + i, **p}
            if n == "timemode":
                have[n]["value"] = clock


def camera(scene, shape):
    """Where the clouds go: the part of the view they cover, as slopes from the eye, and the layer's place, turn, points and scale."""
    general, flat = scene.get("general", {}), scene.get("general", {}).get("orthogonalprojection")
    if flat:
        w, h = (flat.get("width", 1920), flat.get("height", 1080)) if isinstance(flat, dict) else (1920, 1080)
        high = .62                                           # the picture shows this much of the sky, the same as a normal lens
        wide = high * w / h
        points = (round(1280 * shape.detail), round(1280 * shape.detail * h / w))
        return dict(flat=True, view=(0, high * (.5 - shape.horizon), wide, high), points=points, scale=w / points[0], at=(w / 2, h / 2, 0), turn=0, lens=0, half=high / 2)
    c = scene["camera"]
    eye, to = nums(c["eye"]), nums(c["center"])
    d = [b - a for a, b in zip(eye, to)]
    level = math.hypot(d[0], d[2]) or 1e-6
    pitch, turn = math.atan2(d[1], level), math.atan2(-d[0], -d[2])
    half = math.tan(math.radians(plain(general.get("fov"), 50)) / 2)
    top = pitch + math.atan(half)
    if top > math.radians(75):
        sys.exit("The camera looks up too steeply for a sheet of clouds in front of it (more than 75 degrees at the top of the picture).")
    if top < math.radians(1):
        sys.exit("The camera looks down: there is no sky in the picture.")
    lens = half / max(math.cos(pitch) - half * math.sin(pitch), .1)           # half the picture's height, at its top edge
    low, high = -.035, math.tan(top) * 1.03 + .01
    wide = 2 * lens * 2.45                                   # enough for ultrawide screens; what a narrower screen does not show is skipped
    per = min(1000 * shape.detail, 2600 / wide)              # points for each unit of slope
    per = min(per, math.sqrt(1.1e6 * shape.detail / (wide * (high - low))))
    points = (round(wide * per / 2) * 2, round((high - low) * per / 2) * 2)
    far = .6 * plain(general.get("farz"), 1000) / math.sqrt(1 + wide * wide / 4 + high * high)
    mid = (low + high) / 2
    at = (eye[0] - math.sin(turn) * far, eye[1] + mid * far, eye[2] - math.cos(turn) * far)
    return dict(flat=False, view=(0, mid, wide, high - low), points=points, scale=wide * far / points[0], at=at, turn=turn, lens=lens, half=half)


def into_scene(folder, project, shape):
    path = os.path.join(folder, project.get("file", "scene.json"))
    if not os.path.exists(path):
        sys.exit("There is no scene.json. Wallpapers from the Workshop are packed (scene.pkg) and cannot be changed this way.")
    scene = json.loads(read(path))
    shutil.copytree(os.path.join(KIT, "files"), folder, dirs_exist_ok=True)
    see = camera(scene, shape)
    core = MARK.search(read(os.path.join(KIT, "scripts", "weather.js")))[0]
    objects = scene["objects"]
    named = {o.get("name"): o for o in objects}
    new = max([o.get("id", 0) for o in objects] + [100]) + 1
    view = dict(view=v(*see["view"]), size=v(*see["points"]))
    sheet = named.get("Weather clouds")
    script = sheet["origin"]["script"] if sheet and isinstance(sheet.get("origin"), dict) else read(os.path.join(KIT, "scripts", "weather_layer.js")).replace("/*WEATHER*/", core)
    script = MARK.sub(lambda m: core, script)                # an older version keeps everything you wrote around it
    fresh = dict(image="models/util/solidlayer.json", origin={"script": script, "value": v(*see["at"])}, size=v(*see["points"]), scale=v(see["scale"], see["scale"], 1), angles=v(0, see["turn"], 0),
                 color=v(1, 1, 1), alpha=1.0, castshadow=False, visible=True, effects=[dict(id=new + 1, file="effects/wx_clouds/effect.json", visible=True, passes=[
                     dict(id=new + 2, constantshadervalues={**view, "lens": round(see["lens"], 4)}), dict(id=new + 3, constantshadervalues=view), dict(id=new + 4, constantshadervalues=view)])])
    if sheet:
        sheet.update({k: fresh[k] for k in ("origin", "effects")})
    else:
        objects.insert(0, dict(id=new, name="Weather clouds", **fresh))      # behind everything else
    if "Weather rain" not in named:
        objects.append(dict(id=new + 5, name="Weather rain", model="models/wx/rain.mdl", origin=v(1, 0, 0), angles=v(0, see["turn"], 0), scale=v(1, 1, 1), castshadow=False, visible=True))
    if os.path.exists(os.path.join(folder, "models", "wx", "splashes.mdl")) and "Weather splashes" not in named:
        objects.append(dict(id=new + 6, name="Weather splashes", model="models/wx/splashes.mdl", origin=v(1, 0, 0), angles=v(0, 0, 0), scale=v(1, 1, 1), castshadow=False, visible=True))
    for n in ("rain", "splashes"):                           # the rain has to know the lens
        p = os.path.join(folder, "materials", "wx", n + ".json")
        m = json.loads(read(p))
        m["passes"][0]["constantshadervalues"]["lens"] = round(see["half"], 4)
        if see["flat"]:
            m["passes"][0]["combos"]["FLAT"] = 1
            m["passes"][0]["depthtest"] = "disabled"
        json.dump(m, open(p, "w", encoding="utf8"), indent="\t")
    write(path, json.dumps(scene, indent="\t"))
    print(f"{'flat' if see['flat'] else '3D'} scene: clouds worked out at {see['points'][0]} x {see['points'][1]} points")


def into_page(folder, project, shape):
    path = os.path.join(folder, project.get("file", "index.html"))
    page = read(path)
    shutil.copytree(os.path.join(KIT, "web"), os.path.join(folder, "weather"), dirs_exist_ok=True, ignore=shutil.ignore_patterns("*.html"))
    if "weather/weather.js" not in page:
        tag = f'<!-- weather: sky, clouds, rain and storms behind the page. Settings: see the kit\'s instructions -->\n<script src="weather/weather.js"></script>\n<script>const sky = WeatherSky({{ horizon: {shape.horizon}, detail: {shape.detail} }});</script>\n'
        m = re.search(r"<body[^>]*>", page, re.I)
        page = page[:m.end()] + "\n" + tag + page[m.end():] if m else tag + page
        write(path, page)
    print("web page: added to", os.path.basename(path))


def choose():
    """Started without a folder: shows your own wallpapers and asks."""
    try:
        import winreg
        steam = winreg.QueryValueEx(winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam"), "SteamPath")[0]
    except OSError:
        steam = r"C:\Program Files (x86)\Steam"
    home = os.path.join(steam, "steamapps", "common", "wallpaper_engine", "projects", "myprojects")
    found = []
    for n in sorted(os.listdir(home)) if os.path.isdir(home) else []:
        p = os.path.join(home, n, "project.json")
        if os.path.exists(p):
            j = json.loads(read(p))
            if str(j.get("type", "")).lower() in ("scene", "web"):
                found.append((os.path.join(home, n), j.get("title", n), j["type"]))
    print("Your wallpapers:\n")
    for i, (_, title, kind) in enumerate(found):
        print(f"  {i + 1:2d}  {title}  ({kind})")
    a = input("\nNumber, or the folder of another wallpaper (Enter = do nothing): ").strip().strip('"')
    if not a:
        sys.exit("Nothing was changed.")
    return found[int(a) - 1][0] if a.isdigit() and 0 < int(a) <= len(found) else a


def main():
    a = argparse.ArgumentParser(description="Puts the weather into a wallpaper")
    a.add_argument("folder", nargs="?")
    a.add_argument("--horizon", type=float, default=.25, help="flat scenes and web pages: how high up the picture the horizon is, 0 to 1")
    a.add_argument("--detail", type=float, default=1, help="how finely the clouds are worked out: 0.7 is lighter, 1.4 finer")
    a.add_argument("--clock", default="clock", choices=["clock", "loop"], help="how the time of day starts out")
    shape = a.parse_args()
    folder = os.path.abspath(shape.folder or choose())
    if os.path.exists(os.path.join(folder, "shaders", "abw_day.h")):
        sys.exit("A Buggy World has this weather built in already.")
    path = os.path.join(folder, "project.json")
    if not os.path.exists(path):
        sys.exit(f"This is not a wallpaper's folder, it has no project.json: {folder}")
    project = json.loads(read(path))
    kind = str(project.get("type", "")).lower()
    if kind == "scene":
        into_scene(folder, project, shape)
    elif kind == "web":
        into_page(folder, project, shape)
    else:
        sys.exit(f"Weather can be added to scenes and web wallpapers, this one is: {kind or 'unknown'}")
    settings(project, shape.clock)
    write(path, json.dumps(project, indent="\t", ensure_ascii=False))
    print("Done:", project.get("title", folder))


if __name__ == "__main__":
    main()
