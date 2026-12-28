export const SKY_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const SKY_FRAG = /* glsl */ `
varying vec3 vWorld;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform float uNight;
uniform float uStars;
uniform float uTime;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

void main() {
  vec3 dir = normalize(vWorld);
  float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
  float horizon = pow(1.0 - abs(dir.y), 2.4);
  vec3 col = mix(uHorizon, uZenith, pow(h, 0.72));
  col = mix(col, uHorizon, horizon * 0.35);

  float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
  float disk = smoothstep(0.9991, 0.9998, sunDot);
  float halo = pow(sunDot, 22.0) * 0.42 + pow(sunDot, 6.0) * 0.12;
  col += uSunColor * (disk * 1.45 + halo);

  if (uStars > 0.01) {
    float n = hash(floor(dir * 180.0));
    float star = step(0.992, n) * uStars * smoothstep(0.02, 0.25, dir.y);
    float twinkle = 0.65 + 0.35 * sin(uTime * 2.0 + n * 40.0);
    col += vec3(star * twinkle);
  }

  col *= mix(1.0, 0.55, uNight * 0.35);
  gl_FragColor = vec4(col, 1.0);
}
`;

export const WATER_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
uniform float uTime;
void main() {
  vec3 p = position;
  float wave = sin(p.x * 0.045 + uTime * 0.7) * 0.18 + cos(p.z * 0.038 - uTime * 0.55) * 0.14;
  p.y += wave;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const WATER_FRAG = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uTime;
uniform vec3 uCameraPos;

void main() {
  vec3 n = normalize(vNormalW);
  n.x += sin(vWorld.x * 0.08 + uTime) * 0.08;
  n.z += cos(vWorld.z * 0.07 - uTime * 0.8) * 0.08;
  n = normalize(n);
  vec3 viewDir = normalize(uCameraPos - vWorld);
  float fres = pow(1.0 - max(dot(viewDir, n), 0.0), 2.4);
  vec3 base = mix(uDeep, uShallow, 0.35 + fres * 0.4);
  vec3 halfV = normalize(normalize(uSunDir) + viewDir);
  float spec = pow(max(dot(n, halfV), 0.0), 80.0);
  vec3 col = base + uSunColor * spec * 0.85 + vec3(0.15, 0.22, 0.28) * fres;
  float dist = length(uCameraPos - vWorld);
  float fog = smoothstep(uFogNear, uFogFar, dist);
  col = mix(col, uFogColor, fog);
  gl_FragColor = vec4(col, 0.92);
}
`;

export const TERRAIN_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vColor;
void main() {
  vColor = color;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const TERRAIN_FRAG = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform vec3 uCameraPos;

void main() {
  vec3 n = normalize(vNormalW);
  float ndl = max(dot(n, normalize(uSunDir)), 0.0);
  float wrap = ndl * 0.72 + 0.28;
  vec3 col = vColor * (uAmbient + uSunColor * wrap);
  float dist = length(uCameraPos - vWorld);
  float fog = smoothstep(uFogNear, uFogFar, dist);
  col = mix(col, uFogColor, fog);
  gl_FragColor = vec4(col, 1.0);
}
`;
