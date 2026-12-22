import * as THREE from 'three';
import type { ObjectiveMarker } from './AdventureTracker.js';
import { reducedMotionPreference } from './motionPreference.js';

const HEIGHT = 2.8;
const ignoreRaycast = () => {};

/** A single visual cue for the current minimap objective; never a movement target. */
export class ObjectiveBeacon {
  readonly object = new THREE.Group();
  private readonly ground: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly billboard: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly reducedMotion = reducedMotionPreference();
  private phase = 0;
  private disposed = false;

  constructor(scene: THREE.Scene, private readonly camera: THREE.Camera) {
    this.object.name = 'objective-beacon';
    this.object.visible = false;
    this.ground = new THREE.Mesh(
      new THREE.RingGeometry(.94, 1.08, 48),
      new THREE.MeshBasicMaterial({
        color: 0xd6b368, transparent: true, opacity: .68,
        side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
      }),
    );
    this.ground.name = 'objective-ground';
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = .14;
    this.ground.renderOrder = 4;
    this.ground.raycast = ignoreRaycast;

    this.billboard = new THREE.Mesh(
      new THREE.RingGeometry(.34, .46, 32),
      new THREE.MeshBasicMaterial({
        color: 0xf2d896, transparent: true, opacity: .9,
        side: THREE.DoubleSide, depthWrite: false, depthTest: false,
        toneMapped: false, fog: false,
      }),
    );
    this.billboard.name = 'objective-billboard';
    this.billboard.position.y = HEIGHT;
    this.billboard.renderOrder = 5;
    this.billboard.raycast = ignoreRaycast;
    this.object.add(this.ground, this.billboard);
    scene.add(this.object);
  }

  update(target: ObjectiveMarker | undefined, playerAlive: boolean, dt: number): void {
    if (this.disposed) return;
    this.object.visible = !!target && playerAlive && Number.isFinite(target.x) && Number.isFinite(target.z);
    if (!this.object.visible || !target) return;
    this.object.position.set(target.x, 0, target.z);
    this.camera.getWorldQuaternion(this.billboard.quaternion);
    if (this.reducedMotion.matches) {
      this.billboard.position.y = HEIGHT;
      this.billboard.material.opacity = .9;
      return;
    }
    const delta = Number.isFinite(dt) ? Math.min(.1, Math.max(0, dt)) : 0;
    this.phase = (this.phase + delta * 2.1) % (Math.PI * 2);
    const pulse = Math.sin(this.phase);
    this.billboard.position.y = HEIGHT + pulse * .06;
    this.billboard.material.opacity = .86 + pulse * .08;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.object.visible = false;
    this.object.removeFromParent();
    this.ground.geometry.dispose();
    this.ground.material.dispose();
    this.billboard.geometry.dispose();
    this.billboard.material.dispose();
  }
}
