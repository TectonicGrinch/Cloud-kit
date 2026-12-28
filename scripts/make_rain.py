"""Makes the rain's models (plain Python with numpy, a second or two).

  python make_rain.py rain OUT.mdl [how many]                         the falling drops. The kit already has one with 2600
  python make_rain.py splashes OUT.mdl X,Y,Z [how many] A.mdl B.mdl   splashes on the parts of these models that face up.
                                                                       X,Y,Z = where the camera is. Models must be in scene coordinates

What a drop or splash does is all worked out in shaders/wx_rain.vert; the models only hold random numbers and places."""
import struct
import sys

import numpy as np


def write(path, P, N, material):
    """Four corners for every row of P (place) and N (three numbers)."""
    n = len(P)
    U = np.tile([[0, 0], [1, 0], [1, 1], [0, 1.0]], (n, 1))
    v = np.column_stack([np.repeat(P, 4, 0), np.repeat(N, 4, 0), np.tile([1, 0, 0, 1.0], (n * 4, 1)), U]).astype("<f4")
    i = (np.array([[0, 1, 2], [0, 2, 3]])[None] + np.arange(n)[:, None, None] * 4).reshape(-1).astype("<u2")
    assert len(v) < 65536, "too many: 16000 at most"
    part = f"materials/wx/{material}.json".encode() + b"\0" + struct.pack("<2I", 0, v.nbytes) + v.tobytes() + struct.pack("<I", i.nbytes) + i.tobytes()
    open(path, "wb").write(b"MDLV0014\0" + struct.pack("<3I", 0x0f, 1, 1) + part + b"\0")
    print(f"{path}: {n} pieces, {len(i) // 3} triangles, {v.nbytes / 1e6:.1f} MB")


def read(path):
    b = open(path, "rb").read()
    n, at, V, I, base = struct.unpack_from("<I", b, 17)[0], 21, [], [], 0
    for _ in range(n):
        at = b.index(b"\0", at) + 1
        size = struct.unpack_from("<2I", b, at)[1]
        v = np.frombuffer(b, "<f4", size // 4, at + 8).reshape(-1, 12)
        at += 8 + size
        k = struct.unpack_from("<I", b, at)[0]
        V.append(v), I.append(np.frombuffer(b, "<u2", k // 2, at + 4).reshape(-1, 3).astype(int) + base)
        at += 4 + k
        base += len(v)
    return np.concatenate(V), np.concatenate(I)


def rain(path, n=2600):
    r = np.random.default_rng(11)
    # how rare each drop is goes up evenly, so half the rain is exactly half the drops
    write(path, r.random((n, 3)), np.column_stack([r.random(n), (np.arange(n) + .5) / n, r.random(n)]), "rain")


def splashes(path, eye, n, models):
    r = np.random.default_rng(12)
    A, B, C = [], [], []
    for m in models:
        v, i = read(m)
        a, b, c = (v[i[:, k], :3].astype(float) for k in range(3))
        up = v[i, 4].mean(1)                                 # how much it faces up
        ok = up > .45
        A.append(a[ok]), B.append(b[ok]), C.append(c[ok])
    a, b, c = (np.concatenate(q) for q in (A, B, C))
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1) * .5
    far = np.linalg.norm((a + b + c) / 3 - eye, axis=1)
    w = area / np.maximum(far, 8) ** .8                      # a few more close by, where they can be seen
    k = r.choice(len(a), n, p=w / w.sum())
    s, t = np.sqrt(r.random((n, 1))), r.random((n, 1))
    P = a[k] * (1 - s) + b[k] * (s * (1 - t)) + c[k] * (s * t)
    write(path, P + [0, .02, 0], np.column_stack([r.random(n), (np.arange(n) + .5) / n, r.uniform(.22, .42, n)]), "splashes")
    print(f"   distances {np.percentile(np.linalg.norm(P - eye, axis=1), [0, 50, 100]).round(1)} m")


if __name__ == "__main__":
    what, out, *more = sys.argv[1:]
    if what == "rain":
        rain(out, *map(int, more[:1]))
    else:
        eye = np.array([float(x) for x in more[0].split(",")])
        count = int(more[1]) if more[1].isdigit() else 2600
        splashes(out, eye, count, more[2:] if more[1].isdigit() else more[1:])
