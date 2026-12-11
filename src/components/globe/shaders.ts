import { GLSL_TO_VEC } from "@/lib/geo";

/* ── Earth ──────────────────────────────────────────────────── */

export const earthVertex = /* glsl */ `
#include <clipping_planes_pars_vertex>
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;
void main() {
  vUv = uv;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vPosW = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <clipping_planes_vertex>
}`;

export const earthFragment = /* glsl */ `
#include <clipping_planes_pars_fragment>
uniform sampler2D uDay;
uniform sampler2D uNight;
uniform sampler2D uNormal;
uniform sampler2D uSpec;
uniform sampler2D uClouds;
uniform float uCloudOffset;
uniform float uCloudShadow;
uniform vec3 uSun;
uniform float uExposure;
uniform float uNightBoost;
uniform sampler2D uDetail;
uniform vec4 uDetailRect; // u0, v0, uSpan, vSpan in this sphere's UV space
uniform float uDetailMix;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;

/** Sharper streamed imagery where it has loaded (see detail-tiles.ts), feathered at the edges. */
vec3 dayColour() {
  vec3 base = texture2D(uDay, vUv).rgb;
  if (uDetailMix < 0.001) return base;
  // Longitude wraps: measure from the rectangle's west edge modulo one turn.
  vec2 d = vec2(fract(vUv.x - uDetailRect.x), vUv.y - uDetailRect.y) / uDetailRect.zw;
  if (d.x > 1.0 || d.y < 0.0 || d.y > 1.0) return base;
  vec2 edge = min(d, 1.0 - d);
  float feather = smoothstep(0.0, 0.06, min(edge.x, edge.y));
  // The detail target stores sRGB bytes as they came from the tiles: decode to linear like uDay.
  vec4 detail = texture2D(uDetail, d);
  vec3 lin = mix(detail.rgb / 12.92, pow((detail.rgb + 0.055) / 1.055, vec3(2.4)), step(0.04045, detail.rgb));
  return mix(base, lin, detail.a * feather * uDetailMix);
}

void main() {
  #include <clipping_planes_fragment>
  vec3 n = normalize(vNormalW);
  vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), n) + vec3(1e-5));
  vec3 north = cross(n, east);
  vec3 tn = texture2D(uNormal, vUv).xyz * 2.0 - 1.0;
  // The 2k normal map adds sun-angle relief from afar; close up it is far coarser than the imagery
  // (which has relief shading baked in), so it fades out as streamed detail fades in.
  vec3 nb = normalize(n + (east * tn.x + north * tn.y) * 0.9 * (1.0 - uDetailMix));

  vec3 viewDir = normalize(cameraPosition - vPosW);
  float sunN = dot(n, uSun);
  float lambert = max(dot(nb, uSun), 0.0);
  float dayMix = smoothstep(-0.16, 0.2, sunN);
  float ocean = texture2D(uSpec, vUv).r;

  // Grade for the Blue Marble relief map: land a touch richer with a gentle contrast curve so ridges
  // and coastlines read crisply; the deep ocean (near black in the source) lifted so seafloor relief,
  // trenches included, stays visible.
  vec3 day = dayColour();
  float lum = dot(day, vec3(0.299, 0.587, 0.114));
  day = mix(vec3(lum), day, 1.08);
  day = mix(day, day * day * (3.0 - 2.0 * day), 0.22 * (1.0 - ocean));
  day = mix(day, pow(day, vec3(0.78)) * vec3(0.9, 1.0, 1.08), ocean);

  // Cloud shadows: the cloud layer sampled a little towards the sun.
  vec2 toSun = vec2(dot(uSun, east), dot(uSun, north));
  float cloudAbove = texture2D(uClouds, vec2(vUv.x + uCloudOffset, vUv.y) + toSun * 0.0035).r;
  float shadow = 1.0 - smoothstep(0.25, 0.9, cloudAbove) * 0.38 * uCloudShadow;

  vec3 lit = day * (0.1 + 1.0 * lambert) * shadow;

  // Sun on water: a tight glint plus a broad sheen; the sky reflected at grazing angles.
  vec3 h = normalize(uSun + viewDir);
  float nh = max(dot(nb, h), 0.0);
  // Kept faint: the key light sits near the viewer, so a strong glint would blot out the seafloor relief.
  float spec = (pow(nh, 220.0) * 0.18 + pow(nh, 18.0) * 0.025) * ocean * dayMix * shadow;
  lit += vec3(0.85, 0.92, 1.0) * spec;
  float fresW = pow(1.0 - max(dot(viewDir, n), 0.0), 5.0);
  lit += vec3(0.25, 0.5, 0.9) * fresW * ocean * dayMix * 0.35;

  // City lights, warm, dimmed where cloud sits over them.
  vec3 night = texture2D(uNight, vUv).rgb;
  night = pow(night, vec3(1.35)) * vec3(1.0, 0.76, 0.48) * 1.9 * uNightBoost;
  night *= 1.0 - smoothstep(0.3, 0.9, cloudAbove) * 0.6 * uCloudShadow;
  vec3 color = mix(night + day * 0.01, lit, dayMix);

  // A thin warm band where sunlight crosses the most air, at the terminator.
  color += vec3(1.0, 0.45, 0.2) * exp(-pow((sunN - 0.02) / 0.05, 2.0)) * 0.018 * smoothstep(0.0, 0.3, lum);

  // Inner atmosphere along the limb, stronger on the lit side.
  float fres = pow(1.0 - max(dot(viewDir, n), 0.0), 2.6);
  color += vec3(0.2, 0.52, 1.0) * fres * (0.12 + 0.75 * smoothstep(-0.25, 0.4, sunN));

  gl_FragColor = vec4(color * uExposure, 1.0);
  #include <colorspace_fragment>
}`;

/* ── Clouds ─────────────────────────────────────────────────── */

export const cloudsFragment = /* glsl */ `
uniform sampler2D uClouds;
uniform vec3 uSun;
uniform float uExposure;
uniform float uOffset;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;
void main() {
  vec2 uv = vec2(vUv.x + uOffset, vUv.y);
  float raw = texture2D(uClouds, uv).r;
  float a = smoothstep(0.14, 0.88, raw);
  vec3 n = normalize(vNormalW);
  float sunN = dot(n, uSun);
  float light = smoothstep(-0.14, 0.3, sunN);
  // Thick cloud is bright on top; thin cloud lets some of the surface colour through and reads greyer.
  vec3 top = mix(vec3(0.72, 0.78, 0.86), vec3(1.0), smoothstep(0.4, 0.95, raw));
  vec3 c = mix(vec3(0.015, 0.02, 0.035), top, light);
  // Sunset tint on clouds near the terminator.
  c = mix(c, c * vec3(1.0, 0.7, 0.52), exp(-pow((sunN - 0.03) / 0.07, 2.0)) * 0.35);
  vec3 viewDir = normalize(cameraPosition - vPosW);
  float limb = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);
  gl_FragColor = vec4(c * uExposure, a * (0.1 + 0.72 * light) * (1.0 - limb * 0.5) * uExposure);
}`;

/* ── Atmosphere (outer glow, back faces, additive) ──────────── */

export const atmosphereVertex = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vPosW;
void main() {
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vPosW = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

export const atmosphereFragment = /* glsl */ `
uniform vec3 uSun;
uniform float uExposure;
varying vec3 vNormalW;
varying vec3 vPosW;
void main() {
  // Back faces of a shell at 1.16 R. dot(n, view) runs from about -0.51 at the planet's limb to 0 at
  // the shell's silhouette, so t is 1 against the planet and fades to 0 at the edge of the air.
  vec3 viewDir = normalize(cameraPosition - vPosW);
  float d = -dot(normalize(vNormalW), viewDir);
  float t = clamp(d / 0.51, 0.0, 1.0);
  float glow = pow(t, 3.2);
  float sunN = dot(normalize(vNormalW), uSun);
  float sun = 0.14 + 0.86 * smoothstep(-0.35, 0.55, sunN);
  vec3 c = mix(vec3(0.02, 0.28, 0.95), vec3(0.45, 0.85, 1.0), glow) * glow * sun * 1.05;
  // Where the rim meets the terminator the light has crossed the most air: a faint warm edge.
  c += vec3(1.0, 0.45, 0.2) * glow * exp(-pow(sunN / 0.14, 2.0)) * 0.22;
  gl_FragColor = vec4(c * uExposure, 1.0);
}`;

/* ── Shared colour ramps for event data ─────────────────────── */

export const RAMPS = /* glsl */ `
// Magnitude: silver → cyan → orange → red. Size and pillar height also encode magnitude.
vec3 magRamp(float m) {
  vec3 a = vec3(0.55, 0.65, 0.78);
  vec3 b = vec3(0.0, 0.85, 1.0);
  vec3 c = vec3(1.0, 0.42, 0.21);
  vec3 d = vec3(1.0, 0.19, 0.31);
  if (m < 5.5) return mix(a, b, smoothstep(4.5, 5.5, m));
  if (m < 6.8) return mix(b, c, smoothstep(5.5, 6.8, m));
  return mix(c, d, smoothstep(6.8, 7.6, m));
}
// Colour-blind safe magnitude ramp (cividis-like, blue → yellow).
vec3 magRampCb(float m) {
  float t = clamp((m - 4.5) / 3.5, 0.0, 1.0);
  return mix(mix(vec3(0.15, 0.3, 0.55), vec3(0.55, 0.56, 0.52), smoothstep(0.0, 0.5, t)), vec3(1.0, 0.9, 0.25), smoothstep(0.5, 1.0, t));
}
// Depth: shallow warm, intermediate cyan, deep violet (USGS depth classes).
vec3 depthRamp(float z) {
  vec3 s = vec3(1.0, 0.55, 0.25);
  vec3 i = vec3(0.0, 0.85, 1.0);
  vec3 d = vec3(0.55, 0.45, 1.0);
  if (z < 70.0) return mix(vec3(1.0, 0.78, 0.4), s, smoothstep(0.0, 70.0, z));
  if (z < 300.0) return mix(s, i, smoothstep(70.0, 200.0, z));
  return mix(i, d, smoothstep(300.0, 600.0, z));
}
vec3 depthRampCb(float z) {
  float t = clamp(z / 650.0, 0.0, 1.0);
  return mix(mix(vec3(1.0, 0.9, 0.25), vec3(0.55, 0.56, 0.52), smoothstep(0.0, 0.4, t)), vec3(0.15, 0.3, 0.6), smoothstep(0.4, 1.0, t));
}
vec3 eventColor(float mode, float pal, float m, float z, float ageT) {
  if (mode < 0.5) return pal < 0.5 ? magRamp(m) : magRampCb(m);
  if (mode < 1.5) return pal < 0.5 ? depthRamp(z) : depthRampCb(z);
  // Age: recent bright cyan-white, old dim blue.
  return mix(vec3(0.85, 0.97, 1.0), vec3(0.12, 0.25, 0.55), ageT);
}
`;

/* ── Event points ───────────────────────────────────────────── */

export const pointsVertex = /* glsl */ `
${GLSL_TO_VEC}
${RAMPS}
attribute vec3 aDir;
attribute float aDay;
attribute float aMag;
attribute float aDepth;
attribute float aFlags;
uniform float uIsc;        // 1 shows ISC regional events, 0 hides them
uniform vec2 uWindow;      // visible days [start, end]
uniform float uHead;       // playhead day
uniform float uFresh;      // days over which a new event flashes
uniform vec4 uMag;         // min mag, max mag, min depth, max depth
uniform float uMode;
uniform float uPalette;
uniform float uScale;
uniform float uReveal;
uniform vec4 uSection;     // plane normal xyz, half-width (radius units)
uniform float uSectionMix;
uniform vec4 uFocus;       // focus direction xyz, cos(radius); w = -2 disables
uniform float uSelected;
uniform float uHovered;
uniform float uStyle;      // 0 points, 1 energy, 2 density
varying vec3 vColor;
varying float vAlpha;
varying float vRing;
varying float vSoft;

void main() {
  bool vis = aMag > 0.1 && aDay >= uWindow.x && aDay <= uWindow.y
    && aMag >= uMag.x && aMag <= uMag.y && aDepth >= uMag.z && aDepth <= uMag.w;
  if (uIsc < 0.5 && mod(floor(aFlags / 64.0), 2.0) > 0.5) vis = false;
  float rad = mix(1.0015, 1.0 - max(aDepth, 0.0) / 6371.0, uSectionMix);
  vec3 pos = aDir * rad;
  if (uSectionMix > 0.001 && abs(dot(pos, uSection.xyz)) > uSection.w) vis = false;
  if (uFocus.w > -1.5 && dot(aDir, uFocus.xyz) < uFocus.w) vis = false;
  float id = float(gl_VertexID);
  bool sel = abs(id - uSelected) < 0.5;
  bool hov = abs(id - uHovered) < 0.5;
  if (!vis && !sel) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  float age = max(uHead - aDay, 0.0);
  float span = max(uWindow.y - uWindow.x, 1.0);
  float fresh = exp(-age / max(uFresh, 0.02));
  float ageT = clamp(age / span, 0.0, 1.0);

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  // Surface events: pull the sprite toward the camera so the curved ground beside it can't clip it.
  mv.xyz += normalize(-mv.xyz) * 0.01 * (1.0 - uSectionMix);
  gl_Position = projectionMatrix * mv;
  // Short windows hold few events: draw them larger and more opaque so a single day still reads.
  // 1 for a one-day window, 0 for the whole 50 years.
  float sparse = clamp(1.0 - log(span) / log(18000.0), 0.0, 1.0);
  float base = (1.0 + pow(1.95, aMag - 4.5) * 1.1) * (1.0 + 3.2 * sparse);
  float size = base * (1.0 + fresh * 1.6) * uScale;
  if (sel || hov) size = max(size * 1.8, 12.0 * uScale);
  gl_PointSize = size * uReveal;

  vColor = eventColor(uMode, uPalette, aMag, aDepth, ageT);
  vColor = mix(vColor, vec3(1.0), fresh * 0.4);
  // Small events are fainter so dense belts read as texture, not a white blob.
  float a = 0.22 + 0.2 * smoothstep(3.0, 4.5, aMag) + 0.3 * smoothstep(4.8, 6.5, aMag);
  a = mix(a, min(1.0, a + 0.45), sparse);
  if (uMode > 1.5) a *= mix(1.0, 0.35, ageT);
  vAlpha = clamp(a + fresh * 0.5, 0.0, 1.0) * uReveal;
  vSoft = 0.0;
  if (uStyle > 0.5 && uStyle < 1.5 && !(sel || hov)) {
    // Energy: sprite area follows radiated energy to the 2/3 power (diameter ∝ 10^(0.5·M)), so one M9
    // outweighs tens of thousands of M4.5s, as it does in the record.
    float e = min(150.0, 1.6 * pow(10.0, 0.5 * (aMag - 4.5))) * (1.0 + sparse);
    gl_PointSize = max(1.0, e) * uScale * uReveal;
    vAlpha = (aMag >= 7.0 ? 0.42 : aMag >= 6.0 ? 0.26 : 0.16) * uReveal;
    vSoft = 0.5;
  } else if (uStyle > 1.5 && !(sel || hov)) {
    // Density: wide, faint, additive splats that build up where events cluster.
    gl_PointSize = 16.0 * (1.0 + 2.5 * sparse) * uScale * uReveal;
    vColor = mix(vec3(1.0, 0.36, 0.1), vec3(1.0, 0.7, 0.3), smoothstep(5.5, 7.5, aMag));
    vAlpha = (0.05 + 0.3 * sparse) * uReveal;
    vSoft = 1.0;
  }
  vRing = (sel || hov) ? 1.0 : 0.0;
  if (sel || hov) { vColor = vec3(1.0); vAlpha = 1.0; }
}`;

export const pointsFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vRing;
varying float vSoft;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  if (vSoft > 0.75) { gl_FragColor = vec4(vColor, exp(-d * d * 4.0) * vAlpha); return; }
  if (vSoft > 0.25) {
    // Energy discs: a filled disc with a brighter rim, so overlapping giants stay distinguishable.
    float rim = smoothstep(0.86, 0.96, d) * (1.0 - smoothstep(0.96, 1.0, d));
    gl_FragColor = vec4(vColor, (0.55 + rim * 1.4) * vAlpha);
    return;
  }
  float core = smoothstep(0.55, 0.0, d);
  float halo = smoothstep(1.0, 0.2, d) * 0.45;
  float a = (core + halo) * vAlpha;
  if (vRing > 0.5) a = max(a * 0.6, smoothstep(0.08, 0.0, abs(d - 0.82)) * 1.0);
  gl_FragColor = vec4(vColor * (0.65 + core * 0.6), a);
}`;

/* ── Major-event pillars (instanced) ────────────────────────── */

export const pillarVertex = /* glsl */ `
${GLSL_TO_VEC}
${RAMPS}
attribute vec3 aDir;
attribute float aDay;
attribute float aMag;
attribute float aDepth;
uniform vec2 uWindow;
uniform float uHead;
uniform float uFresh;
uniform vec4 uMag;
uniform float uMode;
uniform float uPalette;
uniform float uReveal;
uniform vec4 uFocus;
uniform float uTime;
uniform float uFar;
varying vec3 vColor;
varying float vAlpha;
varying float vH;

void main() {
  bool vis = aDay >= uWindow.x && aDay <= uWindow.y && aMag >= uMag.x && aMag <= uMag.y && aDepth >= uMag.z && aDepth <= uMag.w;
  if (uFocus.w > -1.5 && dot(aDir, uFocus.xyz) < uFocus.w) vis = false;
  if (!vis) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float age = max(uHead - aDay, 0.0);
  float fresh = exp(-age / max(uFresh, 0.02));
  float mx = max(aMag - 6.0, 0.0);
  // Emergence: a pillar rises when its event enters the window during playback.
  float grow = mix(1.0, smoothstep(0.0, 1.0, 1.0 - fresh * 0.85), step(0.001, uFresh));
  // M6 is a stub; M8–9 are the real columns.
  float height = (0.003 + 0.016 * pow(mx, 2.0)) * uReveal * grow;
  float radius = 0.0015 + 0.0008 * mx;

  vec3 up = aDir;
  vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), up) + vec3(1e-5, 0.0, 0.0));
  vec3 north = cross(up, east);
  // Geometry is a unit cylinder along +y from 0 to 1.
  vec3 local = east * position.x * radius + north * position.z * radius + up * (1.0 + position.y * height);
  vH = position.y;
  vec4 mv = modelViewMatrix * vec4(local, 1.0);
  gl_Position = projectionMatrix * mv;
  vColor = eventColor(uMode, uPalette, aMag, aDepth, 0.0);
  float shimmer = aMag >= 7.0 ? 0.12 * sin(uTime * 2.0 + aDay) : 0.0;
  // Columns hundreds of kilometres tall read from orbit; near the ground they would fill the screen.
  vAlpha = (0.85 + shimmer + fresh * 0.4) * uReveal * uFar;
  if (uFar < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const pillarFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vH;
void main() {
  float fade = pow(1.0 - vH, 1.6);
  gl_FragColor = vec4(vColor * (0.8 + 0.6 * (1.0 - vH)), vAlpha * fade);
}`;

/* ── Shock rings on the surface for large events ────────────── */

export const ringVertex = /* glsl */ `
${GLSL_TO_VEC}
attribute vec3 aDir;
attribute float aDay;
attribute float aMag;
uniform vec2 uWindow;
uniform float uHead;
uniform float uRingDays;
uniform float uRingMin;
uniform vec4 uFocus;
uniform float uTime;
uniform vec4 uMag;
uniform float uFar;
varying vec2 vLocal;
varying float vFar;
varying float vT;
varying float vMag;
varying float vLoop;
void main() {
  float age = uHead - aDay;
  bool inWin = age >= 0.0 && aDay >= uWindow.x && aDay <= uWindow.y && aMag >= uMag.x && aMag <= uMag.y;
  // A shockwave as the event enters the window; afterwards great events (M7.5+) keep a slow, faint pulse.
  bool shock = inWin && aMag >= uRingMin && age <= uRingDays;
  bool loop = inWin && !shock && aMag >= 7.5;
  if (uFocus.w > -1.5 && dot(aDir, uFocus.xyz) < uFocus.w) { shock = false; loop = false; }
  if (!shock && !loop) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float seed = fract(sin(dot(aDir.xy, vec2(12.9898, 78.233))) * 43758.5453);
  vT = shock ? age / uRingDays : fract(uTime / 4.5 + seed);
  vLoop = loop ? 1.0 : 0.0;
  vMag = aMag;
  vFar = mix(0.12, 1.0, uFar);
  float maxR = 0.03 + 0.03 * (aMag - 6.0);
  vec3 up = aDir;
  vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), up) + vec3(1e-5, 0.0, 0.0));
  vec3 north = cross(up, east);
  vLocal = position.xy;
  vec3 p = up * 1.003 + (east * position.x + north * position.y) * maxR;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

export const ringFragment = /* glsl */ `
varying vec2 vLocal;
varying float vT;
varying float vMag;
varying float vLoop;
varying float vFar;
void main() {
  float d = length(vLocal);
  float r = sqrt(vT);
  float band = smoothstep(0.06, 0.0, abs(d - r)) + 0.5 * smoothstep(0.04, 0.0, abs(d - r * 0.62));
  float a = band * (1.0 - vT) * (1.0 - vT) * mix(1.0, 0.32, vLoop);
  vec3 c = vMag >= 7.0 ? vec3(1.0, 0.25, 0.32) : vec3(1.0, 0.45, 0.22);
  gl_FragColor = vec4(c, a * vFar);
}`;
