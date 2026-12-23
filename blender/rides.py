"""Timed paths for vehicles that carry the ball: the biplane and the mine cart.

A ride is sampled once here, so the rails, the vehicle and the ball's physics all follow exactly the same curve.
Each sample is (x, y, z, ux, uy, uz): where the vehicle is and which way its roof points, every DT seconds.
"""
import math

import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator

DT = 0.05
G = 9.8


def _spline(pts):
    pts = np.array(pts, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    return CubicSpline(s, pts, bc_type="natural"), s


def _dense(pts, step=0.05):
    f, s = _spline(pts)
    return f(np.linspace(0, s[-1], int(s[-1] / step) + 1))


def _smooth(a, n):
    k = np.ones(n) / n
    return np.stack([np.convolve(np.pad(a[:, i], n // 2, mode="edge"), k, "valid")[: len(a)] for i in range(a.shape[1])], 1)


def _bank(P, speed, gain):
    """Roof direction: upright, leaning into the turns."""
    d = np.gradient(P, axis=0)
    s = np.linalg.norm(d, axis=1)
    h = np.unwrap(np.arctan2(d[:, 1], d[:, 0]))
    lat = np.gradient(h) / np.maximum(s, 1e-6) * speed ** 2 * gain / G
    lat = np.clip(lat, -1.1, 1.1)
    U = np.stack([-np.sin(h) * lat, np.cos(h) * lat, np.ones(len(P))], 1)
    return _smooth(U, 31)


def _finish(P, U, speed):
    """Resample a dense curve at even time steps for the given speeds."""
    ds = np.linalg.norm(np.diff(P, axis=0), axis=1)
    t = np.r_[0, np.cumsum(ds / np.maximum(0.25, (speed[1:] + speed[:-1]) / 2))]
    q = np.arange(0, t[-1] + DT, DT)
    q[-1] = t[-1]
    A = np.stack([np.interp(q, t, c) for c in np.c_[P, U].T], 1)
    A[:, 3:] /= np.linalg.norm(A[:, 3:], axis=1)[:, None]
    return A, t


def plane(r):
    """Waypoints are (x, y, z, speed); the one marked by r['over'] is where the parcel is dropped."""
    w = np.array(r["way"], float)
    f, s = _spline(w[:, :3])
    u = np.linspace(0, s[-1], int(s[-1] / 0.05) + 1)
    P, v = f(u), PchipInterpolator(s, w[:, 3])(u)
    P[:, 2] = np.where(u < s[2], PchipInterpolator(s, w[:, 2])(u), P[:, 2])
    A, t = _finish(P, _bank(P, v, 0.9), v)
    return A, float(np.interp(s[r["over"]], u, t))


def cart(r):
    """Chain lift, crest, dive, loop, run-out. Speed comes from the height lost since the crest."""
    a, b = _dense(r["climb"]), _dense(r["out"])
    n = 160
    q = np.linspace(0, 1, n)
    e0, e1 = np.array(r["climb"][-1], float), np.array(r["out"][0], float)
    d = a[-1] - a[-2]
    d[2] = 0
    d /= np.linalg.norm(d)
    ang, R = q * math.tau, r["loop"]
    side = e1 - e0
    ease = q * q * (3 - 2 * q)
    L = e0 + side * ease[:, None] + np.outer(np.sin(ang) * R, d) + np.outer((1 - np.cos(ang)) * R, (0, 0, 1))
    UL = np.outer(-np.sin(ang), d) + np.outer(np.cos(ang), (0, 0, 1))
    P = np.vstack([a, L[1:-1], b])
    U = np.vstack([_bank(a, 5, 0.5), UL[1:-1], _bank(b, 5, 0.5)])
    crest = int(np.argmax(a[:, 2]))
    zc = P[crest, 2]
    k = np.arange(len(P))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    lift = np.minimum(r["lift"], 0.4 + 1.6 * s)
    v = np.where(k < crest, lift, np.sqrt(r["lift"] ** 2 + 2 * G * 0.62 * np.maximum(0, zc - P[:, 2])))
    brake = np.clip((s[-1] - s) / 5.0, 0, 1)
    v = r["exit"] + (v - r["exit"]) * np.where(k < crest, 1, brake ** 0.7)
    A, t = _finish(P, U, v)
    return A, float(t[-1]), np.c_[P, U]


def build(r):
    """Returns the JSON the game reads and, for rails, the dense curve to lay track along."""
    if r["kind"] == "plane":
        A, go = plane(r)
        track = None
    else:
        A, go, track = cart(r)
    out = dict(kind=r["kind"], board=r["board"], leg=r["leg"], seat=r["seat"], wait=r["wait"], release=round(go, 3),
               drop=r.get("drop"), exit=r.get("exit", 0), dt=DT, path=[[round(float(c), 3) for c in p] for p in A])
    return out, track
