"""Puts web/weather.js together: the weather, the shaders of the scene version, and its pictures, all in one file (plain Python with numpy).
Run it after changing anything in files/shaders, weather.js or weather_web.js."""
import base64
import json
import os
import re
import zlib

import numpy as np

KIT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHADERS = os.path.join(KIT, "files", "shaders")
read = lambda *p: open(os.path.join(KIT, *p), encoding="utf8").read()
CARD = "in vec2 a_Position;\nuniform float wx_Flip;\nout vec2 v_TexCoord;\nvoid main() { v_TexCoord = a_Position * 0.5 + 0.5; gl_Position = vec4(a_Position.x, a_Position.y * wx_Flip, 0.0, 1.0); }\n"


def shader(name, seen=None):
    """A shader with everything it includes, once each."""
    seen = set() if seen is None else seen
    def put(m):
        if m[1] in seen:
            return ""
        seen.add(m[1])
        return shader(m[1], seen)
    return re.sub(r'#include "([^"]+)"', put, read("files", "shaders", *name.split("/")))


def values(*texts):
    """What every setting is when nobody changes it, from the notes behind the uniforms."""
    out = {}
    for name, note in re.findall(r"uniform \w+ (u_\w+); // (\{.*\})", "\n".join(texts)):
        d = json.loads(note).get("default", 0)
        out[name] = [float(x) for x in d.split()] if isinstance(d, str) else d
    return out


def slim(t):
    return re.sub(r"\n\s*\n+", "\n", re.sub(r"[ \t]*//[^\n]*", "", t)).strip() + "\n"


def picture(name, slices):
    b = open(os.path.join(KIT, "files", "materials", "wx", name + ".tex"), "rb").read()
    w, h = np.frombuffer(b, "<i4", 2, 67)
    a = np.frombuffer(b, np.uint8, w * h * 2, 87)[::2].astype(np.int16)
    z = zlib.compress(np.diff(a, prepend=0).astype(np.uint8).tobytes(), 9)
    return dict(w=int(w), h=int(h), slices=slices, data=base64.b64encode(z).decode())


parts = {}
for name, frag, vert in (("clouds", "effects/wx_clouds.frag", None), ("join", "effects/wx_clouds_join.frag", None), ("show", "effects/wx_clouds_show.frag", None), ("rain", "wx_rain.frag", "wx_rain.vert")):
    f, g = shader(frag), shader(vert) if vert else CARD
    parts[name] = dict(vert=slim(g), frag=slim(f), values=values(f, g))
js = read("scripts", "weather_web.js")
core = re.search(r"// ===== WEATHER: START.*// ===== WEATHER: END =====", read("scripts", "weather.js"), re.S)[0]
for mark, text in (("/*WEATHER*/", core), ("/*SHADERS*/{}", json.dumps(parts)), ("/*PICTURES*/{}", json.dumps(dict(cells=picture("cloud_cells", True), noise=picture("cloud_noise", True), moon=picture("moon", False))))):
    assert js.count(mark) == 1, mark
    js = js.replace(mark, text)
os.makedirs(os.path.join(KIT, "web"), exist_ok=True)
open(os.path.join(KIT, "web", "weather.js"), "w", encoding="utf8", newline="\n").write(js)
print(f"web/weather.js: {len(js) / 1e6:.1f} MB")
