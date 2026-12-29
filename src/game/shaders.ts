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
uniform vec3 uCameraPos;
uniform float uNight;
uniform float uStars;
uniform float uTime;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

void main() {
  vec3 dir = normalize(vWorld - uCameraPos);
  vec3 sun = normalize(uSunDir);
  float h = clamp(dir.y, 0.0, 1.0);
  float mu = max(dot(dir, sun), 0.0);
  float horizonMix = pow(1.0 - smoothstep(-0.02, 0.42, dir.y), 1.35);
  vec3 col = mix(uZenith, uHorizon, horizonMix);
  float mie = pow(mu, 18.0) * 0.42 + pow(mu, 90.0) * 0.9;
  col += uSunColor * mie * (1.0 - uNight * 0.45);
  float disk = smoothstep(0.9988, 0.9996, mu);
  float glow = pow(mu, 36.0) * 0.65;
  col += uSunColor * (disk * 2.6 + glow);

  float horizonBand = pow(1.0 - abs(dir.y), 3.2);
  col = mix(col, uHorizon * 1.05, horizonBand * 0.18);

  if (uStars > 0.01) {
    float n = hash(floor(dir * 220.0));
    float star = step(0.993, n) * uStars * smoothstep(0.02, 0.28, dir.y);
    float twinkle = 0.65 + 0.35 * sin(uTime * 2.0 + n * 40.0);
    col += vec3(star * twinkle);
  }

  col *= mix(1.0, 0.5, uNight * 0.4);
  gl_FragColor = vec4(col, 1.0);
}
`;

export const WATER_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
uniform float uTime;
void main() {
  vec3 p = position;
  float wave =
    sin(p.x * 0.045 + p.z * 0.02 + uTime * 0.7) * 0.16 +
    cos(p.z * 0.038 - p.x * 0.015 - uTime * 0.55) * 0.12 +
    sin((p.x * 0.9 - p.z) * 0.11 + uTime * 1.15) * 0.05;
  p.y += wave;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  float dx =
    cos(p.x * 0.045 + p.z * 0.02 + uTime * 0.7) * 0.045 * 0.16 +
    sin(p.z * 0.038 - p.x * 0.015 - uTime * 0.55) * 0.015 * 0.12 +
    cos((p.x * 0.9 - p.z) * 0.11 + uTime * 1.15) * 0.099 * 0.05;
  float dz =
    cos(p.x * 0.045 + p.z * 0.02 + uTime * 0.7) * 0.02 * 0.16 -
    sin(p.z * 0.038 - p.x * 0.015 - uTime * 0.55) * 0.038 * 0.12 -
    cos((p.x * 0.9 - p.z) * 0.11 + uTime * 1.15) * 0.11 * 0.05;
  vNormalW = normalize(vec3(-dx, 1.0, -dz));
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
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform float uFogNear;
uniform float uFogFar;
uniform float uTime;
uniform vec3 uCameraPos;

void main() {
  vec3 n = normalize(vNormalW);
  n.x += sin(vWorld.x * 0.17 + vWorld.z * 0.05 + uTime * 1.3) * 0.045;
  n.z += cos(vWorld.z * 0.15 - vWorld.x * 0.04 - uTime * 1.05) * 0.045;
  n = normalize(n);
  vec3 viewDir = normalize(uCameraPos - vWorld);
  float ndv = max(dot(viewDir, n), 0.0);
  float fres = pow(1.0 - ndv, 4.2);
  vec3 reflDir = reflect(-viewDir, n);
  vec3 sky = mix(uHorizon, uZenith, clamp(reflDir.y * 1.4 + 0.35, 0.0, 1.0));
  float depthHint = clamp(0.22 + ndv * 0.18, 0.0, 1.0);
  vec3 base = mix(uDeep, uShallow, depthHint);
  vec3 halfV = normalize(normalize(uSunDir) + viewDir);
  float spec = pow(max(dot(n, halfV), 0.0), 220.0);
  float sparkle = pow(max(dot(n, halfV), 0.0), 64.0) * 0.08;
  vec3 col = mix(base, sky, 0.08 + fres * 0.28);
  col += uSunColor * (spec * 1.8 + sparkle);
  float dist = length(uCameraPos - vWorld);
  float fog = smoothstep(uFogNear, uFogFar, dist);
  col = mix(col, uFogColor, fog);
  gl_FragColor = vec4(col, 0.94);
}
`;

export const CLOUD_VERT = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const CLOUD_FRAG = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vWorld;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uCameraPos;
uniform float uOpacity;
void main() {
  vec3 n = normalize(vNormalW);
  vec3 viewDir = normalize(uCameraPos - vWorld);
  float facing = abs(dot(n, viewDir));
  float edge = smoothstep(0.0, 0.42, facing);
  float ndl = max(dot(n, normalize(uSunDir)), 0.0);
  vec3 shade = mix(uSkyColor * 0.55, vec3(0.92, 0.9, 0.86), 0.4);
  vec3 lit = mix(shade, vec3(1.0, 0.97, 0.92) + uSunColor * 0.25, 0.25 + ndl * 0.75);
  float alpha = edge * uOpacity * (0.45 + facing * 0.55);
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(lit, alpha);
}
`;
