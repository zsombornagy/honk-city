import * as THREE from 'three';

/** A small painted sky that paint and glass reflect: bright above, a hazy horizon with rooftops, street below. */
export function skyReflections(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(50, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader:
        'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 p;
      void main(){
        float y = p.y, a = atan(p.x, p.z);
        vec3 sky = mix(vec3(0.95, 0.98, 1.0), vec3(0.22, 0.5, 0.92), smoothstep(0.0, 0.75, y));
        float cloud = smoothstep(0.45, 0.9, sin(a * 3.0 + y * 7.0) * sin(a * 5.0 - y * 9.0) + 0.35) * smoothstep(0.1, 0.35, y) * smoothstep(0.95, 0.5, y);
        sky = mix(sky, vec3(1.25), cloud * 0.8);
        float roofs = 0.07 + 0.09 * step(0.2, sin(a * 9.0)) + 0.06 * step(0.5, sin(a * 23.0 + 1.0));
        vec3 town = vec3(0.32, 0.29, 0.27) * (0.8 + 0.3 * sin(a * 17.0));
        vec3 c = y > roofs ? sky : y > 0.0 ? town : vec3(0.2, 0.2, 0.21);
        c += vec3(14.0, 12.5, 10.0) * smoothstep(0.985, 0.995, dot(p, normalize(vec3(0.5, 0.82, 0.32))));
        gl_FragColor = vec4(c, 1.0);
      }`,
    }),
  );
  scene.add(dome);
  const pmrem = new THREE.PMREMGenerator(renderer),
    texture = pmrem.fromScene(scene, 0.015).texture;
  pmrem.dispose();
  dome.geometry.dispose();
  dome.material.dispose();
  return texture;
}
