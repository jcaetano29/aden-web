"""Bestiario de Aden: `python3 scripts/monsters/creatures.py [nombre…]` regenera los GLB."""
import os, sys
import numpy as np
from sculpt import *

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'client', 'public', 'models')
HERO = os.path.join(ROOT, 'heroes', 'hero-male.glb')
V = lambda *a: np.array(a, float)
SIDES = (('l', 1), ('r', -1))


def lin(h): c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def mix(a, b, t): t = np.clip(t, 0, 1)[:, None]; return a * (1 - t) + b * t
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def limbs(b, R, skin, m=1., hand=1., dark=None, belly=0., legs=True, claws=None, foot=1.):
    """Tronco, brazos y piernas con masas musculares sobre los huesos."""
    dark = skin if dark is None else dark
    pel, s1, s2, s3, nk, hd = (R[n] for n in ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'))
    b.ell(pel + V(0, .02, .01), (.155 * m, .12, .115 * m), 'pelvis', skin)
    b.ell(s1 + V(0, .03, .01), (.14 * m, .11, .1 * m), 'spine_01', skin)
    b.ell(s2 + V(0, .04, .015), (.155 * m, .12, .11 * m), 'spine_02', skin)
    b.ell(s3 + V(0, .05, .005), (.2 * m, .15, .13 * m), 'spine_03', skin)
    if belly: b.ell(s1 + V(0, .03, .07 * m), (.17 * m * belly, .19, .15 * m * belly), {'spine_01': .7, 'spine_02': .3}, skin, .09)
    b.cap(s3 + V(0, .12, -.03), hd + V(0, .02, 0), .085 * m, .072 * m, 'neck_01', skin)
    for s, x in SIDES:
        sh, el, wr = R['upperarm_' + s], R['lowerarm_' + s], R['hand_' + s]
        b.ell(s3 + V(x * .095 * m, .06, .085 * m), (.1 * m, .075, .055 * m), 'spine_03', skin, .035)            # pectoral
        b.ell(s3 + V(x * .12 * m, .0, -.085 * m), (.1 * m, .14, .055 * m), 'spine_03', skin, .05)               # dorsal
        b.cap(s3 + V(x * .05, .19, -.03), sh + V(-x * .02, .035, 0), .07 * m, .075 * m, 'clavicle_' + s, skin)      # trapecio
        b.ell(sh + V(x * .015, .015, 0), (.095 * m, .09 * m, .092 * m), {'upperarm_' + s: .7, 'clavicle_' + s: .3}, skin, .05)
        L = el - sh
        b.cap(sh + L * .15, el - L * .05, .06 * m, .048 * m, 'upperarm_' + s, skin)
        b.ell(sh + L * .5 + V(0, .0, .026 * m), (np.linalg.norm(L) * .3, .042 * m, .045 * m), 'upperarm_' + s, skin, .04)   # bíceps
        b.ell(sh + L * .48 + V(0, 0, -.03 * m), (np.linalg.norm(L) * .32, .045 * m, .04 * m), 'upperarm_' + s, skin, .04)
        L = wr - el
        b.cap(el, wr, .05 * m, .036 * m, 'lowerarm_' + s, skin)
        b.ell(el + L * .3 + V(0, .004, 0), (np.linalg.norm(L) * .34, .05 * m, .054 * m), 'lowerarm_' + s, dark, .04)
        k = R['middle_01_' + s]
        b.ell((wr + k) / 2 + V(0, 0, 0), (np.linalg.norm(k - wr) * .66, .026 * hand, .05 * hand), 'hand_' + s, dark, .03)
        for finger in ('index', 'middle', 'ring', 'pinky', 'thumb'):
            a, c, d = (R[f'{finger}_0{i}_{s}'] for i in (1, 2, 3)); tip = d + (d - c) * 1.1
            r = (.0165 if finger != 'thumb' else .019) * hand
            b.cap(a, c, r * 1.12, r, f'{finger}_01_{s}', dark, .012); b.cap(c, d, r, r * .93, f'{finger}_02_{s}', dark, .01); b.cap(d, tip, r * .93, r * .74, f'{finger}_03_{s}', dark, .01)
            if claws is not None: b.cap(tip - (d - c) * .1, tip + (d - c) * 1.1 + V(0, -.012, 0), r * .72, .003, f'{finger}_03_{s}', claws, .006)
        if not legs: continue
        hp, kn, an, ball = R['thigh_' + s], R['calf_' + s], R['foot_' + s], R['ball_' + s]
        b.ell(hp + V(x * .02, .0, -.045 * m), (.1 * m, .11, .095 * m), 'pelvis', skin)                           # glúteo
        b.cap(hp + V(x * .012, -.03, 0), kn, .093 * m, .058 * m, 'thigh_' + s, skin)
        b.ell(hp * .55 + kn * .45 + V(x * .012, 0, .03), (.062 * m, .15, .055 * m), 'thigh_' + s, skin, .05)
        b.ell(kn + V(0, .0, .022), (.05 * m, .056, .046 * m), {'thigh_' + s: .5, 'calf_' + s: .5}, dark, .03)
        b.cap(kn, an + V(0, .02, 0), .055 * m, .038 * m, 'calf_' + s, dark)
        b.ell(kn * .68 + an * .32 + V(0, 0, -.034 * m), (.048 * m, .115, .05 * m), 'calf_' + s, dark, .04)
        b.ell(an + V(0, -.02, -.012), (.042 * foot, .045, .055 * foot), 'foot_' + s, dark, .03)
        b.cap(an + V(0, -.03, .01), ball + V(0, .02, 0), .042 * foot, .034 * foot, 'foot_' + s, dark, .04)
        for i, dx in enumerate((-.034, 0, .034)):
            t = ball + V(dx * foot, .012, .03 * foot)
            b.cap(ball + V(dx * .6 * foot, .014, -.02), t + V(dx * .2, 0, .035 * foot), .023 * foot, .016 * foot, 'ball_' + s, dark, .015)
            if claws is not None: b.cap(t + V(dx * .2, .004, .04 * foot), t + V(dx * .4, -.012, .095 * foot), .013 * foot, .003, 'ball_' + s, claws, .006)
    return b


def horn(b, points, r0, bone, color, k=.012):
    n = len(points) - 1
    for i in range(n): b.cap(points[i], points[i + 1], r0 * (1 - i / n) + .003, r0 * (1 - (i + 1) / n) + .003, bone, color, k)


def shell(body, thick, region, inset=0.):
    """Placa ajustada al cuerpo: el volumen engrosado dentro de una región."""
    return lambda p: np.maximum(body(p) - thick, region(p) + inset)


def union(*fields):
    def f(p):
        d = fields[0](p)
        for g in fields[1:]: d = np.minimum(d, g(p))
        return d
    return f


def eyes(C, R, at, size, color, spread, turn=0):
    b = Body(R)
    for x in (1, -1): b.ell(R['Head'] + V(x * spread, at[0], at[1]), (size * 1.35, size * .75, size), 'Head', color, .001, [('z', x * turn)])
    C.add(b, GLOW, b, 160, .005)


def skirt(R, color, top, length, r0, r1, seed=1, ragged=.09, slits=5, hem=None):
    """Falda o faldón de tela con pliegues y borde deshilachado."""
    y0 = R[top][1]; b = Body(R); z = R[top][2]
    b.cap(V(0, y0, z), V(0, y0 - length * .45, z), r0, (r0 + r1) / 2, 'pelvis', color, .1)
    for s, x in SIDES: b.cap(V(x * .07, y0 - length * .4, z), V(x * r1 * .55, y0 - length, z), r0 * .7, r1 * .6, {'thigh_' + s: .8, 'pelvis': .2}, color, .1)
    def f(p):
        a = np.arctan2(p[:, 0], p[:, 2] - z); t = np.clip((y0 - p[:, 1]) / length, 0, 1.3)
        r = np.hypot(p[:, 0], (p[:, 2] - z) * 1.18); R0 = r0 + (r1 - r0) * t ** .8 + .016 * t * np.sin(a * 9 + seed) + .011 * t * np.sin(a * 17 + seed * 2)
        edge = length * (1 - ragged * 2 * np.abs(np.sin(a * slits + seed)) - ragged * 1.6 * (NOISE(np.c_[a * 1.7, a * 0 + seed, a * .6].astype(F), 3) - .3))
        return np.maximum(np.maximum(np.abs(r - R0) - .011, p[:, 1] - y0), (y0 - edge) - p[:, 1]) * .75
    return f, b, ((-r1 - .1, y0 - length * 1.05, -r1 - .1 + z), (r1 + .1, y0 + .03, r1 + .1 + z))


def cape(R, color, width, length, seed=0):
    """Capa rasgada a la espalda, con peso repartido entre torso y piernas."""
    top = R['spine_03'] + V(0, .2, -.15); b = Body(R)
    b.cap(top, top + V(0, -.25, -.03), .12, .12, 'spine_03', color, .1); b.cap(top + V(0, -.35, -.05), top + V(0, -.6, -.08), .15, .15, {'spine_01': .5, 'pelvis': .5}, color, .1)
    for s, x in SIDES: b.cap(top + V(x * .12, -.7, -.1), top + V(x * .16, -length, -.14), .15, .15, {'pelvis': .55, 'thigh_' + s: .45}, color, .1)
    def f(p):
        t = np.clip((top[1] - p[:, 1]) / length, 0, 1.2); w = width * (.55 + .5 * t ** .7)
        z = top[2] - .16 * t ** 1.2 - .03 + .028 * np.sin(p[:, 0] * 26 + seed) * (.3 + t) - (np.abs(p[:, 0]) / w) ** 2 * -.09
        edge = length * (1 - .18 * np.abs(np.sin(p[:, 0] * 19 + seed)) - .2 * (NOISE(np.c_[p[:, 0] * 4, p[:, 0] * 0 + seed, p[:, 0]].astype(F), 3)))
        return np.maximum.reduce([np.abs(p[:, 2] - z) - .012, np.abs(p[:, 0]) - w, p[:, 1] - top[1], (top[1] - edge) - p[:, 1]]) * .7
    return f, b, ((-width * 1.15, top[1] - length, top[2] - .34), (width * 1.15, top[1] + .02, top[2] + .14))


def mottle(a, b, c=None, f=5., cut=.5):
    """Manchas de piel; `c` colorea lo que mira al cielo (musgo, ceniza)."""
    def paint(v, n, base):
        t = fbm(v, f); out = base * (1 - step(cut - .12, cut + .12, t)[:, None] * (1 - np.array(b) / np.maximum(a, 1e-3)))
        if c is not None: out = mix(out, np.array(c), step(.25, .8, n[:, 1] + (fbm(v, 11) - .5) * 1.2) * .85)
        return out * (.82 + .36 * NOISE(v, 23))[:, None]
    return paint


def weapon(C, R, parts, faces=700, cell=.012):
    """`parts` = [(campo, material, color, límites)] atados a la mano derecha."""
    dummy = Body(R).ell(R['hand_r'], (.1, .1, .1), 'hand_r', (1, 1, 1))
    for field, material, color, lo, hi in parts: C.add(field, material, dummy, faces, cell, (lo, hi), color, bone='hand_r', detail=.01)


def grip(R):
    """Centro del puño y eje del arma (perpendicular a los dedos, hacia adelante)."""
    return (R['middle_01_r'] + R['middle_02_r']) / 2 + V(0, -.035, 0)


CLIPS = lambda attack: {'Idle': 'Idle', 'Walk': 'Walk', 'Primary_Attack': attack, 'Hit': 'Hit', 'Death': 'Death'}


# ── Criaturas ───────────────────────────────────────────────────────────────
def orc():
    R = Rig(HERO, {'clavicle': 1.2, 'upperarm': 1.18, 'lowerarm': 1.08, 'hand': 1.05, 'thigh': 1.25, 'calf': .88, 'foot': .88, 'Head': .75},
            {'spine_01': [('x', 7)], 'spine_02': [('x', 8)], 'spine_03': [('x', 8)], 'neck_01': [('x', -8)], 'Head': [('x', -11)]})
    skin, dark, ivory, hide = lin(0x5f6844), lin(0x434a32), lin(0x9c8c66), lin(0x5a3d28)
    b = limbs(Body(R), R, skin, 1.32, 1.35, dark, belly=.72, claws=lin(0x2c261e), foot=1.25); H = R['Head']
    b.ell(H + V(0, .1, -.005), (.092, .1, .108), 'Head', skin); b.ell(H + V(0, .02, .05), (.092, .07, .085), 'Head', skin, .04)         # cráneo y mandíbula
    b.cap(H + V(-.06, .115, .085), H + V(.06, .115, .085), .027, .027, 'Head', dark, .025)                                                  # arco de la ceja
    b.ell(H + V(0, .065, .115), (.03, .024, .028), 'Head', dark, .02); b.ell(H + V(0, .005, .1), (.066, .036, .04), 'Head', skin, .025)
    for x in (1, -1):
        b.ell(H + V(x * .068, .06, .06), (.034, .028, .04), 'Head', skin, .03); b.cut(H + V(x * .037, .09, .112), (.024, .015, .024), .015)
        b.cap(H + V(x * .08, .085, -.01), H + V(x * .205, .135, -.06), .032, .006, 'Head', dark, .02, (1, 1, .55))
    b.cut(H + V(0, .028, .135), (.055, .007, .03), .01)
    C = Creature(R).add(b, SKIN, b, 6200, .0135, detail=.012, paint=mottle(skin, lin(0x47502f), f=6))
    t = Body(R)
    for x in (1, -1): horn(t, [H + V(x * .052, -.002, .108), H + V(x * .068, .022, .132), H + V(x * .07, .05, .136)], .0135, 'Head', ivory)
    C.add(t, BONE, t, 260, .006); eyes(C, R, (.088, .108), .011, lin(0xffb03a), .038, 8)
    f, src, lim = skirt(R, hide, 'spine_01', .5, .215, .3, 2); C.add(f, CLOTH, src, 1300, .016, lim, paint=mottle(hide, lin(0x33231a), f=8))
    belt = box(R['spine_01'] + V(0, -.03, 0), (.4, .042, .4)); C.add(shell(b, .035, belt), CLOTH, b, 420, .014, color=lin(0x2b1c13))
    # Hombrera de hierro con púas y brazales.
    sh = R['upperarm_l']; plate = Body(R); plate.ell(sh + V(.03, .045, 0), (.165, .115, .16), {'upperarm_l': .55, 'clavicle_l': .45}, lin(0x6a6660))
    cutp = lambda p: np.maximum(np.maximum(plate(p), -(plate(p) + .022)), (sh[1] - .005) - p[:, 1] + (p[:, 0] - sh[0]) * .25)
    C.add(cutp, METAL, plate, 620, .012)
    sp = Body(R)
    for dx, dz in ((.0, .06), (.06, -.02), (.0, -.09), (-.05, -.01)): sp.cap(sh + V(.03 + dx, .13, dz), sh + V(.05 + dx * 1.9, .26, dz * 1.6), .028, .003, {'upperarm_l': .55, 'clavicle_l': .45}, lin(0x8d877c), .004)
    C.add(sp, METAL, sp, 360, .009)
    for s, x in SIDES:
        a, c = R['lowerarm_' + s], R['hand_' + s]; C.add(shell(b, .016, box((a * .35 + c * .65), (.075, .2, .2))), CLOTH, b, 300, .012, (np.minimum(a, c) - .14, np.maximum(a, c) + .14), color=lin(0x3a271a))
    strap = lambda p: np.maximum(np.abs((p[:, 0] * .62 + (p[:, 1] - R['spine_03'][1]) * .78)) - .032, np.abs(p[:, 1] - R['spine_02'][1] - .1) - .36)
    C.add(shell(b, .017, lambda p: np.maximum(strap(p), np.abs(p[:, 0]) - .2)), CLOTH, b, 520, .013, color=lin(0x3a271a))
    g = grip(R)
    head = lambda p: np.maximum(np.maximum(np.abs(p[:, 0] - g[0]) - np.maximum(.03 - (p[:, 1] - g[1]).clip(0) * .16, .004), np.linalg.norm((p - (g + V(0, .06, .62))) * V(0, 1, .9), axis=1) - .21), -(np.linalg.norm((p - (g + V(0, -.17, .62))) * V(0, 1, 1), axis=1) - .2))
    weapon(C, R, [(Body(R).cap(g + V(0, 0, -.3), g + V(0, 0, .78), .021, .024, 'hand_r', (1, 1, 1)), CLOTH, lin(0x4a3322), g - V(.06, .06, .36), g + V(.06, .06, .84)),
                  (head, METAL, lin(0x8a8781), g + V(-.05, -.18, .36), g + V(.05, .3, .86))], 420)
    return C, CLIPS('Heavy_Attack'), None


def troll():
    R = Rig(HERO, {'clavicle': 1.45, 'upperarm': 1.4, 'lowerarm': 1.32, 'hand': 1.42, 'thigh': 1.55, 'calf': .74, 'foot': .74, 'spine_02': 1.1, 'spine_03': 1.15, 'Head': .5,
                   'index_01': 1.2, 'middle_01': 1.2, 'ring_01': 1.2, 'pinky_01': 1.2, 'index_02': 1.35, 'middle_02': 1.35, 'ring_02': 1.35, 'pinky_02': 1.35, 'index_03': 1.3, 'middle_03': 1.3, 'ring_03': 1.3, 'pinky_03': 1.3},
            {'spine_01': [('x', 13)], 'spine_02': [('x', 15)], 'spine_03': [('x', 14)], 'neck_01': [('x', -14)], 'Head': [('x', -24)]})
    skin, dark, moss, ivory = lin(0x6d6b5c), lin(0x4a493f), lin(0x3e481f), lin(0x93865f)
    b = limbs(Body(R), R, skin, 1.62, 1.75, dark, belly=.86, claws=lin(0x2a261f), foot=1.55); H = R['Head'] + V(0, 0, .06); S = R['spine_03']
    b.ell(S + V(0, .12, -.13), (.27, .19, .2), 'spine_03', skin, .1)                                                                       # joroba
    b.ell(H + V(0, .09, -.0), (.092, .088, .11), 'Head', skin); b.ell(H + V(0, .0, .07), (.105, .06, .09), 'Head', skin, .04)
    b.cap(H + V(-.065, .1, .085), H + V(.065, .1, .085), .031, .031, 'Head', dark, .02); b.cap(H + V(0, .075, .11), H + V(0, .02, .175), .026, .036, 'Head', dark, .02)
    for x in (1, -1):
        b.cut(H + V(x * .042, .073, .113), (.022, .014, .022), .014); b.cap(H + V(x * .085, .07, 0), H + V(x * .2, .06, -.05), .036, .012, 'Head', dark, .02, (1, 1.3, .5))
    b.cut(H + V(0, -.012, .16), (.07, .008, .03), .012)
    C = Creature(R).add(b, SKIN, b, 7400, .0155, detail=.03, paint=mottle(skin, lin(0x4c4a40), moss, 5))
    t = Body(R)
    for x in (1, -1): horn(t, [H + V(x * .078, -.03, .12), H + V(x * .104, .0, .15), H + V(x * .11, .036, .152)], .017, 'Head', ivory)
    # Losas de piedra que le crecen en la espalda y los hombros.
    rng = np.random.default_rng(5); rock = Body(R)
    for i in range(15):
        x = (rng.random() - .5) * .62; z = -.19 - rng.random() * .13 + abs(x) * .3; y = .03 + rng.random() * .27 - abs(x) * .22; q = S + V(x, y, z)
        rock.cap(q, q + V(x * .3, .1 + rng.random() * .09, -.09 - rng.random() * .05), .058, .02, 'spine_03', lin(0x6f6d66), .004, (1, 1, .6))
    C.add(t, BONE, t, 240, .007); C.add(rock, BONE, rock, 1100, .015, detail=.03, paint=mottle(lin(0x6f6d66), lin(0x48463f), moss, 9)); eyes(C, R, (.072, .172), .0115, lin(0xffd257), .042, 6)
    f, src, lim = skirt(R, lin(0x4b3a28), 'spine_01', .42, .27, .35, 4, .14, 7); C.add(f, CLOTH, src, 1300, .018, lim, paint=mottle(lin(0x4b3a28), lin(0x2c2219), f=8))
    return C, CLIPS('Heavy_Attack'), {'Walk': .85, 'Idle': .8}


def demon():
    R = Rig(HERO, {'clavicle': 1.22, 'upperarm': 1.22, 'lowerarm': 1.12, 'hand': 1.18, 'thigh': 1.15, 'Head': .85, 'index_02': 1.25, 'middle_02': 1.25, 'ring_02': 1.25, 'pinky_02': 1.25},
            {'spine_01': [('x', 6)], 'spine_02': [('x', 6)], 'spine_03': [('x', 8)], 'neck_01': [('x', -6)], 'Head': [('x', -10)]})
    skin, dark, obsidian, lava = lin(0x7a2a20), lin(0x35161a), lin(0x2a2227), np.array([1, .28, .05])
    b = limbs(Body(R), R, skin, 1.2, 1.25, dark, claws=obsidian, foot=1.1); H = R['Head']; S = R['spine_03']
    b.ell(H + V(0, .1, -.0), (.082, .1, .1), 'Head', skin); b.ell(H + V(0, .035, .055), (.064, .066, .075), 'Head', skin, .03); b.cap(H + V(0, -.0, .07), H + V(0, -.055, .1), .032, .008, 'Head', dark, .02)
    b.cap(H + V(-.055, .125, .075), H + V(0, .1, .108), .022, .02, 'Head', dark, .02); b.cap(H + V(.055, .125, .075), H + V(0, .1, .108), .022, .02, 'Head', dark, .02); b.ell(H + V(0, .06, .118), (.018, .026, .02), 'Head', dark, .015)
    for x in (1, -1): b.cut(H + V(x * .035, .088, .108), (.022, .013, .022), .012); b.cap(H + V(x * .07, .09, 0), H + V(x * .16, .15, -.05), .024, .004, 'Head', dark, .015, (1, 1, .5))
    tail = [R['pelvis'] + V(0, .0, -.1), R['pelvis'] + V(0, -.16, -.27), R['pelvis'] + V(.04, -.42, -.4), R['pelvis'] + V(.1, -.62, -.56), R['pelvis'] + V(.15, -.66, -.76)]
    horn(b, tail, .062, 'pelvis', dark, .03)
    def veins(v, n, base):
        crack = np.abs(fbm(v, 4.2) - .5) * 2; heat = step(.05, .012, crack) * step(.42, .62, NOISE(v + 5, 2.6))
        low = step(.55, .05, v[:, 1]) + step(.45, .85, np.abs(v[:, 0])); base = mix(base, dark, np.clip(low, 0, 1) * .8) * (.8 + .4 * NOISE(v, 21))[:, None]
        return mix(base, lava, heat)
    C = Creature(R).add(b, SKIN, b, 6400, .0135, detail=.014, paint=veins)
    h = Body(R)
    for x in (1, -1):
        horn(h, [H + V(x * .055, .165, .02), H + V(x * .13, .225, .0), H + V(x * .185, .32, .03), H + V(x * .165, .42, .1), H + V(x * .12, .47, .16)], .037, 'Head', obsidian, .02)
        horn(h, [H + V(x * .035, .19, .03), H + V(x * .05, .25, .02), H + V(x * .055, .3, -.02)], .018, 'Head', obsidian)
        for i in range(3): h.cap(R['upperarm_' + 'lr'[x < 0]] + V(x * (.0 + i * .035), .09 - i * .012, -.02 * i), R['upperarm_' + 'lr'[x < 0]] + V(x * (.05 + i * .07), .24 - i * .04, -.05 * i - .02), .026, .003, 'upperarm_' + 'lr'[x < 0], obsidian, .004)
        for i in range(2): h.cap(R['lowerarm_' + 'lr'[x < 0]] + V(x * i * .07, .02, -.05), R['lowerarm_' + 'lr'[x < 0]] + V(x * (i * .07 - .05), .03, -.18 + i * .04), .021, .003, 'lowerarm_' + 'lr'[x < 0], obsidian, .004)
    for i in range(5): h.cap(S + V(0, .16 - i * .11, -.14 + (i > 2) * .03), S + V(0, .24 - i * .115, -.27 + i * .012), .026, .003, ['spine_03', 'spine_03', 'spine_02', 'spine_01', 'spine_01'][i], obsidian, .004)
    C.add(h, BONE, h, 1300, .009, paint=mottle(obsidian, lin(0x120d10), f=14))
    # Alas membranosas plegadas, atadas al torso y a las clavículas.
    for s, x in SIDES:
        a = S + V(x * .1, .1, -.13); elbow = a + V(x * .3, .36, -.16); tips = [elbow + V(x * .52, -.02, -.1), elbow + V(x * .46, -.42, -.12), elbow + V(x * .26, -.72, -.1), a + V(x * .06, -.42, -.05)]
        w = Body(R); bone = {'spine_03': .6, 'clavicle_' + s: .4}; w.cap(a, elbow, .03, .024, bone, dark, .015)
        for t in tips[:3]: w.cap(elbow, t, .02, .006, bone, dark, .012)
        w.cap(elbow, elbow + V(x * .02, .13, .02), .02, .003, bone, obsidian, .01); tri = []
        for q0, q1 in zip([elbow, *tips], [*tips, a]):  # borde festoneado entre dedo y dedo
            sag = 0 if q0 is elbow else .3
            tri += [q0 + (q1 - q0) * u + (elbow - (q0 + q1) / 2) * sag * 4 * u * (1 - u) for u in np.linspace(0, 1, 9)[:-1]]
        tri.append(a)
        def membrane(p, tri=tri, x=x):
            u = (p[:, 0] * x); plane = a[2] - .02 - .33 * (u - a[0] * x) + .02 * np.sin(u * 22); d = np.abs(p[:, 2] - np.clip(plane, elbow[2] - .13, a[2])) - .0075
            pts = [(q[0] * x, q[1]) for q in tri]; inside = np.zeros(len(p), bool); near = np.full(len(p), 9.)
            for i in range(len(pts)):
                (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % len(pts)]; e = np.array([x1 - x0, y1 - y0]); q = np.c_[u - x0, p[:, 1] - y0]; h = np.clip(q @ e / (e @ e), 0, 1)
                near = np.minimum(near, np.linalg.norm(q - h[:, None] * e, axis=1)); inside ^= ((y0 > p[:, 1]) != (y1 > p[:, 1])) & (u < (x1 - x0) * (p[:, 1] - y0) / (y1 - y0 + 1e-9) + x0)
            return np.maximum(d, np.where(inside, -near, near)) * .8
        lo = np.minimum.reduce([*tips, a, elbow]) - .16; hi = np.maximum.reduce([*tips, a, elbow]) + .16
        C.add(w, SKIN, w, 500, .011); C.add(membrane, SKIN, w, 800, .0125, (lo, hi), paint=lambda v, n, c: np.tile(lin(0x5a1c1c), (len(v), 1)) * (.6 + .8 * NOISE(v, 6))[:, None])
    eyes(C, R, (.087, .108), .0125, lin(0xffc23a), .036, 14)
    f, src, lim = skirt(R, lin(0x2c2024), 'pelvis', .42, .19, .23, 6, .2, 3); C.add(f, CLOTH, src, 900, .016, lim); C.add(shell(b, .024, box(R['pelvis'] + V(0, .05, 0), (.3, .035, .3))), METAL, b, 420, .013, color=lin(0x6b5433))
    return C, CLIPS('Dagger_Attack'), None


def wraith():
    R = Rig(HERO, {'hand': 1.12, 'index_02': 1.5, 'middle_02': 1.5, 'ring_02': 1.5, 'pinky_02': 1.5, 'index_03': 1.5, 'middle_03': 1.5, 'ring_03': 1.5, 'pinky_03': 1.5},
            {'spine_01': [('x', 5)], 'spine_02': [('x', 7)], 'spine_03': [('x', 9)], 'Head': [('x', -8)]})
    cloth, deep, bone = lin(0x3b4556), lin(0x161b25), lin(0xb9b59c); H = R['Head']; S = R['spine_03']; C = Creature(R)
    r = Body(R)  # sudario: torso, mangas anchas y capucha
    r.ell(S + V(0, .06, -.01), (.2, .17, .135), 'spine_03', cloth, .1); r.ell(R['spine_01'] + V(0, .06, 0), (.15, .2, .12), 'spine_01', cloth, .1); r.cap(S + V(0, .15, -.03), H + V(0, 0, -.02), .13, .11, 'neck_01', cloth, .08)
    for s, x in SIDES:
        a, e, h = R['upperarm_' + s], R['lowerarm_' + s], R['hand_' + s]; r.ell(a, (.1, .095, .095), 'upperarm_' + s, cloth, .08); r.cap(a, e, .075, .075, 'upperarm_' + s, cloth, .05)
        r.cap(e, h + V(x * -.01, -.03, 0), .072, .108, 'lowerarm_' + s, cloth, .05, (1, 1.35, 1)); r.cut(h + V(x * .07, -.03, 0), (.12, .085, .075), .02)
    r.ell(H + V(0, .095, -.02), (.125, .15, .14), 'Head', cloth, .06); r.cap(H + V(0, .2, -.05), H + V(0, .25, -.17), .06, .015, 'Head', cloth, .06); r.cut(H + V(0, .075, .11), (.078, .108, .13), .025)
    folds = lambda p: r(p) + .008 * np.sin(np.arctan2(p[:, 0], p[:, 2]) * 13 + p[:, 1] * 6) * step(1.62, 1.3, p[:, 1])
    C.add(folds, CLOTH, r, 3600, .014, detail=.01, paint=mottle(cloth, deep, f=5))
    y0 = R['spine_01'][1] + .04; tail = Body(R)
    tail.cap(V(0, y0, 0), V(0, y0 - .45, -.03), .17, .22, 'pelvis', cloth, .1)
    for s, x in SIDES: tail.cap(V(x * .1, y0 - .5, -.04), V(x * .16, .12, -.12), .16, .2, {'pelvis': .72, 'thigh_' + s: .28}, cloth, .1)
    def robe(p):
        t = np.clip((y0 - p[:, 1]) / (y0 - .04), 0, 1.2); q = p + np.c_[t * 0, t * 0, .16 * t * t].astype(F); a = np.arctan2(q[:, 0], q[:, 2]); rr = np.hypot(q[:, 0], q[:, 2] * 1.12)
        R0 = .14 + .2 * t ** .75 + .028 * t * np.sin(a * 7 + 1) + .016 * t * np.sin(a * 16 + p[:, 1] * 3); edge = .02 + .42 * np.abs(np.sin(a * 4.5 + .6)) ** 2 * .8 + .28 * NOISE(np.c_[a * 2, a * 0 + 3, a].astype(F), 3)
        return np.maximum(np.maximum(np.abs(rr - R0) - .011, p[:, 1] - y0), edge - p[:, 1]) * .7
    C.add(robe, CLOTH, tail, 3000, .017, ((-.45, 0, -.62), (.45, y0 + .02, .42)), paint=lambda v, n, c: mix(np.tile(cloth, (len(v), 1)), deep * .7, step(.95, .1, v[:, 1])) * (.75 + .5 * NOISE(v, 9))[:, None])
    k = Body(R)  # calavera y manos descarnadas
    k.ell(H + V(0, .1, .02), (.066, .076, .078), 'Head', bone); k.ell(H + V(0, .03, .062), (.042, .045, .038), 'Head', bone, .02)
    for x in (1, -1): k.cut(H + V(x * .029, .088, .092), (.021, .022, .03), .008)
    k.cut(H + V(0, .052, .103), (.009, .015, .016), .005)
    for s, x in SIDES:
        k.cap(R['lowerarm_' + s] * .4 + R['hand_' + s] * .6, R['hand_' + s], .019, .017, 'lowerarm_' + s, bone, .02)
        for finger in ('index', 'middle', 'ring', 'pinky', 'thumb'):
            q = [R[f'{finger}_0{i}_{s}'] for i in (1, 2, 3)]; q.append(q[2] + (q[2] - q[1]) * 1.6); k.cap(R['hand_' + s], q[0], .012, .012, 'hand_' + s, bone, .012)
            for i in range(3): k.cap(q[i], q[i + 1], .0125 - i * .002, .0105 - i * .0035, f'{finger}_0{i + 1}_{s}', bone, .003)
    C.add(k, BONE, k, 2400, .008, paint=mottle(bone, lin(0x6d6a58), f=14)); eyes(C, R, (.088, .083), .0115, lin(0x7dfff0), .029)
    chain = Body(R)
    for i in range(9):
        a = i / 9 * 6.283; chain.ell(S + V(np.sin(a) * .19, .1 - (np.cos(a) > 0) * .07 * np.cos(a), np.cos(a) * .15 - .01), (.02, .017, .017), 'spine_03', lin(0x6c6a62), .003)
    
    return C, CLIPS('Spell_Attack'), {'Walk': .7}


def skeleton_bones(R, b, bone, thick=1.):
    """Esqueleto humano: cráneo, costillas, columna y huesos largos."""
    H, S = R['Head'], R['spine_03']; t = thick
    b.ell(H + V(0, .11, -.005), (.072, .08, .09), 'Head', bone, .02); b.ell(H + V(0, .055, .06), (.048, .04, .034), 'Head', bone, .02); b.cap(H + V(-.05, .1, .072), H + V(.05, .1, .072), .013, .013, 'Head', bone, .015)
    for x in (1, -1):
        b.cut(H + V(x * .031, .079, .092), (.022, .02, .03), .007); b.cap(H + V(x * .05, .06, .065), H + V(x * .066, .07, .0), .011, .011, 'Head', bone, .008); b.cap(H + V(x * .058, .045, -.0), H + V(x * .046, -.012, .035), .012, .012, 'Head', bone, .01); b.cap(H + V(x * .046, -.012, .035), H + V(0, -.018, .082), .013, .015, 'Head', bone, .01)
    b.cut(H + V(0, .047, .098), (.009, .014, .016), .004); b.cut(H + V(0, .012, .1), (.04, .006, .03), .004)
    chain = [R['pelvis'] + V(0, .02, -.02), R['spine_01'] + V(0, 0, -.03), R['spine_02'] + V(0, 0, -.035), S + V(0, 0, -.045), S + V(0, .13, -.06), R['neck_01'] + V(0, .02, -.01), H + V(0, .04, -.01)]; owner = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'spine_03', 'neck_01']
    for i in range(6):
        for j in range(3): b.ell(chain[i] + (chain[i + 1] - chain[i]) * (j + .5) / 3, (.026 * t, .017, .026 * t), owner[i], bone, .012)
        b.cap(chain[i], chain[i + 1], .013 * t, .013 * t, owner[i], bone, .01)
    for i in range(6):  # costillas
        y = S[1] + .13 - i * .052; w = (.108, .135, .148, .15, .14, .122)[i]; bn = 'spine_03' if i < 4 else {'spine_03': .5, 'spine_02': .5}
        for x in (1, -1):
            arc = [V(x * w * np.sin(a), y - .035 * (1 - np.cos(a)) - .012 * a, S[2] - .045 + (.075 if i < 5 else .06) * (1 - np.cos(a)) * 1.35) for a in np.linspace(.12, 2.75 if i < 5 else 2.0, 7)]
            for a, c in zip(arc, arc[1:]): b.cap(a, c, .0115 * t, .0115 * t, bn, bone, .006, (1, .8, 1))
    b.cap(S + V(0, .12, .115), S + V(0, -.07, .135), .017, .013, 'spine_03', bone, .012, (1.5, 1, .8))
    for s, x in SIDES:
        P = lambda n: R[n + '_' + s]
        b.cap(S + V(x * .02, .15, .09), P('upperarm') + V(-x * .02, .02, .01), .013 * t, .015 * t, 'clavicle_' + s, bone, .01); b.ell(S + V(x * .11, .05, -.095), (.055, .075, .014), 'clavicle_' + s, bone, .015)
        def long(a, c, r, name): b.cap(a, c, r, r, name, bone, .012); b.ell(a + (c - a) * .04, (r * 1.75,) * 3, name, bone, .015); b.ell(c - (c - a) * .05, (r * 1.65,) * 3, name, bone, .015)
        long(P('upperarm'), P('lowerarm'), .0175 * t, 'upperarm_' + s); d = V(0, .013, .0) * t; long(P('lowerarm') + d, P('hand') + d * .6, .0105 * t, 'lowerarm_' + s); long(P('lowerarm') - d, P('hand') - d * .6, .0105 * t, 'lowerarm_' + s)
        for finger in ('index', 'middle', 'ring', 'pinky', 'thumb'):
            q = [R[f'{finger}_0{i}_{s}'] for i in (1, 2, 3)]; q.append(q[2] + (q[2] - q[1])); b.cap(P('hand'), q[0], .012 * t, .011 * t, 'hand_' + s, bone, .008)
            for i in range(3): b.cap(q[i], q[i + 1], .0125 * t, .0095 * t, f'{finger}_0{i + 1}_{s}', bone, .003)
        b.ell(P('thigh') + V(x * .015, .07, -.0), (.062, .07, .028), 'pelvis', bone, .02, [('y', x * 35)]); b.cap(P('thigh') + V(-x * .03, -.01, .05), V(0, P('thigh')[1] - .02, .055), .018, .016, 'pelvis', bone, .015)
        long(P('thigh'), P('calf'), .021 * t, 'thigh_' + s); b.ell(P('calf') + V(0, .01, .035), (.024, .028, .015), 'calf_' + s, bone, .01); long(P('calf') + V(0, 0, .006), P('foot') + V(0, .02, 0), .0165 * t, 'calf_' + s); b.cap(P('calf') + V(x * .024, -.03, -.01), P('foot') + V(x * .02, .02, -.01), .008, .008, 'calf_' + s, bone, .008)
        b.ell(P('foot') + V(0, -.045, -.03), (.024, .026, .036), 'foot_' + s, bone, .015)
        for dx in (-.03, -.012, .008, .027): b.cap(P('foot') + V(dx * .4, -.03, .0), P('ball') + V(dx, .0, .0), .012, .0105, 'foot_' + s, bone, .008); b.cap(P('ball') + V(dx, .0, 0), P('ball') + V(dx * 1.25, -.003, .065), .0105, .008, 'ball_' + s, bone, .004)
    return b


def blade(g, length, width, curve=0.):
    def f(p):
        t = np.clip((p[:, 2] - g[2] - .06) / length, 0, 1); w = width * (1 - .25 * t) * np.where(t > .82, np.sqrt(np.clip((1 - t) / .18, 0, 1)), 1) + .002; y = p[:, 1] - g[1] - curve * t * t
        notch = .016 * step(.72, .8, NOISE(np.c_[p[:, 2] * 0, p[:, 2], p[:, 2] * 0 + 2].astype(F), 14))
        return np.maximum.reduce([np.abs(y) - w + notch, np.abs(p[:, 0] - g[0]) - np.maximum(.0135 * (1 - (np.abs(y) / (w + .001)) ** 2), .0025), g[2] + .05 - p[:, 2], p[:, 2] - g[2] - .06 - length]) * .8
    return f


def stalker():
    R = Rig(HERO, {'Head': 1.05}, {'spine_01': [('x', 6)], 'spine_02': [('x', 8)], 'spine_03': [('x', 10)], 'Head': [('x', -14)]})
    bone, old, rag, leather = lin(0xc6bb98), lin(0x6e6346), lin(0x4a4335), lin(0x3b2a1d); H, S = R['Head'], R['spine_03']
    b = skeleton_bones(R, Body(R), bone); C = Creature(R).add(b, BONE, b, 7600, .0085, detail=.006, paint=mottle(bone, old, f=9, cut=.55), soft=.012)
    eyes(C, R, (.08, .08), .0105, lin(0x6affd8), .031)
    hood = Body(R); hood.ell(H + V(0, .115, -.025), (.108, .118, .122), 'Head', rag, .05); hood.cap(H + V(0, .19, -.06), H + V(0, .19, -.18), .05, .01, 'Head', rag, .05); hood.cap(H + V(0, .02, -.04), S + V(0, .16, -.03), .1, .15, {'neck_01': .5, 'spine_03': .5}, rag, .07, (1.15, 1, 1)); hood.ell(S + V(0, .13, .0), (.2, .07, .13), 'spine_03', rag, .06)
    for s, x in SIDES: hood.ell(R['upperarm_' + s] + V(-x * .02, .03, 0), (.085, .045, .08), {'clavicle_' + s: .6, 'upperarm_' + s: .4}, rag, .05)
    edge = lambda p: S[1] + .06 + .08 * NOISE(np.c_[np.arctan2(p[:, 0], p[:, 2]) * 2, p[:, 0] * 0, p[:, 0] * 0].astype(F), 4) - .1 * np.abs(np.sin(np.arctan2(p[:, 0], p[:, 2]) * 3.5)) - p[:, 1]
    face = lambda p: -(np.linalg.norm((p - (H + V(0, .06, .13))) / V(.078, .12, .16), axis=1) - 1) * .08
    C.add(lambda p: np.maximum.reduce([np.abs(hood(p)) - .008, edge(p), face(p)]) * .8, CLOTH, hood, 2300, .012, detail=.008, paint=mottle(rag, lin(0x262219), f=7))
    f, src, lim = skirt(R, rag, 'pelvis', .52, .135, .2, 3, .2, 4); C.add(f, CLOTH, src, 1300, .014, lim, paint=mottle(rag, lin(0x262219), f=8))
    hips = Body(R).ell(R['pelvis'] + V(0, .04, 0), (.145, .1, .115), 'pelvis', leather); C.add(shell(hips, .008, box(R['pelvis'] + V(0, .045, 0), (.3, .028, .3))), CLOTH, hips, 300, .012, color=leather)
    for s, x in SIDES:
        a, c = R['lowerarm_' + s], R['hand_' + s]; w = Body(R).cap(a * .45 + c * .55, a * .1 + c * .9, .036, .031, 'lowerarm_' + s, leather); C.add(w, CLOTH, w, 180, .01, detail=.012)
    g = grip(R); weapon(C, R, [(blade(g, .56, .026, .07), METAL, lin(0x7d7a70), g + V(-.03, -.05, .02), g + V(.03, .13, .66)), (union(Body(R).cap(g + V(0, 0, -.1), g + V(0, 0, .06), .016, .016, 'hand_r', (1, 1, 1)), box(g + V(0, 0, .055), (.012, .05, .01), .006)), CLOTH, lin(0x4a3524), g - V(.05, .09, .14), g + V(.05, .09, .1))], 300, .0085)
    return C, CLIPS('Dagger_Attack'), None


def plates(C, R, body, steel, trim, heavy=1., faces=1.):
    """Armadura de placas ajustada al volumen del cuerpo."""
    S, n = R['spine_03'], lambda k: int(k * faces)
    torso = lambda p: np.maximum.reduce([np.abs(p[:, 0]) - .19 * heavy, p[:, 1] - S[1] - .2 + p[:, 0] ** 2 * 1.1, R['spine_02'][1] - .035 - p[:, 1]])
    ridge = lambda p: body(p) - .021 - .014 * step(.03, .0, np.abs(p[:, 0])) * (p[:, 2] > 0)
    C.add(lambda p: np.maximum(ridge(p), torso(p)), METAL, body, n(1500), .0125, color=steel)
    for i in range(3):  # faldar de lamas
        y = R['spine_02'][1] - .05 - i * .058; C.add(shell(body, .02 + i * .007, lambda p, y=y: np.maximum(np.abs(p[:, 1] - y) - .032, np.abs(p[:, 0]) - .3)), METAL, body, n(420), .012, ((-.32, y - .07, -.28), (.32, y + .07, .3)), color=steel * (.92 - i * .1))
    C.add(shell(body, .032, box(R['pelvis'] + V(0, .045, 0), (.3, .02, .3))), METAL, body, n(320), .012, color=trim)
    for s, x in SIDES:
        P = lambda k: R[k + '_' + s]
        for i in range(3):  # hombreras solapadas
            q = Body(R).ell(P('upperarm') + V(x * (-.005 + i * .04), .045 - i * .032, 0), (.125 * heavy - i * .012, .088 * heavy, .13 * heavy - i * .012), {'upperarm_' + s: .5 + i * .2, 'clavicle_' + s: .5 - i * .2}, steel)
            low = P('upperarm')[1] - .0 - i * .045; C.add(lambda p, q=q, low=low: np.maximum(np.maximum(q(p), -(q(p) + .017)), low - p[:, 1]), METAL, q, n(380), .012, color=trim if i == 0 else steel * (1 - i * .08))
        for a, c, k, name in ((P('lowerarm'), P('hand'), .021, 'lowerarm'), (P('calf'), P('foot'), .021, 'calf')):
            mid = a * .46 + c * .54; leg = name == 'calf'; half = np.abs(c - a) * .39 + V(.076 if leg else .2, .2, .2) * (np.abs(c - a) < .1)
            C.add(shell(body, k * heavy, box(mid, half)), METAL, body, n(420), .0115, (mid - half - .03, mid + half + .03), color=steel, bone=name + '_' + s)
        kn = P('calf'); q = Body(R).ell(kn + V(0, .015, .045), (.06 * heavy, .07, .05), 'calf_' + s, trim); C.add(q, METAL, q, n(170), .012)
        el = P('lowerarm'); q = Body(R).ell(el + V(0, 0, -.03), (.055 * heavy, .05 * heavy, .045 * heavy), 'lowerarm_' + s, trim); C.add(q, METAL, q, n(150), .012)
        mid = P('thigh') * .5 + P('calf') * .5; C.add(shell(body, .02, lambda p, mid=mid, x=x: np.maximum(np.maximum(np.abs(p[:, 1] - mid[1]) - .15, -(p[:, 2] - mid[2] + .02)), np.abs(p[:, 0] - mid[0] - x * .02) - .105)), METAL, body, n(320), .012, (mid - .22, mid + .22), color=steel * .95)
        a, c = P('foot'), P('ball'); C.add(shell(body, .015, box((a + c) / 2 + V(x * .01, .015, .035), (.07, .06, .16))), METAL, body, n(260), .012, (a - .16, c + .17), color=steel * .9, bone='foot_' + s)


def helm(C, R, steel, trim, horns=True, glow=0x59ffe2):
    H = R['Head']; h = Body(R); h.ell(H + V(0, .1, 0), (.105, .13, .125), 'Head', steel, .03); h.cap(H + V(0, .06, .04), H + V(0, -.035, .075), .085, .035, 'Head', steel, .05)
    slot = lambda p: -np.maximum.reduce([np.abs(p[:, 1] - H[1] - .1 + np.abs(p[:, 0]) * -.22) - .0135, np.abs(p[:, 0]) - .082, H[2] + .04 - p[:, 2]])
    breath = lambda p: -np.maximum.reduce([np.abs(np.abs(p[:, 0]) - .028) - .006, np.abs(p[:, 1] - H[1] - .02) - .035, H[2] + .06 - p[:, 2]])
    C.add(lambda p: np.maximum.reduce([h(p), -(h(p) + .03), slot(p), breath(p), H[1] - .045 - p[:, 1]]), METAL, h, 1400, .0095)
    v = Body(R).ell(H + V(0, .09, 0), (.08, .1, .09), 'Head', (.004, .004, .006)); C.add(v, CLOTH, v, 160, .02)
    crest = Body(R); crest.cap(H + V(0, .12, .128), H + V(0, .235, .03), .014, .018, 'Head', trim, .02); crest.cap(H + V(0, .235, .03), H + V(0, .2, -.09), .018, .012, 'Head', trim, .02); crest.cap(H + V(0, .115, .13), H + V(0, -.03, .125), .012, .01, 'Head', trim, .02)
    if horns:
        for x in (1, -1): horn(crest, [H + V(x * .09, .15, 0), H + V(x * .165, .18, -.01), H + V(x * .21, .27, .01), H + V(x * .2, .37, .05)], .029, 'Head', trim, .015)
    C.add(crest, METAL, crest, 700, .009); eyes(C, R, (.112, .088), .0115, lin(glow), .036, 12)


def knight():
    R = Rig(HERO, {'clavicle': 1.1, 'upperarm': 1.06}, {'spine_02': [('x', 3)], 'spine_03': [('x', 4)], 'Head': [('x', -4)]})
    steel, trim, under = lin(0x5a6068), lin(0x8a7650), lin(0x1b1b20); b = limbs(Body(R), R, under, 1.08, 1.25, under, foot=1.15); C = Creature(R)
    b.cap(R['neck_01'], R['Head'] + V(0, .02, 0), .07, .07, 'neck_01', under); C.add(b, CLOTH, b, 3000, .0165, detail=.008)
    collar = Body(R).ell(R['neck_01'] + V(0, .0, .01), (.125, .07, .115), {'neck_01': .5, 'spine_03': .5}, steel); C.add(lambda p: np.maximum(np.maximum(collar(p), -(collar(p) + .02)), p[:, 1] - R['neck_01'][1] - .045), METAL, collar, 420, .011)
    rust = lambda s: s
    plates(C, R, b, steel, trim); helm(C, R, steel, trim)
    f, src, lim = cape(R, lin(0x4a1a20), .3, 1.28); C.add(f, CLOTH, src, 1500, .017, lim, paint=mottle(lin(0x4a1a20), lin(0x1f0c10), f=6))
    f, src, lim = skirt(R, lin(0x3a1a1e), 'pelvis', .42, .185, .24, 5, .16, 4); C.add(f, CLOTH, src, 900, .017, lim, paint=mottle(lin(0x3a1a1e), lin(0x1a0c0f), f=7))
    gem = Body(R).ell(R['spine_03'] + V(0, .05, .17), (.02, .032, .014), 'spine_03', lin(0x59ffe2)); C.add(gem, GLOW, gem, 90, .007)
    g = grip(R); weapon(C, R, [(blade(g, .95, .038), METAL, lin(0x9a9fa4), g + V(-.03, -.06, .02), g + V(.03, .06, 1.05)), (union(Body(R).cap(g + V(0, 0, -.17), g + V(0, 0, .06), .017, .017, 'hand_r', (1, 1, 1)), Body(R).cap(g + V(0, -.13, .07), g + V(0, .13, .07), .017, .012, 'hand_r', (1, 1, 1)), Body(R).ell(g + V(0, 0, -.18), (.028, .028, .028), 'hand_r', (1, 1, 1))), METAL, trim, g - V(.05, .16, .23), g + V(.05, .16, .11))], 420, .01)
    return C, CLIPS('Sword_Attack'), None


def warden():
    R = Rig(HERO, {'clavicle': 1.35, 'upperarm': 1.32, 'lowerarm': 1.12, 'hand': 1.12, 'thigh': 1.4, 'calf': .9, 'foot': .9, 'Head': .6},
            {'spine_01': [('x', 7)], 'spine_02': [('x', 8)], 'spine_03': [('x', 9)], 'neck_01': [('x', -6)], 'Head': [('x', -14)]})
    bone, old, iron, trim = lin(0xb5a684), lin(0x5f5439), lin(0x4b4743), lin(0x7c6a47); H, S = R['Head'], R['spine_03']
    b = skeleton_bones(R, Body(R), bone, 1.75); 
    for i in range(6): b.cap(S + V(0, .16 - i * .085, -.08), S + V(0, .25 - i * .09, -.2 + abs(i - 1) * .012), .034, .006, 'spine_03' if i < 4 else 'spine_02', bone, .015, (.7, 1, 1))
    C = Creature(R).add(b, BONE, b, 7400, .0105, detail=.01, paint=mottle(bone, old, f=7, cut=.52), soft=.015); eyes(C, R, (.08, .082), .0125, lin(0xffa53a), .031, 8)
    vol = limbs(Body(R), R, iron, 1.42, 1.3, iron, foot=1.2)  # volumen invisible que da forma a las placas
    for s, x in SIDES:
        P = lambda k: R[k + '_' + s]; a = P('upperarm')
        q = Body(R).ell(a + V(x * .02, .05, 0), (.185, .135, .175), {'upperarm_' + s: .5, 'clavicle_' + s: .5}, iron); C.add(lambda p, q=q, a=a: np.maximum(np.maximum(q(p), -(q(p) + .024)), a[1] - .035 - p[:, 1]), METAL, q, 620, .013, detail=.012)
        sp = Body(R)
        for dx, dz in ((.0, .08), (.07, 0), (.0, -.08)): sp.cap(a + V(x * (.02 + dx), .15, dz), a + V(x * (.05 + dx * 2.1), .31, dz * 1.7), .032, .003, {'upperarm_' + s: .5, 'clavicle_' + s: .5}, bone, .004)
        C.add(sp, BONE, sp, 300, .01)
        for u, w, faces in (('lowerarm', 'hand', 420), ('calf', 'foot', 420)):
            mid = P(u) * .45 + P(w) * .55; half = np.abs(P(w) - P(u)) * .36 + V(.115 if u == 'calf' else .2, .2, .2) * (np.abs(P(w) - P(u)) < .1); C.add(shell(vol, .008, box(mid, half)), METAL, vol, faces, .013, (mid - half - .03, mid + half + .03), color=iron, bone=u + '_' + s)
    belt = shell(vol, .012, box(R['pelvis'] + V(0, .05, 0), (.4, .045, .4))); C.add(belt, METAL, vol, 420, .014, color=trim)
    f, src, lim = skirt(R, lin(0x4d3524), 'pelvis', .5, .25, .31, 7, .17, 5); C.add(f, CLOTH, src, 1200, .017, lim, paint=mottle(lin(0x4d3524), lin(0x241910), f=7))
    crown = Body(R)
    for x in (1, -1): horn(crown, [H + V(x * .062, .14, -.01), H + V(x * .15, .175, -.03), H + V(x * .23, .15, .03), H + V(x * .27, .2, .12)], .032, 'Head', bone, .015)
    C.add(crown, BONE, crown, 420, .01, paint=mottle(bone, old, f=9))
    g = grip(R); m = g + V(0, 0, .74); head = Body(R).ell(m, (.1, .1, .115), 'hand_r', iron, .01)
    for i in range(10):
        y = 1 - 2 * (i + .5) / 10; r = np.sqrt(1 - y * y); d = V(np.cos(i * 2.4) * r, np.sin(i * 2.4) * r, y); head.cap(m + d * .08, m + d * .18, .026, .004, 'hand_r', iron, .006)
    weapon(C, R, [(Body(R).cap(g + V(0, 0, -.25), m, .022, .028, 'hand_r', (1, 1, 1)), CLOTH, lin(0x3e2d20), g - V(.06, .06, .3), m + .06), (head, METAL, iron * 1.25, m - .21, m + .21)], 640, .012)
    return C, CLIPS('Heavy_Attack'), {'Walk': .9}


ALL = {'orc': orc, 'troll': troll, 'demon': demon, 'wraith': wraith, 'stalker': stalker, 'knight': knight, 'warden': warden}
if __name__ == '__main__':
    out = os.path.join(ROOT, 'monsters'); os.makedirs(out, exist_ok=True)
    for name in sys.argv[1:] or ALL:
        creature, clips, speed = ALL[name](); creature.export(os.path.join(out, name + '.glb'), clips, name, speed)
