"""Sculpt Packet from maths.

Every part of him is a signed distance field (a function that says how far any
point is from the surface). This script meshes those fields, takes exact normals
from them, bakes soft shadowing, attaches the skeleton, and writes a plain GLB.
Colours, fur, eyes and mouth are drawn live by frontend/src/components/packet/.

Usage: python design/packet-sculpt/sculpt.py out.glb      (needs numpy)
Units: he faces +z, his left is +x, feet at y = 0, ear tips near y = 2.75.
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

EAR_BASE, EAR_TIP = A(0.50, 2.13, -0.06), A(0.73, 2.48, -0.09)


def f_ear(m):
    """One ear (his left; the other is mirrored): a flattened, cupped, soft triangle."""
    ax = EAR_TIP - EAR_BASE
    L = np.linalg.norm(ax)
    ax = ax / L
    side = np.cross(ax, A(0, 0, 1))
    side /= np.linalg.norm(side)
    fwd = np.cross(side, ax)
    q = m - EAR_BASE
    u, v, w = q @ ax, q @ side, q @ fwd
    flat = np.stack([v, u, w * 2.1], -1)
    outer = cone(flat, (0, 0.0, 0), (0, L * 0.88, 0), 0.29, 0.175) * 0.62
    cup = np.stack([v, u, (w - 0.13) * 1.5], -1)
    inner = cone(cup, (0, 0.08, 0), (0, L * 0.80, 0), 0.185, 0.115) * 0.8
    return smax(outer, -inner, 0.035)


def f_head(p):
    m = mirror(p)
    d = ellipsoid(p, (0, 1.80, -0.04), (0.74, 0.57, 0.65))
    d = smin(d, ellipsoid(m, (0.40, 1.60, 0.10), (0.44, 0.33, 0.44)), 0.18)
    # cheek fluff
    d = smin(d, cone(m, (0.60, 1.66, 0.05), (0.96, 1.57, -0.19), 0.18, 0.03), 0.14)
    d = smin(d, cone(m, (0.56, 1.52, 0.07), (0.88, 1.38, -0.13), 0.18, 0.03), 0.12)
    d = smin(d, cone(m, (0.46, 1.42, 0.10), (0.69, 1.24, -0.03), 0.16, 0.03), 0.10)
    # brow ridge, muzzle, chin
    d = smin(d, ellipsoid(m, (0.27, 1.99, 0.42), (0.24, 0.10, 0.14)), 0.12)
    d = smin(d, ellipsoid(p, (0, 1.53, 0.60), (0.25, 0.175, 0.34)), 0.13)
    d = smin(d, cone(p, (0, 1.80, 0.48), (0, 1.635, 0.88), 0.13, 0.075), 0.10)
    d = smin(d, ellipsoid(m, (0.092, 1.495, 0.83), (0.118, 0.098, 0.12)), 0.07)
    # sockets for the eyes to sit in
    d = smax(d, -ellipsoid(m, (0.292, 1.775, 0.60), (0.178, 0.202, 0.17)), 0.05)
    # tuft of hair
    d = smin(d, cone(p, (0.02, 2.30, 0.14), (0.10, 2.56, 0.20), 0.10, 0.012), 0.08)
    d = smin(d, cone(p, (-0.10, 2.30, 0.12), (-0.13, 2.50, 0.20), 0.09, 0.012), 0.07)
    d = smin(d, cone(p, (0.13, 2.28, 0.10), (0.27, 2.46, 0.14), 0.09, 0.012), 0.07)
    return smin(d, f_ear(m), 0.07)


SHOULDER, ELBOW, WRIST = A(0.30, 1.09, 0.0), A(0.60, 0.86, 0.02), A(0.83, 0.62, 0.06)


def f_torso(p):
    d = cone(p, (0, 0.70, 0.0), (0, 1.02, -0.01), 0.415, 0.33)
    return smin(d, ellipsoid(p, (0, 0.70, 0.06), (0.41, 0.27, 0.335)), 0.1)


def f_hoodie(p):
    m = mirror(p)
    d = f_torso(p)
    # sleeves, a little baggy, gathering at the cuff
    d = smin(d, cone(m, SHOULDER, ELBOW, 0.175, 0.165), 0.09)
    d = smin(d, cone(m, ELBOW, WRIST - A(0.035, -0.035, 0), 0.165, 0.185), 0.05)
    ax = (WRIST - ELBOW) / np.linalg.norm(WRIST - ELBOW)
    q = m - WRIST
    u = q @ ax
    rad = np.linalg.norm(q - u[..., None] * ax, axis=-1)
    d = smin(d, np.maximum(np.abs(u - 0.02) - 0.055, rad - 0.135) - 0.022, 0.018)
    # folds at the elbow
    for k in (-0.07, 0.0, 0.07):
        c = ELBOW + ax * k
        r2 = m - c
        uu = r2 @ ax
        rr = np.linalg.norm(r2 - uu[..., None] * ax, axis=-1)
        d = smax(d, -(np.hypot(uu, rr - 0.185) - 0.012), 0.03)
    # ribbed hem
    y = p[..., 1]
    ring = np.hypot(p[..., 0], p[..., 2] / 0.97 - 0.01)
    d = smin(d, np.maximum(np.abs(y - 0.455) - 0.05, ring - 0.345) - 0.03, 0.02)
    d = smax(d, 0.40 - y, 0.03)
    # kangaroo pocket: the belly, pushed out inside a trapezium
    px, py = np.abs(p[..., 0]), y - 0.68
    trap = np.maximum(np.abs(py) - 0.115, px - (0.25 - (py + 0.115) * 0.42))
    pocket = np.maximum(np.maximum(f_torso(p) - 0.046, trap), -p[..., 2])
    d = smin(d, pocket, 0.016)
    # soft folds: slack above the hem, and pulls running down from the armpits
    ang = np.arctan2(px, p[..., 2])
    slack = np.exp(-(((y - 0.60) / 0.10) ** 2)) * ss(0.55, 1.2, ang)
    d = d - 0.013 * slack * np.sin(46 * y + 5 * ang)
    pull = np.exp(-(((y - 0.86) / 0.13) ** 2)) * np.exp(-(((ang - 0.95) / 0.42) ** 2))
    d = d - 0.011 * pull * np.sin(17 * ang + 9 * y)
    # hood: a rolled collar in front, a soft bag behind
    d = smin(d, torus(p, (0, 1.225, 0.02), 0.335, 0.115, 0.22, 1.08, 1.0), 0.035)
    hood = ellipsoid(p, (0, 1.13, -0.35), (0.40, 0.30, 0.22))
    hood = smax(hood, -ellipsoid(p, (0, 1.36, -0.36), (0.31, 0.27, 0.15)), 0.035)
    d = smin(d, hood, 0.05)
    return d


def f_shirt(p):
    return ellipsoid(p, (0, 1.17, 0.07), (0.30, 0.24, 0.28))


def f_strings(p):
    m = mirror(p)
    d = cone(m, (0.115, 1.17, 0.435), (0.125, 1.03, 0.425), 0.022, 0.022)
    d = smin(d, cone(m, (0.125, 1.03, 0.425), (0.12, 0.90, 0.445), 0.022, 0.022), 0.01)
    return smin(d, cone(m, (0.12, 0.89, 0.446), (0.12, 0.85, 0.448), 0.031, 0.031), 0.008)


HAND_DIR = (WRIST - ELBOW) / np.linalg.norm(WRIST - ELBOW)
HAND_IN = A(HAND_DIR[1], -HAND_DIR[0], 0) / np.hypot(HAND_DIR[0], HAND_DIR[1])  # the way the palm faces
PALM = WRIST + HAND_DIR * 0.115
KNUCKLES = PALM + HAND_DIR * 0.055


def f_hands(p):
    """Raccoon hands: slim, long-fingered and spread."""
    m = mirror(p)
    q = m - PALM
    u, v, w = q @ HAND_DIR, q @ HAND_IN, q @ np.cross(HAND_DIR, HAND_IN)
    d = ellipsoid(np.stack([u, v, w], -1), (0, 0, 0), (0.105, 0.062, 0.105))
    d = smin(d, cone(m, WRIST - HAND_DIR * 0.03, PALM, 0.082, 0.07), 0.04)
    side = np.cross(HAND_DIR, HAND_IN)
    for k, long in ((-1.5, 0.150), (-0.5, 0.185), (0.5, 0.185), (1.5, 0.150)):
        a = PALM + HAND_DIR * 0.06 + side * 0.047 * k
        b = a + HAND_DIR * long * 0.55 + side * 0.017 * k
        c = b + HAND_DIR * long * 0.45 + side * 0.010 * k + HAND_IN * 0.028
        d = smin(d, smin(cone(m, a, b, 0.038, 0.034), cone(m, b, c, 0.034, 0.029), 0.01), 0.018)
    s = 1 if side[2] > 0 else -1  # the thumb is at the front
    a = PALM - HAND_DIR * 0.02 + side * s * 0.075 + HAND_IN * 0.01
    return smin(d, cone(m, a, a + HAND_DIR * 0.075 + side * s * 0.085 + HAND_IN * 0.03, 0.040, 0.029), 0.022)


HIP, KNEE, ANKLE = A(0.19, 0.48, 0.0), A(0.215, 0.29, 0.02), A(0.225, 0.12, -0.01)


def f_legs(p):
    m = mirror(p)
    d = cone(m, HIP, KNEE, 0.185, 0.165)
    d = smin(d, cone(m, KNEE, ANKLE, 0.165, 0.135), 0.05)
    d = smin(d, ellipsoid(m, (0.245, 0.095, 0.10), (0.175, 0.105, 0.255)), 0.06)
    for x in (0.135, 0.245, 0.355):
        z = 0.30 if x == 0.245 else 0.265
        d = smin(d, ellipsoid(m, (x, 0.075, z), (0.072, 0.075, 0.095)), 0.025)
    return smax(d, 0.004 - p[..., 1], 0.02)


# The tail follows a curve; T runs 0..1 along it.
TAIL = np.array([
    [-0.05, 0.50, -0.30], [-0.27, 0.40, -0.50], [-0.58, 0.40, -0.60], [-0.86, 0.58, -0.58],
    [-1.02, 0.88, -0.50], [-1.05, 1.20, -0.42], [-0.96, 1.48, -0.38], [-0.80, 1.66, -0.36],
])
TAIL_R = np.array([0.10, 0.17, 0.235, 0.275, 0.285, 0.255, 0.17, 0.035])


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
    d = ellipsoid(p, (0, 1.625, 0.965), (0.100, 0.060, 0.062))
    return smin(d, ellipsoid(p, (0, 1.585, 0.962), (0.048, 0.050, 0.050)), 0.05)


# ---------------------------------------------------------------- skeleton
# Every bone rests unrotated, so turning one turns it about the plain x, y, z axes.

BONES = [("root", None, (0, 0, 0)), ("hips", "root", (0, 0.50, 0)), ("spine", "hips", (0, 0.70, 0)),
         ("chest", "spine", (0, 0.95, 0)), ("head", "chest", (0, 1.30, 0)), ("tuft", "head", (0, 2.28, 0.13))]
for s, k in (("L", 1), ("R", -1)):
    f = A(k, 1, 1)
    BONES += [
        (f"ear{s}", "head", EAR_BASE * f), (f"arm{s}", "chest", SHOULDER * f), (f"fore{s}", f"arm{s}", ELBOW * f),
        (f"hand{s}", f"fore{s}", WRIST * f), (f"fing{s}", f"hand{s}", KNUCKLES * f), (f"shoulder{s}", "chest", SHOULDER * f), (f"leg{s}", "hips", HIP * f), (f"shin{s}", f"leg{s}", KNEE * f),
        (f"foot{s}", f"shin{s}", ANKLE * f), (f"string{s}", "chest", (0.115 * k, 1.17, 0.435)),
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
        e = ss(0.10, 0.48, t) * ss(0.30, 0.46, m[:, 0])
        h = ss(2.33, 2.46, y) * (1 - ss(0.28, 0.36, m[:, 0]))
        put("ear*", e); put("tuft", h); put("head", 1 - e - h)
    elif part == "nose":
        put("head", 1.0)
    elif part in ("hoodie", "shirt"):
        c = ss(0.72, 1.00, y); s = ss(0.46, 0.74, y)
        ax = ELBOW - SHOULDER
        t = ((m - SHOULDER) @ ax) / (ax @ ax)
        # belongs to the sleeve only where the arm is nearer than the belly
        nearer = f_torso(p) - cone(m, SHOULDER, ELBOW, 0.175, 0.165)
        nearer = np.where(m[:, 0] > 0.62, 1, nearer)
        a = ss(0.02, 0.55, t) * (ss(-0.09, 0.13, nearer) if part == "hoodie" else 0)
        ax2 = WRIST - ELBOW
        t2 = ((m - ELBOW) @ ax2) / (ax2 @ ax2)
        fo = a * ss(-0.22, 0.22, t2)
        put("chest", (1 - a) * c); put("spine", (1 - a) * (1 - c) * s); put("hips", (1 - a) * (1 - c) * (1 - s))
        # The shoulder bone turns half as far as the arm, which rounds the armpit off.
        half = 2 * a * (1 - a)
        W[:, [BI["chest"], BI["spine"], BI["hips"]]] *= ((1 - a) ** 2 / np.maximum(1 - a, 1e-6))[:, None]
        put("shoulder*", half); put("arm*", np.maximum(a * a - fo, 0)); put("fore*", np.minimum(fo, a * a))
    elif part == "strings":
        w = 1 - ss(1.02, 1.15, y)
        put("string*", w); put("chest", 1 - w)
    elif part == "hands":
        g = ss(-0.03, 0.05, (m - KNUCKLES) @ HAND_DIR) * ss(0.10, 0.04, (m - KNUCKLES) @ (np.cross(HAND_DIR, HAND_IN) * np.sign(np.cross(HAND_DIR, HAND_IN)[2])))
        put("fing*", g); put("hand*", 1 - g)
    elif part == "legs":
        k = 1 - ss(0.22, 0.36, y); f = (1 - ss(0.10, 0.20, y))
        put("leg*", 1 - k); put("shin*", k * (1 - f)); put("foot*", k * f)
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


def mesh(f, lo, hi, h):
    """Surface nets, relaxed and then pulled exactly onto the surface."""
    n = np.ceil((A(*hi) - A(*lo)) / h).astype(int) + 1
    ax = [lo[i] + np.arange(n[i]) * h for i in range(3)]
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
    P = (np.argwhere(cells) + acc[cells] / cnt[cells][:, None]) * h + A(*lo)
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


# Name, field, bounds, cell size
PARTS = [
    ("face", f_head, (-1.10, 1.08, -0.72), (1.10, 2.86, 1.14), 0.035),
    ("tail", f_tail, (-1.45, 0.05, -1.00), (0.15, 1.80, -0.05), 0.044),
    ("hoodie", f_hoodie, (-1.05, 0.33, -0.62), (1.05, 1.45, 0.58), 0.026),
    ("shirt", f_shirt, (-0.35, 0.88, -0.25), (0.35, 1.45, 0.40), 0.040),
    ("strings", f_strings, (-0.19, 0.79, 0.36), (0.19, 1.22, 0.50), 0.011),
    ("hands", f_hands, (-1.24, 0.20, -0.20), (1.24, 0.74, 0.38), 0.0165),
    ("legs", f_legs, (-0.47, -0.02, -0.24), (0.47, 0.70, 0.42), 0.030),
    ("nose", f_nose, (-0.13, 1.50, 0.87), (0.13, 1.71, 1.06), 0.013),
]


def ambient(p, n, own):
    """How open the surface is to the sky: march a few rays through all the fields."""
    rng = np.random.default_rng(7)
    dirs = rng.normal(size=(22, 3)); dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    occ = np.zeros(len(p)); tot = np.zeros(len(p))
    fields = [q[1] for q in PARTS if q[0] not in ("strings", "nose")]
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
    name, f, lo, hi, h = PARTS[i]
    P, N, T = mesh(f, lo, hi, h)
    along = tail_eval(P)[1] if name == "tail" else np.zeros(len(P))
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
    with ProcessPoolExecutor(4) as pool:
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
