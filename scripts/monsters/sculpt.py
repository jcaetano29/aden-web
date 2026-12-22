"""Escultor de criaturas para Aden.

Modela cuerpos con campos de distancia (SDF) sobre el esqueleto de los héroes,
los convierte en malla, calcula pesos de piel, color y oclusión, y exporta un GLB
con las mismas animaciones. Todo es geometría original del proyecto.
"""
import json, math, struct
import numpy as np
import fast_simplification
from scipy.ndimage import map_coordinates
from skimage.measure import marching_cubes

SKIN, CLOTH, BONE, METAL, GLOW = 0, 1, 2, 3, 4
F = np.float32


# ── Esqueleto ───────────────────────────────────────────────────────────────
def quat_matrix(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def quat_mul(a, b):
    ax, ay, az, aw = np.moveaxis(np.asarray(a), -1, 0); bx, by, bz, bw = np.moveaxis(np.asarray(b), -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
                     aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)


def axis_quat(axis, degrees):
    a = np.array({'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}[axis], float); h = math.radians(degrees) / 2
    return np.array([*(a * math.sin(h)), math.cos(h)])


class Rig:
    """Copia del esqueleto del héroe con proporciones y postura propias."""

    def __init__(self, path, lengths=None, posture=None):
        raw = open(path, 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]
        self.json = json.loads(raw[20:20 + n]); self.bin = raw[28 + n:]
        nodes = self.json['nodes']; joints = self.json['skins'][0]['joints']
        parent = {c: i for i, node in enumerate(nodes) for c in node.get('children', [])}
        drop = lambda name: 'leaf' in name
        order = []
        def walk(i):
            if i in joints and not drop(nodes[i]['name']): order.append(i)
            for c in nodes[i].get('children', []): walk(c)
        walk(next(i for i in joints if parent.get(i) not in joints))
        self.nodes, self.order = nodes, order
        self.names = [nodes[i]['name'] for i in order]
        self.index = {name: i for i, name in enumerate(self.names)}
        self.parent = [order.index(parent[i]) if parent.get(i) in order else -1 for i in order]
        self.lengths = {}
        for key, value in (lengths or {}).items():
            for name in ([key] if key in self.index else [key + '_l', key + '_r']): self.lengths[name] = value
        self.rot = [np.array(nodes[i].get('rotation', [0, 0, 0, 1]), float) for i in order]
        self.pos = [np.array(nodes[i].get('translation', [0, 0, 0]), float) * self.lengths.get(nodes[i]['name'], 1) for i in order]
        self.wrot, self.world = [], []
        # Nodo Armature por encima de la raíz.
        top = parent.get(order[0]); base = np.array(nodes[top].get('rotation', [0, 0, 0, 1]), float) if top is not None else np.array([0, 0, 0, 1.])
        self.base = base
        for i in range(len(order)):
            p = self.parent[i]
            r, t = (self.wrot[p], self.world[p]) if p >= 0 else (base, np.zeros(3))
            self.world.append(t + quat_matrix(r) @ self.pos[i]); self.wrot.append(quat_mul(r, self.rot[i]))
        # Apoya los pies: la altura de la pelvis sigue al largo de las piernas.
        hero = 0.086
        self.drop = self.world[self.index['foot_l']][1] - hero
        self.world = [w - np.array([0, self.drop, 0]) if i else w for i, w in enumerate(self.world)]
        pelvis = self.index['pelvis']; r = self.wrot[self.parent[pelvis]]
        self.lift = quat_matrix(r).T @ np.array([0, -self.drop, 0]); self.pos[pelvis] = self.pos[pelvis] + self.lift
        self.posture = {}
        for name, turns in (posture or {}).items():
            q = np.array([0, 0, 0, 1.])
            for axis, degrees in turns: q = quat_mul(q, axis_quat(axis, degrees))
            i = self.index[name]; r = self.wrot[self.parent[i]]; inv = r * np.array([-1, -1, -1, 1])
            self.posture[name] = quat_mul(quat_mul(inv, q), r)

    def __getitem__(self, name): return self.world[self.index[name]]

    def accessor(self, i):
        a = self.json['accessors'][i]; v = self.json['bufferViews'][a['bufferView']]
        n = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
        return np.frombuffer(self.bin, '<f4', a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)

    def clips(self, mapping, speed=None):
        out = []
        for name, source in mapping.items():
            anim = next(a for a in self.json['animations'] if a['name'] == source); tracks = []; rate = (speed or {}).get(name, 1)
            for ch in anim['channels']:
                node = self.nodes[ch['target']['node']]['name']; path = ch['target']['path']
                if node not in self.index or path == 'scale': continue
                s = anim['samplers'][ch['sampler']]; t = self.accessor(s['input'])[:, 0]; v = self.accessor(s['output']).astype(float)
                if path == 'rotation':
                    if node in self.posture: v = quat_mul(np.broadcast_to(self.posture[node], v.shape), v)
                else:
                    if node == 'pelvis':
                        rest = np.array(self.nodes[self.order[self.index['pelvis']]].get('translation'), float)
                        v = v + self.lift
                    else: v = v * self.lengths.get(node, 1)
                keep = np.unique(np.r_[np.arange(0, len(t), 2), len(t) - 1]); t, v = t[keep] / rate, v[keep]
                if np.ptp(v, 0).max() < 1e-4: t, v = t[:1], v[:1]
                if path == 'translation' and node not in ('pelvis', 'root') and len(t) == 1: continue
                tracks.append((node, path, t.astype(F), v.astype(F)))
            out.append((name, tracks))
        return out


# ── Campos de distancia ─────────────────────────────────────────────────────
def noise3(seed, n=32):
    rng = np.random.default_rng(seed); g = rng.random((n, n, n)).astype(F)
    return lambda p, f: map_coordinates(g, ((p * f) % n).T, order=1, mode='grid-wrap')


NOISE = noise3(7)
def fbm(p, f): return NOISE(p, f) * .55 + NOISE(p + 3.7, f * 2.1) * .3 + NOISE(p + 9.1, f * 4.3) * .15


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * .25


class Body:
    """Unión suave de primitivas; cada una pertenece a un hueso y tiene color."""

    def __init__(self, rig): self.rig, self.prims, self.cuts = rig, [], []

    def cap(self, a, b, ra, rb, bone, color, k=.06, flat=None):
        self.prims.append(('cap', np.array(a, F), np.array(b, F), ra, rb, bone, np.array(color, F), k, flat)); return self

    def ell(self, c, r, bone, color, k=.06, turn=None):
        m = np.eye(3)
        if turn:
            for axis, d in turn: m = m @ quat_matrix(axis_quat(axis, d))
        self.prims.append(('ell', np.array(c, F), np.array(r, F), m.astype(F), None, bone, np.array(color, F), k, None)); return self

    def cut(self, c, r, k=.02): self.cuts.append((np.array(c, F), np.array(r, F), k)); return self

    @staticmethod
    def one(pr, p):
        if pr[0] == 'cap':
            _, a, b, ra, rb, *_ = pr; flat = pr[8]; ba = b - a; pa = p - a
            h = np.clip(pa @ ba / max(ba @ ba, 1e-9), 0, 1); d = pa - h[:, None] * ba
            if flat is not None: d = d / np.array(flat, F)
            return np.linalg.norm(d, axis=1) - (ra + (rb - ra) * h)
        _, c, r, m, *_ = pr; q = (p - c) @ m; k0 = np.linalg.norm(q / r, axis=1); k1 = np.linalg.norm(q / (r * r), axis=1)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-6)

    def __call__(self, p):
        d = np.full(len(p), 9, F)
        for pr in self.prims: d = smin(d, self.one(pr, p), pr[7])
        for c, r, k in self.cuts:
            q = p - c; k0 = np.linalg.norm(q / r, axis=1); k1 = np.linalg.norm(q / (r * r), axis=1)
            d = -smin(-d, k0 * (k0 - 1) / np.maximum(k1, 1e-6), k)
        return d

    def attributes(self, p, soft=.03):
        D = np.stack([self.one(pr, p) for pr in self.prims], 1); w = np.exp(-(D - D.min(1, keepdims=True)) / soft)
        w /= w.sum(1, keepdims=True); color = w @ np.stack([pr[6] for pr in self.prims])
        bones = np.zeros((len(p), len(self.rig.names)), F)
        for i, pr in enumerate(self.prims):
            for name, share in (pr[5].items() if isinstance(pr[5], dict) else [(pr[5], 1)]): bones[:, self.rig.index[name]] += w[:, i] * share
        return color, bones


def box(c, r, round=.01):
    c, r = np.array(c, F), np.array(r, F)
    def f(p):
        q = np.abs(p - c) - r
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - round
    return f


# ── Malla ───────────────────────────────────────────────────────────────────
class Creature:
    def __init__(self, rig): self.rig, self.parts = rig, []

    def add(self, field, material, source, faces, cell=.016, bounds=None, color=None, detail=0, paint=None, bone=None, soft=.03, glow=0):
        """`source` aporta pesos y color; `bone` ata la pieza rígida a un hueso."""
        lo, hi = (np.array(b, float) for b in bounds) if bounds else self.extent(source)
        n = np.ceil((hi - lo) / cell).astype(int) + 1
        axes = [lo[i] + np.arange(n[i]) * cell for i in range(3)]
        full = (lambda p: field(p) - detail * (fbm(p, 9) - .5)) if detail else field
        volume = np.empty(n, F)
        yz = np.stack(np.meshgrid(axes[1], axes[2], indexing='ij'), -1).reshape(-1, 2)
        for start in range(0, n[0], 8):
            xs = axes[0][start:start + 8]
            p = np.concatenate([np.repeat(xs, len(yz))[:, None], np.tile(yz, (len(xs), 1))], 1).astype(F)
            volume[start:start + 8] = full(p).reshape(len(xs), n[1], n[2])
        if volume.min() > 0: raise ValueError('pieza vacía')
        volume = np.pad(volume, 1, constant_values=1)
        v, f, _, _ = marching_cubes(volume, 0); v = ((v - 1) * cell + lo).astype(F); f = f[:, ::-1]
        if len(f) > faces: v, f = fast_simplification.simplify(v, f.astype(np.int32), 1 - faces / len(f), agg=4)
        v = np.asarray(v, F)
        grad = lambda q, e=.004: np.stack([full(q + np.eye(3, dtype=F)[i] * e) - full(q - np.eye(3, dtype=F)[i] * e) for i in range(3)], 1) / (2 * e)
        for _ in range(2):
            g = grad(v); v = v - np.clip(full(v), -.01, .01)[:, None] * g / np.maximum((g * g).sum(1, keepdims=True), .05)
        normal = grad(v, .006); normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-6)
        a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
        if (np.cross(b - a, c - a) * normal[f[:, 0]]).sum() < 0: f = f[:, ::-1]
        base, bones = source.attributes(v, soft)
        if color is not None: base = np.tile(np.array(color, F), (len(v), 1))
        if bone:
            bones = np.zeros_like(bones); bones[:, self.rig.index[bone]] = 1
        if paint is not None: base = paint(v, normal, base)
        self.parts.append(dict(v=v, f=f, n=normal, c=base, w=bones, m=material, field=full, glow=glow))
        return self

    def extent(self, source):
        lo, hi = np.full(3, 9.), np.full(3, -9.)
        for pr in source.prims:
            pts = [(pr[1], pr[3]), (pr[2], pr[4])] if pr[0] == 'cap' else [(pr[1], float(max(pr[2])))]
            for c, r in pts: lo, hi = np.minimum(lo, c - r), np.maximum(hi, c + r)
        return lo - .07, hi + .07

    def merged(self):
        everything = [p['field'] for p in self.parts]
        def scene(q):
            d = np.full(len(q), 9, F)
            for f in everything: d = np.minimum(d, f(q))
            return d
        out = {k: [] for k in 'vnfcwm'}; offset = 0
        for p in self.parts:
            # Oclusión horneada: cuánto espacio libre hay siguiendo la normal.
            ao = np.zeros(len(p['v']), F)
            for h, s in ((.02, 1), (.05, .8), (.11, .6), (.2, .4)): ao += s * np.clip(h - scene(p['v'] + p['n'] * h), 0, h) / h
            shade = np.clip(1 - ao * .36, .22, 1)[:, None] if p['m'] != GLOW else 1
            out['v'].append(p['v']); out['n'].append(p['n']); out['f'].append(p['f'] + offset); offset += len(p['v'])
            out['c'].append(np.clip(p['c'] * shade, 0, 1)); out['w'].append(p['w']); out['m'].append(np.full(len(p['v']), p['m']))
        return {k: np.concatenate(v) for k, v in out.items()}

    def export(self, path, clips, name, speed=None):
        g = self.merged(); rig = self.rig; count = len(g['v'])
        top = np.argsort(-g['w'], 1)[:, :4]; weight = np.take_along_axis(g['w'], top, 1); weight /= weight.sum(1, keepdims=True)
        weight = np.round(weight * 255).astype(int); weight[:, 0] += 255 - weight.sum(1)
        blob, views, accessors = bytearray(), [], []
        def put(array, kind, component, normalized=False, target=None, bounds=False):
            while len(blob) % 4: blob.append(0)
            views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': array.nbytes, **({'target': target} if target else {})}); blob.extend(array.tobytes())
            a = {'bufferView': len(views) - 1, 'componentType': component, 'count': len(array), 'type': kind}
            if normalized: a['normalized'] = True
            if bounds: a['min'] = np.atleast_1d(array.min(0)).tolist(); a['max'] = np.atleast_1d(array.max(0)).tolist()
            accessors.append(a); return len(accessors) - 1
        color = np.c_[np.round(np.clip(g['c'], 0, 1) * 255), np.full(count, 255)].astype(np.uint8)
        finish = np.zeros((count, 2), F); finish[:, 0] = g['m']
        attributes = {'POSITION': put(g['v'].astype(F), 'VEC3', 5126, target=34962, bounds=True), 'NORMAL': put(g['n'].astype(F), 'VEC3', 5126, target=34962),
                      'COLOR_0': put(color, 'VEC4', 5121, True, 34962), 'TEXCOORD_0': put(finish, 'VEC2', 5126, target=34962),
                      'JOINTS_0': put(top.astype(np.uint8), 'VEC4', 5121, target=34962), 'WEIGHTS_0': put(weight.astype(np.uint8), 'VEC4', 5121, True, 34962)}
        index = put(g['f'].astype(np.uint16 if count < 65535 else np.uint32).reshape(-1), 'SCALAR', 5123 if count < 65535 else 5125, target=34963)
        nodes = []
        for i, bone in enumerate(rig.names):
            node = {'name': bone, 'rotation': [float(x) for x in rig.rot[i]], 'translation': [float(x) for x in rig.pos[i]]}
            kids = [j for j, p in enumerate(rig.parent) if p == i]
            if kids: node['children'] = kids
            nodes.append(node)
        inverse = []
        for i in range(len(rig.names)):
            m = np.eye(4); m[:3, :3] = quat_matrix(rig.wrot[i]); m[:3, 3] = rig.world[i]; inverse.append(np.linalg.inv(m).T.reshape(-1))
        ibm = put(np.array(inverse, F), 'MAT4', 5126)
        mesh_node = len(nodes); nodes.append({'name': name, 'mesh': 0, 'skin': 0})
        armature = len(nodes); nodes.append({'name': 'Armature', 'rotation': [float(x) for x in rig.base], 'children': [0]})
        animations, times = [], {}
        for clip, tracks in rig.clips(clips, speed):
            samplers, channels = [], []
            for node, where, t, v in tracks:
                key = t.tobytes()
                if key not in times: times[key] = put(t, 'SCALAR', 5126, bounds=True)
                if where == 'rotation': value = put(np.round(np.clip(v, -1, 1) * 32767).astype(np.int16), 'VEC4', 5122, True)
                else: value = put(v, 'VEC3', 5126)
                samplers.append({'input': times[key], 'output': value, 'interpolation': 'LINEAR'})
                channels.append({'sampler': len(samplers) - 1, 'target': {'node': rig.index[node], 'path': where}})
            animations.append({'name': clip, 'samplers': samplers, 'channels': channels})
        while len(blob) % 4: blob.append(0)
        doc = {'asset': {'version': '2.0', 'generator': 'Aden scripts/monsters', 'extras': {'license': 'Original del proyecto; animaciones Quaternius CC0-1.0'}},
               'scene': 0, 'scenes': [{'nodes': [armature, mesh_node]}], 'nodes': nodes,
               'meshes': [{'name': name, 'primitives': [{'attributes': attributes, 'indices': index, 'material': 0}]}],
               'materials': [{'name': 'sculpted', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .85}}],
               'skins': [{'joints': list(range(len(rig.names))), 'inverseBindMatrices': ibm, 'skeleton': 0}],
               'animations': animations, 'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
        text = json.dumps(doc, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4)
        with open(path, 'wb') as out:
            out.write(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(blob)))
            out.write(struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
        print(f'{name}: {len(g["f"])} triángulos, {count} vértices, {(28 + len(text) + len(blob)) / 1024:.0f} KB')
