import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { TriMesh } from '../body/surfaceNets';
import type { ClothMesh } from '../garment/assemble';

export class Viewer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private body?: THREE.Mesh;
  private cloth?: THREE.Mesh;
  private skin = new THREE.MeshStandardMaterial({ color: '#eac0a0', roughness: 0.65 });
  private fabric = new THREE.MeshPhysicalMaterial({
    color: '#c9d6e8',
    roughness: 0.85,
    sheen: 0.6,
    sheenRoughness: 0.8,
    sheenColor: new THREE.Color('#ffffff'),
    side: THREE.DoubleSide,
  });

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color('#eceae6');
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.05, 50);
    this.camera.position.set(0.9, 1.4, 3.2);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 1.0, 0);
    this.controls.enableDamping = true;

    this.scene.add(new THREE.HemisphereLight('#ffffff', '#9a9488', 1.4));
    const key = new THREE.DirectionalLight('#ffffff', 2.2);
    key.position.set(1.5, 3, 2);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -1; key.shadow.camera.right = 1;
    key.shadow.camera.top = 2.2; key.shadow.camera.bottom = -0.2;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.01;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight('#dfe8ff', 0.8);
    rim.position.set(-2, 2, -2);
    this.scene.add(rim);

    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.5, 64), new THREE.MeshStandardMaterial({ color: '#d8d4cc', roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
  }

  private resize(): void {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  setBody(mesh: TriMesh, skinColor: string): void {
    if (this.body) { this.scene.remove(this.body); this.body.geometry.dispose(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(mesh.normals, 3));
    g.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
    this.body = new THREE.Mesh(g, this.skin);
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    this.scene.add(this.body);
    this.setSkin(skinColor);
  }

  setSkin(color: string): void {
    this.skin.color.set(color);
  }

  /** The geometry shares `positions` with the solver; call updateCloth() after each step. */
  setCloth(mesh: ClothMesh, positions: Float32Array, color: string): void {
    if (this.cloth) { this.scene.remove(this.cloth); this.cloth.geometry.dispose(); }
    const g = new THREE.BufferGeometry();
    const pos = new THREE.BufferAttribute(positions, 3);
    pos.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', pos);
    g.setAttribute('uv', new THREE.BufferAttribute(mesh.uv, 2));
    g.setIndex(new THREE.BufferAttribute(mesh.triangles, 1));
    g.computeVertexNormals();
    this.cloth = new THREE.Mesh(g, this.fabric);
    this.cloth.castShadow = true;
    this.cloth.receiveShadow = true;
    this.cloth.frustumCulled = false;
    this.scene.add(this.cloth);
    this.setFabricColor(color);
  }

  setFabricColor(color: string): void {
    this.fabric.color.set(color);
  }

  updateCloth(): void {
    if (!this.cloth) return;
    const g = this.cloth.geometry;
    g.attributes.position.needsUpdate = true;
    g.computeVertexNormals();
  }

  render(): void {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
