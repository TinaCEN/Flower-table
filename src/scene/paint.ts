import { Color, DoubleSide, ShaderMaterial, Vector3 } from 'three'

const vertex = /* glsl */ `
attribute vec3 color;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vPos;
void main() {
  vColor = color;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vPos = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

const fragment = /* glsl */ `
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vPos;
uniform vec3 uLight;
void main() {
  vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
  vec3 L = normalize(uLight);
  float ndl = dot(n, L);
  float wrap = ndl * 0.2 + 0.86;
  float through = pow(clamp(-ndl, 0.0, 1.0), 1.35);
  vec3 col = vColor * wrap + vColor * through * 0.38;
  float grain = fract(sin(dot(vPos.xz * 46.0, vec2(127.1, 311.7))) * 43758.5453);
  col *= 0.96 + grain * 0.05;
  gl_FragColor = vec4(col, 1.0);
}
`

export const petalMaterial = new ShaderMaterial({
  vertexShader: vertex,
  fragmentShader: fragment,
  side: DoubleSide,
  uniforms: {
    uLight: { value: new Vector3(4.5, 7.5, 2.5).normalize() },
  },
})

export function wash(base: Color, tip: Color, u: number, v: number, seed: number) {
  const edge = Math.abs(v)
  const along = u ** 0.6
  const blot = Math.sin(u * 5.5 + seed) * Math.sin(v * 3.4 + seed * 1.6)
  const color = base.clone()
  color.multiplyScalar(0.74 + along * 0.36)
  color.lerp(tip, along * 0.88)
  color.lerp(tip.clone().offsetHSL(0.02, 0.08, 0.12), blot * 0.16 + 0.08)
  color.lerp(new Color('#fff8f3'), edge ** 1.3 * (0.22 + along * 0.4))
  return color
}
