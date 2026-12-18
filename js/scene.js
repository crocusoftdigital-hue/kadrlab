// KadrLab — kamera ekranı: eyni nöqtədən çəkilmiş şəkillərdən virtual kamera görüntüsü
import * as THREE from 'three';
import { focalPx } from './solver.js?v=4';

export class PanoView {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x101216);
    this.camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 100);
    this.camera.rotation.order = 'YXZ';
    this.items = [];
  }

  // photos: [{canvas, w, h, yaw, pitch, main}]
  setPhotos(photos) {
    for (const it of this.items) { this.scene.remove(it.mesh); it.mesh.geometry.dispose(); it.mesh.material.dispose(); it.tex.dispose(); }
    this.items = [];
    photos.forEach((p) => {
      const f = focalPx(26, p.w, p.h);
      const d = p.main ? 10 : 12;
      const tex = new THREE.CanvasTexture(p.canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      const mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: tex } },
        transparent: true, depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform sampler2D map; varying vec2 vUv;
          void main(){
            float fx = smoothstep(0.0, 0.07, min(vUv.x, 1.0 - vUv.x));
            float fy = smoothstep(0.0, 0.015, min(vUv.y, 1.0 - vUv.y));
            vec4 c = texture2D(map, vUv);
            gl_FragColor = vec4(c.rgb, fx * fy);
            #include <colorspace_fragment>
          }`,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(p.w * d / f, p.h * d / f), mat);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.set(p.pitch, p.yaw, 0);
      mesh.position.set(0, 0, -d).applyEuler(mesh.rotation);
      mesh.renderOrder = p.main ? 2 : 1;
      this.scene.add(mesh);
      this.items.push({ mesh, tex, p, f, rot: new THREE.Quaternion().setFromEuler(mesh.rotation) });
    });
  }

  // Görüntünün bucaq hüdudları (yaw/pitch, dərəcə)
  bounds() {
    if (!this.items.length) return { y0: -30, y1: 30, p0: -20, p1: 20 };
    let y0 = 1e9, y1 = -1e9, p0 = 1e9, p1 = -1e9;
    for (const it of this.items) {
      const hf = Math.atan(it.p.w / 2 / it.f) * 180 / Math.PI, vf = Math.atan(it.p.h / 2 / it.f) * 180 / Math.PI;
      const y = it.p.yaw * 180 / Math.PI, p = it.p.pitch * 180 / Math.PI;
      y0 = Math.min(y0, y - hf); y1 = Math.max(y1, y + hf); p0 = Math.min(p0, p - vf); p1 = Math.max(p1, p + vf);
    }
    return { y0, y1, p0, p1 };
  }

  setView(v, frameAspect, cw, ch) {
    const c = this.camera;
    c.rotation.set(v.pitch * Math.PI / 180, v.yaw * Math.PI / 180, v.roll * Math.PI / 180);
    const ca = cw / ch;
    const fw = frameAspect > ca ? cw : ch * frameAspect;
    // 36mm sensor kadrın uzun tərəfinə düşür (şaquli videoda — hündürlüyə)
    const tanHf = frameAspect >= 1 ? 18 / v.lens : (18 / v.lens) * frameAspect;
    const tanHc = tanHf * cw / fw;
    c.fov = 2 * Math.atan(tanHc / ca) * 180 / Math.PI;
    c.aspect = ca;
    c.updateProjectionMatrix();
    c.updateMatrixWorld(true);
  }

  resize(w, h) { this.renderer.setSize(w, h, false); }
  render() { this.renderer.render(this.scene, this.camera); }

  // Kadrın neçə faizi şəkillərlə örtülüb
  coverage(frameAspect, cw, ch) {
    if (!this.items.length) return 0;
    const ca = cw / ch;
    const fwN = frameAspect > ca ? 1 : frameAspect / ca; // kadr eni / canvas eni
    const fhN = frameAspect > ca ? ca / frameAspect : 1;
    const tanV = Math.tan(this.camera.fov * Math.PI / 360), tanH = tanV * ca;
    const q = this.camera.quaternion;
    let hit = 0, n = 0;
    const v = new THREE.Vector3(), inv = new THREE.Quaternion();
    for (let i = 0; i <= 12; i++) for (let j = 0; j <= 7; j++) {
      const x = (i / 12 * 2 - 1) * fwN * tanH, y = (j / 7 * 2 - 1) * fhN * tanV;
      v.set(x, y, -1).normalize().applyQuaternion(q);
      n++;
      for (const it of this.items) {
        const l = v.clone().applyQuaternion(inv.copy(it.rot).invert());
        if (l.z >= 0) continue;
        const u = it.f * l.x / -l.z / it.p.w + 0.5, w = it.f * l.y / -l.z / it.p.h + 0.5;
        if (u > 0.01 && u < 0.99 && w > 0.01 && w < 0.99) { hit++; break; }
      }
    }
    return hit / n;
  }
}
