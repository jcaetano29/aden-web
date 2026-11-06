import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

interface Flow {
  root: THREE.Group;
  drops: THREE.Points;
  ripples: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[];
}

/** Local decorative effects: pooled buffers, no lights, physics or ground/picking surfaces. */
export class WorldAtmosphere {
  private time = 0;
  private readonly fountains: Flow[] = [];
  private readonly chimneys: THREE.Points[] = [];
  private readonly softMap: THREE.DataTexture;
  private readonly smokeMaterial: THREE.PointsMaterial;

  constructor() {
    // A soft billboard, generated once; also works in headless tests without Canvas.
    const size = 32, pixels = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const r = Math.hypot((x + .5) / size * 2 - 1, (y + .5) / size * 2 - 1);
      pixels[i] = pixels[i + 1] = pixels[i + 2] = 255;
      pixels[i + 3] = Math.round(Math.max(0, 1 - r) ** 2 * 255);
    }
    this.softMap = new THREE.DataTexture(pixels, size, size);
    this.softMap.needsUpdate = true;
    this.smokeMaterial = new THREE.PointsMaterial({ color: 0xc9c8bd, map: this.softMap,
      size: 2.1, transparent: true, opacity: .13, depthWrite: false });
  }

  addChimney(house: THREE.Group, x: number, y: number, z: number, mapId = 'pueblo'): void {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 3), 3));
    const wisps = new THREE.Points(geometry, this.smokeMaterial);
    wisps.name = 'chimney-wisps';
    wisps.userData.mapId = mapId;
    wisps.position.set(x, y, z);
    wisps.frustumCulled = false;
    house.add(wisps);
    this.chimneys.push(wisps);
    this.updateSmoke(wisps, this.chimneys.length * .71);
  }

  addFountain(root: THREE.Group): void {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(168 * 3), 3));
    const drops = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xd7f1eb,
      size: .15, map: this.softMap, transparent: true, opacity: .9, depthWrite: false }));
    drops.name = 'fountain-droplets'; drops.frustumCulled = false;
    root.add(drops);

    // Continuous thin streams keep the fountain readable at the normal play camera.
    const tubes: THREE.BufferGeometry[] = [];
    for (let stream = 0; stream < 14; stream++) {
      const top = stream >= 8, angle = stream / (top ? 6 : 8) * Math.PI * 2;
      const radius0 = top ? 0 : 1.13, radius1 = top ? .7 : 2.22;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(Math.cos(angle) * radius0, top ? 3.2 : 2.91, Math.sin(angle) * radius0),
        new THREE.Vector3(Math.cos(angle) * (top ? .4 : 1.85), top ? 4.25 : 2.95, Math.sin(angle) * (top ? .4 : 1.85)),
        new THREE.Vector3(Math.cos(angle) * radius1, top ? 2.92 : 1.07, Math.sin(angle) * radius1),
      );
      tubes.push(new THREE.TubeGeometry(curve, 12, top ? .025 : .035, 5, false));
    }
    const merged = mergeGeometries(tubes)!;
    tubes.forEach(tube => tube.dispose());
    const streams = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color: 0xc4e3dd,
      roughness: .14, metalness: .12, transparent: true, opacity: .52, depthWrite: false }));
    streams.name = 'fountain-streams'; streams.userData.noCastShadow = true;
    root.add(streams);

    const ring = new THREE.RingGeometry(.975, 1, 48);
    const ripples: Flow['ripples'] = [];
    for (let i = 0; i < 5; i++) {
      const mesh = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: 0xd3e9db,
        transparent: true, opacity: .12, depthWrite: false, side: THREE.DoubleSide }));
      mesh.name = 'fountain-ripple'; mesh.userData.noCastShadow = true;
      mesh.rotation.x = -Math.PI / 2; mesh.position.y = 1.063 + i * .001;
      ripples.push(mesh); root.add(mesh);
    }
    this.fountains.push({ root, drops, ripples });
    this.updateWater(this.fountains[this.fountains.length - 1]);
  }

  update(dt: number, mapId: string): void {
    if (Number.isFinite(dt) && dt > 0) this.time = (this.time + dt) % 4096;
    const active = mapId === 'pueblo';
    for (let i = 0; i < this.chimneys.length; i++) {
      const smoke = this.chimneys[i]; smoke.visible = smoke.userData.mapId === mapId;
      if (smoke.visible) this.updateSmoke(smoke, i * .71);
    }
    for (const flow of this.fountains) {
      flow.drops.visible = active;
      if (active) this.updateWater(flow);
    }
  }

  private updateSmoke(smoke: THREE.Points, phase: number): void {
    const positions = smoke.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i++) {
      const age = (this.time * .14 + i / positions.count + phase) % 1;
      positions.setXYZ(i, age * 2.8 + Math.sin(age * 6 + phase) * age * .32,
        age * 4.8, Math.sin(age * 3 + phase) * age * .65);
    }
    positions.needsUpdate = true;
  }

  private updateWater(flow: Flow): void {
    const positions = flow.drops.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i++) {
      const stream = i % 14, top = stream >= 8;
      const t = (this.time * (top ? .95 : .72) + Math.floor(i / 14) / 12) % 1;
      const angle = stream / (top ? 6 : 8) * Math.PI * 2;
      const u = 1 - t;
      const r = u * u * (top ? 0 : 1.13) + 2 * u * t * (top ? .4 : 1.85) + t * t * (top ? .7 : 2.22);
      const y = u * u * (top ? 3.2 : 2.91) + 2 * u * t * (top ? 4.25 : 2.95) + t * t * (top ? 2.92 : 1.07);
      positions.setXYZ(i, Math.cos(angle) * r, y, Math.sin(angle) * r);
    }
    positions.needsUpdate = true;
    for (let i = 0; i < flow.ripples.length; i++) {
      const age = (this.time * .4 + i / flow.ripples.length) % 1;
      const ripple = flow.ripples[i];
      ripple.scale.setScalar(.6 + age * 2.15);
      ripple.material.opacity = Math.sin(age * Math.PI) * .12;
    }
  }
}
