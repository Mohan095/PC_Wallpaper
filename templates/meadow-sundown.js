// Meadow Sundown — Pure Vanilla JS + Local Three.js Module
import * as THREE from "../vendor/three.module.min.js";

const DEFAULT_MEADOW = { tree: true, birds: 6, squirrel: true, swallows: true, dandelions: 100, wildflowers: 100, motes: true, flowerA: "#f3c227", flowerB: "#f7f4ec", flowerC: "#9a78e2" };
const DEFAULT_SEASON = "summer";
const DEFAULT_WEATHER = { kind: "clear", rain: 100, snow: 100, leafFall: 100 };
const DEFAULT_GRASS = { height: 100, density: 100, bladeColor: "#405e2b", tipColor: "#5f793b", dryColor: "#7c7452", dry: 8 };
const DEFAULT_SEASON_COLORS = { springBlade: "#467a24", springTip: "#8fb24a", autumnBlade: "#5a5626", autumnTip: "#b58f45", winterBlade: "#7d7156", winterTip: "#cbbb95", blossom: "#a782dc", leafA: "#e0a531", leafB: "#cf5a1f", leafC: "#8f341a", snow: "#f3f6fa" };
const DEFAULT_TREE = { x: 15.5, z: -31, size: 100, turn: 0, sway: 5, leafTint: "#e7efdd", barkTint: "#f6f1ec" };
const DEFAULT_VEHICLE = { show: true, type: "van", x: 0.3, z: -7.4, size: 100, turn: 0, body: "#7fbad0", roof: "#f1eee6", carPaint: "#c4573a", carRoof: "#efece4", bikePaint: "#a8322b", bikeFrame: "#202124", lights: "auto", headColor: "#fff0d7", windowColor: "#ffd19b", power: 5 };
const DEFAULT_SKY = { exposure: 100, warmth: 0, sunSize: 100, sunGlow: 100, rays: 100, haze: 100, stars: 100, moonSize: 100, meteors: 100, nightSky: 100 };
const DEFAULT_INTERACTION = { brush: 5, spring: 5, gusts: true };
const DEFAULT_DAY = { progress: 1.0, cycle: false, length: 90 };
const DEFAULT_WIND = { strength: 5, direction: 51.5 };
const DEFAULT_ADVANCED = { camHeight: 1.58, fov: 47, camYaw: 0, detail: 85, pixelRatio: 1.35 };

const DEFAULTS = {
    season: DEFAULT_SEASON,
    meadow: { ...DEFAULT_MEADOW },
    weather: { ...DEFAULT_WEATHER },
    grass: { ...DEFAULT_GRASS },
    seasonColors: { ...DEFAULT_SEASON_COLORS },
    tree: { ...DEFAULT_TREE },
    vehicle: { ...DEFAULT_VEHICLE },
    sky: { ...DEFAULT_SKY },
    interaction: { ...DEFAULT_INTERACTION },
    day: { ...DEFAULT_DAY },
    wind: { ...DEFAULT_WIND },
    advanced: { ...DEFAULT_ADVANCED },
};

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const V4 = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w);
const inst = (a, n) => new THREE.InstancedBufferAttribute(a, n);
const f32 = (a, n) => new THREE.Float32BufferAttribute(a, n);
const LINEAR = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function prng(seed) {
    let n = seed;
    return () => {
        n |= 0;
        n = (n + 1831565813) | 0;
        let e = Math.imul(n ^ (n >>> 15), 1 | n);
        e = (e + Math.imul(e ^ (e >>> 7), 61 | e)) ^ e;
        return ((e ^ (e >>> 14)) >>> 0) / 4294967296;
    };
}
function hash2(a, b) {
    let t = Math.imul(a, 374761393) + Math.imul(b, 668265263);
    t = Math.imul(t ^ (t >>> 13), 1274126177);
    return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    return lerp(lerp(hash2(ix, iy), hash2(ix + 1, iy), u), lerp(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), u), v);
}
function fbm(x, y, o = 4) {
    let s = 0, a = 0.5, w = 0;
    for (let i = 0; i < o; i++) { s += a * vnoise(x, y); w += a; x *= 2.03; y *= 2.03; a *= 0.5; }
    return s / w;
}
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const colorCache = new Map();
function lin(s, fb) {
    const key = s || fb;
    const hit = colorCache.get(key);
    if (hit) return hit;
    let r = 0, g = 0, b = 0;
    const t = String(key).trim();
    const m = t.match(/^rgba?\(([^)]+)\)/i);
    if (m) {
        const p = m[1].split(/[ ,/]+/).filter(Boolean).map(parseFloat);
        r = (p[0] || 0) / 255; g = (p[1] || 0) / 255; b = (p[2] || 0) / 255;
    } else if (t[0] === "#") {
        let h = t.slice(1);
        if (h.length === 3 || h.length === 4) h = h.split("").map((x) => x + x).join("");
        const v = parseInt(h.slice(0, 6), 16) || 0;
        r = ((v >> 16) & 255) / 255; g = ((v >> 8) & 255) / 255; b = (v & 255) / 255;
    } else if (key !== fb) return lin(fb, fb);
    const out = [toLin(r), toLin(g), toLin(b)];
    colorCache.set(key, out);
    return out;
}

const HOME = { x: 0, z: 8 };
const KNOLL = { x: 15.5, z: -31 };
function heightAt(x, z) {
    let t = 0.55 * Math.sin(x * 0.043 + 0.6) * Math.cos(z * 0.037 - 0.4);
    t += 0.9 * (fbm(x * 0.018 + 11, z * 0.018 - 7, 3) - 0.5);
    const i = x - KNOLL.x, s = z - KNOLL.z;
    t += 1.6 * Math.exp(-(i * i + s * s) / 1352);
    t += -0.012 * (z - HOME.z) * sstep(0, 60, HOME.z - z);
    const r = Math.hypot(x - HOME.x, z - HOME.z);
    const a = sstep(140, 620, r);
    const o = fbm(x * 0.0021 + 3, z * 0.0021 + 9, 5);
    return t + a * (78 * Math.pow(o, 1.7) + 4 + 16 * fbm(x * 0.009 - 4, z * 0.009 + 2, 3));
}
function rayGround(o, d, lift) {
    let i = 0.3;
    for (let r = 0; r < 220; r++) {
        const a = 0.06 + i * 0.025, s = i + a;
        const x = o.x + d.x * s, y = o.y + d.y * s, z = o.z + d.z * s;
        if (y - (heightAt(x, z) + lift) < 0) {
            let h = i, f = s;
            for (let g = 0; g < 8; g++) {
                const m = (h + f) / 2;
                if (o.y + d.y * m - (heightAt(o.x + d.x * m, o.z + d.z * m) + lift) < 0) f = m;
                else h = m;
            }
            return { x: o.x + d.x * f, y: o.y + d.y * f, z: o.z + d.z * f, t: f };
        }
        i = s;
        if (i > 120) break;
    }
    return null;
}

const SH_DAY = [0.796, 1.004, 1.117, 0.321, 0.317, 0.781, -0.044, -0.05, -0.064, -0.233, -0.289, -0.418, -0.248, -0.301, -0.441, -0.05, -0.054, -0.067, -0.111, -0.127, -0.184, 0.079, 0.083, 0.101, -0.021, -0.003, 0.018];
const SH_GOLD = [1.138, 1.314, 1.349, 0.487, 0.511, 0.777, -0.508, -0.522, -0.458, -0.146, -0.177, -0.219, 0.023, -0.018, -0.1, -0.309, -0.315, -0.29, 0.522, 0.527, 0.422, 0.459, 0.421, 0.283, 0.245, 0.327, 0.362];
const SH_DUSK = [0.932, 0.826, 0.922, 0.477, 0.445, 0.696, -0.621, -0.432, -0.332, 0.275, 0.221, 0.222, 0.088, 0.086, 0.117, -0.235, -0.191, -0.193, 0.49, 0.294, 0.142, -0.34, -0.258, -0.21, 0.136, 0.07, -0.013];
const SH_NIGHT = [0.63, 0.959, 1.792, 0.224, 0.393, 0.91, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.092, 0.118, 0.146, 0, 0, 0, 0.16, 0.205, 0.252];
const SH_RAIN = [0.507, 0.522, 0.474, 0.416, 0.394, 0.437, -0.017, -0.016, -0.014, -0.026, -0.019, -0.013, -0.013, -0.009, -0.005, -0.032, -0.031, -0.031, -0.059, -0.059, -0.061, 0.017, 0.015, 0.014, -0.12, -0.121, -0.126];
const SH_SNOW = [0.638, 0.711, 0.754, 0.468, 0.485, 0.632, -0.178, -0.17, -0.159, -0.029, -0.018, -0.003, -0.031, -0.021, -0.005, -0.186, -0.177, -0.166, 0.035, 0.023, 0.004, 0.063, 0.058, 0.049, -0.033, -0.047, -0.076];

const MODES = [
    { sky: 0, rays: 0.12, sunMul: 1, shMul: 1, exposure: 1.62, cloud: 0.75, fog: 7e-4, bloom: 0.01, warm: 0, sat: 1.03, contrast: 1, lift: [0, 0, 0.004], fogTint: [0.92, 0.95, 1], wind: 0.62, sunE: [3.955, 3.982, 3.628], sh: SH_DAY },
    { sky: 1, rays: 0.24, sunMul: 0.8, shMul: 0.85, exposure: 0.66, cloud: 0.2, fog: 0.001, bloom: 0.02, warm: 0.06, sat: 1, contrast: 1.06, lift: [0.01, 0.005, 0], fogTint: [0.92, 0.9, 0.84], wind: 0.7, sunE: [8.595, 7.27, 3.629], sh: SH_GOLD },
    { sky: 2, rays: 0.18, sunMul: 1, shMul: 1, exposure: 0.72, cloud: 0, fog: 55e-5, bloom: 0.012, warm: 0, sat: 1.04, contrast: 1.06, lift: [0.006, 0.004, 0.012], fogTint: [0.5, 0.48, 0.56], wind: 0.45, minSun: [0.55, 0.28, 0.14], sunE: [0.053, 0.03, 0.01], sh: SH_DUSK },
    { sky: 3, rays: 0, sunMul: 1, shMul: 1.25, exposure: 0.36, cloud: 0, fog: 0.0011, bloom: 0.035, warm: -0.07, sat: 0.78, contrast: 1.08, lift: [0, 0.004, 0.014], fogTint: [0.9, 0.95, 1.05], wind: 0.32, moon: true, sunE: [1.15, 1.32, 1.7], sh: SH_NIGHT },
];
const SUN_PATH = [[-62, 44], [-25, 17], [3, 0.6], [-4, -16]];
const MOON_PATH = [[2, -40], [0, -26], [-3, -7], [-9, 16]];
const SEASONS = ["spring", "summer", "autumn", "winter"];
const OVER_GAIN = [1, 1.3, 0.85, 0.3];
const OVER_TINT = [[1, 1, 1], [1.07, 0.98, 0.88], [0.86, 0.86, 1], [0.6, 0.7, 1]];

// procedural sky.
const COMMON = `
#define PI 3.14159265
#define RS(a,b,x) (1.0-smoothstep(b,a,x))
uniform float uTime;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uSH[9];
uniform float uSkyKA; uniform float uSkyKB; uniform float uSkyMix; uniform float uSkyDimA; uniform float uGainA; uniform float uGainB;
uniform sampler2D uNoise; uniform vec2 uWindDir; uniform float uWind;
uniform sampler2D uShadow; uniform mat4 uShadowMat; uniform float uShadowStr;
uniform float uFog; uniform vec3 uFogTint; uniform float uCloud;
uniform sampler2D uSim; uniform vec4 uSimRect;
uniform sampler2D uField; uniform vec4 uFieldRect;
uniform float uNight; uniform vec3 uNightFog;
uniform vec4 uHead; uniform vec4 uHead2; uniform vec3 uHeadDir; uniform vec3 uHeadDir2; uniform vec4 uVanGlow; uniform vec4 uVanPos; uniform vec3 uHeadCol; uniform vec3 uWinCol;
uniform float uWxMix; uniform float uOver; uniform vec3 uOverGain;
uniform vec4 uSeason; uniform float uSnow; uniform float uWet; uniform float uRain; uniform float uSnowFall; uniform vec3 uSnowCol;
uniform sampler2D uHeight; uniform vec4 uHeightRect; uniform vec2 uTreeXZ; uniform vec3 uSkyAvg; uniform vec4 uSunDisc;
float groundAt(vec2 xz){ return textureLod(uHeight, (xz - uHeightRect.xy)/uHeightRect.zw, 0.0).r; }
// lo = 1 is the blurred sky the horizon fog is read from: coarse mips and
// soft cloud edges, so a single cloud never streaks the distant hills.
float cN(vec2 p, float lo){
float l = lo*5.0;
float n = textureLod(uNoise, p, l).r*0.56 + textureLod(uNoise, p*2.17 + 0.31, l).g*0.29;
return n + (lo > 0.5 ? 0.075 : textureLod(uNoise, p*4.63 + 0.57, 0.0).b*0.15);
}
float cov2(float a, float b, float n, float lo){ return smoothstep(a - lo*0.12, b + lo*0.12, n)*(1.0 - lo*0.55); }
// The Milky Way: a great circle falling to the right of the view, its
// bright bulge low on the right horizon, broken by dust lanes.
vec3 milky(vec3 d){
vec3 ax = normalize(vec3(0.69, 0.57, 0.43));
float t = dot(d, ax);
vec3 u = normalize(cross(ax, vec3(0.0, 1.0, 0.0)));
float a = atan(dot(d, cross(ax, u)), dot(d, u));
float n = textureLod(uNoise, vec2(a*0.7, t*2.2), 0.0).r;
float n2 = textureLod(uNoise, vec2(a*2.3, t*6.0) + 0.3, 0.0).g;
float n3 = textureLod(uNoise, vec2(a*6.0, t*14.0) + 0.6, 0.0).b;
float w = 0.15 + 0.08*n;
float band = exp(-t*t/(w*w));
float core = exp(-pow((t - 0.015)/(w*0.4), 2.0));
float lane = smoothstep(0.5, 0.72, n2)*core;
vec3 bd = normalize(vec3(0.42, 0.2, -0.88));
float bulge = exp(-dot(d - bd, d - bd)/0.18);
float g = band*(0.3 + 0.7*smoothstep(0.3, 0.72, n))*(0.6 + 0.4*n3)*(0.5 + 1.3*bulge) - lane*0.4*(0.4 + bulge);
return max(g, 0.0)*mix(vec3(0.6, 0.66, 0.9), vec3(1.0, 0.88, 0.76), core*bulge)*1.1;
}
vec3 skyK(float k, vec3 d, float lo){
float e = max(d.y, 0.0);
vec3 sd = normalize(uSunDisc.xyz + vec3(0.0, 1e-4, 0.0));
float mu = max(dot(d, sd), 0.0);
float az = max(dot(normalize(d.xz + 1e-5), normalize(sd.xz + 1e-5)), 0.0);
vec2 cp = d.xz/(e + 0.085);
vec2 dr = uWindDir*uTime*0.0016;
float hz = smoothstep(0.0, 0.035, e);
vec3 c;
if (k < 0.5) {
c = mix(vec3(0.3, 0.37, 0.52), vec3(0.035, 0.07, 0.2), pow(e, 0.4));
c += vec3(0.5, 0.48, 0.42)*pow(mu, 6.0)*0.6 + vec3(0.2, 0.2, 0.2)*pow(1.0 - e, 10.0);
vec2 p = cp*0.1 + dr*2.0 + vec2(0.31, 0.88);
float big = textureLod(uNoise, p*0.3 + 0.21, lo*3.0).g;
float n = cN(p, lo) + (big - 0.5)*0.4;
float cov = cov2(0.545, 0.585, n, lo);
float lit = 0.7;
if (lo < 0.5) {
float nu = cN(p*0.96, 0.0) + (textureLod(uNoise, p*0.96*0.3 + 0.21, 0.0).g - 0.5)*0.4;
float ns = cN(p + normalize(sd.xz + 1e-5)*0.02, 0.0);
lit = clamp(0.6 + (n - nu)*9.0 + (n - ns)*3.0, 0.0, 1.0);
}
vec3 cc = mix(vec3(0.36, 0.41, 0.52), vec3(1.85, 1.82, 1.76), lit);
cc = mix(cc, vec3(0.5, 0.55, 0.66), smoothstep(0.66, 0.8, n)*0.5);
c = mix(c, cc, cov*hz);
} else if (k < 1.5) {
c = mix(vec3(0.52, 0.57, 0.58), vec3(0.15, 0.22, 0.42), pow(e, 0.35));
c += vec3(0.3, 0.28, 0.22)*pow(mu, 3.0);
vec2 p = cp*0.035 + dr*0.7 + vec2(0.71, 0.2);
float n = cN(p, lo);
float cov = cov2(0.46, 0.7, n, lo)*smoothstep(0.08, 0.5, e);
vec3 cc = mix(vec3(0.5, 0.52, 0.52), vec3(0.95, 0.9, 0.78), clamp(0.4 + mu*0.8, 0.0, 1.0));
c = mix(c, cc, cov*0.75);
} else if (k < 2.5) {
c = mix(vec3(0.85, 0.66, 0.56), vec3(0.2, 0.19, 0.28), pow(e, 0.4));
c += vec3(2.6, 1.3, 0.45)*pow(az, 6.0)*exp(-e*10.0) + vec3(0.9, 0.6, 0.4)*pow(mu, 3.0)*0.35;
vec2 p = cp*0.11 + dr*2.0 + vec2(0.37, 0.05);
float big = textureLod(uNoise, cp*0.012 + vec2(0.62, 0.17), lo*3.0).r;
float n = cN(p, lo);
float mask = smoothstep(0.4, 0.58, big + (1.0 - az)*0.22)*smoothstep(0.03, 0.22, e);
float cov = cov2(0.42, 0.6, n, lo)*mask;
vec3 under = mix(vec3(0.42, 0.34, 0.42), vec3(1.25, 0.66, 0.52), pow(az, 3.0)*(1.0 - e));
vec3 cc = mix(vec3(0.24, 0.22, 0.28), under, smoothstep(0.45, 0.72, n));
c = mix(c, cc, cov*0.92);
} else if (k < 3.5) {
c = mix(vec3(0.3, 0.4, 0.72), vec3(0.08, 0.15, 0.38), pow(e, 0.5));
if (lo < 0.5) c += milky(d)*smoothstep(0.0, 0.2, e);
} else if (k < 4.5) {
c = mix(vec3(0.42, 0.42, 0.41), vec3(0.26, 0.27, 0.28), pow(e, 0.6));
float n = cN(cp*0.03 + dr*2.0, lo);
c *= 0.82 + 0.3*n;
} else {
c = mix(vec3(0.6, 0.63, 0.68), vec3(0.42, 0.45, 0.52), pow(e, 0.6));
float n = cN(cp*0.03 + dr*1.2, lo);
c *= 0.88 + 0.2*n;
}
return c;
}
vec3 skyMix(vec3 d, float lo){
vec3 s = vec3(0.0);
if (uOver < 0.999) {
if (uSkyMix < 0.001) s = skyK(uSkyKA, d, lo)*uSkyDimA*uGainA;
else if (uSkyMix > 0.999) s = skyK(uSkyKB, d, lo)*uGainB;
else s = mix(skyK(uSkyKA, d, lo)*uSkyDimA*uGainA, skyK(uSkyKB, d, lo)*uGainB, uSkyMix);
}
if (uOver > 0.001) s = mix(s, mix(skyK(4.0, d, lo), skyK(5.0, d, lo), uWxMix)*uOverGain, uOver);
return s;
}
vec3 skyRad(vec3 d){ return skyMix(d, 0.0); }
uniform sampler2D uFogLUT;
vec3 fogColor(vec3 dir){
float az = degrees(atan(dir.x, -dir.z));
return textureLod(uFogLUT, vec2(clamp((az + 100.0)/200.0, 0.001, 0.999), 0.5), 0.0).rgb;
}
float fogAmount(vec3 wp){
float d = length(wp - cameraPosition);
float hf = exp(-max(wp.y - 2.0, 0.0)*0.018);
return (1.0 - exp(-d*uFog))*mix(0.55, 1.0, hf);
}
vec3 shIrr(vec3 n){
float x=n.x, y=n.y, z=n.z;
vec3 r = 3.141593*0.282095*uSH[0] + 2.094395*0.488603*(uSH[1]*y + uSH[2]*z + uSH[3]*x)
+ 0.785398*(1.092548*(uSH[4]*x*y + uSH[5]*y*z + uSH[7]*x*z) + 0.315392*uSH[6]*(3.0*z*z-1.0) + 0.546274*uSH[8]*(x*x-y*y));
return max(r, vec3(0.0));
}
float gustAt(vec2 xz){
float n1 = textureLod(uNoise, xz*0.0105 - uWindDir*uTime*0.050, 0.0).r;
float n2 = textureLod(uNoise, xz*0.036 - uWindDir*uTime*0.135 + 0.37, 0.0).g;
return smoothstep(0.36, 0.80, n1*0.72 + n2*0.28);
}
float cloudAt(vec3 wp){
if (uCloud <= 0.0) return 1.0;
float n = textureLod(uNoise, wp.xz*0.0019 - uWindDir*uTime*0.0021 + vec2(0.31,0.77), 0.0).b;
return 1.0 - uCloud*smoothstep(0.56, 0.70, n)*0.6;
}
float shadowAt(vec3 wp, float bias, float spread){
vec4 sp = uShadowMat*vec4(wp,1.0);
vec3 c = sp.xyz*0.5+0.5;
if (c.x<0.0||c.x>1.0||c.y<0.0||c.y>1.0||c.z>1.0) return 1.0;
vec2 ts = spread/vec2(textureSize(uShadow,0));
float s = 0.0;
s += step(c.z-bias, texture2D(uShadow, c.xy + vec2(-1.0,-1.0)*ts).r);
s += step(c.z-bias, texture2D(uShadow, c.xy + vec2( 1.0,-1.0)*ts).r);
s += step(c.z-bias, texture2D(uShadow, c.xy + vec2(-1.0, 1.0)*ts).r);
s += step(c.z-bias, texture2D(uShadow, c.xy + vec2( 1.0, 1.0)*ts).r);
s += step(c.z-bias, texture2D(uShadow, c.xy).r)*2.0;
s += step(c.z-bias, texture2D(uShadow, c.xy + vec2( 0.0,-1.6)*ts).r);
s += step(c.z-bias, texture2D(uShadow, c.xy + vec2( 0.0, 1.6)*ts).r);
return mix(1.0, s/8.0, uShadowStr);
}
float shadow1(vec3 wp, float bias){
vec4 sp = uShadowMat*vec4(wp,1.0);
vec3 c = sp.xyz*0.5+0.5;
if (c.x<0.0||c.x>1.0||c.y<0.0||c.y>1.0||c.z>1.0) return 1.0;
return mix(1.0, step(c.z-bias, textureLod(uShadow, c.xy, 0.0).r), uShadowStr);
}
vec3 vanLights(vec3 alb, vec3 N, vec3 wp){
vec3 c = vec3(0.0);
if (uHead.w > 0.0) {
for (int i = 0; i < 2; i++) {
vec3 lp = i == 0 ? uHead.xyz : uHead2.xyz;
vec3 hd = normalize(i == 0 ? uHeadDir : uHeadDir2);
vec3 L = lp - wp; float d = length(L); L /= d;
float ca = dot(-L, hd);
float cone = smoothstep(0.9781, 0.9976, ca);
float reach = RS(15.0, 9.0, d);
c += alb*uHeadCol*cone*reach*uHead.w/(0.6 + d*d*0.06)*(0.4 + 0.6*max(dot(N, L), 0.0));
}
}
if (uVanGlow.w > 0.0) {
vec3 L = uVanGlow.xyz - wp; float d = length(L); L /= d;
c += alb*uWinCol*uVanGlow.w/(1.0 + d*d*0.9)*(0.4 + 0.6*max(dot(N, L), 0.0));
}
return c;
}
float vanShade(vec3 wp){
if (uVanPos.w <= 0.0) return 1.0;
float d = length((wp.xz - uVanPos.xy)*vec2(0.8, 1.25));
return 1.0 - uVanPos.w*RS(uVanPos.z, uVanPos.z*0.3, d);
}
vec3 sunLight(vec3 alb, vec3 N, vec3 V, float sh, float rough, float trans, vec3 tcol){
vec3 L = uSunDir;
float ndl = dot(N, L);
float nl = max(ndl, 0.0);
vec3 diff = alb*(1.0/PI)*nl;
vec3 H = normalize(L+V);
float ndh = max(dot(N,H),0.0), ndv = max(dot(N,V),0.02);
float a = rough*rough, a2 = a*a, dd = ndh*ndh*(a2-1.0)+1.0;
float D = a2/(PI*dd*dd);
float k = a*0.5;
float G = ndv/(ndv*(1.0-k)+k) * nl/(nl*(1.0-k)+k+1e-4);
float F = 0.04 + 0.96*pow(1.0-max(dot(H,V),0.0), 5.0);
vec3 spec = vec3(D*G*F/(4.0*ndv));
float back = max(-ndl, 0.0);
float fwd = pow(max(dot(-V, L), 0.0), 5.0);
vec3 tr = tcol*(back*0.55 + fwd*1.5)*trans*(1.0/PI);
return uSunCol*sh*(diff + spec + tr);
}
`
// Blade bending: wind, the pointer sim and the curved stalk.
const BLADE = `
vec4 fieldAt(vec2 xz){ return textureLod(uField, (xz - uFieldRect.xy)/uFieldRect.zw, 0.0); }
vec2 windVec(vec2 xz, float rnd, out float g){
g = fieldAt(xz).r;
vec2 perp = vec2(-uWindDir.y, uWindDir.x);
float sway = sin(uTime*(1.7+rnd*0.9) + rnd*6.283 + dot(xz, vec2(0.61,0.37)));
float flick = sin(uTime*(5.3+rnd*2.0) + rnd*17.0);
return uWindDir*uWind*(0.10 + 0.78*g + 0.06*sway) + perp*uWind*(sway*(0.05+0.10*g) + flick*0.025*g);
}
vec2 touchAt(vec2 xz){
vec2 uv = (xz - uSimRect.xy)/uSimRect.zw;
if (uv.x<=0.0||uv.y<=0.0||uv.x>=1.0||uv.y>=1.0) return vec2(0.0);
return textureLod(uSim, uv, 0.0).xy;
}
void stalk(vec2 D, float H, float t, out vec3 P, out vec3 T){
float a = length(D);
vec2 dd = a > 1e-4 ? D/a : vec2(0.0, 1.0);
float tilt = a*1.12;
vec3 tip = vec3(dd.x*sin(tilt), cos(tilt), dd.y*sin(tilt))*H;
vec3 p1 = vec3(dd.x*sin(tilt*0.45), cos(tilt*0.45), dd.y*sin(tilt*0.45))*H*0.5;
P = 2.0*t*(1.0-t)*p1 + t*t*tip;
T = normalize(2.0*(1.0-t)*p1 + 2.0*t*(tip-p1) + vec3(0.0,1e-4,0.0));
}
`
const TREE_WIND = `
uniform mat4 uTreeM; uniform vec3 uTreeBase; uniform float uTreeH; uniform float uSway; uniform vec3 uLeafTint; uniform vec3 uBarkTint;
uniform vec3 uBlossom; uniform vec3 uAutA; uniform vec3 uAutB; uniform vec3 uAutC;
vec3 treeWind(vec3 p, float leaf){
float h = clamp((p.y - uTreeBase.y)/uTreeH, 0.0, 1.4);
float g = gustAt(uTreeBase.xz + (p.xz - uTreeBase.xz)*0.35);
vec2 wd = uWindDir; vec2 pd = vec2(-wd.y, wd.x);
float sway = (0.3 + 0.7*g)*uWind*uSway;
float t = uTime;
vec3 off = vec3(wd.x, 0.0, wd.y)*(sway*0.55 + sin(t*0.85)*0.16*sway)*h*h;
off += vec3(pd.x, 0.0, pd.y)*sin(t*0.61 + 1.3)*0.08*sway*h*h;
vec2 r2 = p.xz - uTreeBase.xz; float r = length(r2);
float bw = smoothstep(1.5, 8.0, r)*smoothstep(0.15, 0.6, h);
vec3 n3 = textureLod(uNoise, p.xz*0.045 + vec2(t*0.045, -t*0.035), 0.0).rgb - 0.5;
off += vec3(n3.x, n3.y*0.8, n3.z)*bw*sway*1.25;
off.y += sin(t*1.6 + r*0.55 + p.x*0.3)*0.09*bw*sway;
if (leaf > 0.0) {
vec3 f = vec3(sin(t*8.3 + p.x*7.1 + p.y*3.3), sin(t*9.7 + p.z*6.3 + p.x*2.0), sin(t*7.1 + p.y*5.7 + p.z*2.2));
off += f*0.032*leaf*(0.35 + g)*uWind;
}
return off;
}
`
const FULL_VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }"
// Box sampled every few frames for the ambient particles around the viewer.
const BOX = `
vec3 boxCentre(vec3 box){
vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
vec2 f2 = normalize(fwd.xz + vec2(1e-5));
return vec3(cameraPosition.x + f2.x*box.x*0.3, cameraPosition.y - 1.6, cameraPosition.z + f2.y*box.z*0.3);
}
vec2 boxXZ(vec2 r, vec3 ctr, vec3 box){ return ctr.xz + (fract(r - ctr.xz/box.xz) - 0.5)*box.xz; }
`
const BILL = "vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);"

const SIM_FRAG = `
uniform sampler2D uPrev; uniform vec4 uRect; uniform float uDt; uniform float uTime;
uniform vec2 uB0; uniform vec2 uB1; uniform float uBrushR; uniform float uBrushOn; uniform vec2 uMoveDir; uniform float uSpeed;
uniform vec4 uRip[6]; uniform float uSpring;
varying vec2 vUv;
void main(){
vec4 s = texture2D(uPrev, vUv);
vec2 d = s.xy, v = s.zw;
vec2 p = uRect.xy + vUv*uRect.zw;
vec2 acc = -15.0*uSpring*d - 3.1*sqrt(uSpring)*v;
for (int i=0;i<6;i++){
vec4 r = uRip[i];
float age = uTime - r.z;
if (age < 0.0 || age > 5.0) continue;
vec2 q = p - r.xy; float L = length(q);
float rad = age*7.5;
float q2 = (L-rad)/1.3; float w = exp(-q2*q2);
acc += (q/max(L,1e-3))*w*r.w*70.0*exp(-age*0.75)/(1.0 + L*0.05);
}
v += acc*uDt;
d += v*uDt;
if (uBrushOn > 0.0){
vec2 ab = uB1 - uB0;
float h = clamp(dot(p-uB0, ab)/max(dot(ab,ab),1e-6), 0.0, 1.0);
vec2 q = p - (uB0 + ab*h);
float L = length(q);
float f = RS(uBrushR, uBrushR*0.2, L);
if (f > 0.0){
vec2 rd = L > 1e-3 ? q/L : uMoveDir;
vec2 T = (rd*0.95 + uMoveDir*min(uSpeed*0.18, 0.75))*(0.55 + 0.75*f);
float m = clamp(f*uDt*26.0*uBrushOn, 0.0, 1.0);
d = mix(d, T, m);
v *= 1.0 - m*0.9;
}
}
d = clamp(d, vec2(-1.6), vec2(1.6));
gl_FragColor = vec4(d, v);
}`

const SKY_FRAG = `
uniform mat4 uInvVP; uniform float uPixAng; uniform vec4 uMet[4]; uniform vec4 uMetB[4]; uniform vec4 uMoonDisc; uniform float uSunGlow; uniform float uSunSize; uniform float uMoonSize; uniform float uStars;
varying vec2 vNdc;
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
vec3 starLayer(vec3 d, float N, float prob, float bright, float sharp, float seed){
float el = asin(clamp(d.y, -1.0, 1.0)), az = atan(d.x, -d.z);
float rows = N*0.5;
float iy = floor((el/PI + 0.5)*rows);
float cel = cos(((iy + 0.5)/rows - 0.5)*PI);
float cols = max(floor(N*cel), 1.0);
float ix = floor((az/(2.0*PI) + 0.5)*cols);
vec2 cell = vec2(ix, iy) + seed;
if (h21(cell) > prob) return vec3(0.0);
vec2 j = vec2(h21(cell + 1.7), h21(cell + 5.3))*0.6 + 0.2;
float sel = ((iy + j.y)/rows - 0.5)*PI, saz = ((ix + j.x)/cols - 0.5)*2.0*PI;
vec3 sd = vec3(sin(saz)*cos(sel), sin(sel), -cos(saz)*cos(sel));
float ang = length(d - sd);
float mag = pow(h21(cell + 9.1), sharp);
float b = bright*mag + 0.12;
float tw = 0.72 + 0.28*sin(uTime*(2.5 + 6.0*h21(cell + 3.3)) + h21(cell)*60.0);
float g = exp(-pow(ang/(uPixAng*(0.75 + 0.5*mag)), 2.0));
vec3 tint = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.85, 0.66), h21(cell + 2.2));
return tint*b*g*tw;
}
vec3 meteors(vec3 d){
float eld = degrees(asin(clamp(d.y, -1.0, 1.0))), azd = degrees(atan(d.x, -d.z));
float pxd = degrees(uPixAng);
vec3 c = vec3(0.0);
for (int i = 0; i < 4; i++){
vec4 m = uMet[i], mb = uMetB[i];
float age = uTime - m.w;
if (age < 0.0 || age > mb.y) continue;
float life = age/mb.y;
vec2 dir = vec2(cos(m.z), sin(m.z));
vec2 head = m.xy + dir*mb.x*age;
float ce = cos(radians(eld));
vec2 p = vec2((azd - head.x)*ce, eld - head.y);
vec2 dd = normalize(vec2(dir.x*ce, dir.y));
float along = -dot(p, dd);
float across = abs(p.x*dd.y - p.y*dd.x);
float tail = mb.z*min(1.0, age*3.0);
float fade = smoothstep(0.0, 0.12, life)*(1.0 - smoothstep(0.65, 1.0, life));
float w = pxd*(1.3 - 0.6*clamp(along/max(tail, 1e-3), 0.0, 1.0));
float trail = (along > 0.0 && along < tail) ? exp(-(across*across)/(w*w))*pow(1.0 - along/tail, 1.7) : 0.0;
float headG = exp(-dot(p, p)/(pxd*pxd*3.5));
c += vec3(0.82, 0.93, 1.0)*(trail + headG*1.8)*mb.w*fade;
}
return c;
}
void main(){
vec4 p = uInvVP*vec4(vNdc, 1.0, 1.0);
vec3 d = normalize(p.xyz/p.w - cameraPosition);
vec3 c = min(skyRad(d), vec3(80.0));
if (uSunDisc.w > 0.0) {
float a = length(d - uSunDisc.xyz);
float R = 0.0085*uSunSize;
float low = RS(0.45, 0.0, uSunDisc.y);
vec3 sc = mix(vec3(1.0, 0.95, 0.86), vec3(1.0, 0.58, 0.26), low);
float mu = sqrt(max(1.0 - (a*a)/(R*R), 0.0));
float disc = RS(R, R*0.93, a)*(0.5 + 0.5*mu);
float g = uSunGlow;
vec3 glow = sc*(exp(-a/0.035)*2.6 + exp(-a/0.14)*0.4 + exp(-a/0.5)*0.06)*g;
vec2 hz2 = normalize(d.xz + 1e-5), sz2 = normalize(uSunDisc.xz + 1e-5);
glow += sc*exp(-max(d.y, 0.0)*9.0)*pow(max(dot(hz2, sz2), 0.0), 6.0)*0.6*g*(0.4 + low);
c += (sc*disc*170.0 + glow*1.25)*uSunDisc.w;
}
if (uMoonDisc.w > 0.0) {
vec3 md = uMoonDisc.xyz;
float a = length(d - md);
float R = 0.0135*uMoonSize;
if (a < R*1.05) {
vec3 rt = normalize(cross(md, vec3(0.0, 1.0, 0.0)));
vec3 up = cross(rt, md);
vec2 q = vec2(dot(d - md, rt), dot(d - md, up))/R;
float rr = dot(q, q);
vec3 n = vec3(q, sqrt(max(1.0 - rr, 0.0)));
float lit = smoothstep(-0.05, 0.14, dot(n, normalize(vec3(0.78, 0.22, 0.42))));
float m1 = textureLod(uNoise, q*0.33 + vec2(0.41, 0.17), 0.0).a;
float m2 = textureLod(uNoise, q*1.1 + vec2(0.13, 0.71), 0.0).r;
float alb = 0.58 + 0.42*RS(0.52, 0.36, m1) - 0.08*m2;
vec3 mc = vec3(1.0, 0.97, 0.9)*alb*(lit*(0.55 + 0.45*n.z) + 0.03);
c = mix(c, mc*22.0*uMoonDisc.w, RS(1.0, 0.92, rr)*smoothstep(-0.01, 0.01, md.y + 0.004));
}
c += vec3(0.72, 0.8, 1.0)*(exp(-a/0.022)*0.35 + exp(-a/0.14)*0.07)*uMoonDisc.w;
}
if (uNight > 0.001 && d.y > -0.02) {
float ext = smoothstep(-0.01, 0.16, d.y);
float mw = dot(milky(d), vec3(0.3333));
vec3 st = starLayer(d, 520.0, 0.10, 7.0, 7.0, 0.0) + starLayer(d, 1100.0, 0.07 + clamp(mw*0.15, 0.0, 0.2), 1.4, 9.0, 31.7);
float dark = RS(1.1, 0.35, dot(c, vec3(0.2126, 0.7152, 0.0722)));
c += (st*ext*dark*uStars + meteors(d)*(1.0 - uOver))*uNight;
}
float hz = RS(0.06, -0.04, d.y);
c = mix(c, fogColor(d), hz);
gl_FragColor = vec4(c, 1.0);
}`

const GROUND_FRAG = `
varying vec3 vWP; varying vec3 vN;
void main(){
vec3 V = normalize(cameraPosition - vWP);
float dist = length(vWP - cameraPosition);
float n1 = texture2D(uNoise, vWP.xz*0.0061).r;
float n2 = texture2D(uNoise, vWP.xz*0.027 + 0.3).g;
float n3 = texture2D(uNoise, vWP.xz*0.11 + 0.7).b;
vec3 alb = mix(vec3(0.050,0.078,0.020), vec3(0.090,0.105,0.032), smoothstep(0.3,0.75,n1));
alb = mix(alb, vec3(0.16,0.14,0.065), smoothstep(0.58,0.78,n2*0.6+n1*0.4)*0.55);
alb = mix(alb, alb*vec3(0.9, 1.18, 0.8), uSeason.x);
alb = mix(alb, mix(vec3(0.13,0.10,0.04), vec3(0.20,0.15,0.06), n1), uSeason.z*0.7 + uSeason.w*0.5);
alb *= 0.82 + 0.36*n3;
float under = 1.0 - smoothstep(48.0, 92.0, dist);
alb = mix(alb, vec3(0.020,0.028,0.009), under*0.9);
if (uSeason.z > 0.001) {
float near = 1.0 - smoothstep(4.0, 13.0, length(vWP.xz - uTreeXZ));
float lit = smoothstep(0.52, 0.66, n2*0.55 + n3*0.45 + near*0.35)*uSeason.z;
vec3 lc = mix(vec3(0.36, 0.16, 0.035), vec3(0.42, 0.27, 0.05), n3);
alb = mix(alb, lc*(0.6 + 0.5*n1), lit*(0.35 + 0.5*near));
}
float sn = 0.0;
vec3 N = normalize(vN);
if (uSnow > 0.001) {
float cover = clamp((uSnow - 0.15 + (n1 - 0.5)*0.55 + (n2 - 0.5)*0.25)*2.2, 0.0, 1.0);
sn = cover;
alb = mix(alb, uSnowCol*(0.93 + 0.07*n3), sn);
under *= 1.0 - sn;
N = normalize(N + vec3(n2 - 0.5, 0.0, n3 - 0.5)*0.22*sn);
}
float wet = uWet*(1.0 - sn);
alb *= 1.0 - 0.42*wet;
float g = gustAt(vWP.xz);
vec3 Nc = normalize(N + vec3(uWindDir.x, 0.0, uWindDir.y)*g*0.5*uWind*(1.0 - sn));
float sh = shadowAt(vWP + N*0.05, 0.0015, 1.5)*cloudAt(vWP)*vanShade(vWP);
vec3 c = sunLight(alb, Nc, V, sh*mix(1.0, 0.35, under), mix(mix(0.95, 0.45, wet), 0.7, sn), 0.7*(1.0-under)*(1.0 - sn), alb*vec3(1.8,2.0,0.8));
c += alb*(1.0/PI)*shIrr(N)*mix(1.0, 0.5, under);
c *= 1.0 + 0.22*g*uWind*(1.0-under)*(1.0 - sn);
if (wet > 0.01) {
float fr = 0.04 + 0.96*pow(1.0 - max(dot(N, V), 0.0), 5.0);
c += skyRad(reflect(-V, N))*fr*wet*0.5*(1.0 - under*0.7);
}
if (sn > 0.01) {
vec2 cell = floor(vWP.xz*70.0);
float h = fract(sin(dot(cell, vec2(12.9898, 78.233)) + floor(dot(V, vec3(31.0, 17.0, 23.0))))*43758.5453);
vec3 Hs = normalize(uSunDir + V);
float gl = step(0.9965, h)*pow(max(dot(N, Hs), 0.0), 3.0)*(1.0 - smoothstep(6.0, 30.0, dist));
c += uSunCol*sh*gl*sn*6.0;
}
c += vanLights(alb, N, vWP);
c = mix(c, fogColor(-V), fogAmount(vWP));
gl_FragColor = vec4(c, 1.0);
}`

const GRASS_VERT = `
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC;
uniform float uFadeNear; uniform float uFadeFar; uniform float uPix; uniform float uStem; uniform float uGrow;
uniform float uGrassH; uniform vec3 uBlade; uniform vec3 uTip; uniform vec3 uDryC; uniform float uDry;
varying vec3 vWP; varying vec3 vN; varying vec3 vS; varying float vT; varying float vSide;
varying vec3 vAlb; varying vec3 vFogC; varying float vFogF; varying float vSh; varying float vKind;
void main(){
vec3 root = iA.xyz; float rnd = iA.w;
float kind = iC.z;
float dist = length(root - cameraPosition);
float fade = 1.0 - smoothstep(uFadeNear, uFadeFar, dist);
float Hh = iB.x*fade*uGrow*uGrassH;
float sd = uSnow*(0.09 + 0.07*textureLod(uNoise, root.xz*0.11, 0.0).r);
if (uSnow > 0.001 && kind < 2.5) {
float tuft = smoothstep(0.52, 0.78, textureLod(uNoise, root.xz*0.21 + 0.4, 0.0).g);
float keepP = mix(1.0, (uStem > 0.5 ? 0.25 : 0.035) + 0.42*tuft, uSnow);
float keep = step(fract(rnd*31.7), keepP);
Hh = Hh*keep > sd*1.35 ? Hh - sd : 0.0;
root.y += sd;
}
float g;
vec2 w = windVec(root.xz, rnd, g);
if (uSnow > 0.001) w *= 1.0 - 0.45*uSnow;
float stiff = kind > 1.5 ? 0.55 : clamp(Hh/0.55, 0.45, 1.5);
vec2 D = vec2(cos(iC.x), sin(iC.x))*iB.w*(1.0 + 0.35*uWet) + w*stiff + touchAt(root.xz)*(kind > 2.5 ? 0.8 : 1.0);
if (uRain > 0.001) {
float ph = uTime*2.3 + rnd*41.0;
float k = floor(ph), f = ph - k;
float h = fract(sin(k*12.9898 + rnd*78.233)*43758.5453);
float kick = step(1.0 - 0.55*uRain, h)*exp(-f*7.0)*sin(f*34.0);
float ang = h*40.0;
D += vec2(cos(ang), sin(ang))*kick*0.14*clamp(0.5/max(Hh, 0.12), 0.4, 2.0);
}
float a = length(D); if (a > 1.35) D *= 1.35/a;
float t = position.y;
vec3 P, T;
stalk(D, Hh, t, P, T);
vec3 S0 = vec3(-sin(iB.z), 0.0, cos(iB.z));
vec3 Sb = a > 1e-3 ? vec3(-D.y, 0.0, D.x)/a : S0;
if (dot(Sb, S0) < 0.0) Sb = -Sb;
vec3 S = normalize(mix(S0, Sb, clamp(a, 0.0, 1.0)*0.6));
S = normalize(S - T*dot(S, T));
float wdt;
if (uStem > 0.5) {
float head = kind > 2.5 ? 0.0 : smoothstep(0.78, 0.83, t)*pow(max(sin(PI*clamp((t-0.79)/0.21,0.0,1.0)),0.0), 0.6);
wdt = iB.y + head*0.0085;
} else {
wdt = iB.y*(1.0 - pow(t, 2.3))*(0.78 + 0.22*smoothstep(0.0, 0.18, t));
}
wdt = max(wdt, dist*uPix*0.75*(1.0 - t*0.8));
vec3 wp = root + P + S*position.x*wdt*0.5;
vec3 N = normalize(cross(S, T));
vWP = wp; vN = N; vS = S; vT = t; vSide = position.x; vKind = kind;
float tone = iC.y, ct = floor(iC.w)/100.0;
float pch = fract(iC.w);
vec3 c1 = uBlade, c2 = uTip, c0 = uBlade*vec3(0.27, 0.27, 0.33);
vec3 lush = c2*vec3(0.35, 0.62, 0.77), olive = c2*vec3(1.30, 0.87, 1.18);
vec3 alb = mix(c0, c1, smoothstep(0.0, 0.42, t));
vec3 tipc = mix(c2, mix(lush, olive, smoothstep(0.35, 0.75, pch)), 0.55);
alb = mix(alb, tipc, smoothstep(0.38, 1.0, t)*(0.55 + 0.45*ct));
alb = mix(alb, alb*vec3(1.14, 1.0, 0.78), smoothstep(0.55, 1.0, ct)*0.5);
alb *= tone*(0.85 + 0.3*pch);
bool isDry = (kind > 0.5 && kind < 1.5) ? fract(rnd*13.7) < uDry/0.08 : (kind < 0.5 && fract(rnd*7.31) < max(uDry - 0.08, 0.0)/0.92);
if (isDry) alb = mix(uDryC*vec3(0.25, 0.31, 0.29), uDryC*tone, smoothstep(0.05,0.6,t));
if (uStem > 0.5) {
vec3 stemC = mix(vec3(0.045,0.075,0.02), vec3(0.14,0.16,0.06), t);
vec3 headC = vec3(0.21, 0.175, 0.09)*tone;
vec3 straw = uDryC*vec3(0.55, 0.5, 0.42)*tone;
float ripe = uSeason.z + uSeason.w;
stemC = mix(stemC, mix(straw*0.55, straw, t), ripe);
headC = mix(mix(headC, vec3(0.09, 0.14, 0.04)*tone, uSeason.x), straw*1.15, ripe);
alb = kind > 2.5 ? mix(vec3(0.05,0.085,0.025), vec3(0.11,0.17,0.06), t) : mix(stemC, headC, smoothstep(0.78, 0.84, t));
}
vAlb = alb;
vec3 mid = root + vec3(0.0, Hh*0.6, 0.0);
vSh = shadow1(mid, 0.004)*(1.0 - uCloud*smoothstep(0.56, 0.70, fieldAt(root.xz).g)*0.6)*vanShade(root);
vFogF = fogAmount(wp);
vFogC = vFogF > 0.004 ? fogColor(normalize(wp - cameraPosition)) : vec3(0.0);
gl_Position = projectionMatrix*viewMatrix*vec4(wp, 1.0);
}`
const GRASS_FRAG = `
uniform float uStem;
varying vec3 vWP; varying vec3 vN; varying vec3 vS; varying float vT; varying float vSide;
varying vec3 vAlb; varying vec3 vFogC; varying float vFogF; varying float vSh; varying float vKind;
void main(){
vec3 V = normalize(cameraPosition - vWP);
vec3 N = normalize(vN);
if (dot(N, V) < 0.0) N = -N;
float t = clamp(vT, 0.0, 1.0);
float side = clamp(vSide, -1.0, 1.0);
vec3 Nr = normalize(N + normalize(vS + vec3(1e-5))*side*0.5);
vec3 alb = max(vAlb, vec3(0.0));
alb *= 0.9 + 0.14*(1.0 - abs(side));
if (uStem > 0.5 && vKind < 2.5 && t > 0.79) alb *= 0.75 + 0.5*fract(sin(floor(t*95.0)*12.9898)*43758.5);
float ao = mix(mix(0.16, 0.62, uSnow), 1.0, pow(t, 0.75));
float self = mix(mix(0.22, 0.6, uSnow), 1.0, smoothstep(0.0, 0.8, t));
alb *= 1.0 - 0.32*uWet;
vec3 tcol = alb*vec3(1.85, 2.0, 0.9) + vec3(0.008, 0.012, 0.0);
vec3 Nl = normalize(Nr + vec3(0.0, 0.55, 0.0));
vec3 c = sunLight(alb, Nl, V, vSh*self, mix(0.56, 0.3, uWet), 1.0, tcol);
c += alb*(1.0/PI)*shIrr(normalize(Nr + vec3(0.0, 0.7, 0.0)))*ao;
if (uWet > 0.01) {
float fr = 0.03 + 0.97*pow(1.0 - abs(dot(Nr, V)), 5.0);
c += uSkyAvg*fr*uWet*0.22*ao;
}
c += vanLights(alb*mix(0.5, 1.0, t), Nl, vWP);
c = mix(c, vFogC, vFogF);
gl_FragColor = vec4(c, 1.0);
}`

const PUFF_VERT = `
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute float iBlown; uniform float uYellow;
varying vec2 vUv; varying float vA; varying vec3 vWP; varying float vSh; varying vec3 vFogC; varying float vFogF; varying float vYel;
void main(){
vYel = step(fract(iA.w*7.77 + 0.13), uYellow);
vec3 root = iA.xyz;
float g; vec2 w = windVec(root.xz, iA.w, g);
vec2 D = vec2(cos(iC.x), sin(iC.x))*iB.w + w*0.55 + touchAt(root.xz)*0.8;
float a = length(D); if (a > 1.35) D *= 1.35/a;
vec3 P, T; stalk(D, iB.x, 1.0, P, T);
vec3 c = root + P + T*0.012;
float age = uTime - iBlown;
float gone = vYel > 0.5 ? 0.0 : smoothstep(0.0, 0.35, age)*(1.0 - smoothstep(24.0, 30.0, age));
float R = (vYel > 0.5 ? 0.021 : 0.026)*(1.0 - gone*0.85);
vA = 1.0 - gone;
${BILL}
vec3 wp = c + (right*position.x + up*position.y)*R;
vUv = position.xy*0.5 + 0.5; vWP = c;
vSh = shadowAt(c, 0.004, 2.0)*cloudAt(c);
vFogF = fogAmount(c); vFogC = fogColor(normalize(c - cameraPosition));
gl_Position = projectionMatrix*viewMatrix*vec4(wp, 1.0);
}`
const PUFF_FRAG = `
uniform sampler2D uPuff; uniform sampler2D uBloom; uniform vec3 uFlowerA;
varying vec2 vUv; varying float vA; varying vec3 vWP; varying float vSh; varying vec3 vFogC; varying float vFogF; varying float vYel;
void main(){
vec4 t = vYel > 0.5 ? texture2D(uBloom, vUv) : texture2D(uPuff, vUv);
float a = t.a*vA;
if (a < 0.02) discard;
vec3 V = normalize(cameraPosition - vWP);
float back = pow(max(dot(-V, uSunDir), 0.0), 3.0)*(1.0 - vYel*0.7);
vec3 alb = vYel > 0.5 ? uFlowerA*t.r*0.8 : t.rgb*0.95;
vec3 c = alb*(1.0/PI)*(shIrr(vec3(0.0,1.0,0.0))*1.5 + uSunCol*vSh*(0.85 + 2.6*back));
c = mix(c, vFogC, vFogF);
gl_FragColor = vec4(c*a, a);
}`
const WILD_VERT = `
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC;
varying vec2 vUv; varying vec3 vWP; varying vec3 vN; varying float vSh; varying vec3 vFogC; varying float vFogF; varying float vType;
void main(){
vec3 root = iA.xyz;
float g; vec2 w = windVec(root.xz, iA.w, g);
vec2 D = vec2(cos(iC.x), sin(iC.x))*iB.w + w*0.5 + touchAt(root.xz)*0.85;
float a = length(D); if (a > 1.35) D *= 1.35/a;
vec3 P, T; stalk(D, iB.x, 1.0, P, T);
vec3 c = root + P + T*0.004;
float type = floor((fract(iC.w) - 0.5)*10.0 + 0.5);
vType = type;
float R = (type < 0.5 ? 0.022 : type < 1.5 ? 0.027 : type < 2.5 ? 0.017 : 0.012)*(0.85 + 0.3*fract(iA.w*9.1));
vec3 toCam = normalize(cameraPosition - c);
vec3 N = normalize(vec3(0.0, 1.0, 0.0)*0.8 + toCam*0.35 + T*0.4 + vec3(fract(iA.w*17.0) - 0.5, 0.0, fract(iA.w*29.0) - 0.5)*0.5);
vec3 rgt = normalize(cross(N, abs(N.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
vec3 up = cross(rgt, N);
float spin = iA.w*6.283;
vec2 q = vec2(position.x*cos(spin) - position.y*sin(spin), position.x*sin(spin) + position.y*cos(spin));
vec3 wp = c + (rgt*q.x + up*q.y)*R;
vec2 cell = vec2(mod(type, 2.0), floor(type/2.0));
vUv = (vec2(position.x, -position.y)*0.5 + 0.5)*0.5 + cell*0.5;
vUv.y = 1.0 - vUv.y;
vWP = c; vN = N;
vSh = shadowAt(c, 0.004, 2.0)*cloudAt(c);
vFogF = fogAmount(c); vFogC = fogColor(normalize(c - cameraPosition));
gl_Position = projectionMatrix*viewMatrix*vec4(wp, 1.0);
}`
const WILD_FRAG = `
uniform sampler2D uWild; uniform vec3 uFlowerA; uniform vec3 uFlowerB; uniform vec3 uFlowerC;
varying vec2 vUv; varying vec3 vWP; varying vec3 vN; varying float vSh; varying vec3 vFogC; varying float vFogF; varying float vType;
void main(){
vec4 t = texture2D(uWild, vUv);
if (t.a < 0.35) discard;
vec3 petal = vType < 0.5 ? uFlowerA : vType < 1.5 ? uFlowerB : vType < 2.5 ? uFlowerC : uFlowerC*vec3(0.62, 0.95, 1.5);
vec3 mid = vType < 0.5 ? uFlowerA*vec3(0.75, 0.8, 0.4) : vType < 2.5 ? uFlowerA : vec3(0.9);
float gm = clamp(t.g*1.6, 0.0, 1.0);
vec3 alb = mix(petal*(0.25 + 0.75*t.r), mid*(0.4 + 0.6*t.g), gm);
alb *= 1.0 - 0.25*uWet;
vec3 V = normalize(cameraPosition - vWP);
vec3 N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
float ndl = dot(N, uSunDir);
float back = pow(max(dot(-V, uSunDir), 0.0), 3.0);
vec3 c = uSunCol*vSh*alb*(1.0/PI)*(max(ndl, 0.0)*0.85 + 0.25 + back*1.2);
c += alb*(1.0/PI)*shIrr(normalize(N + vec3(0.0, 0.6, 0.0)))*0.9;
c += vanLights(alb, N, vWP);
c = mix(c, vFogC, vFogF);
gl_FragColor = vec4(c, 1.0);
}`
const RAIN_VERT = `
attribute vec4 iR; uniform vec3 uBox; uniform float uAmt; uniform float uPixAng;
varying float vA; varying float vX; varying vec3 vCol;
void main(){
if (iR.w > uAmt) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
vec3 ctr = boxCentre(uBox);
float spd = 7.0 + 3.0*fract(iR.w*71.3);
vec2 drift = uWindDir*(0.5 + uWind*3.2);
float H = uBox.y;
float ty = fract(iR.y + uTime*spd/H);
vec3 p;
p.xz = boxXZ(iR.xz, ctr, uBox) + drift*(ty*H/spd);
p.y = ctr.y + H*0.82 - ty*H;
vec3 vel = normalize(vec3(drift.x, -spd, drift.y));
float len = spd*0.03 + 0.05;
vec3 toC = cameraPosition - p; float dist = length(toC);
vec3 side = normalize(cross(vel, toC/dist));
float wdt = max(0.0018, dist*uPixAng*0.85);
vec3 wp = p + side*position.x*wdt - vel*(position.y*0.5 + 0.5)*len;
vX = position.x;
float edge = 1.0 - smoothstep(uBox.x*0.34, uBox.x*0.5, length(p.xz - ctr.xz));
vA = edge*smoothstep(0.3, 1.5, dist)*smoothstep(0.0, 0.05, ty)*smoothstep(-0.05, 0.25, p.y - groundAt(p.xz));
vec3 V = toC/dist;
vCol = vA > 0.001 ? skyRad(normalize(vec3(-V.x, 0.4, -V.z)))*0.8 + vanLights(vec3(1.0), V, p)*3.0 : vec3(0.0);
gl_Position = projectionMatrix*viewMatrix*vec4(wp, 1.0);
}`
const RAIN_FRAG = `
varying float vA; varying float vX; varying vec3 vCol;
void main(){
float a = vA*(1.0 - vX*vX);
if (a < 0.002) discard;
gl_FragColor = vec4(vCol*a*0.5, a*0.3);
}`
const SNOW_VERT = `
attribute vec4 iR; uniform vec3 uBox; uniform float uAmt; uniform float uPixAng;
varying float vA; varying vec2 vQ; varying vec3 vWP; varying float vBlur;
void main(){
if (iR.w > uAmt) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
vec3 ctr = boxCentre(uBox);
float spd = 0.7 + 0.65*fract(iR.w*51.7);
float H = uBox.y;
float ty = fract(iR.y + uTime*spd/H);
float tf = ty*H/spd;
vec2 drift = uWindDir*(0.25 + uWind*1.5);
float ph = iR.w*40.0;
vec3 p;
p.xz = boxXZ(iR.xz, ctr, uBox) + drift*tf;
p.x += sin(uTime*(0.6 + iR.x) + ph)*0.3 + sin(tf*1.1 + ph*2.0)*0.25;
p.z += cos(uTime*(0.5 + iR.z) + ph)*0.3 + cos(tf*0.9 + ph)*0.2;
p.y = ctr.y + H*0.85 - ty*H;
vec3 toC = cameraPosition - p; float dist = length(toC);
${BILL}
float size = 0.0055 + 0.0075*pow(fract(iR.w*13.7), 1.5);
float blur = RS(2.2, 0.5, dist);
float S = max(size*(1.0 + blur*3.5), dist*uPixAng*1.5);
vBlur = blur;
float edge = 1.0 - smoothstep(uBox.x*0.34, uBox.x*0.5, length(p.xz - ctr.xz));
vA = edge*smoothstep(0.15, 0.5, dist)*clamp(size*2.2/S, 0.2, 1.0)*smoothstep(0.0, 0.05, ty)*smoothstep(-0.02, 0.15, p.y - groundAt(p.xz));
vQ = position.xy; vWP = p;
gl_Position = projectionMatrix*viewMatrix*vec4(p + (right*position.x + up*position.y)*S, 1.0);
}`
const SNOW_FRAG = `
varying float vA; varying vec2 vQ; varying vec3 vWP; varying float vBlur;
void main(){
float d = length(vQ);
float a = vA*RS(1.0, mix(0.3, 0.0, vBlur), d)*(1.0 - 0.55*vBlur);
if (a < 0.003) discard;
vec3 V = normalize(cameraPosition - vWP);
float back = pow(max(dot(-V, uSunDir), 0.0), 4.0);
vec3 c = uSnowCol*(1.0/PI)*(shIrr(vec3(0.0, 1.0, 0.0))*1.5 + uSunCol*(0.6 + back*1.5)) + vanLights(uSnowCol, V, vWP)*1.6;
c = mix(c, fogColor(-V), fogAmount(vWP));
gl_FragColor = vec4(c*a, a);
}`
const FALL_VERT = `
attribute vec4 iR; attribute vec4 iS;
uniform vec3 uCanopyC; uniform vec3 uCanopyR; uniform float uLeafAmt; uniform float uPetalAmt; uniform float uPetalShare; uniform vec3 uBox;
varying vec2 vUv; varying vec3 vWP; varying vec3 vN; varying vec3 vCol; varying float vA;
vec3 rot(vec3 v, vec3 k, float a){ return v*cos(a) + cross(k, v)*sin(a) + k*dot(k, v)*(1.0 - cos(a)); }
void main(){
bool petal = fract(iS.z*5.31) < uPetalShare;
if (iR.w > (petal ? uPetalAmt : uLeafAmt)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
bool tree = iS.x < 0.62;
vec3 p; float landed = 0.0, a = 1.0, t;
if (tree) {
float T = 16.0 + 12.0*iS.w;
float ph = fract(uTime/T + iR.w*13.0);
t = ph*T;
vec3 s0 = uCanopyC + (iR.xyz*2.0 - 1.0)*uCanopyR*vec3(0.8, 0.55, 0.8);
float g0 = groundAt(s0.xz);
float fallT = max(s0.y - g0, 0.5)/(petal ? 0.8 : 1.15);
float tf = min(t, fallT);
vec2 d = uWindDir*(0.25 + uWind*1.5)*tf + vec2(sin(tf*1.6 + iS.y*20.0), cos(tf*1.25 + iS.w*20.0))*0.7*min(tf, 1.5);
p = vec3(s0.x + d.x, mix(s0.y, g0, tf/fallT), s0.z + d.y);
p.y = max(p.y, groundAt(p.xz) + 0.012);
landed = step(fallT, t);
a = smoothstep(0.0, 0.02, ph)*(1.0 - smoothstep(0.8, 1.0, ph));
} else {
vec3 box = uBox;
vec3 ctr = boxCentre(box);
float spd = 0.6 + uWind*2.6;
t = uTime + iR.w*50.0;
p.xz = boxXZ(iR.xz + uWindDir*uTime*spd/box.xz, ctr, box);
float gust = fieldAt(p.xz).r;
float lift = (0.25 + 0.75*max(0.0, sin(t*0.37 + iS.y*9.0)))*(0.5 + 1.8*gust);
p.y = groundAt(p.xz) + 0.05 + lift*(0.5 + 1.5*iR.y);
float edge = 1.0 - smoothstep(box.x*0.34, box.x*0.5, length(p.xz - ctr.xz));
a = edge*smoothstep(0.4, 1.2, length(cameraPosition - p));
}
vec3 k = normalize(vec3(iS.y - 0.5, iS.z - 0.5 + 0.2, iS.w - 0.5));
float ang = t*(2.2 + 3.5*iS.y) + iS.z*6.283;
vec3 X = rot(vec3(1.0, 0.0, 0.0), k, ang), Z = rot(vec3(0.0, 0.0, 1.0), k, ang);
float yaw = iS.y*6.283;
vec3 Xl = vec3(cos(yaw), 0.0, sin(yaw)), Zl = vec3(-sin(yaw), 0.0, cos(yaw));
X = normalize(mix(X, Xl, landed)); Z = normalize(mix(Z, Zl, landed));
float size = petal ? 0.016 + 0.009*iS.w : 0.042 + 0.024*iS.w;
vec3 wp = p + (X*position.x + Z*position.y)*size;
int cell = petal ? (iS.x > 0.9 ? 3 : 2) : (iS.w > 0.55 ? 1 : 0);
vec2 c2 = vec2(float(cell - (cell/2)*2), float(cell/2));
vUv = (position.xy*0.5 + 0.5)*0.5 + vec2(c2.x, 1.0 - c2.y)*0.5;
vN = normalize(cross(X, Z));
float pick = fract(iS.w*7.3 + iR.z);
vec3 au = mix(uAutA, uAutB, smoothstep(0.25, 0.65, pick));
au = mix(au, uAutC, smoothstep(0.72, 0.96, pick));
vCol = petal ? uBlossom*(0.9 + 0.2*iS.y) : au*(0.75 + 0.35*iS.y);
vA = a;
vWP = p;
gl_Position = projectionMatrix*viewMatrix*vec4(wp, 1.0);
}`
const FALL_FRAG = `
uniform sampler2D uFallTex;
varying vec2 vUv; varying vec3 vWP; varying vec3 vN; varying vec3 vCol; varying float vA;
void main(){
vec4 t = texture2D(uFallTex, vUv);
if (t.a < 0.4 || vA < 0.02) discard;
vec3 V = normalize(cameraPosition - vWP);
vec3 N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
vec3 alb = vCol*t.r*(1.0 - 0.25*uWet);
float ndl = dot(N, uSunDir);
float sh = shadowAt(vWP, 0.003, 1.5)*cloudAt(vWP);
float tr = pow(max(dot(-V, uSunDir), 0.0), 3.0);
vec3 c = uSunCol*sh*alb*(1.0/PI)*(0.35 + 0.65*abs(ndl) + tr*1.8);
c += alb*(1.0/PI)*shIrr(normalize(N*0.4 + vec3(0.0, 0.8, 0.0)))*1.1;
c += vanLights(alb, N, vWP);
c = mix(c, fogColor(-V), fogAmount(vWP));
gl_FragColor = vec4(c*vA, vA);
}`
const SEED_VERT = `
attribute vec4 iP; varying vec2 vUv; varying float vA; varying vec3 vWP;
void main(){
${BILL}
float r = iP.w*6.283;
vec2 q = vec2(position.x*cos(r*0.15) - position.y*sin(r*0.15), position.x*sin(r*0.15) + position.y*cos(r*0.15));
vec3 wp = iP.xyz + (right*q.x + up*q.y)*0.03;
vUv = position.xy*0.5+0.5; vA = clamp(iP.w, 0.0, 1.0); vWP = iP.xyz;
gl_Position = projectionMatrix*viewMatrix*vec4(wp, 1.0);
}`
const SEED_FRAG = `
uniform sampler2D uSeed; varying vec2 vUv; varying float vA; varying vec3 vWP;
void main(){
vec4 t = texture2D(uSeed, vUv);
float a = t.a*vA;
if (a < 0.02) discard;
vec3 V = normalize(cameraPosition - vWP);
float back = pow(max(dot(-V, uSunDir), 0.0), 3.0);
vec3 c = t.rgb*(1.0/PI)*(shIrr(vec3(0,1,0))*1.2 + uSunCol*(0.8 + 4.5*back));
c = mix(c, fogColor(-V), fogAmount(vWP));
gl_FragColor = vec4(c*a, a);
}`
const MOTE_VERT = `
attribute vec4 iA; uniform vec3 uHome; varying vec2 vUv; varying float vB; varying vec3 vWP;
void main(){
vec3 p = iA.xyz;
float t = uTime*0.12 + iA.w*40.0;
p.x += sin(t*1.3 + iA.w*9.0)*0.8 + uWindDir.x*mod(uTime*0.35 + iA.w*30.0, 30.0) - 6.0;
p.z += cos(t*1.1 + iA.w*5.0)*0.8 + uWindDir.y*mod(uTime*0.35 + iA.w*30.0, 30.0) - 6.0;
p.y += sin(t*2.0 + iA.w*3.0)*0.35;
p += uHome;
${BILL}
float s = 0.006 + 0.006*fract(iA.w*13.0);
vec3 wp = p + (right*position.x + up*position.y)*s;
vec3 V = normalize(cameraPosition - p);
float ph = fract(iA.w*31.0 + uTime*0.03);
vB = pow(max(dot(-V, uSunDir), 0.0), 6.0)*smoothstep(0.0, 0.25, ph)*RS(1.0, 0.75, ph);
vUv = position.xy; vWP = p;
gl_Position = projectionMatrix*viewMatrix*vec4(wp, 1.0);
}`
const MOTE_FRAG = `
varying vec2 vUv; varying float vB; varying vec3 vWP;
void main(){
float d = length(vUv); if (d > 1.0) discard;
float a = RS(1.0, 0.0, d);
gl_FragColor = vec4(uSunCol*vB*a*0.9*shadowAt(vWP, 0.0008, 1.5), 1.0);
}`
// Bark: grown branches carry (around, along) in uv, in tree units; the
// fissured bark and its relief are shaded from the noise texture.
const BARK_VERT = `
varying vec3 vWP; varying vec3 vN; varying vec2 vUv;
void main(){
vec4 w = uTreeM*vec4(position, 1.0);
w.xyz += treeWind(w.xyz, 0.0);
vWP = w.xyz; vN = normalize(mat3(uTreeM)*normal); vUv = uv;
gl_Position = projectionMatrix*viewMatrix*w;
}`
const BARK_FRAG = `
uniform vec3 uCanopyC; uniform vec3 uCanopyR;
varying vec3 vWP; varying vec3 vN; varying vec2 vUv;
float barkH(vec2 q){ return texture2D(uNoise, q*vec2(1.0, 0.16)).r*0.72 + texture2D(uNoise, q*vec2(2.0, 0.55) + 0.37).g*0.28; }
vec3 perturb(vec3 N, vec3 p, vec2 uv, vec3 tn){
vec3 dp1 = dFdx(p), dp2 = dFdy(p); vec2 du1 = dFdx(uv), du2 = dFdy(uv);
vec3 d2p = cross(dp2, N), d1p = cross(N, dp1);
vec3 T = d2p*du1.x + d1p*du2.x, B = d2p*du1.y + d1p*du2.y;
float inv = inversesqrt(max(max(dot(T,T), dot(B,B)), 1e-12));
return normalize(mat3(T*inv, B*inv, N)*tn);
}
void main(){
vec3 V = normalize(cameraPosition - vWP);
vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
vec2 q = vec2(vUv.x, vUv.y*0.35);
float h = barkH(q);
float hu = barkH(q + vec2(0.01, 0.0)), hv = barkH(q + vec2(0.0, 0.02));
vec3 tn = normalize(vec3((h - hu)*9.0, (h - hv)*5.0, 1.0));
N = perturb(N, vWP, vUv, tn);
float ridge = smoothstep(0.38, 0.66, h);
float lich = smoothstep(0.62, 0.8, texture2D(uNoise, vUv*vec2(0.5, 0.11) + 0.71).b);
vec3 alb = mix(vec3(0.028, 0.024, 0.02), vec3(0.12, 0.105, 0.088), ridge);
alb = mix(alb, vec3(0.12, 0.13, 0.09), lich*0.4)*uBarkTint;
alb *= 1.0 - 0.35*uWet;
float up = smoothstep(0.2, 0.75, normalize(vN).y + (tn.x - 0.0)*0.15);
alb = mix(alb, uSnowCol*0.9, uSnow*up*0.92);
float inside = length((vWP - uCanopyC)/uCanopyR);
float ao = mix(0.35, 1.0, smoothstep(0.2, 1.05, inside))*mix(0.55, 1.0, smoothstep(0.0, 2.5, vWP.y - uTreeBase.y));
ao = mix(ao, 1.0, uSeason.w*0.55);
float sh = shadowAt(vWP + N*0.04, 0.0009, 1.2)*cloudAt(vWP);
vec3 c = sunLight(alb, N, V, sh, 0.78, 0.0, vec3(0.0));
c += alb*(1.0/PI)*shIrr(N)*ao;
c = mix(c, fogColor(-V), fogAmount(vWP));
gl_FragColor = vec4(c, 1.0);
}`
const LEAF_VERT = `
attribute vec3 iM0; attribute vec3 iM1; attribute vec3 iM2; attribute vec3 iM3;
varying vec3 vWP; varying vec3 vN; varying vec2 vUv; varying vec2 vClu;
void main(){
vClu = vec2(fract(sin(dot(iM3, vec3(12.9898, 78.233, 37.719)))*43758.5453), fract(sin(dot(iM3, vec3(39.346, 11.135, 83.155)))*24634.6345));
vec3 lp = iM0*position.x + iM1*position.y + iM2*position.z + iM3;
vec3 ln = iM0*normal.x + iM1*normal.y + iM2*normal.z;
vec4 w = uTreeM*vec4(lp, 1.0);
w.xyz += treeWind(w.xyz, 1.0);
vWP = w.xyz; vN = normalize(mat3(uTreeM)*ln); vUv = uv;
gl_Position = projectionMatrix*viewMatrix*w;
}`
const LEAF_FRAG = `
uniform sampler2D uLeaf; uniform vec3 uCanopyC; uniform vec3 uCanopyR; uniform float uA2C;
varying vec3 vWP; varying vec3 vN; varying vec2 vUv; varying vec2 vClu;
void main(){
if (vClu.x > 1.0 - 0.18*uSeason.z - 0.985*uSeason.w) discard;
vec4 tx = texture2D(uLeaf, vUv);
float a = tx.a;
if (uA2C > 0.5) { a = clamp((a - 0.42)/max(fwidth(a), 1e-4) + 0.5, 0.0, 1.0); if (a < 0.01) discard; }
else if (a < 0.45) discard;
vec3 V = normalize(cameraPosition - vWP);
vec3 N = normalize(vN);
vec3 rel = (vWP - uCanopyC)/uCanopyR;
float inside = length(rel);
vec3 Nc = normalize(rel/uCanopyR);
if (dot(N, Nc) < 0.0) N = -N;
N = normalize(mix(N, Nc, 0.62));
vec3 alb = tx.rgb*uLeafTint;
float l = dot(tx.rgb, vec3(0.299, 0.587, 0.114));
float bloom = step(vClu.y, 0.62);
vec3 sp = mix(alb*vec3(1.06, 1.18, 0.78), uBlossom*min(0.22 + 4.2*l, 1.1), bloom*0.94);
float pick = fract(vClu.y*3.7 + vClu.x*0.31);
vec3 au = mix(uAutA, uAutB, smoothstep(0.25, 0.65, pick));
au = mix(au, uAutC, smoothstep(0.72, 0.96, pick))*min(0.16 + 5.0*l, 1.0);
au = mix(au, alb*vec3(1.15, 1.0, 0.55), step(0.9, vClu.y)*0.75);
alb = alb*uSeason.y + sp*uSeason.x + au*(uSeason.z + uSeason.w);
float turned = uSeason.z + uSeason.w + uSeason.x*bloom;
alb *= 1.0 - 0.3*uWet;
float ao = mix(0.22, 1.0, smoothstep(0.25, 1.05, inside));
ao = mix(ao, 1.0, uSeason.w*0.55);
float sh = shadowAt(vWP, 0.0016, 1.6)*cloudAt(vWP);
sh *= mix(0.45, 1.0, smoothstep(0.35, 1.0, inside));
float ndl = dot(N, uSunDir);
float wrap = max((ndl + 0.6)/1.6, 0.0);
float fwd = pow(max(dot(-V, uSunDir), 0.0), 4.0);
vec3 tcol = alb*mix(vec3(1.5, 1.85, 0.6), vec3(1.55, 1.3, 0.75), turned);
vec3 H = normalize(uSunDir + V);
float spec = pow(max(dot(N, H), 0.0), 40.0)*0.25*max(ndl, 0.0);
vec3 c = uSunCol*sh*(alb*(1.0/PI)*wrap*0.9 + tcol*(1.0/PI)*(fwd*1.5 + max(-ndl, 0.0)*0.3) + vec3(spec));
c += alb*(1.0/PI)*shIrr(normalize(N + vec3(0.0, 0.9, 0.0)))*ao;
c = mix(c, fogColor(-V), fogAmount(vWP));
gl_FragColor = vec4(c, a);
}`
const IMP_VERT = `
attribute vec4 iP; attribute float iV; uniform vec2 uSize; varying vec2 vUv; varying vec3 vWP; varying float vView;
void main(){
vec3 base = iP.xyz;
vec2 to = normalize(cameraPosition.xz - base.xz);
vec3 rgt = vec3(-to.y, 0.0, to.x);
float s = abs(iP.w);
float squash = fract(iV);
vView = floor(iV);
vec3 wp = base + rgt*position.x*uSize.x*s*(0.75 + 0.5*squash) + vec3(0.0, position.y*uSize.y*s*(1.15 - 0.3*squash), 0.0);
vUv = vec2((iP.w < 0.0 ? -position.x : position.x)*0.5 + 0.5, position.y);
vWP = wp;
gl_Position = projectionMatrix*viewMatrix*vec4(wp, 1.0);
}`
const IMP_FRAG = `
uniform sampler2D uImp0; uniform sampler2D uImp1; uniform sampler2D uImp2; varying vec2 vUv; varying vec3 vWP; varying float vView;
void main(){
vec4 t = vView < 0.5 ? texture2D(uImp0, vUv) : vView < 1.5 ? texture2D(uImp1, vUv) : texture2D(uImp2, vUv);
float a = clamp((t.a - 0.5)/max(fwidth(t.a), 1e-3) + 0.5, 0.0, 1.0);
if (a < 0.02) discard;
vec3 c = t.rgb/max(t.a, 0.3)*0.7;
vec3 V = normalize(cameraPosition - vWP);
c = mix(c, fogColor(-V), fogAmount(vWP));
gl_FragColor = vec4(c, a);
}`
// The van: body paint split at the waist, windows and wheel arches drawn
// from the body's own coordinates, glass that glows when the lights are on.
const VAN_VERT = `
attribute float aPart; varying vec3 vL; varying vec3 vLN; varying vec3 vWP; varying vec3 vN; varying float vP;
void main(){ vL = position; vLN = normal; vP = aPart; vec4 w = modelMatrix*vec4(position, 1.0); vWP = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`
const VAN_FRAG = `
uniform vec3 uBody; uniform vec3 uRoof; uniform float uLights; uniform float uGlow;
varying vec3 vL; varying vec3 vLN; varying vec3 vWP; varying vec3 vN; varying float vP;
float rbox(vec2 p, vec2 a, vec2 b, float r){ vec2 c = (a + b)*0.5, h = (b - a)*0.5 - r; vec2 q = abs(p - c) - h; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main(){
vec3 V = normalize(cameraPosition - vWP);
vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
vec3 L = vL;
vec3 alb; float rough = 0.38; float win = 0.0; float emi = 0.0;
if (vP < 0.5) {
alb = L.y > 1.16 ? uRoof : uBody;
alb *= 1.0 - 0.45*RS(0.014, 0.0, abs(L.y - 1.16));
if (abs(vLN.x) > 0.55) {
float d = rbox(vec2(L.z, L.y), vec2(1.2, 1.3), vec2(1.86, 1.8), 0.08);
d = min(d, rbox(vec2(L.z, L.y), vec2(0.18, 1.3), vec2(1.08, 1.8), 0.06));
d = min(d, rbox(vec2(L.z, L.y), vec2(-0.86, 1.3), vec2(0.06, 1.8), 0.06));
d = min(d, rbox(vec2(L.z, L.y), vec2(-1.92, 1.3), vec2(-0.98, 1.8), 0.08));
win = RS(0.0, -0.012, d);
float wa = min(length(vec2(L.z - 1.25, L.y - 0.36)), length(vec2(L.z + 1.25, L.y - 0.36)));
alb *= mix(0.05, 1.0, smoothstep(0.43, 0.45, wa));
alb *= 1.0 - 0.4*RS(0.01, 0.0, abs(L.z - 1.12))*step(0.5, L.y)*step(L.y, 1.2);
}
if (vLN.z > 0.55) {
float d = min(rbox(vec2(L.x, L.y), vec2(-0.8, 1.28), vec2(-0.03, 1.82), 0.09), rbox(vec2(L.x, L.y), vec2(0.03, 1.28), vec2(0.8, 1.82), 0.09));
win = RS(0.0, -0.012, d);
alb *= 1.0 - 0.5*RS(0.02, 0.0, abs(rbox(vec2(L.x, L.y), vec2(-0.32, 0.72), vec2(0.32, 0.86), 0.06)));
}
if (vLN.z < -0.55) win = RS(0.0, -0.012, rbox(vec2(L.x, L.y), vec2(-0.62, 1.38), vec2(0.62, 1.76), 0.1));
} else if (vP < 1.5) { alb = vec3(0.016); rough = 0.85; }
else if (vP < 2.5) { alb = vec3(0.62, 0.62, 0.6); rough = 0.25; }
else if (vP < 3.5) { alb = vec3(0.75); rough = 0.12; emi = 1.0; }
else if (vP < 4.5) { alb = vec3(0.03); rough = 0.6; }
else if (vP < 5.5) { alb = vec3(0.4, 0.03, 0.015); rough = 0.3; emi = 2.0; }
else if (vP < 6.5) { alb = uBody; rough = 0.3; }
else if (vP < 7.5) { alb = uRoof; rough = 0.32; }
else if (vP < 8.5) { alb = vec3(0.02); rough = 0.1; win = 1.0; }
else { alb = vec3(0.02, 0.018, 0.016); rough = 0.75; }
float sh = cloudAt(vWP);
float ao = mix(0.4, 1.0, smoothstep(0.3, 1.1, L.y));
vec3 c = sunLight(alb, N, V, sh, rough, 0.0, vec3(0.0)) + alb*(1.0/PI)*shIrr(N)*ao;
float fr = 0.04 + 0.96*pow(1.0 - max(dot(N, V), 0.0), 5.0);
c += fogColor(reflect(-V, N))*fr*(vP < 0.5 ? 0.25 : 0.1);
if (win > 0.0) {
vec3 glass = vec3(0.01, 0.012, 0.015)*shIrr(vec3(0.0, 1.0, 0.0)) + fogColor(reflect(-V, N))*(0.05 + fr*0.6);
float glow = uLights*(0.8 + 0.2*smoothstep(1.35, 1.7, L.y));
c = mix(c, mix(glass, uWinCol*2.6, glow*uGlow), win*0.96);
}
if (emi > 1.5) c += vec3(1.0, 0.12, 0.04)*uLights*1.6;
else if (emi > 0.5) c += uHeadCol*uLights*36.0;
c = mix(c, fogColor(-V), fogAmount(vWP));
gl_FragColor = vec4(c, 1.0);
}`
const BEAM_VERT = `
varying float vT; varying vec3 vWP; varying vec3 vN;
void main(){ vT = -position.y/12.0; vec4 w = modelMatrix*vec4(position, 1.0); vWP = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`
const BEAM_FRAG = `
uniform float uOn; uniform vec3 uCol; varying float vT; varying vec3 vWP; varying vec3 vN;
void main(){
vec3 V = normalize(cameraPosition - vWP);
float edge = pow(abs(dot(normalize(vN), V)), 1.6);
float a = uOn*edge*(pow(1.0 - vT, 2.2)*0.26 + exp(-vT*14.0)*0.5)*smoothstep(0.0, 0.015, vT);
gl_FragColor = vec4(uCol*a, 1.0);
}`
const BIRD_VERT = `
attribute vec3 color; attribute float aWing;
attribute vec3 iP; attribute vec3 iX; attribute vec3 iY; attribute vec3 iZ; attribute vec2 iF;
varying vec3 vWP; varying vec3 vN; varying vec3 vC; varying float vWingV;
void main(){
vec3 p = position; vec3 n = normal;
if (abs(aWing) > 0.0) {
float s = sign(p.x);
float ang = iF.x*s*(0.35 + 0.65*abs(aWing));
float c = cos(ang), sn = sin(ang);
p = vec3(p.x*c - p.y*sn*s*s, p.x*sn + p.y*c, p.z);
n = vec3(n.x*c - n.y*sn, n.x*sn + n.y*c, n.z);
}
p *= iF.y;
vec3 w = iP + iX*p.x + iY*p.y + iZ*p.z;
vWP = w; vN = normalize(iX*n.x + iY*n.y + iZ*n.z); vC = color; vWingV = abs(aWing);
gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.0);
}`
const BIRD_FRAG = `
uniform vec3 uTint;
varying vec3 vWP; varying vec3 vN; varying vec3 vC; varying float vWingV;
void main(){
vec3 V = normalize(cameraPosition - vWP);
vec3 N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
vec3 alb = vC*uTint;
float sh = shadowAt(vWP, 0.002, 1.2)*cloudAt(vWP);
vec3 c = sunLight(alb, N, V, sh, 0.6, 0.6*vWingV, alb*vec3(1.6, 1.4, 1.1));
c += alb*(1.0/PI)*shIrr(N);
c = mix(c, fogColor(-V), fogAmount(vWP));
gl_FragColor = vec4(c, 1.0);
}`
const DOWN_FRAG = `
uniform sampler2D uSrc; uniform vec2 uTexel; uniform float uFirst; varying vec2 vUv;
vec3 s(vec2 o){ return min(texture2D(uSrc, vUv + o*uTexel).rgb, vec3(uFirst > 0.5 ? 24.0 : 1e4)); }
float w(vec3 c){ return 1.0/(1.0 + dot(c, vec3(0.2126,0.7152,0.0722))); }
void main(){
vec3 a = s(vec2(-2,-2)), b = s(vec2(0,-2)), c = s(vec2(2,-2));
vec3 d = s(vec2(-1,-1)), e = s(vec2(1,-1));
vec3 f = s(vec2(-2,0)), g = s(vec2(0,0)), h = s(vec2(2,0));
vec3 i = s(vec2(-1,1)), j = s(vec2(1,1));
vec3 k = s(vec2(-2,2)), l = s(vec2(0,2)), m = s(vec2(2,2));
vec3 r;
if (uFirst > 0.5) {
a = max(a, 0.0); b = max(b, 0.0); c = max(c, 0.0); d = max(d, 0.0); e = max(e, 0.0); f = max(f, 0.0); g = max(g, 0.0);
h = max(h, 0.0); i = max(i, 0.0); j = max(j, 0.0); k = max(k, 0.0); l = max(l, 0.0); m = max(m, 0.0);
if (any(isnan(a+b+c+d+e+f+g+h+i+j+k+l+m))) { gl_FragColor = vec4(0.0); return; }
vec3 g0 = (d+e+i+j)*0.25, g1 = (a+b+f+g)*0.25, g2 = (b+c+g+h)*0.25, g3 = (f+g+k+l)*0.25, g4 = (g+h+l+m)*0.25;
float w0 = w(g0)*0.5, w1 = w(g1)*0.125, w2 = w(g2)*0.125, w3 = w(g3)*0.125, w4 = w(g4)*0.125;
r = (g0*w0 + g1*w1 + g2*w2 + g3*w3 + g4*w4)/(w0+w1+w2+w3+w4);
} else {
r = (d+e+i+j)*0.125 + (a+c+k+m)*0.03125 + (b+f+h+l)*0.0625 + g*0.125;
}
gl_FragColor = vec4(r, 1.0);
}`
const UP_FRAG = `
uniform sampler2D uSrc; uniform vec2 uTexel; uniform float uRadius; varying vec2 vUv;
void main(){
vec2 t = uTexel*uRadius;
vec3 c = texture2D(uSrc, vUv).rgb*4.0;
c += (texture2D(uSrc, vUv+vec2(-t.x,0.)).rgb + texture2D(uSrc, vUv+vec2(t.x,0.)).rgb + texture2D(uSrc, vUv+vec2(0.,-t.y)).rgb + texture2D(uSrc, vUv+vec2(0.,t.y)).rgb)*2.0;
c += texture2D(uSrc, vUv+vec2(-t.x,-t.y)).rgb + texture2D(uSrc, vUv+vec2(t.x,-t.y)).rgb + texture2D(uSrc, vUv+vec2(-t.x,t.y)).rgb + texture2D(uSrc, vUv+vec2(t.x,t.y)).rgb;
gl_FragColor = vec4(c/16.0, 1.0);
}`
const RAYS_FRAG = `
uniform sampler2D uSrc; uniform vec3 uSun; varying vec2 vUv;
void main(){
if (uSun.z <= 0.0) { gl_FragColor = vec4(0.0); return; }
vec2 uv = vUv;
vec2 st = (uSun.xy - uv)/48.0*0.92;
vec3 acc = vec3(0.0); float w = 1.0;
for (int i = 0; i < 48; i++) {
uv += st;
vec3 s = texture2D(uSrc, uv).rgb;
float l = dot(s, vec3(0.2126, 0.7152, 0.0722));
acc += s*smoothstep(5.0, 16.0, l)*w;
w *= 0.965;
}
gl_FragColor = vec4(min(acc/48.0, vec3(6.0))*uSun.z, 1.0);
}`
const COMPOSITE_FRAG = `
uniform sampler2D uScene; uniform sampler2D uBloom; uniform sampler2D uRays; uniform float uRayAmt; uniform float uBloomAmt; uniform float uExposure;
uniform float uSat; uniform float uWarm; uniform float uContrast; uniform float uVig; uniform float uTime; uniform vec2 uRes; uniform vec3 uLift; uniform float uFade;
varying vec2 vUv;
vec3 RRTAndODTFit(vec3 v){ vec3 a = v*(v + 0.0245786) - 0.000090537; vec3 b = v*(0.983729*v + 0.4329510) + 0.238081; return a/b; }
vec3 aces(vec3 c){
const mat3 i = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777);
const mat3 o = mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
return clamp(o*RRTAndODTFit(i*c), 0.0, 1.0);
}
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
void main(){
vec3 c = texture2D(uScene, vUv).rgb;
vec3 b = texture2D(uBloom, vUv).rgb;
if (any(isnan(c))) c = vec3(0.0);
if (any(isnan(b))) b = vec3(0.0);
c = mix(c, b, uBloomAmt);
c += texture2D(uRays, vUv).rgb*uRayAmt;
c *= uExposure;
c *= vec3(1.0 + uWarm, 1.0 + uWarm*0.25, 1.0 - uWarm*0.6);
c = aces(c);
float l = dot(c, vec3(0.2126,0.7152,0.0722));
c = mix(vec3(l), c, uSat);
c = (c - 0.5)*uContrast + 0.5;
c = c + uLift*(1.0 - c);
vec2 q = vUv - 0.5; q.x *= uRes.x/uRes.y;
c *= mix(1.0, RS(1.15, 0.25, length(q)), uVig);
c = max(c, 0.0);
c = mix(12.92*c, 1.055*pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c));
c += (hash(vUv*uRes + fract(uTime)*91.0) - 0.5)*(1.6/255.0);
c *= 1.0 - uFade;
gl_FragColor = vec4(c, 1.0);
}`

// ── canvas-drawn sprites ──

// ── Canvas sprites ──
function canvasTex(n, draw) {
    const c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d");
    if (g) draw(g, n);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    return t;
}
function drawPuff(n, e) {
    const t = prng(77); n.translate(e / 2, e / 2); const i = e * 0.46;
    for (let r = 0; r < 520; r++) {
        const a = t() * Math.PI * 2, o = t() * 2 - 1, l = Math.sqrt(1 - o * o), c = i * l * (0.88 + 0.12 * t());
        const u = Math.cos(a) * c, d = Math.sin(a) * c, h = o > 0;
        n.strokeStyle = `rgba(255,255,255,${h ? 0.32 : 0.14})`;
        n.lineWidth = 0.7; n.beginPath(); n.moveTo(Math.cos(a) * i * 0.12, Math.sin(a) * i * 0.12);
        n.lineTo(u * 0.82, d * 0.82); n.stroke();
        for (let f = 0; f < 7; f++) {
            const g = a + (f - 3) * 0.16 + (t() - 0.5) * 0.08, m = i * (0.16 + 0.05 * t()) * (0.4 + 0.6 * l);
            n.strokeStyle = `rgba(255,255,255,${h ? 0.42 : 0.18})`;
            n.lineWidth = 0.55; n.beginPath(); n.moveTo(u * 0.82, d * 0.82);
            n.lineTo(u * 0.82 + Math.cos(g) * m, d * 0.82 + Math.sin(g) * m); n.stroke();
        }
    }
    const s = n.createRadialGradient(0, 0, 0, 0, 0, i * 0.16); s.addColorStop(0, "rgba(120,100,70,1)");
    s.addColorStop(1, "rgba(150,130,100,0)"); n.fillStyle = s; n.beginPath(); n.arc(0, 0, i * 0.16, 0, Math.PI * 2); n.fill();
}
function drawBloom(n, e) {
    const t = prng(41); n.translate(e / 2, e / 2); const i = e * 0.46;
    for (let r = 0; r < 4; r++) {
        const a = 70 - r * 12, o = i * (1 - r * 0.2);
        for (let l = 0; l < a; l++) {
            const c = (l / a) * Math.PI * 2 + t() * 0.08 + r * 0.3, u = o * (0.82 + 0.18 * t()), d = 190 + Math.floor(t() * 60) - r * 18;
            n.strokeStyle = `rgba(${d},${d},${d},0.95)`;
            n.lineWidth = 3.2 - r * 0.5; n.lineCap = "round"; n.beginPath();
            n.moveTo(Math.cos(c) * o * 0.18, Math.sin(c) * o * 0.18); n.lineTo(Math.cos(c) * u, Math.sin(c) * u); n.stroke();
        }
    }
    const s = n.createRadialGradient(0, 0, 0, 0, 0, i * 0.3); s.addColorStop(0, "rgba(150,150,150,1)");
    s.addColorStop(1, "rgba(210,210,210,0)"); n.fillStyle = s; n.beginPath(); n.arc(0, 0, i * 0.3, 0, Math.PI * 2); n.fill();
}
function drawWild(n, e) {
    const t = prng(64), i = e / 2;
    const petal = (l, c, u, d, h, f) => {
        n.save(); n.translate(l, c); n.rotate(u); const g = n.createLinearGradient(0, 0, d, 0);
        g.addColorStop(0, `rgb(${Math.round(f * 0.55)},0,0)`); g.addColorStop(0.35, `rgb(${f},0,0)`);
        g.addColorStop(1, `rgb(${Math.round(f * 0.92)},0,0)`); n.fillStyle = g; n.beginPath(); n.moveTo(0, 0);
        n.bezierCurveTo(d * 0.25, -h, d * 0.95, -h * 0.9, d, 0); n.bezierCurveTo(d * 0.95, h * 0.9, d * 0.25, h, 0, 0);
        n.fill(); n.restore();
    };
    const eye = (l, c, u, d) => {
        const h = n.createRadialGradient(l, c, 0, l, c, u); h.addColorStop(0, `rgb(0,${d},0)`);
        h.addColorStop(0.8, `rgb(0,${Math.round(d * 0.85)},0)`); h.addColorStop(1, "rgba(0,120,0,0)"); n.fillStyle = h;
        n.beginPath(); n.arc(l, c, u, 0, Math.PI * 2); n.fill();
    };
    let a = i / 2, o = i / 2;
    for (let l = 0; l < 5; l++) petal(a, o, (l / 5) * Math.PI * 2 + 0.3, i * 0.44, i * 0.2, 235);
    eye(a, o, i * 0.11, 200); a = i * 1.5; o = i / 2;
    for (let l = 0; l < 26; l++) petal(a, o, (l / 26) * Math.PI * 2 + t() * 0.1, i * (0.4 + t() * 0.06), i * 0.045, 230 + Math.floor(t() * 25));
    eye(a, o, i * 0.14, 255); a = i / 2; o = i * 1.5;
    for (const [l, c, u] of [[-2.2, 0.36, 0.17], [-0.95, 0.36, 0.17], [-2.9, 0.3, 0.14], [-0.25, 0.3, 0.14], [1.57, 0.42, 0.2]]) petal(a, o, l, i * c, i * u, 215);
    eye(a, o, i * 0.07, 230); a = i * 1.5; o = i * 1.5;
    for (let l = 0; l < 4; l++) petal(a, o, (l / 4) * Math.PI * 2 + 0.6, i * 0.32, i * 0.18, 225);
    eye(a, o, i * 0.06, 255);
}
function drawFall(n, e) {
    const t = e / 2; n.save(); n.translate(t / 2, t / 2); n.rotate(-Math.PI / 4); const o = t * 0.42, l = t * 0.22;
    const c = n.createLinearGradient(-l, 0, l, 0); c.addColorStop(0, "rgb(190,190,190)");
    c.addColorStop(0.5, "rgb(240,240,240)"); c.addColorStop(1, "rgb(175,175,175)"); n.fillStyle = c; n.beginPath();
    n.moveTo(0, -o); n.bezierCurveTo(l * 1.2, -o * 0.5, l, o * 0.5, 0, o * 0.8);
    n.bezierCurveTo(-l, o * 0.5, -l * 1.2, -o * 0.5, 0, -o); n.fill(); n.strokeStyle = "rgb(120,120,120)";
    n.lineWidth = 2; n.beginPath(); n.moveTo(0, -o * 0.9); n.lineTo(0, o); n.stroke();
    n.restore(); n.save(); n.translate(t * 1.5, t / 2); n.fillStyle = "rgb(225,225,225)"; n.beginPath();
    for (let r = 0; r <= 60; r++) {
        const a = (r / 60) * Math.PI * 2;
        const rr = t * 0.38 * (0.62 + 0.38 * Math.pow(Math.abs(Math.cos(a * 2.5)), 0.6)) * (a > Math.PI * 0.35 && a < Math.PI * 0.65 ? 0.4 : 1);
        n.lineTo(Math.cos(a - Math.PI / 2) * rr, Math.sin(a - Math.PI / 2) * rr);
    }
    n.fill(); n.restore(); n.save(); n.translate(t / 2, t * 1.5); const s = n.createLinearGradient(0, -t * 0.4, 0, t * 0.4);
    s.addColorStop(0, "rgb(235,235,235)"); s.addColorStop(1, "rgb(170,170,170)"); n.fillStyle = s; n.beginPath();
    n.moveTo(-t * 0.08, t * 0.38); n.bezierCurveTo(-t * 0.36, -t * 0.05, -t * 0.4, -t * 0.4, 0, -t * 0.36);
    n.bezierCurveTo(t * 0.4, -t * 0.4, t * 0.36, -t * 0.05, t * 0.08, t * 0.38);
    n.closePath(); n.fill(); n.restore(); n.save(); n.translate(t * 1.5, t * 1.5); n.fillStyle = "rgb(230,230,230)";
    n.beginPath(); n.ellipse(0, 0, t * 0.26, t * 0.36, 0, 0, Math.PI * 2); n.fill(); n.restore();
}
function drawLeaves(n, e) {
    const r = prng(23); n.translate(e / 2, e / 2);
    for (let k = 0; k < 3; k++) {
        const a0 = r() * Math.PI * 2; n.strokeStyle = "rgb(52,44,30)"; n.lineWidth = 3 - k * 0.6; n.beginPath();
        n.moveTo(0, 0); n.lineTo(Math.cos(a0) * e * 0.3, Math.sin(a0) * e * 0.3); n.stroke();
    }
    for (let i = 0; i < 34; i++) {
        const ang = r() * Math.PI * 2, rad = e * (0.06 + 0.3 * Math.sqrt(r()));
        const len = e * (0.09 + 0.06 * r()), wid = len * (0.32 + 0.12 * r());
        const h = 78 + r() * 34, s = 34 + r() * 22, l = 15 + r() * 15; n.save();
        n.translate(Math.cos(ang) * rad, Math.sin(ang) * rad); n.rotate(ang + (r() - 0.5) * 1.4);
        n.fillStyle = `hsl(${h},${s}%,${l}%)`;
        n.beginPath(); n.moveTo(0, 0); n.bezierCurveTo(len * 0.3, -wid, len * 0.75, -wid * 0.8, len, 0);
        n.bezierCurveTo(len * 0.75, wid * 0.8, len * 0.3, wid, 0, 0); n.fill();
        n.strokeStyle = `hsla(${h},${s}%,${l + 14}%,0.7)`;
        n.lineWidth = 1; n.beginPath(); n.moveTo(len * 0.05, 0); n.lineTo(len * 0.9, 0); n.stroke(); n.restore();
    }
}

// ── Geometry builders ──
function bladeStrip(n, curve) {
    const t = [], i = [];
    for (let a = 0; a < n; a++) {
        let o = a / n;
        if (curve) o = 1 - Math.pow(1 - o, 1.7);
        t.push(-1, o, 0, 1, o, 0);
    }
    t.push(0, 1, 0);
    for (let a = 0; a < n - 1; a++) { const o = a * 2; i.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    const s = (n - 1) * 2; i.push(s, s + 1, n * 2);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", f32(t, 3)); g.setIndex(i);
    return g;
}
function quadGeo(pos) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", f32(pos || [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
}
function randomQuads(n, seed) {
    const g = quadGeo(); const s = prng(seed), r = new Float32Array(n * 4), a = new Float32Array(n * 4);
    for (let o = 0; o < n; o++) { r.set([s(), s(), s(), s()], o * 4); a.set([s(), s(), s(), s()], o * 4); }
    g.setAttribute("iR", inst(r, 4)); g.setAttribute("iS", inst(a, 4)); g.instanceCount = n;
    return g;
}
function mergeParts(list, withColor) {
    let nv = 0, ni = 0;
    const geos = list.map((p) => { const g = p.g; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; return g; });
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), A = new Float32Array(nv), C = withColor ? new Float32Array(nv * 3) : null;
    const I = new Uint32Array(ni); let v = 0, k = 0;
    geos.forEach((g, gi) => {
        const pos = g.attributes.position, nor = g.attributes.normal;
        for (let i = 0; i < pos.count; i++) {
            P[(v + i) * 3] = pos.getX(i); P[(v + i) * 3 + 1] = pos.getY(i); P[(v + i) * 3 + 2] = pos.getZ(i);
            N[(v + i) * 3] = nor.getX(i); N[(v + i) * 3 + 1] = nor.getY(i); N[(v + i) * 3 + 2] = nor.getZ(i);
            A[v + i] = withColor ? list[gi].wing || 0 : list[gi].part;
            if (C) C.set(list[gi].color || [1, 1, 1], (v + i) * 3);
        }
        if (g.index) for (let i = 0; i < g.index.count; i++) I[k + i] = g.index.getX(i) + v;
        else for (let i = 0; i < pos.count; i++) I[k + i] = v + i;
        k += g.index ? g.index.count : pos.count; v += pos.count; g.dispose();
    });
    const out = withColor ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.BufferAttribute(P, 3));
    out.setAttribute("normal", new THREE.BufferAttribute(N, 3));
    out.setAttribute(withColor ? "aWing" : "aPart", new THREE.BufferAttribute(A, 1));
    if (C) out.setAttribute("color", new THREE.BufferAttribute(C, 3));
    out.setIndex(new THREE.BufferAttribute(I, 1));
    return out;
}

function growTree(seed) {
    const rnd = prng(seed); const P = [], N = [], U = [], I = [], leaves = [];
    const up = V3(0, 1, 0), tmp = V3(), side = V3(), bin = V3();
    const tube = (pts, r0, r1) => {
        const sides = r0 > 0.25 ? 9 : r0 > 0.08 ? 6 : 4; const base = P.length / 3; let along = 0;
        const circ = Math.max(1, Math.round(2 * Math.PI * r0)); let prevSide = V3(1, 0, 0);
        for (let i = 0; i < pts.length; i++) {
            const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
            const T = tmp.copy(b).sub(a).normalize(); side.copy(prevSide).sub(T.clone().multiplyScalar(prevSide.dot(T)));
            if (side.lengthSq() < 1e-6) side.set(1, 0, 0).cross(T);
            side.normalize(); prevSide = side.clone(); bin.crossVectors(T, side).normalize();
            if (i > 0) along += pts[i].distanceTo(pts[i - 1]);
            const r = lerp(r0, r1, i / (pts.length - 1));
            for (let s = 0; s <= sides; s++) {
                const th = (s / sides) * Math.PI * 2;
                const nx = side.x * Math.cos(th) + bin.x * Math.sin(th);
                const ny = side.y * Math.cos(th) + bin.y * Math.sin(th);
                const nz = side.z * Math.cos(th) + bin.z * Math.sin(th);
                P.push(pts[i].x + nx * r, pts[i].y + ny * r, pts[i].z + nz * r); N.push(nx, ny, nz); U.push((s / sides) * circ, along);
            }
        }
        for (let i = 0; i < pts.length - 1; i++)
            for (let s = 0; s < sides; s++) { const a = base + i * (sides + 1) + s, b = a + sides + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    };
    const sprig = (p, d, size) => {
        const ax = V3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
        const n = d.clone().multiplyScalar(0.6).add(ax).normalize();
        const t = V3().crossVectors(n, up);
        if (t.lengthSq() < 1e-4) t.set(1, 0, 0);
        t.normalize(); const b = V3().crossVectors(n, t).normalize(); const s = size * (0.8 + 0.4 * rnd());
        leaves.push(t.x * s, t.y * s, t.z * s, b.x * s, b.y * s, b.z * s, n.x * s, n.y * s, n.z * s, p.x, p.y, p.z);
    };
    const grow = (p0, dir, len, r, level) => {
        const n = Math.max(2, Math.ceil(len / 1.1)); const pts = [p0.clone()]; const d = dir.clone();
        const outward = V3(p0.x, 0, p0.z);
        for (let i = 0; i < n; i++) {
            d.add(V3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(level === 0 ? 0.08 : 0.32));
            d.y += level === 0 ? 0.05 : level === 1 ? 0.012 : level > 2 ? -0.05 : 0;
            if (outward.lengthSq() > 0.01) d.addScaledVector(outward.clone().normalize(), 0.05);
            d.normalize(); pts.push(pts[i].clone().addScaledVector(d, len / n));
        }
        const rEnd = level === 0 ? r * 0.78 : r * 0.35; tube(pts, r, rEnd);
        const at = (k) => {
            const f = k * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
            return { p: pts[i].clone().lerp(pts[i + 1], u), d: pts[i + 1].clone().sub(pts[i]).normalize(), r: lerp(r, rEnd, k) };
        };
        if (level >= 2) {
            const step = level === 2 ? 1.7 : 1.05;
            for (let s = len * (level === 2 ? 0.5 : 0.25); s <= len; s += step) {
                const q = at(Math.min(1, s / len)); sprig(q.p, q.d, level === 4 ? 1.9 : 2.2);
                if (level >= 3 && rnd() < 0.45) sprig(q.p.clone().add(V3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.9)), q.d, 1.8);
            }
            const tip = at(1); sprig(tip.p, tip.d, 2.3);
        }
        if (level >= 4) return;
        const kids = level === 0 ? 4 : level === 1 ? 4 : 3; const az0 = rnd() * Math.PI * 2;
        for (let c = 0; c < kids; c++) {
            const k = level === 0 ? 0.92 + 0.08 * rnd() : 0.3 + (0.7 * (c + 0.5 + (rnd() - 0.5) * 0.6)) / kids;
            const q = at(clamp(k, 0, 1)); let cd;
            if (level === 0) {
                const az = az0 + (c / kids) * Math.PI * 2 + (rnd() - 0.5) * 0.7; const el = (46 + rnd() * 22) * (Math.PI / 180);
                cd = V3(Math.sin(el) * Math.cos(az), Math.cos(el), Math.sin(el) * Math.sin(az));
            } else {
                const perp = V3().crossVectors(q.d, V3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)).normalize();
                const ang = (28 + rnd() * 26) * (Math.PI / 180); cd = q.d.clone().applyAxisAngle(perp, ang);
                cd.y += 0.15; cd.normalize();
            }
            const cl = level === 0 ? 7.6 + rnd() * 2 : len * (0.56 + 0.16 * rnd());
            const cr = level === 0 ? r * 0.56 : q.r * 0.66; grow(q.p, cd, cl, cr, level + 1);
        }
    };
    grow(V3(0, -0.3, 0), V3(0.04, 1, 0.02).normalize(), 3.9, 0.6, 0);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", f32(P, 3)); g.setAttribute("normal", f32(N, 3)); g.setAttribute("uv", f32(U, 2)); g.setIndex(I);
    return { bark: g, leaves: new Float32Array(leaves), nLeaves: leaves.length / 12 };
}
function leafCard() {
    const g = new THREE.InstancedBufferGeometry();
    const p = [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0, 0, -0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0, 0.5, -0.5];
    const n = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0];
    const u = [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1];
    g.setAttribute("position", f32(p, 3)); g.setAttribute("normal", f32(n, 3)); g.setAttribute("uv", f32(u, 2));
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    return g;
}

function roundBox(w, h, l, R, shape) {
    const g = new THREE.BoxGeometry(w, h, l, Math.ceil(w * 13), Math.ceil(h * 13), Math.ceil(l * 10));
    const pos = g.attributes.position, nor = g.attributes.normal, e = [w / 2 - R, h / 2 - R, l / 2 - R];
    const v = V3(), inner = V3(), off = V3();
    for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        inner.set(clamp(v.x, -e[0], e[0]), clamp(v.y, -e[1], e[1]), clamp(v.z, -e[2], e[2]));
        off.copy(v).sub(inner);
        if (off.lengthSq() < 1e-9) off.fromBufferAttribute(nor, i);
        off.normalize(); v.copy(inner).addScaledVector(off, R);
        if (shape) shape(v);
        pos.setXYZ(i, v.x, v.y, v.z); nor.setXYZ(i, off.x, off.y, off.z);
    }
    return g;
}
const partAdder = (parts) => (g, part, x = 0, y = 0, z = 0) => { g.translate(x, y, z); parts.push({ g, part }); };
function wheels(add, r, w, xs, zs) {
    for (const x of xs) for (const z of zs) {
        const t = new THREE.CylinderGeometry(r, r, w, 22); t.rotateZ(Math.PI / 2); add(t, 1, x, r, z);
        const hc = new THREE.CylinderGeometry(r * 0.5, r * 0.5, w + 0.02, 16); hc.rotateZ(Math.PI / 2); add(hc, 2, x, r, z);
    }
}
function buildVan() {
    const parts = [], add = partAdder(parts);
    add(roundBox(1.74, 1.56, 4.3, 0.26, (v) => {
        v.y += 1.2; v.x *= 1 - 0.07 * sstep(1.3, 1.98, v.y);
        if (v.z > 0) v.z -= 0.12 * sstep(1.15, 1.98, v.y);
        v.y = Math.max(v.y, 0.42);
    }), 0);
    wheels(add, 0.36, 0.24, [-0.8, 0.8], [-1.25, 1.25]);
    for (const sz of [-1, 1]) add(new THREE.BoxGeometry(1.86, 0.13, 0.14), 2, 0, 0.6, sz * 2.19);
    for (const sx of [-1, 1]) {
        const l = new THREE.CylinderGeometry(0.105, 0.105, 0.06, 18); l.rotateX(Math.PI / 2);
        add(l, 3, sx * 0.58, 0.88, 2.14); add(new THREE.BoxGeometry(0.08, 0.2, 0.04), 5, sx * 0.74, 0.86, -2.16);
        add(new THREE.BoxGeometry(0.05, 0.05, 3.2), 4, sx * 0.66, 2.06, -0.2);
    }
    for (const z of [-1.6, -0.6, 0.4, 1.2]) add(new THREE.BoxGeometry(1.36, 0.04, 0.05), 4, 0, 2.06, z);
    for (const sx of [-1, 1]) for (const z of [-1.5, 1.1]) add(new THREE.BoxGeometry(0.04, 0.1, 0.04), 4, sx * 0.66, 2.0, z);
    return mergeParts(parts, false);
}
function buildCar() {
    const parts = [], add = partAdder(parts);
    add(roundBox(1.74, 0.6, 4.1, 0.17, (v) => {
        v.y += 0.64;
        if (v.z > 1.2) v.y -= 0.13 * sstep(1.2, 2.05, v.z) * sstep(0.6, 0.94, v.y);
    }), 6);
    add(roundBox(1.58, 0.56, 2.3, 0.14, (v) => {
        const t = sstep(-0.28, 0.28, v.y); v.x *= 1 - 0.1 * t; v.z += v.z > 0 ? -0.6 * t : 0.4 * t; v.y += 1.2; v.z -= 0.2;
    }), 8);
    add(roundBox(1.4, 0.07, 1.25, 0.03), 7, 0, 1.48, -0.3); add(new THREE.BoxGeometry(1.6, 0.5, 0.09), 7, 0, 1.2, -0.12);
    wheels(add, 0.32, 0.22, [-0.8, 0.8], [-1.32, 1.32]);
    for (const sz of [-1, 1]) add(new THREE.BoxGeometry(1.8, 0.12, 0.12), 2, 0, 0.42, sz * 2.06);
    for (const sx of [-1, 1]) {
        add(new THREE.BoxGeometry(0.32, 0.11, 0.04), 3, sx * 0.58, 0.76, 2.03);
        add(new THREE.BoxGeometry(0.3, 0.1, 0.04), 5, sx * 0.62, 0.8, -2.06);
    }
    return mergeParts(parts, false);
}
function buildBike() {
    const parts = [], add = partAdder(parts);
    const rod = (a, b, r, part) => {
        const A = V3(a[0], a[1], a[2]), d = V3(b[0], b[1], b[2]).sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), 10);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.clone().normalize()));
        add(g, part, A.x + d.x / 2, A.y + d.y / 2, A.z + d.z / 2);
    };
    wheels(add, 0.32, 0.11, [0], [-0.7, 0.72]);
    for (const x of [-0.06, 0.06]) rod([x, 0.32, 0.72], [x, 1.0, 0.5], 0.025, 2);
    rod([0, 0.32, -0.7], [0, 0.84, -0.22], 0.03, 7); rod([0, 0.42, 0.05], [0, 0.96, 0.46], 0.035, 7); rod([0, 0.42, 0.05], [0, 0.32, -0.7], 0.03, 7);
    add(new THREE.BoxGeometry(0.26, 0.26, 0.38), 4, 0, 0.47, 0.02); add(roundBox(0.34, 0.24, 0.56, 0.1), 6, 0, 0.9, 0.18);
    add(roundBox(0.28, 0.1, 0.62, 0.045), 9, 0, 0.87, -0.37); add(roundBox(0.18, 0.06, 0.5, 0.028), 6, 0, 0.68, -0.72);
    add(roundBox(0.16, 0.05, 0.4, 0.024), 6, 0, 0.68, 0.74); rod([-0.36, 1.04, 0.5], [0.36, 1.04, 0.5], 0.018, 4);
    const l = new THREE.CylinderGeometry(0.085, 0.085, 0.08, 18); l.rotateX(Math.PI / 2); add(l, 3, 0, 0.92, 0.62);
    add(new THREE.BoxGeometry(0.12, 0.06, 0.04), 5, 0, 0.74, -0.98); rod([0.16, 0.36, 0.1], [0.16, 0.44, -0.78], 0.04, 2);
    const g = mergeParts(parts, false); g.rotateZ(0.12);
    return g;
}
function birdGeo() {
    const P = [], N = [], C = [], W = [], I = [];
    const push = (vs, tris, col, wing) => {
        const b = P.length / 3;
        vs.forEach((m) => { P.push(...m.p); N.push(...m.n); C.push(...col); W.push(wing ? m.w || 0 : 0); });
        tris.forEach((m) => I.push(b + m[0], b + m[1], b + m[2]));
    };
    const ring = (z, r) => Array.from({ length: 6 }, (_, k) => {
        const m = (k / 6) * Math.PI * 2;
        return { p: [Math.cos(m) * r, Math.sin(m) * r * 0.85, z], n: [Math.cos(m), Math.sin(m), 0] };
    });
    const prof = [[-0.16, 0.012], [-0.08, 0.04], [0.02, 0.05], [0.1, 0.038], [0.15, 0.028], [0.19, 0.012]];
    const vs = [], ts = []; prof.forEach(([z, r]) => vs.push(...ring(z, r)));
    for (let d = 0; d < prof.length - 1; d++)
        for (let k = 0; k < 6; k++) { const f = d * 6 + k, g = d * 6 + ((k + 1) % 6); ts.push([f, f + 6, g], [g, f + 6, g + 6]); }
    push(vs, ts, [0.05, 0.05, 0.055], false);
    push([{ p: [0, 0.005, -0.15], n: [0, 1, 0] }, { p: [-0.05, 0, -0.27], n: [0, 1, 0] }, { p: [0, 0.003, -0.22], n: [0, 1, 0] }, { p: [0.05, 0, -0.27], n: [0, 1, 0] }], [[0, 1, 2], [0, 2, 3]], [0.04, 0.04, 0.045], false);
    for (const d of [-1, 1])
        push([
            { p: [d * 0.03, 0.01, 0.06], n: [0, 1, 0], w: 0.1 },
            { p: [d * 0.03, 0.01, -0.06], n: [0, 1, 0], w: 0.1 },
            { p: [d * 0.2, 0, 0.03], n: [0, 1, 0], w: 0.55 },
            { p: [d * 0.2, 0, -0.08], n: [0, 1, 0], w: 0.55 },
            { p: [d * 0.38, -0.01, -0.06], n: [0, 1, 0], w: 1 },
        ], [[0, 2, 1], [1, 2, 3], [2, 4, 3]], [0.055, 0.055, 0.06], true);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", f32(P, 3)); g.setAttribute("normal", f32(N, 3)); g.setAttribute("color", f32(C, 3)); g.setAttribute("aWing", f32(W, 1)); g.setIndex(I);
    return g;
}
function catmull2(n, e) {
    const t = Math.min(n.length - 2, Math.max(0, Math.floor(e))), i = clamp(e - t, 0, 1);
    const s = (a) => n[clamp(a, 0, n.length - 1)];
    const r = (a, o, l, c, u) => 0.5 * (2 * o + (-a + l) * u + (2 * a - 5 * o + 4 * l - c) * u * u + (-a + 3 * o - 3 * l + c) * u * u * u);
    return [r(s(t - 1)[0], s(t)[0], s(t + 1)[0], s(t + 2)[0], i), r(s(t - 1)[1], s(t)[1], s(t + 1)[1], s(t + 2)[1], i)];
}
const dirOf = (az, el) => {
    const t = (az * Math.PI) / 180, i = (el * Math.PI) / 180;
    return V3(Math.sin(t) * Math.cos(i), Math.sin(i), -Math.cos(t) * Math.cos(i));
};

function boot() {
    const host = document.getElementById("host");
    const canvas = document.getElementById("canvas");
    if (!host || !canvas) return;

    const cfg = structuredClone(DEFAULTS);
    let externalPaused = false;

    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: "high-performance", preserveDrawingBuffer: false });
    } catch { return; }
    if (!renderer.capabilities.isWebGL2) { renderer.dispose(); return; }
    renderer.autoClear = false;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

    const canFloat = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
    const camera = new THREE.PerspectiveCamera(47, 1, 0.04, 3000);
    const screenCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const noiseTex = (() => {
        const n = 256, e = new Uint8Array(n * n * 4);
        const t = (s, r, a, o) => {
            const l = Math.floor(s), c = Math.floor(r), u = s - l, d = r - c;
            const h = u * u * (3 - 2 * u), f = d * d * (3 - 2 * d);
            const g = (x, y) => hash2(((x % a) + a) % a + o * 977, ((y % a) + a) % a + o * 131);
            return lerp(lerp(g(l, c), g(l + 1, c), h), lerp(g(l, c + 1), g(l + 1, c + 1), h), f);
        };
        for (let s = 0; s < 4; s++)
            for (let r = 0; r < n; r++)
                for (let a = 0; a < n; a++) {
                    let o = 0, l = 0.5, c = 0, u = 4;
                    for (let d = 0; d < 5; d++) { o += l * t((a / n) * u, (r / n) * u, u, s + d * 7); c += l; u *= 2; l *= 0.5; }
                    e[(r * n + a) * 4 + s] = Math.round((o / c) * 255);
                }
        const tx = new THREE.DataTexture(e, n, n, THREE.RGBAFormat);
        tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
        tx.minFilter = THREE.LinearMipmapLinearFilter; tx.magFilter = THREE.LinearFilter; tx.generateMipmaps = true; tx.needsUpdate = true;
        return tx;
    })();

    const q = {
        uTime: { value: 0 },
        uSunDir: { value: V3(0, 0.2, -1).normalize() },
        uSunCol: { value: V3(1, 1, 1) },
        uSH: { value: Array.from({ length: 9 }, () => V3()) },
        uSkyKA: { value: 1 }, uSkyKB: { value: 1 }, uSkyMix: { value: 0 }, uSkyDimA: { value: 1 }, uGainA: { value: 1 }, uGainB: { value: 1 },
        uSunSize: { value: 1 }, uMoonSize: { value: 1 }, uStars: { value: 1 },
        uNoise: { value: noiseTex },
        uWindDir: { value: new THREE.Vector2(0.62, 0.78).normalize() },
        uWind: { value: 0.65 },
        uShadow: { value: null }, uShadowMat: { value: new THREE.Matrix4() }, uShadowStr: { value: 1 },
        uFog: { value: 0.001 }, uFogTint: { value: V3(0.92, 0.9, 0.84) }, uCloud: { value: 0.2 },
        uSim: { value: null }, uSimRect: { value: V4(-22, -40, 44, 54) },
        uNight: { value: 0 }, uPixAng: { value: 0.001 },
        uHeadCol: { value: V3(1, 0.87, 0.68) }, uWinCol: { value: V3(1, 0.62, 0.32) },
        uHead: { value: V4() }, uHead2: { value: V4() }, uHeadDir: { value: V3(-0.75, -0.1, 0.66) }, uHeadDir2: { value: V3(-0.75, -0.1, 0.66) },
        uVanGlow: { value: V4() }, uVanPos: { value: V4(0.3, -7.4, 2.4, 0.5) },
        uSunGlow: { value: 1 }, uRayAmt: { value: 0.2 }, uSunUV: { value: V3(0.5, 0.5, 0) },
        uSunDisc: { value: V4(0, 0.1, -1, 1) }, uMoonDisc: { value: V4(0, -1, 0, 0) },
        uNightFog: { value: V3(0.18, 0.26, 0.48) },
        uMet: { value: Array.from({ length: 4 }, () => V4(0, 0, 0, -99)) },
        uMetB: { value: Array.from({ length: 4 }, () => V4(30, 1, 10, 0)) },
        uField: { value: null }, uFieldRect: { value: V4(-96, -106, 192, 122) },
        uWxMix: { value: 0 }, uOver: { value: 0 }, uOverGain: { value: V3(1, 1, 1) },
        uSeason: { value: V4(0, 1, 0, 0) }, uSnow: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uSnowFall: { value: 0 },
        uFogLUT: { value: null }, uSnowCol: { value: V3(0.9, 0.92, 0.95) },
        uTreeXZ: { value: new THREE.Vector2(15.5, -31) }, uSkyAvg: { value: V3(0.3, 0.3, 0.3) },
        uHeight: { value: null }, uHeightRect: { value: V4(-96, -106, 192, 122) },
        uGrow: { value: 1 }, uYellow: { value: 0.25 },
        uFlowerA: { value: V3(0.9, 0.55, 0.02) }, uFlowerB: { value: V3(0.93, 0.9, 0.84) }, uFlowerC: { value: V3(0.33, 0.19, 0.76) },
        uGrassH: { value: 1 }, uBlade: { value: V3() }, uTip: { value: V3() }, uDryC: { value: V3() }, uDry: { value: 0.08 },
    };

    // Heightmap texture
    {
        const r = q.uHeightRect.value, W = 384, H = 244; const d = new Uint16Array(W * H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d[y * W + x] = THREE.DataUtils.toHalfFloat(heightAt(r.x + ((x + 0.5) / W) * r.z, r.y + ((y + 0.5) / H) * r.w));
        const t = new THREE.DataTexture(d, W, H, THREE.RedFormat, THREE.HalfFloatType);
        t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
        q.uHeight.value = t;
    }

    const Qt = (vs, fs, extra = {}, opts = {}) =>
        new THREE.ShaderMaterial({ uniforms: Object.assign({}, q, extra), vertexShader: vs, fragmentShader: fs, ...opts });

    let Or = 1, cs = 1;
    const rtHalf = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, ...LINEAR };
    let sceneRT = null; const bloomRTs = [];
    const raysRT = new THREE.WebGLRenderTarget(4, 4, rtHalf);
    const buildTargets = () => {
        if (sceneRT) sceneRT.dispose();
        sceneRT = new THREE.WebGLRenderTarget(Or, cs, { type: THREE.HalfFloatType, depthBuffer: true, samples: 4, ...LINEAR });
        bloomRTs.forEach((t) => t.dispose()); bloomRTs.length = 0;
        raysRT.setSize(Math.max(1, Or >> 2), Math.max(1, cs >> 2));
        let n = Or, e = cs;
        for (let i = 0; i < 6; i++) { n = Math.max(1, n >> 1); e = Math.max(1, e >> 1); bloomRTs.push(new THREE.WebGLRenderTarget(n, e, rtHalf)); }
    };

    const triGeo = new THREE.BufferGeometry();
    triGeo.setAttribute("position", f32([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    triGeo.setAttribute("uv", f32([0, 0, 2, 0, 0, 2], 2));
    const fsMesh = new THREE.Mesh(triGeo); fsMesh.frustumCulled = false;
    const fsScene = new THREE.Scene(); fsScene.add(fsMesh);
    const runPass = (m, t) => { fsMesh.material = m; renderer.setRenderTarget(t); renderer.render(fsScene, screenCam); };

    // Pointer spring sim
    const simRTs = [0, 1].map(() => new THREE.WebGLRenderTarget(384, 464, { type: canFloat ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, ...LINEAR }));
    let simIdx = 0;
    const simMat = new THREE.ShaderMaterial({
        uniforms: {
            uPrev: { value: null }, uRect: q.uSimRect, uDt: { value: 1 / 60 }, uTime: q.uTime,
            uB0: { value: new THREE.Vector2() }, uB1: { value: new THREE.Vector2() }, uBrushR: { value: 0.65 }, uBrushOn: { value: 0 },
            uMoveDir: { value: new THREE.Vector2(1, 0) }, uSpeed: { value: 0 },
            uRip: { value: Array.from({ length: 6 }, () => V4(0, 0, -99, 0)) }, uSpring: { value: 1 },
        },
        vertexShader: FULL_VERT,
        fragmentShader: "#define RS(a,b,x) (1.0-smoothstep(b,a,x))\n" + SIM_FRAG,
    });
    const clearMat = new THREE.ShaderMaterial({ vertexShader: FULL_VERT, fragmentShader: "void main(){ gl_FragColor = vec4(0.0); }" });
    runPass(clearMat, simRTs[0]); runPass(clearMat, simRTs[1]);
    q.uSim.value = simRTs[0].texture;

    const fieldRT = new THREE.WebGLRenderTarget(256, 192, { depthBuffer: false, ...LINEAR });
    q.uField.value = fieldRT.texture;
    const fieldMat = Qt(FULL_VERT, COMMON + `varying vec2 vUv; void main(){ vec2 xz = uFieldRect.xy + vUv*uFieldRect.zw; float n = textureLod(uNoise, xz*0.0019 - uWindDir*uTime*0.0021 + vec2(0.31,0.77), 0.0).b; gl_FragColor = vec4(gustAt(xz), n, 0.0, 1.0); }`);

    const fogRT = new THREE.WebGLRenderTarget(256, 1, { type: THREE.HalfFloatType, depthBuffer: false, ...LINEAR, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
    q.uFogLUT.value = fogRT.texture;
    const fogMat = Qt(FULL_VERT, COMMON + `varying vec2 vUv; void main(){ float az = radians(vUv.x*200.0 - 100.0); vec3 h = normalize(vec3(sin(az), 0.03, -cos(az))); vec3 f = vec3(0.0); if (uOver < 0.999) { f = skyMix(h, 1.0)*uFogTint; f = mix(f, uNightFog, uNight*0.85); } if (uOver > 0.001) f = mix(f, mix(skyK(4.0, h, 1.0), skyK(5.0, h, 1.0), uWxMix)*uOverGain, uOver); gl_FragColor = vec4(f, 1.0); }`, {}, { depthTest: false, depthWrite: false });

    const shadowRT = new THREE.WebGLRenderTarget(1536, 1536, { depthBuffer: true });
    shadowRT.depthTexture = new THREE.DepthTexture(1536, 1536);
    shadowRT.depthTexture.type = THREE.UnsignedIntType;
    q.uShadow.value = shadowRT.depthTexture;
    const shadowCam = new THREE.OrthographicCamera(-24, 24, 24, -24, 1, 200);
    const shadowScene = new THREE.Scene();

    const mainScene = new THREE.Scene();

    // Sky
    const skyMat = Qt("varying vec2 vNdc; void main(){ vNdc = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }", COMMON + SKY_FRAG, { uInvVP: { value: new THREE.Matrix4() } }, { depthWrite: false, depthTest: false });
    const skyMesh = new THREE.Mesh(triGeo, skyMat); skyMesh.frustumCulled = false; skyMesh.renderOrder = -10; mainScene.add(skyMesh);

    // Ground
    {
        const rings = 150, segs = 240;
        const t = new Float32Array((rings + 1) * (segs + 1) * 3), i = new Float32Array(t.length);
        let s = 0;
        for (let o = 0; o <= rings; o++) {
            const l = o === 0 ? 0 : 0.35 * Math.exp(o * (Math.log(9142.857) / rings));
            for (let c = 0; c <= segs; c++) {
                const u = (c / segs) * Math.PI * 2, d = HOME.x + Math.sin(u) * l, h = HOME.z - Math.cos(u) * l;
                const f = heightAt(d, h), g = Math.max(0.05, l * 0.01);
                const gx = heightAt(d - g, h) - heightAt(d + g, h), gz = heightAt(d, h - g) - heightAt(d, h + g);
                const p = Math.hypot(gx, 2 * g, gz);
                t[s] = d; t[s + 1] = f; t[s + 2] = h; i[s] = gx / p; i[s + 1] = (2 * g) / p; i[s + 2] = gz / p; s += 3;
            }
        }
        const r = [];
        for (let o = 0; o < rings; o++) for (let l = 0; l < segs; l++) { const c = o * (segs + 1) + l, u = c + segs + 1; r.push(c, c + 1, u, c + 1, u + 1, u); }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(t, 3)); g.setAttribute("normal", new THREE.BufferAttribute(i, 3)); g.setIndex(r);
        const m = new THREE.Mesh(g, Qt("varying vec3 vWP; varying vec3 vN; void main(){ vWP = position; vN = normal; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }", COMMON + GROUND_FRAG));
        m.frustumCulled = false; mainScene.add(m);
    }

    // ── Grass, Dandelions & Wildflowers ──
    const grassMat = Qt(COMMON + BLADE + GRASS_VERT, COMMON + GRASS_FRAG, { uFadeNear: { value: 58 }, uFadeFar: { value: 86 }, uPix: { value: 0.001 }, uStem: { value: 0 } }, { side: THREE.DoubleSide });
    const stemMat = Qt(COMMON + BLADE + GRASS_VERT, COMMON + GRASS_FRAG, { uFadeNear: { value: 42 }, uFadeFar: { value: 64 }, uPix: { value: 0.001 }, uStem: { value: 1 } }, { side: THREE.DoubleSide });

    const puffTex = canvasTex(128, drawPuff);
    const bloomTex = canvasTex(128, drawBloom);
    const wildTex = canvasTex(256, drawWild);
    const fallTex = canvasTex(256, drawFall);
    const leafTex = canvasTex(256, drawLeaves);

    const rnd = prng(1234);
    const grassNear = { A: [], B: [], C: [] };
    const grassFar = { A: [], B: [], C: [] };
    const stemBin = { A: [], B: [], C: [] };
    const puffBin = { A: [], B: [], C: [], blown: [] };
    const wildBin = { A: [], B: [], C: [] };

    const pushBlade = (bin, x, z, Hh, Ww, yaw, leanAmt, tone, kind, cw) => {
        bin.A.push(x, heightAt(x, z) - 0.02, z, rnd());
        bin.B.push(Hh, Ww, yaw, leanAmt);
        bin.C.push(rnd() * Math.PI * 2, tone, kind, cw);
    };

    const fovHalf = (64 * Math.PI) / 180;
    const totalGrass = 85000;
    for (let i = 0; i < totalGrass; i++) {
        const u = rnd();
        const dist = 0.55 + Math.pow(u, 2.05) * 82;
        const ang = (rnd() * 2 - 1) * fovHalf;
        const x = HOME.x + Math.sin(ang) * dist;
        const z = HOME.z - Math.cos(ang) * dist;
        // Clear under camper van footprint
        if (Math.hypot((x - cfg.vehicle.x) * 0.7, (z - cfg.vehicle.z) * 0.5) < 1.35) continue;
        const patch = fbm(x * 0.08 + 3, z * 0.08 - 1, 3);
        const kindR = rnd();
        const kind = kindR < 0.08 ? 1 : kindR < 0.25 ? 2 : 0;
        const Hh = (0.28 + 0.44 * patch + 0.22 * rnd()) * (kind === 1 ? 1.15 : 1.0);
        const Ww = (0.011 + 0.008 * rnd()) * (dist > 14 ? 1.35 : 1.0);
        const cw = Math.floor(rnd() * 90) + patch;
        const target = dist < 14 ? grassNear : grassFar;
        pushBlade(target, x, z, Hh, Ww, rnd() * Math.PI, 0.1 + 0.35 * rnd(), 0.72 + 0.52 * rnd(), kind, cw);
    }

    // Seed stems, dandelions & wildflowers in foreground/midground
    for (let i = 0; i < 4200; i++) {
        const dist = 0.8 + Math.pow(rnd(), 1.55) * 34;
        const ang = (rnd() * 2 - 1) * (58 * Math.PI) / 180;
        const x = HOME.x + Math.sin(ang) * dist;
        const z = HOME.z - Math.cos(ang) * dist;
        if (Math.hypot((x - cfg.vehicle.x) * 0.7, (z - cfg.vehicle.z) * 0.5) < 1.5) continue;
        const Hh = 0.42 + 0.48 * rnd();
        const yaw = rnd() * Math.PI * 2;
        const lean = 0.08 + 0.22 * rnd();
        const kind = i < 2600 ? 2 : 3;
        pushBlade(stemBin, x, z, Hh, 0.006, yaw, lean, 0.8 + 0.35 * rnd(), kind, 0.5);
        if (i >= 2600 && i < 3400) {
            puffBin.A.push(x, heightAt(x, z) - 0.02, z, rnd());
            puffBin.B.push(Hh, 0.006, yaw, lean);
            puffBin.C.push(yaw, 1, 3, 0.5);
            puffBin.blown.push(-99);
        } else if (i >= 3400) {
            const type = Math.floor(rnd() * 4);
            wildBin.A.push(x, heightAt(x, z) - 0.02, z, rnd());
            wildBin.B.push(Hh * 0.85, 0.006, yaw, lean);
            wildBin.C.push(yaw, 1, 3, 0.5 + type * 0.1);
        }
    }

    const makeInstMesh = (geo, mat, bin, extra = null) => {
        geo.setAttribute("iA", inst(new Float32Array(bin.A), 4));
        geo.setAttribute("iB", inst(new Float32Array(bin.B), 4));
        geo.setAttribute("iC", inst(new Float32Array(bin.C), 4));
        if (extra) geo.setAttribute(extra[0], inst(new Float32Array(extra[1]), extra[2]));
        geo.instanceCount = bin.A.length / 4;
        const m = new THREE.Mesh(geo, mat);
        m.frustumCulled = false;
        mainScene.add(m);
        return m;
    };

    const nearGrassMesh = makeInstMesh(bladeStrip(5, true), grassMat, grassNear);
    const farGrassMesh = makeInstMesh(bladeStrip(3, false), grassMat, grassFar);
    const stemMesh = makeInstMesh(bladeStrip(4, false), stemMat, stemBin);

    const puffMat = Qt(COMMON + BLADE + PUFF_VERT, COMMON + PUFF_FRAG, { uPuff: { value: puffTex }, uBloom: { value: bloomTex } }, { ...PREMUL, side: THREE.DoubleSide });
    const puffMesh = makeInstMesh(quadGeo(), puffMat, puffBin, ["iBlown", puffBin.blown, 1]);

    const wildMat = Qt(COMMON + BLADE + WILD_VERT, COMMON + WILD_FRAG, { uWild: { value: wildTex } }, { side: THREE.DoubleSide });
    const wildMesh = makeInstMesh(quadGeo(), wildMat, wildBin);

    // ── Procedural Spreading Oak Tree ──
    const grown = growTree(7);
    const treeUniforms = {
        uTreeM: { value: new THREE.Matrix4() },
        uTreeBase: { value: V3(15.5, heightAt(15.5, -31), -31) },
        uTreeH: { value: 11.5 },
        uSway: { value: 1 },
        uLeafTint: { value: V3(0.82, 0.88, 0.74) },
        uBarkTint: { value: V3(0.92, 0.88, 0.84) },
        uCanopyC: { value: V3(15.5, heightAt(15.5, -31) + 7.2, -31) },
        uCanopyR: { value: V3(7.5, 5.2, 7.5) },
        uBlossom: { value: V3(0.65, 0.42, 0.85) },
        uAutA: { value: V3(0.75, 0.38, 0.03) },
        uAutB: { value: V3(0.62, 0.1, 0.015) },
        uAutC: { value: V3(0.28, 0.03, 0.01) },
        uLeaf: { value: leafTex },
        uA2C: { value: 0 },
    };
    const barkMat = Qt(COMMON + TREE_WIND + BARK_VERT, COMMON + TREE_WIND + BARK_FRAG, treeUniforms);
    const barkMesh = new THREE.Mesh(grown.bark, barkMat); barkMesh.frustumCulled = false; mainScene.add(barkMesh);

    const lGeo = leafCard();
    const lM0 = new Float32Array(grown.nLeaves * 3), lM1 = new Float32Array(grown.nLeaves * 3), lM2 = new Float32Array(grown.nLeaves * 3), lM3 = new Float32Array(grown.nLeaves * 3);
    for (let i = 0; i < grown.nLeaves; i++) {
        lM0.set(grown.leaves.subarray(i * 12, i * 12 + 3), i * 3);
        lM1.set(grown.leaves.subarray(i * 12 + 3, i * 12 + 6), i * 3);
        lM2.set(grown.leaves.subarray(i * 12 + 6, i * 12 + 9), i * 3);
        lM3.set(grown.leaves.subarray(i * 12 + 9, i * 12 + 12), i * 3);
    }
    lGeo.setAttribute("iM0", inst(lM0, 3)); lGeo.setAttribute("iM1", inst(lM1, 3)); lGeo.setAttribute("iM2", inst(lM2, 3)); lGeo.setAttribute("iM3", inst(lM3, 3));
    lGeo.instanceCount = grown.nLeaves;
    const leafMat = Qt(COMMON + TREE_WIND + LEAF_VERT, COMMON + TREE_WIND + LEAF_FRAG, treeUniforms, { side: THREE.DoubleSide });
    const leafMesh = new THREE.Mesh(lGeo, leafMat); leafMesh.frustumCulled = false; mainScene.add(leafMesh);

    // Shadow casters for tree
    const shBarkMat = Qt(COMMON + TREE_WIND + BARK_VERT, "void main(){ gl_FragColor = vec4(1.0); }", treeUniforms);
    const shLeafMat = Qt(COMMON + TREE_WIND + LEAF_VERT, "uniform sampler2D uLeaf; varying vec2 vUv; void main(){ if (texture2D(uLeaf, vUv).a < 0.45) discard; gl_FragColor = vec4(1.0); }", treeUniforms, { side: THREE.DoubleSide });
    const shBark = new THREE.Mesh(grown.bark, shBarkMat); shBark.frustumCulled = false; shadowScene.add(shBark);
    const shLeaf = new THREE.Mesh(lGeo, shLeafMat); shLeaf.frustumCulled = false; shadowScene.add(shLeaf);

    // ── Vehicles (Van / Car / Bike + Headlight Cones) ──
    const vehicleGeos = { van: buildVan(), car: buildCar(), bike: buildBike() };
    const vanMat = Qt(VAN_VERT, COMMON + VAN_FRAG, {
        uBody: { value: V3(0.22, 0.5, 0.65) }, uRoof: { value: V3(0.88, 0.85, 0.8) }, uLights: { value: 0 }, uGlow: { value: 1 },
    });
    const vehicleMesh = new THREE.Mesh(vehicleGeos.van, vanMat);
    vehicleMesh.frustumCulled = false;
    mainScene.add(vehicleMesh);

    const beamGeo = new THREE.ConeGeometry(1.75, 12, 24, 1, true);
    beamGeo.translate(0, -6, 0);
    const beamMat = Qt(BEAM_VERT, BEAM_FRAG, { uOn: { value: 0 }, uCol: q.uHeadCol }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const beamL = new THREE.Mesh(beamGeo, beamMat); const beamR = new THREE.Mesh(beamGeo, beamMat);
    beamL.frustumCulled = beamR.frustumCulled = false;
    mainScene.add(beamL, beamR);

    // ── Soaring Birds ──
    const nBirds = 8;
    const bGeo = birdGeo();
    const bP = new Float32Array(nBirds * 3), bX = new Float32Array(nBirds * 3), bY = new Float32Array(nBirds * 3), bZ = new Float32Array(nBirds * 3), bF = new Float32Array(nBirds * 2);
    const bAttrs = { P: inst(bP, 3), X: inst(bX, 3), Y: inst(bY, 3), Z: inst(bZ, 3), F: inst(bF, 2) };
    bGeo.setAttribute("iP", bAttrs.P); bGeo.setAttribute("iX", bAttrs.X); bGeo.setAttribute("iY", bAttrs.Y); bGeo.setAttribute("iZ", bAttrs.Z); bGeo.setAttribute("iF", bAttrs.F);
    bGeo.instanceCount = nBirds;
    const birdMat = Qt(BIRD_VERT, COMMON + BIRD_FRAG, { uTint: { value: V3(1, 1, 1) } }, { side: THREE.DoubleSide });
    const birdMesh = new THREE.Mesh(bGeo, birdMat); birdMesh.frustumCulled = false; mainScene.add(birdMesh);
    const birdSeeds = Array.from({ length: nBirds }, (_, k) => ({ rad: 9 + k * 2.4, spd: 0.22 + (k % 3) * 0.06, alt: 7 + (k % 4) * 2.5, ph: k * 1.17, scale: 0.8 + (k % 3) * 0.18 }));

    // ── Weather & Ambient Particles ──
    const rainMat = Qt(COMMON + BOX + RAIN_VERT, RAIN_FRAG, { uBox: { value: V3(28, 18, 28) }, uAmt: { value: 0 } }, { ...PREMUL, side: THREE.DoubleSide });
    const rainMesh = new THREE.Mesh(randomQuads(2400, 91), rainMat); rainMesh.frustumCulled = false; mainScene.add(rainMesh);

    const snowMat = Qt(COMMON + BOX + SNOW_VERT, COMMON + SNOW_FRAG, { uBox: { value: V3(26, 16, 26) }, uAmt: { value: 0 } }, { ...PREMUL, side: THREE.DoubleSide });
    const snowMesh = new THREE.Mesh(randomQuads(2600, 92), snowMat); snowMesh.frustumCulled = false; mainScene.add(snowMesh);

    const fallMat = Qt(COMMON + BLADE + BOX + TREE_WIND + FALL_VERT, COMMON + FALL_FRAG, {
        ...treeUniforms, uBox: { value: V3(28, 12, 28) }, uLeafAmt: { value: 0 }, uPetalAmt: { value: 0 }, uPetalShare: { value: 0.5 }, uFallTex: { value: fallTex },
    }, { ...PREMUL, side: THREE.DoubleSide });
    const fallMesh = new THREE.Mesh(randomQuads(550, 93), fallMat); fallMesh.frustumCulled = false; mainScene.add(fallMesh);

    const moteGeo = quadGeo();
    const mArr = new Float32Array(260 * 4);
    for (let i = 0; i < 260; i++) mArr.set([(rnd() - 0.5) * 24, 0.3 + rnd() * 4.5, (rnd() - 0.5) * 24 - 8, rnd()], i * 4);
    moteGeo.setAttribute("iA", inst(mArr, 4)); moteGeo.instanceCount = 260;
    const moteMat = Qt(COMMON + MOTE_VERT, COMMON + MOTE_FRAG, { uHome: { value: V3(HOME.x, heightAt(HOME.x, HOME.z), HOME.z) } }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const moteMesh = new THREE.Mesh(moteGeo, moteMat); moteMesh.frustumCulled = false; mainScene.add(moteMesh);

    // ── Post-Processing Materials ──
    const downMat = new THREE.ShaderMaterial({ vertexShader: FULL_VERT, fragmentShader: DOWN_FRAG, uniforms: { uSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } }, depthTest: false, depthWrite: false });
    const upMat = new THREE.ShaderMaterial({ vertexShader: FULL_VERT, fragmentShader: UP_FRAG, uniforms: { uSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 1.2 } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending });
    const raysMat = new THREE.ShaderMaterial({ vertexShader: FULL_VERT, fragmentShader: RAYS_FRAG, uniforms: { uSrc: { value: null }, uSun: q.uSunUV }, depthTest: false, depthWrite: false });
    const compMat = new THREE.ShaderMaterial({
        vertexShader: FULL_VERT, fragmentShader: "#define RS(a,b,x) (1.0-smoothstep(b,a,x))\n" + COMPOSITE_FRAG,
        uniforms: {
            uScene: { value: null }, uBloom: { value: null }, uRays: { value: raysRT.texture },
            uRayAmt: { value: 0.2 }, uBloomAmt: { value: 0.02 }, uExposure: { value: 0.9 },
            uSat: { value: 1 }, uWarm: { value: 0 }, uContrast: { value: 1.04 }, uVig: { value: 0.25 },
            uTime: q.uTime, uRes: { value: new THREE.Vector2(1, 1) }, uLift: { value: V3() }, uFade: { value: 0 },
        },
        depthTest: false, depthWrite: false,
    });

    // ── Sizing & Pointer ──
    let W = 1, H = 1;
    const resize = () => {
        W = Math.max(2, host.clientWidth);
        H = Math.max(2, host.clientHeight);
        const dpr = Math.min(cfg.advanced.pixelRatio || 1.35, window.devicePixelRatio || 1);
        Or = Math.max(2, Math.round(W * dpr));
        cs = Math.max(2, Math.round(H * dpr));
        renderer.setSize(Or, cs, false);
        canvas.style.width = W + "px";
        canvas.style.height = H + "px";
        buildTargets();
        compMat.uniforms.uRes.value.set(Or, cs);
    };
    resize();
    new ResizeObserver(resize).observe(host);

    const ptr = { u: 0.5, v: 0.5, over: false, moved: false, wx: 0, wz: 0, prevWx: 0, prevWz: 0, hasHit: false };
    let ripIdx = 0;

    const triggerGust = (wx, wz) => {
        simMat.uniforms.uRip.value[ripIdx].set(wx, wz, q.uTime.value, 1.0);
        ripIdx = (ripIdx + 1) % 6;
    };

    host.addEventListener("pointermove", (e) => {
        const r = host.getBoundingClientRect();
        ptr.u = clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1);
        ptr.v = clamp((e.clientY - r.top) / Math.max(1, r.height), 0, 1);
        ptr.over = true;
        ptr.moved = true;
    });
    host.addEventListener("pointerleave", () => { ptr.over = false; ptr.hasHit = false; });
    host.addEventListener("pointerdown", () => { if (ptr.hasHit && cfg.interaction.gusts) triggerGust(ptr.wx, ptr.wz); });
    window.addEventListener("wheel", (e) => {
        cfg.day.cycle = false;
        cfg.day.progress = clamp(cfg.day.progress + e.deltaY * 0.0008, 0, 3);
    }, { passive: true });

    let dayProg = cfg.day.progress;
    let time = 0, last = -1, shadowTick = 99;
    let curVehicleType = "van";
    let metTimer = 2.0, metIdx = 0;
    const invVP = new THREE.Matrix4(), rayVec = V3(), tmpDir = V3();

    const frame = (now) => {
        requestAnimationFrame(frame);
        if (externalPaused || document.hidden || W < 2 || H < 2) { last = -1; return; }
        const dt = last < 0 ? 0.016 : Math.min(0.05, (now - last) / 1000);
        last = now;
        time += dt;
        q.uTime.value = time;

        // Day cycle progression (0=Noon, 1=Golden Hour, 2=Dusk, 3=Starlit Night)
        if (cfg.day.cycle) {
            dayProg = (dayProg + (dt * 3) / clamp(cfg.day.length, 15, 600)) % 3.0;
        } else {
            dayProg += (clamp(cfg.day.progress, 0, 3) - dayProg) * (1 - Math.exp(-dt * 6));
        }

        const idxA = Math.min(2, Math.floor(dayProg));
        const idxB = Math.min(3, idxA + 1);
        const mixT = dayProg - idxA;
        const mA = MODES[idxA], mB = MODES[idxB];

        // Sun & Moon positions
        const [sAz, sEl] = catmull2(SUN_PATH, dayProg);
        const [mAz, mEl] = catmull2(MOON_PATH, dayProg);
        const sunDir = dirOf(sAz, sEl);
        const moonDir = dirOf(mAz, mEl);
        const isNight = sstep(2.05, 2.85, dayProg);
        const keyDir = isNight > 0.5 ? moonDir : sunDir;

        q.uSkyKA.value = mA.sky; q.uSkyKB.value = mB.sky; q.uSkyMix.value = mixT;
        q.uSkyDimA.value = 1; q.uGainA.value = 1; q.uGainB.value = 1;
        q.uNight.value = isNight * (clamp(cfg.sky.nightSky, 0, 200) / 100);
        q.uSunDisc.value.set(sunDir.x, sunDir.y, sunDir.z, sstep(-4, 2, sEl));
        q.uMoonDisc.value.set(moonDir.x, moonDir.y, moonDir.z, sstep(-2, 4, mEl));
        q.uSunDir.value.copy(keyDir);

        // Weather & Season weights
        const sIdx = Math.max(0, SEASONS.indexOf(cfg.season));
        const sv = [0, 0, 0, 0]; sv[sIdx] = 1;
        q.uSeason.value.set(sv[0], sv[1], sv[2], sv[3]);

        const isRain = cfg.weather.kind === "rain";
        const isSnow = cfg.weather.kind === "snow";
        const rainAmt = isRain ? clamp(cfg.weather.rain, 0, 100) / 100 : 0;
        const snowAmt = isSnow ? clamp(cfg.weather.snow, 0, 100) / 100 : 0;
        const snowGround = clamp((sIdx === 3 ? 0.85 : 0) + snowAmt * 0.85, 0, 1);
        q.uRain.value = rainAmt;
        q.uSnowFall.value = snowAmt;
        q.uSnow.value = snowGround;
        q.uWet.value = rainAmt * 0.85;
        q.uWxMix.value = isSnow ? 1 : 0;
        q.uOver.value = Math.max(rainAmt * 0.85, snowAmt * 0.8);
        const og = lerp(OVER_GAIN[idxA], OVER_GAIN[idxB], mixT);
        const ot = OVER_TINT[idxA].map((c, k) => lerp(c, OVER_TINT[idxB][k], mixT) * og);
        q.uOverGain.value.set(ot[0], ot[1], ot[2]);
        q.uSnowCol.value.set(...lin(cfg.seasonColors.snow, "#f3f6fa"));

        // Sun energy & SH irradiance
        const sMul = lerp(mA.sunMul, mB.sunMul, mixT) * (1 - q.uOver.value * 0.72);
        const sunE = [0, 1, 2].map((k) => lerp(mA.sunE[k], mB.sunE[k], mixT) * sMul);
        q.uSunCol.value.set(sunE[0], sunE[1], sunE[2]);
        const shMul = lerp(mA.shMul, mB.shMul, mixT);
        const shWx = isSnow ? SH_SNOW : SH_RAIN;
        for (let i = 0; i < 9; i++) {
            const r = lerp(lerp(mA.sh[i * 3], mB.sh[i * 3], mixT) * shMul, shWx[i * 3] * ot[0], q.uOver.value);
            const g = lerp(lerp(mA.sh[i * 3 + 1], mB.sh[i * 3 + 1], mixT) * shMul, shWx[i * 3 + 1] * ot[1], q.uOver.value);
            const b = lerp(lerp(mA.sh[i * 3 + 2], mB.sh[i * 3 + 2], mixT) * shMul, shWx[i * 3 + 2] * ot[2], q.uOver.value);
            q.uSH.value[i].set(r, g, b);
        }

        // Grass colors by season
        const sc = cfg.seasonColors;
        const bCol = sIdx === 0 ? lin(sc.springBlade, "#467a24") : sIdx === 2 ? lin(sc.autumnBlade, "#5a5626") : sIdx === 3 ? lin(sc.winterBlade, "#7d7156") : lin(cfg.grass.bladeColor, "#405e2b");
        const tCol = sIdx === 0 ? lin(sc.springTip, "#8fb24a") : sIdx === 2 ? lin(sc.autumnTip, "#b58f45") : sIdx === 3 ? lin(sc.winterTip, "#cbbb95") : lin(cfg.grass.tipColor, "#5f793b");
        q.uBlade.value.set(...bCol); q.uTip.value.set(...tCol); q.uDryC.value.set(...lin(cfg.grass.dryColor, "#7c7452"));
        q.uDry.value = clamp(cfg.grass.dry, 0, 100) / 100;
        q.uGrassH.value = clamp(cfg.grass.height, 25, 160) / 100;
        q.uYellow.value = sIdx === 0 ? 0.65 : 0.2;
        q.uFlowerA.value.set(...lin(cfg.meadow.flowerA, "#f3c227"));
        q.uFlowerB.value.set(...lin(cfg.meadow.flowerB, "#f7f4ec"));
        q.uFlowerC.value.set(...lin(cfg.meadow.flowerC, "#9a78e2"));

        // Density instance caps
        const gFrac = clamp(cfg.grass.density, 10, 100) / 100;
        nearGrassMesh.geometry.instanceCount = Math.floor((grassNear.A.length / 4) * gFrac);
        farGrassMesh.geometry.instanceCount = Math.floor((grassFar.A.length / 4) * gFrac);
        const fVisible = sIdx === 3 ? 0 : 1;
        puffMesh.visible = fVisible > 0 && cfg.meadow.dandelions > 0;
        puffMesh.geometry.instanceCount = Math.floor((puffBin.A.length / 4) * clamp(cfg.meadow.dandelions, 0, 100) / 100);
        wildMesh.visible = fVisible > 0 && cfg.meadow.wildflowers > 0;
        wildMesh.geometry.instanceCount = Math.floor((wildBin.A.length / 4) * clamp(cfg.meadow.wildflowers, 0, 100) / 100);
        moteMesh.visible = Boolean(cfg.meadow.motes) && isNight < 0.7;

        // Wind
        const wRad = (cfg.wind.direction * Math.PI) / 180;
        q.uWindDir.value.set(Math.cos(wRad), Math.sin(wRad));
        q.uWind.value = (clamp(cfg.wind.strength, 0, 10) / 5) * lerp(mA.wind, mB.wind, mixT);
        q.uFog.value = lerp(mA.fog, mB.fog, mixT) * (clamp(cfg.sky.haze, 0, 200) / 100);
        q.uFogTint.value.set(lerp(mA.fogTint[0], mB.fogTint[0], mixT), lerp(mA.fogTint[1], mB.fogTint[1], mixT), lerp(mA.fogTint[2], mB.fogTint[2], mixT));
        q.uCloud.value = lerp(mA.cloud, mB.cloud, mixT);
        q.uSunSize.value = clamp(cfg.sky.sunSize, 40, 200) / 100;
        q.uSunGlow.value = clamp(cfg.sky.sunGlow, 0, 200) / 100;
        q.uMoonSize.value = clamp(cfg.sky.moonSize, 40, 200) / 100;
        q.uStars.value = clamp(cfg.sky.stars, 0, 200) / 100;

        // Camera (automatically widens FOV on portrait mobile screens so tree & van stay framed)
        const baseFov = clamp(cfg.advanced.fov, 30, 65);
        const aspect = W / H;
        camera.fov = aspect < 1 ? clamp(baseFov * lerp(1.32, 1.0, clamp(aspect, 0.4, 1.0)), 42, 72) : baseFov;
        camera.aspect = aspect;
        camera.position.set(HOME.x, heightAt(HOME.x, HOME.z) + clamp(cfg.advanced.camHeight, 0.8, 3.0), HOME.z);
        camera.rotation.set(0.03, (cfg.advanced.camYaw * Math.PI) / 180, 0, "YXZ");
        camera.updateMatrixWorld();
        camera.updateProjectionMatrix();
        invVP.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
        skyMat.uniforms.uInvVP.value.copy(invVP);
        const pixAng = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, cs);
        q.uPixAng.value = pixAng;
        grassMat.uniforms.uPix.value = pixAng;
        stemMat.uniforms.uPix.value = pixAng;

        // Tree transform & season tints
        const tx = cfg.tree.x, tz = cfg.tree.z, ty = heightAt(tx, tz), ts = (cfg.tree.size / 100) * 0.72;
        q.uTreeXZ.value.set(tx, tz);
        treeUniforms.uTreeBase.value.set(tx, ty, tz);
        treeUniforms.uCanopyC.value.set(tx, ty + 7.2 * (cfg.tree.size / 100), tz);
        treeUniforms.uSway.value = clamp(cfg.tree.sway, 0, 10) / 5;
        treeUniforms.uTreeM.value.makeRotationY((cfg.tree.turn * Math.PI) / 180).scale(V3(ts, ts, ts)).setPosition(tx, ty, tz);
        treeUniforms.uLeafTint.value.set(...lin(cfg.tree.leafTint, "#e7efdd"));
        treeUniforms.uBarkTint.value.set(...lin(cfg.tree.barkTint, "#f6f1ec"));
        treeUniforms.uBlossom.value.set(...lin(sc.blossom, "#a782dc"));
        treeUniforms.uAutA.value.set(...lin(sc.leafA, "#e0a531"));
        treeUniforms.uAutB.value.set(...lin(sc.leafB, "#cf5a1f"));
        treeUniforms.uAutC.value.set(...lin(sc.leafC, "#8f341a"));
        barkMesh.visible = leafMesh.visible = Boolean(cfg.meadow.tree);

        // Vehicle & headlights
        if (cfg.vehicle.type !== curVehicleType && vehicleGeos[cfg.vehicle.type]) {
            curVehicleType = cfg.vehicle.type;
            vehicleMesh.geometry = vehicleGeos[curVehicleType];
        }
        vehicleMesh.visible = Boolean(cfg.vehicle.show);
        const vx = cfg.vehicle.x, vz = cfg.vehicle.z, vy = heightAt(vx, vz), vs = cfg.vehicle.size / 100;
        const vYaw = ((cfg.vehicle.turn - 122) * Math.PI) / 180;
        vehicleMesh.position.set(vx, vy - 0.04, vz);
        vehicleMesh.rotation.set(0, vYaw, 0);
        vehicleMesh.scale.setScalar(vs);
        vehicleMesh.updateMatrixWorld();

        const bPaint = curVehicleType === "car" ? cfg.vehicle.carPaint : curVehicleType === "bike" ? cfg.vehicle.bikePaint : cfg.vehicle.body;
        const rPaint = curVehicleType === "car" ? cfg.vehicle.carRoof : curVehicleType === "bike" ? cfg.vehicle.bikeFrame : cfg.vehicle.roof;
        vanMat.uniforms.uBody.value.set(...lin(bPaint, "#7fbad0"));
        vanMat.uniforms.uRoof.value.set(...lin(rPaint, "#f1eee6"));
        q.uHeadCol.value.set(...lin(cfg.vehicle.headColor, "#fff0d7"));
        q.uWinCol.value.set(...lin(cfg.vehicle.windowColor, "#ffd19b"));

        const lightsOn = !cfg.vehicle.show ? 0 : cfg.vehicle.lights === "on" ? 1 : cfg.vehicle.lights === "off" ? 0 : sstep(1.35, 2.05, dayProg);
        const lPow = lightsOn * (clamp(cfg.vehicle.power, 0, 10) / 5);
        vanMat.uniforms.uLights.value = lightsOn;
        q.uVanPos.value.set(vx, vz, 2.4 * vs, cfg.vehicle.show ? 0.55 : 0);

        const fwd = V3(Math.sin(vYaw), -0.1, Math.cos(vYaw)).normalize();
        const rgt = V3(Math.cos(vYaw), 0, -Math.sin(vYaw));
        const h1 = V3(vx, vy + 0.85 * vs, vz).addScaledVector(fwd, 2.1 * vs).addScaledVector(rgt, 0.55 * vs);
        const h2 = V3(vx, vy + 0.85 * vs, vz).addScaledVector(fwd, 2.1 * vs).addScaledVector(rgt, -0.55 * vs);
        q.uHead.value.set(h1.x, h1.y, h1.z, lPow * 4.5);
        q.uHead2.value.set(h2.x, h2.y, h2.z, curVehicleType === "bike" ? 0 : lPow * 4.5);
        q.uHeadDir.value.copy(fwd); q.uHeadDir2.value.copy(fwd);
        q.uVanGlow.value.set(vx, vy + 1.45 * vs, vz, curVehicleType === "bike" ? 0 : lPow * 1.4);

        beamMat.uniforms.uOn.value = lPow * (0.45 + 0.55 * isNight);
        const qBeam = new THREE.Quaternion().setFromUnitVectors(V3(0, -1, 0), fwd);
        beamL.visible = lPow > 0.02;
        beamR.visible = lPow > 0.02 && curVehicleType !== "bike";
        beamL.position.copy(h1); beamL.quaternion.copy(qBeam);
        beamR.position.copy(h2); beamR.quaternion.copy(qBeam);

        // Birds orbiting the oak tree
        const bCount = Math.min(nBirds, Math.max(0, Math.round(cfg.meadow.birds)));
        birdMesh.visible = bCount > 0 && isNight < 0.75;
        bGeo.instanceCount = bCount;
        if (birdMesh.visible) {
            for (let i = 0; i < bCount; i++) {
                const bs = birdSeeds[i];
                const a = time * bs.spd + bs.ph;
                const bx = tx + Math.cos(a) * bs.rad;
                const bz = tz + Math.sin(a) * bs.rad;
                const by = ty + bs.alt + Math.sin(a * 2.1) * 1.1;
                const fx = -Math.sin(a), fz = Math.cos(a);
                bP.set([bx, by, bz], i * 3);
                bZ.set([fx, 0, fz], i * 3);
                bX.set([fz, 0.15, -fx], i * 3);
                bY.set([0, 1, 0], i * 3);
                bF.set([Math.sin(time * 9.5 + bs.ph) * 0.55, bs.scale], i * 2);
            }
            bAttrs.P.needsUpdate = bAttrs.X.needsUpdate = bAttrs.Y.needsUpdate = bAttrs.Z.needsUpdate = bAttrs.F.needsUpdate = true;
        }

        // Weather particle densities
        rainMat.uniforms.uAmt.value = rainAmt;
        rainMesh.visible = rainAmt > 0.01;
        snowMat.uniforms.uAmt.value = snowAmt;
        snowMesh.visible = snowAmt > 0.01;
        const leafAmt = sIdx === 2 ? clamp(cfg.weather.leafFall, 0, 100) / 100 : 0;
        const petalAmt = sIdx === 0 ? clamp(cfg.weather.leafFall, 0, 100) / 100 * 0.65 : 0;
        fallMat.uniforms.uLeafAmt.value = leafAmt;
        fallMat.uniforms.uPetalAmt.value = petalAmt;
        fallMesh.visible = leafAmt > 0.01 || petalAmt > 0.01;

        // Occasional shooting stars at night
        if (isNight > 0.4 && cfg.sky.meteors > 0) {
            metTimer -= dt * (cfg.sky.meteors / 100);
            if (metTimer <= 0) {
                metTimer = 2.5 + Math.random() * 4.5;
                q.uMet.value[metIdx].set((Math.random() - 0.5) * 85, 16 + Math.random() * 24, -0.35 - Math.random() * 0.55, time);
                q.uMetB.value[metIdx].set(28 + Math.random() * 18, 0.7 + Math.random() * 0.5, 9 + Math.random() * 8, 2.8);
                metIdx = (metIdx + 1) % 4;
            }
        }

        // Pointer -> ground raycast & spring sim step
        let brushOn = 0;
        if (ptr.over && cfg.interaction.brush > 0) {
            rayVec.set(ptr.u * 2 - 1, 1 - ptr.v * 2, 0.5).unproject(camera).sub(camera.position).normalize();
            const hit = rayGround(camera.position, rayVec, 0.15);
            if (hit && hit.t < 42) {
                if (!ptr.hasHit) { ptr.prevWx = hit.x; ptr.prevWz = hit.z; ptr.hasHit = true; }
                ptr.wx = hit.x; ptr.wz = hit.z;
                const dx = ptr.wx - ptr.prevWx, dz = ptr.wz - ptr.prevWz;
                const spd = Math.hypot(dx, dz) / Math.max(dt, 1e-3);
                simMat.uniforms.uB0.value.set(ptr.prevWx, ptr.prevWz);
                simMat.uniforms.uB1.value.set(ptr.wx, ptr.wz);
                if (spd > 0.05) simMat.uniforms.uMoveDir.value.set(dx / (spd * dt + 1e-5), dz / (spd * dt + 1e-5));
                simMat.uniforms.uSpeed.value = Math.min(spd, 12);
                simMat.uniforms.uBrushR.value = 0.35 + (cfg.interaction.brush / 10) * 0.85;
                brushOn = clamp(cfg.interaction.brush, 0, 10) / 5;
                ptr.prevWx = ptr.wx; ptr.prevWz = ptr.wz;
            } else {
                ptr.hasHit = false;
            }
        }
        simMat.uniforms.uBrushOn.value = brushOn;
        simMat.uniforms.uDt.value = dt;
        simMat.uniforms.uSpring.value = clamp(cfg.interaction.spring, 1, 10) / 5;
        simMat.uniforms.uPrev.value = simRTs[simIdx].texture;
        runPass(simMat, simRTs[1 - simIdx]);
        simIdx = 1 - simIdx;
        q.uSim.value = simRTs[simIdx].texture;

        // Wind field + Fog LUT
        runPass(fieldMat, fieldRT);
        runPass(fogMat, fogRT);

        // Periodic tree shadow map update
        shadowTick++;
        if (shadowTick >= 3 && cfg.meadow.tree) {
            shadowTick = 0;
            shadowCam.position.set(tx, ty + 6, tz).addScaledVector(keyDir, 55);
            shadowCam.lookAt(tx, ty + 4, tz);
            shadowCam.updateMatrixWorld();
            shadowCam.updateProjectionMatrix();
            q.uShadowMat.value.multiplyMatrices(shadowCam.projectionMatrix, shadowCam.matrixWorldInverse);
            renderer.setRenderTarget(shadowRT);
            renderer.clearDepth();
            renderer.render(shadowScene, shadowCam);
        }

        // Main HDR scene pass
        renderer.setRenderTarget(sceneRT);
        renderer.setClearColor(0x000000, 1);
        renderer.clear();
        renderer.render(mainScene, camera);

        // Sun UV for god-rays
        tmpDir.copy(camera.position).addScaledVector(sunDir, 500).project(camera);
        const sunVis = tmpDir.z < 1 && sEl > -1 ? sstep(-1, 3, sEl) * (1 - q.uOver.value) : 0;
        q.uSunUV.value.set(tmpDir.x * 0.5 + 0.5, tmpDir.y * 0.5 + 0.5, sunVis);

        // 6-level Kawase Bloom
        let prevTex = sceneRT.texture, pw = Or, ph = cs;
        for (let i = 0; i < bloomRTs.length; i++) {
            downMat.uniforms.uSrc.value = prevTex;
            downMat.uniforms.uTexel.value.set(1 / pw, 1 / ph);
            downMat.uniforms.uFirst.value = i === 0 ? 1 : 0;
            runPass(downMat, bloomRTs[i]);
            prevTex = bloomRTs[i].texture; pw = bloomRTs[i].width; ph = bloomRTs[i].height;
        }
        for (let i = bloomRTs.length - 1; i > 0; i--) {
            upMat.uniforms.uSrc.value = bloomRTs[i].texture;
            upMat.uniforms.uTexel.value.set(1 / bloomRTs[i].width, 1 / bloomRTs[i].height);
            runPass(upMat, bloomRTs[i - 1]);
        }

        // God-rays pass
        raysMat.uniforms.uSrc.value = bloomRTs[1].texture;
        runPass(raysMat, raysRT);

        // Final ACES composite to screen
        compMat.uniforms.uScene.value = sceneRT.texture;
        compMat.uniforms.uBloom.value = bloomRTs[0].texture;
        compMat.uniforms.uRayAmt.value = lerp(mA.rays, mB.rays, mixT) * (clamp(cfg.sky.rays, 0, 200) / 100);
        compMat.uniforms.uBloomAmt.value = lerp(mA.bloom, mB.bloom, mixT);
        compMat.uniforms.uExposure.value = lerp(mA.exposure, mB.exposure, mixT) * (clamp(cfg.sky.exposure, 30, 200) / 100);
        compMat.uniforms.uSat.value = lerp(mA.sat, mB.sat, mixT);
        compMat.uniforms.uWarm.value = lerp(mA.warm, mB.warm, mixT) + clamp(cfg.sky.warmth, -50, 50) / 100;
        compMat.uniforms.uContrast.value = lerp(mA.contrast, mB.contrast, mixT);
        compMat.uniforms.uLift.value.set(lerp(mA.lift[0], mB.lift[0], mixT), lerp(mA.lift[1], mB.lift[1], mixT), lerp(mA.lift[2], mB.lift[2], mixT));
        runPass(compMat, null);
    };
    requestAnimationFrame(frame);

    const api = {
        setConfig(patch) {
            if (!patch || typeof patch !== "object") return;
            for (const [k, v] of Object.entries(patch)) {
                if (v && typeof v === "object" && cfg[k] && typeof cfg[k] === "object") {
                    Object.assign(cfg[k], v);
                } else if (v !== undefined) {
                    cfg[k] = v;
                }
            }
        },
        getConfig() { return cfg; },
        setPointer(u, v, over) {
            ptr.u = clamp(Number(u), 0, 1);
            ptr.v = clamp(Number(v), 0, 1);
            ptr.over = Boolean(over);
            if (!ptr.over) ptr.hasHit = false;
        },
        setPaused(paused) {
            externalPaused = Boolean(paused);
            if (!externalPaused) last = -1;
        },
        replay() {
            triggerGust(HOME.x, HOME.z - 6);
        },
        reset() {
            Object.assign(cfg, structuredClone(DEFAULTS));
        },
    };
    window.WallpaperAPI = api;
    window.PlushAPI = api;
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
} else {
    boot();
}
