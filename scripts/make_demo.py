"""Makes the demo scene: gentle hills, a camera that looks across them, splashes, and then the weather through add_to_project.py, just as in
any other project (plain Python with numpy).   python make_demo.py FOLDER"""
import json
import math
import os
import struct
import subprocess
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import make_rain


def ground(path, half=420, n=180):
    x, z = np.meshgrid(np.linspace(-half, half, n), np.linspace(-half, half, n))
    high = lambda x, z: 5 * np.sin(x * .021 + 1) * np.cos(z * .017) + 2.2 * np.sin(x * .06 + z * .043) + 9 * np.clip((np.hypot(x, z) - 120) / 300, 0, 1) * (1 + np.sin(x * .013 - z * .011))
    y, e = high(x, z), .5
    N = np.stack([high(x - e, z) - high(x + e, z), np.full_like(x, 2 * e), high(x, z - e) - high(x, z + e)], -1).reshape(-1, 3)
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    v = np.column_stack([x.ravel(), y.ravel(), z.ravel(), N, np.tile([1, 0, 0, 1.0], (n * n, 1)), x.ravel() / 10, z.ravel() / 10]).astype("<f4")
    q = (np.arange(n - 1)[:, None] * n + np.arange(n - 1)).ravel()
    i = np.column_stack([q, q + n, q + 1, q + 1, q + n, q + n + 1]).reshape(-1).astype("<u2")
    part = b"materials/wx/ground.json\0" + struct.pack("<2I", 0, v.nbytes) + v.tobytes() + struct.pack("<I", i.nbytes) + i.tobytes()
    open(path, "wb").write(b"MDLV0014\0" + struct.pack("<3I", 0x0f, 1, 1) + part + b"\0")


if __name__ == "__main__":
    folder, here = sys.argv[1], os.path.dirname(os.path.abspath(__file__))
    out = os.path.join(folder, "models", "wx")
    os.makedirs(out, exist_ok=True)
    ground(os.path.join(out, "ground.mdl"))
    make_rain.splashes(os.path.join(out, "splashes.mdl"), np.array([10, 12, 20.0]), 2600, [os.path.join(out, "ground.mdl")])
    yaw, pitch, eye = math.radians(140), math.radians(6), (10, 12, 20)
    to = (eye[0] - math.sin(yaw) * math.cos(pitch), eye[1] + math.sin(pitch), eye[2] - math.cos(yaw) * math.cos(pitch))
    save = lambda n, d: json.dump(d, open(os.path.join(folder, n), "w", encoding="utf8"), indent="\t")
    save("scene.json", {"camera": {"center": "%f %f %f" % to, "eye": "%f %f %f" % eye, "up": "0 1 0"}, "general": {
        "ambientcolor": "0.3 0.3 0.3", "skylightcolor": "0.3 0.3 0.3", "clearcolor": "0.5 0.5 0.5", "clearenabled": True, "bloom": False, "hdr": False, "zoom": 1.0,
        "fov": 45.0, "nearz": .5, "farz": 2000.0, "orthogonalprojection": None}, "version": 3,
        "objects": [{"id": 20, "name": "Ground", "model": "models/wx/ground.mdl", "origin": "1 0 0", "angles": "0 0 0", "scale": "1 1 1", "castshadow": False}]})
    save("project.json", {"type": "scene", "file": "scene.json", "title": "Weather demo", "tags": ["Nature"], "general": {"properties": {}}})
    subprocess.run([sys.executable, "-B", os.path.join(here, "add_to_project.py"), folder, "--clock", "loop"], check=True)
    p = os.path.join(folder, "scene.json")               # its ground knows about the weather, so the script has to be told
    t = open(p, encoding="utf8").read().replace("const MODELS = [];", "const MODELS = ['Ground'];")
    open(p, "w", encoding="utf8", newline="\n").write(t)
    for n in ("scene before weather.json", "project before weather.json"):
        os.remove(os.path.join(folder, n))
