"""Sculpt Packet from maths.

Every part of him is a signed distance field (a function that says how far any
point is from the surface). This script meshes those fields, takes exact normals
from them, bakes soft shadowing, attaches the skeleton, and writes a plain GLB.
Colours, fur, eyes and mouth are drawn live by frontend/src/components/packet/.

Usage: python design/packet-sculpt/sculpt.py out.glb      (needs numpy)
Units: he faces +z, his left is +x, feet at y = 0, ear tips near y = 2.45.
"""
import json
import struct
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

A = lambda *v: np.array(v, dtype=np.float64)

# ---------------------------------------------------------------- shapes


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def ellipsoid(p, c, r):
    q = p - A(*c)
    r = A(*r)
    k0 = np.linalg.norm(q / r, axis=-1)
    k1 = np.linalg.norm(q / (r * r), axis=-1)
    return np.where(k1 > 1e-9, k0 * (k0 - 1) / np.maximum(k1, 1e-9), -min(r))


def cone(p, a, b, ra, rb):
    """Capsule whose radius runs from ra to rb."""
    a, b = A(*a), A(*b)
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def torus(p, c, R, r, tilt=0.0, sx=1.0, sz=1.0):
    q = p - A(*c)
    ct, st = np.cos(tilt), np.sin(tilt)
    y = q[..., 1] * ct - q[..., 2] * st
    z = q[..., 1] * st + q[..., 2] * ct
    ring = np.hypot(q[..., 0] / sx, z / sz) - R
    return np.hypot(ring, y) - r


def mirror(p):
    return np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)


# ---------------------------------------------------------------- the parts

# Proportions follow a real raccoon up on its hind legs: a small head on a heavy,
# pear-shaped body, slim arms, long flat feet. Only the eyes are a little larger than life.
EAR_BASE, EAR_TIP = A(0.235, 2.12, -0.03), A(0.350, 2.345, -0.05)


def f_ear(m):
    """One ear (his left; the other is mirrored): round, cupped, set wide."""
    ax = EAR_TIP - EAR_BASE
    L = np.linalg.norm(ax)
    ax = ax / L
    side = np.cross(ax, A(0, 0, 1))
    side /= np.linalg.norm(side)
    fwd = np.cross(side, ax)
    q = m - EAR_BASE
    u, v, w = q @ ax, q @ side, q @ fwd
    outer = cone(np.stack([v, u, w * 1.75], -1), (0, 0, 0), (0, L * 0.86, 0), 0.135, 0.095) * 0.62
    inner = cone(np.stack([v, u, (w - 0.062) * 1.5], -1), (0, 0.04, 0), (0, L * 0.82, 0), 0.088, 0.064) * 0.8
    return smax(outer, -inner, 0.018)


# His mouth. He is sculpted mid-yawn, so the inside is really there; the website shuts it by
# turning the "jaw" bone back up by GAPE.
JAW, GAPE = A(0, 1.765, 0.34), 0.42
CORNER = 0.385  # how far back the lips part


def swing(p, by):
    """Turn points about the hinge of his jaw (positive opens it)."""
    y, z = p[..., 1] - JAW[1], p[..., 2] - JAW[2]
    c, s = np.cos(by), np.sin(by)
    return np.stack([p[..., 0], JAW[1] + y * c - z * s, JAW[2] + y * s + z * c], -1)


def lip_y(mx, z):
    """Where his lips meet: a small notch under the nose, a dip, then up to the corners."""
    t = np.clip(mx / 0.10, 0, 1)
    return 1.750 + 0.007 * np.exp(-((mx / 0.014) ** 2)) - 0.010 * np.sin(np.pi * np.minimum(t * 1.1, 1)) + 0.013 * t * t + 0.014 * ss(0.52, 0.40, z)


def f_skull(p):
    """His head without the lower jaw, before the mouth is cut into it."""
    m = mirror(p)
    d = ellipsoid(p, (0, 1.97, 0.01), (0.33, 0.290, 0.355))
    d = smin(d, ellipsoid(m, (0.18, 1.86, 0.06), (0.22, 0.20, 0.25)), 0.12)
    # the ruff behind the cheeks, and the neck running down into the collar
    d = smin(d, cone(m, (0.25, 1.86, 0.00), (0.43, 1.77, -0.13), 0.15, 0.05), 0.12)
    d = smin(d, cone(p, (0, 1.84, -0.05), (0, 1.48, -0.03), 0.24, 0.25), 0.12)
    # muzzle: a tapering wedge and two whisker pads
    d = smin(d, cone(p, (0, 1.890, 0.24), (0, 1.820, 0.53), 0.180, 0.093), 0.10)
    d = smin(d, ellipsoid(m, (0.043, 1.790, 0.54), (0.068, 0.058, 0.082)), 0.04)
    d = smin(d, ellipsoid(m, (0.135, 2.025, 0.265), (0.11, 0.045, 0.08)), 0.06)
    d = smax(d, -ellipsoid(m, (0.150, 1.945, 0.400), (0.066, 0.062, 0.075)), 0.025)
    return smin(d, f_ear(m), 0.035)


def f_chin(q):
    """The lower jaw, uncut and shut: narrower than the upper one, so the lips hang over it."""
    d = ellipsoid(q, (0, 1.740, 0.472), (0.063, 0.034, 0.108))
    return smin(d, cone(q, (0, 1.752, 0.42), (0, 1.760, 0.30), 0.066, 0.085), 0.035)


def upper(p):
    m = mirror(p)
    gap = smax(p[..., 1] - lip_y(m[..., 0], p[..., 2]), CORNER - p[..., 2], 0.02)
    d = smax(f_skull(p), -gap, 0.009)
    return smax(d, -ellipsoid(p, (0, 1.755, 0.475), (0.052, 0.030, 0.100)), 0.012)  # palate


def lower(p):
    q = swing(p, -GAPE)
    d = smax(f_chin(q), q[..., 1] - lip_y(np.abs(q[..., 0]), q[..., 2]) - 0.003, 0.008)
    return smax(d, -ellipsoid(q, (0, 1.750, 0.480), (0.043, 0.022, 0.085)), 0.010)  # where the tongue lies


def f_head(p):
    return smin(upper(p), lower(p), 0.03)


def in_mouth(p):
    """For points on his face: how deep inside the mouth (0.5 at the edge of the lip, 1 at 3 cm in, 0 at 3 cm out)."""
    q = swing(p, -GAPE)
    on_jaw = np.abs(lower(p)) < np.abs(upper(p))
    r = np.where(on_jaw[:, None], q, p)
    depth = np.where(on_jaw, -f_chin(q), -f_skull(p))
    away = np.hypot(r[:, 1] - lip_y(np.abs(r[:, 0]), r[:, 2]), np.maximum(0, CORNER - r[:, 2]))
    v = np.where((depth > 0.0015) & (r[:, 2] > CORNER - 0.03) & (away < 0.09), depth, -away)
    return 0.5 + 0.5 * np.clip(v / 0.03, -1, 1)


def f_tongue(p):
    q = swing(p, -GAPE)
    d = ellipsoid(q, (0, 1.7520, 0.484), (0.0385, 0.0135, 0.082))
    return smax(d, -(np.hypot(q[..., 0], q[..., 1] - 1.7700) - 0.0065), 0.008)  # the groove down the middle


def f_teeth(p):
    """Small and blunt: a row of nibblers and four modest canines."""
    out = []
    for q, k, y0 in ((p, 1, 1.762), (swing(p, -GAPE), -1, 1.738)):
        m = mirror(q)
        back = 0 if k > 0 else -0.012
        d = cone(m, (0.034, y0, 0.558 + back), (0.035, y0 - 0.013 * k, 0.561 + back), 0.0062, 0.0026)
        for x, z in ((0.005, 0.578), (0.0145, 0.5755), (0.0235, 0.570)):
            d = np.minimum(d, cone(m, (x, y0, z + back), (x, y0 - 0.0055 * k, z + 0.001 + back), 0.0046, 0.0036))
        out.append(d)
    return np.minimum(*out)


SHOULDER, ELBOW, WRIST = A(0.27, 1.36, 0.02), A(0.58, 1.17, 0.04), A(0.86, 1.02, 0.08)
SLEEVE = (0.165, 0.128, 0.118)


def f_torso(p):
    return cone(p, (0, 0.80, 0.0), (0, 1.40, 0.0), 0.515, 0.315)


def f_hoodie(p):
    m = mirror(p)
    d = f_torso(p)
    d = smin(d, cone(m, SHOULDER, ELBOW, SLEEVE[0], SLEEVE[1]), 0.08)
    ax = (WRIST - ELBOW) / np.linalg.norm(WRIST - ELBOW)
    d = smin(d, cone(m, ELBOW, WRIST - ax * 0.05, SLEEVE[1], SLEEVE[2]), 0.04)
    q = m - WRIST
    u = q @ ax
    rad = np.linalg.norm(q - u[..., None] * ax, axis=-1)
    d = smin(d, np.maximum(np.abs(u) - 0.036, rad - 0.078) - 0.016, 0.014)
    for k in (-0.055, 0.0, 0.055):  # folds at the elbow
        r2 = m - ELBOW - ax * k
        uu = r2 @ ax
        rr = np.linalg.norm(r2 - uu[..., None] * ax, axis=-1)
        d = smax(d, -(np.hypot(uu, rr - 0.142) - 0.010), 0.024)
    # ribbed hem
    y, px = p[..., 1], np.abs(p[..., 0])
    ring = np.hypot(p[..., 0], p[..., 2])
    d = smin(d, np.maximum(np.abs(y - 0.70) - 0.035, ring - 0.488) - 0.024, 0.02)
    d = smax(d, 0.655 - y, 0.025)
    # pocket: the belly, pushed out inside a trapezium
    trap = np.maximum(np.maximum(0.725 - y, y - 1.045), px - (0.25 - np.maximum(y - 0.83, 0) * 0.45))
    d = smin(d, np.maximum(np.maximum(f_torso(p) - 0.036 * ss(0.72, 0.82, y), trap), -p[..., 2]), 0.016)
    # soft folds: slack above the hem, and pulls running down from the armpits
    ang = np.arctan2(px, p[..., 2])
    d = d - 0.012 * np.exp(-(((y - 0.83) / 0.09) ** 2)) * ss(0.55, 1.2, ang) * np.sin(46 * y + 5 * ang)
    d = d - 0.010 * np.exp(-(((y - 1.12) / 0.13) ** 2)) * np.exp(-(((ang - 0.95) / 0.42) ** 2)) * np.sin(17 * ang + 9 * y)
    # hood: a rolled collar in front, a soft bag behind
    d = smin(d, torus(p, (0, 1.535, 0.01), 0.275, 0.078, 0.20, 1.04, 1.0), 0.04)
    hood = ellipsoid(p, (0, 1.43, -0.30), (0.30, 0.25, 0.18))
    hood = smax(hood, -ellipsoid(p, (0, 1.63, -0.31), (0.23, 0.21, 0.115)), 0.03)
    return smin(d, hood, 0.05)


def on_cloth(x, y):
    """How far forward the hoodie's surface is at a point on his chest."""
    z = np.linspace(0.2, 0.6, 801)
    d = f_hoodie(np.stack([np.full_like(z, x), np.full_like(z, y), z], -1))
    return z[np.nonzero(d < 0)[0][-1]]


STRING = [A(0.085 + 0.008 * np.sin(k * 0.9), y, on_cloth(0.09, y) + 0.008) for k, y in enumerate(np.linspace(1.50, 1.17, 9))]


def f_strings(p):
    m = mirror(p)
    d = np.full(p.shape[:-1], 1e9)
    for a, b in zip(STRING, STRING[1:]):
        d = smin(d, cone(m, a, b, 0.0125, 0.0125), 0.006)
    return smin(d, cone(m, STRING[-1], STRING[-1] - A(0, 0.034, -0.010), 0.0175, 0.0175), 0.006)


HAND_DIR = (WRIST - ELBOW) / np.linalg.norm(WRIST - ELBOW)
HAND_IN = A(HAND_DIR[1], -HAND_DIR[0], 0) / np.hypot(HAND_DIR[0], HAND_DIR[1])  # the way the palm faces
PALM = WRIST + HAND_DIR * 0.080
KNUCKLES = PALM + HAND_DIR * 0.036


def f_hands(p):
    """Forepaws: narrow, with slender tapering fingers."""
    m = mirror(p)
    q = m - PALM
    side = np.cross(HAND_DIR, HAND_IN)
    d = ellipsoid(np.stack([q @ HAND_DIR, q @ HAND_IN, q @ side], -1), (0, 0, 0), (0.074, 0.040, 0.060))
    d = smin(d, cone(m, WRIST - HAND_DIR * 0.03, PALM, 0.056, 0.046), 0.03)
    for k, long in ((-1.5, 0.085), (-0.5, 0.108), (0.5, 0.108), (1.5, 0.088)):
        a = PALM + HAND_DIR * 0.040 + side * 0.027 * k
        b = a + HAND_DIR * long * 0.55 + side * 0.007 * k
        c = b + HAND_DIR * long * 0.45 + side * 0.003 * k + HAND_IN * 0.022
        d = smin(d, smin(cone(m, a, b, 0.0215, 0.019), cone(m, b, c, 0.019, 0.011), 0.006), 0.012)
    s = 1 if side[2] > 0 else -1  # the thumb is at the front
    a = PALM - HAND_DIR * 0.012 + side * s * 0.045
    return smin(d, cone(m, a, a + HAND_DIR * 0.046 + side * s * 0.040 + HAND_IN * 0.014, 0.022, 0.012), 0.014)


HIP, ANKLE = A(0.28, 0.48, 0.0), A(0.33, 0.10, -0.06)


def f_body(p):
    """What shows below the hoodie: a heavy rump, haunches, and long flat feet."""
    m = mirror(p)
    d = ellipsoid(p, (0, 0.62, -0.01), (0.475, 0.47, 0.44))
    d = smin(d, ellipsoid(p, (0, 0.42, -0.18), (0.37, 0.34, 0.30)), 0.10)
    d = smin(d, ellipsoid(m, (0.30, 0.36, 0.05), (0.225, 0.31, 0.30)), 0.09)
    d = smin(d, cone(m, (0.32, 0.22, 0.00), ANKLE, 0.135, 0.095), 0.06)
    d = smin(d, cone(m, (0.325, 0.062, -0.09), (0.365, 0.052, 0.36), 0.078, 0.070), 0.045)
    for x, z in ((0.300, 0.405), (0.338, 0.440), (0.378, 0.445), (0.415, 0.425), (0.445, 0.385)):
        d = smin(d, cone(m, (0.365 + (x - 0.365) * 0.6, 0.050, 0.34), (x, 0.032, z), 0.030, 0.021), 0.016)
    d = smax(d, p[..., 1] - 0.84, 0.05)
    return smax(d, 0.004 - p[..., 1], 0.015)


# The tail follows a curve; T runs 0..1 along it.
TAIL = np.array([
    [0.00, 0.34, -0.34], [-0.20, 0.23, -0.52], [-0.50, 0.21, -0.58], [-0.80, 0.32, -0.55],
    [-0.99, 0.57, -0.49], [-1.05, 0.88, -0.45], [-1.01, 1.15, -0.43], [-0.95, 1.31, -0.43],
])
TAIL_R = np.array([0.09, 0.130, 0.160, 0.178, 0.182, 0.168, 0.130, 0.065])


def catmull(P, n):
    P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for i in range(1, len(P) - 2):
        t = np.linspace(0, 1, n, endpoint=False)[:, None]
        a, b, c, d = P[i - 1 : i + 3]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    return np.vstack(out + [P[-2][None]])


TC = catmull(TAIL, 8)
TR = catmull(TAIL_R[:, None], 8)[:, 0]


def tail_eval(p):
    best = np.full(p.shape[:-1], 1e9)
    T = np.zeros(p.shape[:-1])
    n = len(TC) - 1
    for i in range(n):
        a, ab = TC[i], TC[i + 1] - TC[i]
        t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
        d = np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (TR[i] + (TR[i + 1] - TR[i]) * t)
        T = np.where(d < best, (i + t) / n, T)
        best = smin(best, d, 0.03) if i else d
    return best, T


def f_tail(p):
    return tail_eval(p)[0]


def f_nose(p):
    m = mirror(p)
    d = ellipsoid(p, (0, 1.857, 0.616), (0.056, 0.034, 0.036))
    d = smin(d, ellipsoid(m, (0.034, 1.843, 0.614), (0.024, 0.025, 0.030)), 0.020)
    d = smin(d, ellipsoid(p, (0, 1.824, 0.620), (0.025, 0.026, 0.026)), 0.020)
    # nostrils, each with a slit curling out to the side, and the groove down to the lip
    d = smax(d, -ellipsoid(m, (0.0265, 1.840, 0.652), (0.0125, 0.0110, 0.022)), 0.006)
    d = smax(d, -cone(m, (0.032, 1.840, 0.646), (0.060, 1.850, 0.616), 0.0070, 0.0035), 0.006)
    return smax(d, -cone(p, (0, 1.832, 0.652), (0, 1.795, 0.645), 0.0020, 0.0035), 0.006)


# ---------------------------------------------------------------- skeleton
# Every bone rests unrotated, so turning one turns it about the plain x, y, z axes.

BONES = [("root", None, (0, 0, 0)), ("hips", "root", (0, 0.50, 0)), ("spine", "hips", (0, 0.85, 0)),
         ("chest", "spine", (0, 1.15, 0)), ("head", "chest", (0, 1.64, -0.04)),
         ("jaw", "head", JAW), ("blep", "jaw", swing(A(0, 1.7520, 0.44), GAPE)), ("lick", "blep", swing(A(0, 1.7520, 0.52), GAPE))]
for s, k in (("L", 1), ("R", -1)):
    f = A(k, 1, 1)
    BONES += [
        (f"ear{s}", "head", EAR_BASE * f), (f"arm{s}", "chest", SHOULDER * f), (f"fore{s}", f"arm{s}", ELBOW * f),
        (f"hand{s}", f"fore{s}", WRIST * f), (f"fing{s}", f"hand{s}", KNUCKLES * f), (f"shoulder{s}", "chest", SHOULDER * f),
        (f"leg{s}", "hips", HIP * f), (f"foot{s}", f"leg{s}", ANKLE * f), (f"string{s}", "chest", (0.085 * k, 1.485, 0.360)),
    ]
NT = 7
for i in range(NT):
    BONES.append((f"tail{i}", f"tail{i-1}" if i else "hips", TC[round(i * (len(TC) - 1) / NT)]))
BI = {b[0]: i for i, b in enumerate(BONES)}
BP = np.array([b[2] for b in BONES], dtype=np.float64)


def weights(part, p):
    W = np.zeros((len(p), len(BONES)))
    x, y, z = p.T
    left = x >= 0

    def put(name, w, mask=None):
        if name[-1] == "*":
            W[:, BI[name[:-1] + "L"]] += np.where(left, w, 0)
            W[:, BI[name[:-1] + "R"]] += np.where(left, 0, w)
        else:
            W[:, BI[name]] += w

    m = mirror(p)
    if part == "face":
        ax = EAR_TIP - EAR_BASE
        t = ((m - EAR_BASE) @ ax) / (ax @ ax)
        e = ss(0.0, 0.40, t) * ss(0.12, 0.20, m[:, 0]) * ss(2.10, 2.20, y)
        n = 1 - ss(1.50, 1.74, y)  # the neck stays with the collar
        # his lower jaw is whatever hangs below the hinge, fading out round the corners of his mouth
        down = np.arctan2(JAW[1] - y, np.maximum(z - JAW[2], 1e-3)) / GAPE
        j = ss(0.42, 0.78, down) * ss(JAW[2] - 0.01, JAW[2] + 0.08, z)
        put("ear*", e); put("chest", n * (1 - j)); put("jaw", j); put("head", (1 - e - n) * (1 - j))
    elif part == "nose":
        put("head", 1.0)
    elif part == "tongue":
        tip = ss(0.485, 0.555, swing(p, -GAPE)[:, 2])
        put("blep", 1 - tip); put("lick", tip)  # (a bone cannot share the mesh's name)
    elif part == "teeth":
        j = np.where(np.arctan2(JAW[1] - y, z - JAW[2]) > GAPE * 0.6, 1.0, 0.0)
        put("jaw", j); put("head", 1 - j)
    elif part == "hoodie":
        c = ss(0.95, 1.30, y); s = ss(0.66, 0.98, y)
        ax = ELBOW - SHOULDER
        t = ((m - SHOULDER) @ ax) / (ax @ ax)
        # belongs to the sleeve only where the arm is nearer than the belly
        nearer = f_torso(p) - cone(m, SHOULDER, ELBOW, SLEEVE[0], SLEEVE[1])
        nearer = np.where(m[:, 0] > 0.56, 1, nearer)
        a = ss(0.02, 0.60, t) * ss(-0.07, 0.10, nearer)
        ax2 = WRIST - ELBOW
        t2 = ((m - ELBOW) @ ax2) / (ax2 @ ax2)
        fo = np.minimum(a * ss(-0.24, 0.24, t2), a * a)
        # The shoulder bone turns half as far as the arm, which rounds the armpit off.
        put("chest", (1 - a) ** 2 * c); put("spine", (1 - a) ** 2 * (1 - c) * s); put("hips", (1 - a) ** 2 * (1 - c) * (1 - s))
        put("shoulder*", 2 * a * (1 - a)); put("arm*", a * a - fo); put("fore*", fo)
    elif part == "strings":
        w = 1 - ss(1.34, 1.47, y)
        put("string*", w); put("chest", 1 - w)
    elif part == "hands":
        side = np.cross(HAND_DIR, HAND_IN); side = side * np.sign(side[2])
        q = m - KNUCKLES
        g = ss(-0.02, 0.03, q @ HAND_DIR) * (1 - ss(0.042, 0.060, q @ side))
        put("fing*", g); put("hand*", 1 - g)
    elif part == "body":
        leg = ss(0.10, 0.26, m[:, 0]) * (1 - ss(0.34, 0.62, y))
        f = leg * (1 - ss(0.09, 0.20, y))
        put("hips", 1 - leg); put("leg*", leg - f); put("foot*", f)
    elif part == "tail":
        T = tail_eval(p)[1] * NT
        i0 = np.clip(np.floor(T - 0.5).astype(int), 0, NT - 1)
        i1 = np.minimum(i0 + 1, NT - 1)
        f = np.where(T < 0.5, 0, np.clip(T - 0.5 - i0, 0, 1))
        r = np.arange(len(p)); b0 = BI["tail0"]
        np.add.at(W, (r, b0 + i0), 1 - f); np.add.at(W, (r, b0 + i1), f)
    J = np.argsort(-W, axis=1)[:, :4]
    w4 = np.take_along_axis(W, J, 1)
    w4 /= w4.sum(1, keepdims=True)
    return J, w4


# ---------------------------------------------------------------- meshing


def grad(f, p, e=1e-4):
    g = np.stack([f(p + d) - f(p - d) for d in np.eye(3) * e], -1)
    return g / (2 * e)


def ruler(lo, hi, h, fine):
    """Grid lines from lo to hi, h apart, or closer together inside `fine`."""
    if not fine:
        return lo + np.arange(int(np.ceil((hi - lo) / h)) + 1) * h
    a, b, k = fine
    span = lambda s, e, step: np.linspace(s, e, max(2, int(np.ceil((e - s) / step)) + 1))
    return np.concatenate([span(lo, a, h)[:-1], span(a, b, k), span(b, hi, h)[1:]])


def mesh(f, lo, hi, h, fine=(None, None, None)):
    """Surface nets, relaxed and then pulled exactly onto the surface."""
    ax = [ruler(lo[i], hi[i], h, fine[i]) for i in range(3)]
    n = np.array([len(a) for a in ax])
    V = np.stack([f(np.stack(np.meshgrid([x], ax[1], ax[2], indexing="ij"), -1))[0] for x in ax[0]])
    inside = V < 0
    acc = np.zeros(tuple(n - 1) + (3,)); cnt = np.zeros(tuple(n - 1))
    C = [(a, b, c) for a in (0, 1) for b in (0, 1) for c in (0, 1)]
    sl = lambda o: tuple(slice(o[i], n[i] - 1 + o[i]) for i in range(3))
    for o in C:
        for k in range(3):
            if o[k]:
                continue
            o2 = tuple(1 if i == k else o[i] for i in range(3))
            a, b = V[sl(o)], V[sl(o2)]
            hit = (a < 0) != (b < 0)
            t = np.where(hit, a / np.where(hit, a - b, 1), 0)
            for i in range(3):
                acc[..., i] += np.where(hit, o[i] + (t if i == k else 0), 0)
            cnt += hit
    cells = cnt > 0
    idx = -np.ones(cells.shape, int); idx[cells] = np.arange(cells.sum())
    P = np.argwhere(cells) + acc[cells] / cnt[cells][:, None]
    P = np.stack([np.interp(P[:, i], np.arange(n[i]), ax[i]) for i in range(3)], 1)
    quads = []
    for k in range(3):
        u, v = (k + 1) % 3, (k + 2) % 3
        s0 = [slice(1, n[i] - 1) for i in range(3)]; s0[k] = slice(0, n[k] - 1)
        s1 = list(s0); s1[k] = slice(1, n[k])
        a, b = inside[tuple(s0)], inside[tuple(s1)]
        for flip, hit in ((False, a & ~b), (True, ~a & b)):
            c = np.argwhere(hit); c += [s.start for s in s0]
            q = []
            for du, dv in ((0, 0), (1, 0), (1, 1), (0, 1)):
                d = c.copy(); d[:, u] -= 1 - du; d[:, v] -= 1 - dv
                q.append(idx[d[:, 0], d[:, 1], d[:, 2]])
            q = np.stack(q, 1)
            quads.append(q[:, ::-1] if flip else q)
    Q = np.vstack(quads)
    E = np.vstack([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]]); E = np.vstack([E, E[:, ::-1]])
    deg = np.bincount(E[:, 0], minlength=len(P))[:, None]
    for it in range(8):
        S = np.stack([np.bincount(E[:, 0], P[E[:, 1], i], len(P)) for i in range(3)], 1) / deg
        P = P + 0.5 * (S - P)
        g = grad(f, P); d = f(P)[:, None]
        P = P - np.clip(d / np.maximum((g * g).sum(1, keepdims=True), 0.05), -h, h) * g
    N = grad(f, P); N /= np.linalg.norm(N, axis=1, keepdims=True)
    d1 = np.linalg.norm(P[Q[:, 0]] - P[Q[:, 2]], axis=1); d2 = np.linalg.norm(P[Q[:, 1]] - P[Q[:, 3]], axis=1)
    T = np.where((d1 < d2)[:, None], Q[:, [0, 1, 2, 0, 2, 3]], Q[:, [1, 2, 3, 1, 3, 0]]).reshape(-1, 3)
    return P, N, T


# Name, field, bounds, cell size, and where the cells should be finer (x, y, z)
PARTS = [
    ("face", f_head, (-0.60, 1.16, -0.52), (0.60, 2.54, 0.70), 0.0205, ((-0.125, 0.125, 0.0110), (1.61, 1.79, 0.0105), (0.37, 0.64, 0.0110))),
    ("tail", f_tail, (-1.32, -0.02, -0.86), (0.18, 1.46, -0.16), 0.034),
    ("hoodie", f_hoodie, (-1.00, 0.60, -0.62), (1.00, 1.72, 0.62), 0.0225),
    ("body", f_body, (-0.62, -0.02, -0.58), (0.62, 0.90, 0.56), 0.0265),
    ("strings", f_strings, (-0.13, 1.10, 0.28), (0.13, 1.55, 0.48), 0.0085),
    ("hands", f_hands, (-1.16, 0.76, -0.06), (1.16, 1.12, 0.26), 0.0105),
    ("nose", f_nose, (-0.08, 1.78, 0.55), (0.08, 1.91, 0.68), 0.0052),
    ("tongue", f_tongue, (-0.05, 1.60, 0.36), (0.05, 1.78, 0.60), 0.0075),
    ("teeth", f_teeth, (-0.05, 1.62, 0.48), (0.05, 1.78, 0.60), 0.0030),
]


def ambient(p, n, own):
    """How open the surface is to the sky: march a few rays through all the fields."""
    rng = np.random.default_rng(7)
    dirs = rng.normal(size=(22, 3)); dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    occ = np.zeros(len(p)); tot = np.zeros(len(p))
    fields = [q[1] for q in PARTS if q[0] not in ("strings", "nose", "tongue", "teeth")]
    for d in dirs:
        dn = d + n * 1.05
        dn /= np.linalg.norm(dn, axis=1, keepdims=True)
        w = np.clip((dn * n).sum(1), 0, 1)
        blocked = np.zeros(len(p))
        for t in (0.05, 0.12, 0.24, 0.42):
            q = p + dn * t + n * 0.004
            s = np.min([f(q) for f in fields], axis=0)
            s = np.minimum(s, q[:, 1] + 0.01)  # the ground
            blocked = np.maximum(blocked, np.clip(1 - s / (t * 0.55), 0, 1) * (1 - t * 0.9))
        occ += w * blocked; tot += w
    return 1 - occ / tot


def build(i):
    name, f, *grid = PARTS[i]
    P, N, T = mesh(f, *grid)
    along = tail_eval(P)[1] if name == "tail" else in_mouth(P) if name == "face" else np.zeros(len(P))
    return name, P, N, T, ambient(P, N, name), weights(name, P), along


def main(out):
    blob = bytearray(); views = []; accs = []; nodes = []; meshes = []

    def add(arr, ctype, kind, target=None, norm=False, minmax=False):
        while len(blob) % 4:
            blob.append(0)
        raw = arr.tobytes()
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(raw), **({"target": target} if target else {})})
        blob.extend(raw)
        a = {"bufferView": len(views) - 1, "componentType": ctype, "count": len(arr), "type": kind}
        if norm:
            a["normalized"] = True
        if minmax:
            a["min"], a["max"] = arr.min(0).tolist(), arr.max(0).tolist()
        accs.append(a)
        return len(accs) - 1

    for i, (name, parent, pos) in enumerate(BONES):
        base = BP[BI[parent]] if parent else np.zeros(3)
        nodes.append({"name": name, "translation": (A(*pos) - base).tolist()})
    for i, (name, parent, _) in enumerate(BONES):
        if parent:
            nodes[BI[parent]].setdefault("children", []).append(i)
    ibm = np.tile(np.eye(4, dtype=np.float32), (len(BONES), 1, 1)); ibm[:, 3, :3] = -BP

    total = 0
    with ProcessPoolExecutor(8) as pool:
        built = list(pool.map(build, range(len(PARTS))))
    for name, P, N, T, ao, (J, W), along in built:
        W8 = np.round(W * 255).astype(int); W8[:, 0] += 255 - W8.sum(1)
        prim = {"attributes": {
            "POSITION": add(P.astype("<f4"), 5126, "VEC3", 34962, minmax=True),
            "NORMAL": add(N.astype("<f4"), 5126, "VEC3", 34962),
            "TEXCOORD_0": add(np.stack([along, ao], 1).astype("<f4"), 5126, "VEC2", 34962),
            "JOINTS_0": add(np.where(W8 > 0, J, 0).astype("u1"), 5121, "VEC4", 34962),
            "WEIGHTS_0": add(W8.astype("u1"), 5121, "VEC4", 34962, norm=True),
        }, "indices": add(T.reshape(-1).astype("<u4"), 5125, "SCALAR", 34963)}
        meshes.append({"name": name, "primitives": [prim]})
        nodes.append({"name": name, "mesh": len(meshes) - 1, "skin": 0})
        total += len(T)
        print(f"{name:8s} {len(P):6d} points {len(T):6d} triangles  shade {ao.min():.2f}..{ao.max():.2f}", flush=True)
    skin = {"joints": list(range(len(BONES))), "inverseBindMatrices": add(ibm.reshape(-1, 16), 5126, "MAT4"), "skeleton": 0}
    roots = [0] + list(range(len(BONES), len(nodes)))
    g = {"asset": {"version": "2.0", "generator": "packet-sculpt"}, "scene": 0, "scenes": [{"nodes": roots}], "nodes": nodes,
         "meshes": meshes, "skins": [skin], "accessors": accs, "bufferViews": views, "buffers": [{"byteLength": len(blob)}]}
    js = json.dumps(g, separators=(",", ":")).encode(); js += b" " * (-len(js) % 4); blob += b"\0" * (-len(blob) % 4)
    with open(out, "wb") as fh:
        fh.write(struct.pack("<III", 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack("<II", len(js), 0x4E4F534A) + js
                 + struct.pack("<II", len(blob), 0x004E4942) + blob)
    print("total", total, "triangles ->", out)


if __name__ == "__main__":
    main(sys.argv[1])
