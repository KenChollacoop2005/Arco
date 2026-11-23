import * as THREE from '../../vendor/three/three.module.min.js';

const CAUTION_YELLOW = 0xf2c230; // caution stripe yellow
const CAUTION_BLACK = 0x2b2a27; // caution stripe black
const CAUTION_PERIOD_MM = 2.6; // one yellow and one black band

const glsl = (hex) => {
  const color = new THREE.Color(hex);
  return `vec3(${color.r.toFixed(4)}, ${color.g.toFixed(4)}, ${color.b.toFixed(4)})`;
};

// Yellow and black diagonal bands in world space, for climbing pipes
export function withCaution(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCautionPos;')
      .replace('#include <project_vertex>', `#include <project_vertex>
vec4 cautionPos = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
cautionPos = instanceMatrix * cautionPos;
#endif
vCautionPos = (modelMatrix * cautionPos).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCautionPos;')
      .replace('#include <color_fragment>', `#include <color_fragment>
float cautionBand = step(0.5, fract((vCautionPos.x + vCautionPos.y + vCautionPos.z) / ${CAUTION_PERIOD_MM.toFixed(2)}));
diffuseColor.rgb = mix(${glsl(CAUTION_YELLOW)}, ${glsl(CAUTION_BLACK)}, cautionBand);`);
  };
  material.customProgramCacheKey = () => 'caution';
  return material;
}
