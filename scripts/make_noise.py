"""Bakes the clouds' building blocks once, so the shader reads them instead of working them out for every point of every frame.
Plain Python, a few seconds. Writes materials/wx/cloud_cells.tex (round puffs) and cloud_noise.tex (two octaves of soft noise).

Each is a stack of 32 level slices, 256 pixels across with a one-pixel rim, laid out 8 by 4. It repeats every 32 cells sideways and
4 cells upwards. Red is the slice itself and green the one above, so one read blends in all three directions."""
import os
import struct
import sys

import numpy as np



MATS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "files", "materials", "wx")

SIDE, TILE, SLICES, ACROSS, UP = 254, 256, 32, 32, 4


def lattice(seed, up, across, n=1):
    return np.random.default_rng(seed).random((up, across, across, n), np.float32)


def cells(seed=5):
    """Distance to the nearest scattered point."""
    P = lattice(seed, UP, ACROSS, 3)
    out = np.empty((SLICES, SIDE, SIDE), np.float32)
    x = (np.arange(SIDE) + .5) / SIDE * ACROSS
    ix, fx = np.floor(x).astype(int), (x % 1).astype(np.float32)
    for s in range(SLICES):
        y = s / SLICES * UP
        iy, fy = int(y), y % 1
        best = np.full((SIDE, SIDE), 9.0, np.float32)
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                for c in (-1, 0, 1):
                    q = P[(iy + a) % UP][np.ix_((ix + b) % ACROSS, (ix + c) % ACROSS)]
                    best = np.minimum(best, (c + q[..., 0] - fx[None]) ** 2 + (a + q[..., 1] - fy) ** 2 + (b + q[..., 2] - fx[:, None]) ** 2)
        out[s] = np.sqrt(best)
    return out


def soft(seed, up, across):
    P = lattice(seed, up, across)[..., 0] * 2 - 1
    x = (np.arange(SIDE) + .5) / SIDE * across
    i, f = np.floor(x).astype(int), x % 1
    f = (f * f * (3 - 2 * f)).astype(np.float32)
    out = np.empty((SLICES, SIDE, SIDE), np.float32)
    flat = lambda L: (lambda r: r[i % across] * (1 - f)[:, None] + r[(i + 1) % across] * f[:, None])(L[:, i % across] * (1 - f) + L[:, (i + 1) % across] * f)
    for s in range(SLICES):
        y = s / SLICES * up
        g = y % 1
        g = g * g * (3 - 2 * g)
        out[s] = flat(P[int(y) % up]) * (1 - g) + flat(P[(int(y) + 1) % up]) * g
    return out


def atlas(v):
    v = np.pad(v, ((0, 0), (1, 1), (1, 1)), mode='wrap')
    two = np.stack([v, np.roll(v, -1, 0)], -1)
    return two.reshape(4, 8, TILE, TILE, 2).transpose(0, 2, 1, 3, 4).reshape(4 * TILE, 8 * TILE, 2)


def write(name, v, lo, hi):
    a = np.round(np.clip((atlas(v) - lo) / (hi - lo), 0, 1) * 255).astype(np.uint8)
    b = a.tobytes()
    f = b"TEXV0005\0TEXI0001\0" + struct.pack("<7i", 8, 2, a.shape[1], a.shape[0], a.shape[1], a.shape[0], 0) + b"TEXB0003\0" + struct.pack("<3i", 1, -1, 1)
    open(os.path.join(MATS, name + ".tex"), "wb").write(f + struct.pack("<5i", a.shape[1], a.shape[0], 0, 0, len(b)) + b)
    print(f"{name}: {a.shape[1]}x{a.shape[0]}, values {v.min():.2f}..{v.max():.2f}, average {v.mean():.3f}")


if __name__ == "__main__":
    write("cloud_cells", cells(), 0, 1.2)
    write("cloud_noise", soft(6, UP, ACROSS) + .58 * soft(7, UP * 2, ACROSS * 2), -1.58, 1.58)
