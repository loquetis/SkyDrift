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
  vec3 sun = normalize(uSunDir);
  float h = clamp(dir.y, 0.0, 1.0);
  float mu = max(dot(dir, sun), 0.0);
  float rayleigh = pow(1.0 - h, 1.35);
  vec3 col = mix(uZenith, uHorizon, rayleigh);
  float mie = pow(mu, 8.0) * 0.28 + pow(mu, 64.0) * 0.55;
  col += uSunColor * mie * (1.0 - uNight * 0.45);
  float disk = smoothstep(0.9993, 0.99985, mu);
  float glow = pow(mu, 18.0) * 0.55 + pow(mu, 4.0) * 0.08;
  col += uSunColor * (disk * 2.1 + glow);

  float horizonBand = pow(1.0 - abs(dir.y), 3.2);
  col = mix(col, uHorizon * 1.05, horizonBand * 0.28);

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
    sin(p.x * 0.035 + uTime * 0.65) * 0.22 +
    cos(p.z * 0.03 - uTime * 0.5) * 0.16 +
    sin((p.x + p.z) * 0.08 + uTime * 1.1) * 0.07;
  p.y += wave;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  float dx = cos(p.x * 0.035 + uTime * 0.65) * 0.035 * 0.22 + cos((p.x + p.z) * 0.08 + uTime * 1.1) * 0.08 * 0.07;
  float dz = -sin(p.z * 0.03 - uTime * 0.5) * 0.03 * 0.16 + cos((p.x + p.z) * 0.08 + uTime * 1.1) * 0.08 * 0.07;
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
  n.x += sin(vWorld.x * 0.11 + uTime * 1.2) * 0.07;
  n.z += cos(vWorld.z * 0.1 - uTime) * 0.07;
  n = normalize(n);
  vec3 viewDir = normalize(uCameraPos - vWorld);
  float ndv = max(dot(viewDir, n), 0.0);
  float fres = pow(1.0 - ndv, 3.0);
  vec3 reflDir = reflect(-viewDir, n);
  vec3 sky = mix(uHorizon, uZenith, clamp(reflDir.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 base = mix(uDeep, uShallow, 0.28 + fres * 0.25);
  vec3 halfV = normalize(normalize(uSunDir) + viewDir);
  float spec = pow(max(dot(n, halfV), 0.0), 120.0);
  float foamNoise = sin(vWorld.x * 0.21 + uTime * 0.7) * cos(vWorld.z * 0.19 - uTime * 0.5);
  float foam = smoothstep(0.42, 0.86, foamNoise) * (0.18 + fres * 0.35);
  vec3 col = mix(base, sky, 0.22 + fres * 0.62);
  col += uSunColor * spec * 1.15;
  col = mix(col, vec3(0.92, 0.96, 0.98), foam * 0.55);
  float dist = length(uCameraPos - vWorld);
  float fog = smoothstep(uFogNear, uFogFar, dist);
  col = mix(col, uFogColor, fog);
  gl_FragColor = vec4(col, 0.9);
}
`;

export const TERRAIN_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vColor;
varying float vSlope;
void main() {
  vColor = color;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vSlope = 1.0 - clamp(vNormalW.y, 0.0, 1.0);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const TERRAIN_FRAG = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vColor;
varying float vSlope;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform vec3 uCameraPos;

void main() {
  vec3 n = normalize(vNormalW);
  vec3 sun = normalize(uSunDir);
  float ndl = max(dot(n, sun), 0.0);
  float wrap = ndl * 0.62 + 0.38;
  float hemi = n.y * 0.18 + 0.82;
  vec3 rock = vec3(0.45, 0.4, 0.36);
  vec3 snow = vec3(0.9, 0.93, 0.96);
  float rockMix = smoothstep(0.28, 0.62, vSlope);
  float snowMix = smoothstep(118.0, 148.0, vWorld.y) * (1.0 - rockMix * 0.45);
  vec3 albedo = mix(vColor, rock, rockMix * 0.72);
  albedo = mix(albedo, snow, snowMix);
  float dist = length(uCameraPos - vWorld);
  float detail = sin(vWorld.x * 0.35) * sin(vWorld.z * 0.33) * 0.035 * (1.0 - smoothstep(80.0, 260.0, dist));
  albedo += detail;
  vec3 col = albedo * (uAmbient * hemi + uSunColor * wrap);
  float rim = pow(1.0 - max(n.y, 0.0), 2.0) * 0.08;
  col += uSunColor * rim;
  float fog = smoothstep(uFogNear, uFogFar, dist);
  col = mix(col, uFogColor, fog);
  gl_FragColor = vec4(col, 1.0);
}
`;
