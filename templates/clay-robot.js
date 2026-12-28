/* Clay Robot — Pure WebGL 2 Raymarched SDF Matte Clay Robot
 * Adapted for Plush Live Wallpaper Studio (100% offline, zero dependencies).
 * Features:
 * - Single exact SDF: pillow helmet, carved visor crease, domed glossy screen,
 *   2D anti-aliased SDF eyes with glow, smooth-unioned body & soft clay arms.
 * - Physically-fitted studio cyclorama lighting, soft shadows, AO & sky occlusion.
 * - Critically damped springs for eyes, head, and body cursor tracking.
 * - Waddling walk along the floor to stand under the cursor, wave hello on arrival/land,
 *   idle glances, natural blinking, tap/click hop with happy "^ ^" eyes & drop-in.
 * - Exposes window.WallpaperAPI & window.PlushAPI for desktop + mobile control.
 */
(function () {
    "use strict";

    const REF_W = 1200;
    const REF_H = 900;
    const REF_ASPECT = REF_W / REF_H;

    const CAM_Y = 3.33;
    const FRAME_UNITS = REF_H / 100;
    const ROLL_CY = 2.95 - CAM_Y;
    const HEAD_Y = 4.08;
    const PIVOT_Y = 2.55;
    const LOOK_Z = 7;
    const BODY_SHARE = 0.28;
    const HEAD_ROLL = -0.16;
    const EYE_X = 0.62;
    const EYE_UP = 0.46;
    const EYE_DOWN = 0.2;

    const BLINK_S = 0.17;
    const HOP_CROUCH = 0.09;
    const HOP_AIR = 0.46;
    const LAND_S = 0.55;
    const JOY_S = 0.95;
    const DROP_S = 0.62;
    const DROP_FROM = 9.5;

    const STRIDE = 0.62;
    const STEP_LIFT = 0.17;
    const WADDLE = 0.075;
    const BOB = 0.05;
    const ARM_SWING = 0.5;
    const WALK_TURN = 0.5;
    const WALK_MARGIN = 3.05;
    const WALK_START = 0.6;

    const ARM_REST = 0.28;
    const WAVE_UP = 0.35;
    const WAVE_HOLD = 1.5;
    const WAVE_DOWN = 0.4;
    const WAVE_RAISE = 2.0;
    const WAVE_SWAY = 0.3;
    const WAVE_HZ = 2.3;

    const SKY = [0.456, 0.52, 0.541];
    const SKY_UP = [0.03, 0.019, 0.011];
    const SKY_SIDE = [0.01, 0.052, 0.081];
    const SKY_AWAY = [-0.151, -0.124, -0.087];
    const SUN = [0.293, 0.227, 0.17];

    const DPR_CAP = 2;
    const PIXEL_BUDGET = 2.4e6;
    const LEVELS = [1, 0.85, 0.72, 0.6];
    const DEG = Math.PI / 180;

    const DEFAULTS = {
        background: { top: "#909EA9", bottom: "#CCD0D3", shadow: "#2E4D6A", shadowDepth: 100 },
        colors: { clay: "#FFC2A1", visor: "#2E3747", eyes: "#C4F7EC" },
        scale: 100,
        placement: { x: 0, y: 0, angle: 0, tilt: 0 },
        animate: false,
        delay: 0.2,
        response: { track: "page", headTurn: 7, eyeTravel: 6, followSpeed: 6, hop: 6 },
        glance: 5,
        walk: true,
        walkSpeed: 5,
        wave: true,
        blink: true,
        advanced: {
            cameraDistance: 30,
            sunAngle: 90,
            sunElevation: 25,
            sunStrength: 1,
            skyStrength: 1,
            shadowSoftness: 6,
            occlusion: 1,
            eyeGlow: 0.6,
            gradientCurve: 1.3,
        },
    };

    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const lerp = (a, b, t) => a + (b - a) * t;
    const smoothstep = (e0, e1, x) => {
        const t = clamp((x - e0) / (e1 - e0), 0, 1);
        return t * t * (3 - 2 * t);
    };

    const colorCache = new Map();
    function toRGB(input, fallback) {
        const key = typeof input === "string" && input.trim() ? input.trim() : fallback;
        const hit = colorCache.get(key);
        if (hit) return hit;
        let s = key;
        const v = /^var\([^,]+,\s*(.+)\)$/.exec(s);
        if (v) s = v[1].trim();
        let out = null;
        const hex = /^#([0-9a-f]{3,8})$/i.exec(s);
        if (hex) {
            let h = hex[1];
            if (h.length === 3 || h.length === 4) {
                h = h.slice(0, 3).split("").map((c) => c + c).join("");
            }
            out = [
                parseInt(h.slice(0, 2), 16) / 255,
                parseInt(h.slice(2, 4), 16) / 255,
                parseInt(h.slice(4, 6), 16) / 255,
            ];
        } else {
            const m = /rgba?\(([^)]+)\)/i.exec(s);
            if (m) {
                const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
                if (p.length >= 3 && p.slice(0, 3).every(Number.isFinite)) {
                    out = [clamp(p[0] / 255, 0, 1), clamp(p[1] / 255, 0, 1), clamp(p[2] / 255, 0, 1)];
                }
            }
        }
        if (!out) out = key === fallback ? [0.5, 0.5, 0.5] : toRGB(fallback, fallback);
        colorCache.set(key, out);
        return out;
    }

    const lin = (c) => Math.pow(Math.max(0, c), 2.2);
    const CLAY_LIN = [0xee, 0xef, 0xeb].map((c) => lin(c / 255));

    // Column-major 3x3 matrix helpers for GLSL uniformMatrix3fv
    function mul3(a, b) {
        const out = new Float32Array(9);
        for (let col = 0; col < 3; col++) {
            for (let row = 0; row < 3; row++) {
                out[col * 3 + row] =
                    a[0 * 3 + row] * b[col * 3 + 0] +
                    a[1 * 3 + row] * b[col * 3 + 1] +
                    a[2 * 3 + row] * b[col * 3 + 2];
            }
        }
        return out;
    }
    function rotX(a) {
        const c = Math.cos(a), s = Math.sin(a);
        return new Float32Array([1, 0, 0, 0, c, s, 0, -s, c]);
    }
    function rotY(a) {
        const c = Math.cos(a), s = Math.sin(a);
        return new Float32Array([c, 0, -s, 0, 1, 0, s, 0, c]);
    }
    function rotZ(a) {
        const c = Math.cos(a), s = Math.sin(a);
        return new Float32Array([c, s, 0, -s, c, 0, 0, 0, 1]);
    }
    function scaleMat3(m, k) {
        const out = new Float32Array(9);
        for (let i = 0; i < 9; i++) out[i] = m[i] * k;
        return out;
    }

    // Critically damped spring step
    function stepSpring(s, target, omega, dt) {
        const f = 1 + 2 * dt * omega;
        const oo = omega * omega;
        const hoo = dt * oo;
        const hhoo = dt * hoo;
        const detInv = 1 / (f + hhoo);
        const x = (f * s.x + dt * s.v + hhoo * target) * detInv;
        const v = (s.v + hoo * (target - s.x)) * detInv;
        s.x = x;
        s.v = v;
        return Math.abs(target - x) > 1e-4 || Math.abs(v) > 1e-4;
    }

    const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

    const FRAG = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 uRes;
uniform float uS;
uniform vec2 uOff;
uniform vec2 uRoll;
uniform float uD;
uniform mat3 uW2S;
uniform float uScale;
uniform float uHop;
uniform vec2 uSq;
uniform mat3 uBody;
uniform mat3 uHead;
uniform vec4 uEye;
uniform vec3 uBoxMin;
uniform vec3 uBoxMax;
uniform vec3 uSun;
uniform vec3 uSunCol;
uniform vec3 uSky;
uniform vec3 uSkyUp;
uniform vec3 uSkySide;
uniform vec3 uSkyAway;
uniform float uSoft;
uniform float uAO;
uniform vec3 uBgTop;
uniform vec3 uBgBot;
uniform float uCurve;
uniform vec3 uShadowCol;
uniform float uShDepth;
uniform vec3 uClay;
uniform vec3 uVisor;
uniform vec3 uEyeCol;
uniform float uGlow;
uniform float uWalkX;
uniform vec2 uFeet;
uniform vec4 uArms;
uniform vec2 uArmExt;
uniform vec4 uBodyBox;
uniform int uSamples;

out vec4 fragColor;

#define CAM_Y ${CAM_Y.toFixed(3)}
#define FRAME_UNITS ${FRAME_UNITS.toFixed(3)}
#define ROLL_CY ${ROLL_CY.toFixed(3)}
#define HEAD_C vec3(0.0, ${HEAD_Y.toFixed(3)}, 0.0)
#define PIVOT vec3(0.0, ${PIVOT_Y.toFixed(3)}, 0.0)

float smin(float a, float b, float k) {
    float h = max(k - abs(a - b), 0.0) / k;
    return min(a, b) - h * h * k * 0.25;
}
float smax(float a, float b, float k) { return -smin(-a, -b, k); }

float sdRR(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float sdBox(vec3 p, vec3 b) {
    vec3 q = abs(p) - b;
    return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}
float sdRBox(vec3 p, vec3 b, float r) {
    vec3 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}
float sdEll(vec3 p, vec3 r) {
    float k0 = length(p / r);
    float k1 = length(p / (r * r));
    return k0 * (k0 - 1.0) / k1;
}
float sdArc(vec2 p, vec2 sc, float ra, float rb) {
    p.x = abs(p.x);
    return ((sc.y * p.x > sc.x * p.y) ? length(p - sc * ra) : abs(length(p) - ra)) - rb;
}
float sdEll2(vec2 p, vec2 r) {
    float k0 = length(p / r);
    float k1 = max(length(p / (r * r)), 1e-4);
    return k0 * (k0 - 1.0) / k1;
}
float extrude(float d2, float z, float hz, float re) {
    vec2 w = vec2(d2 + re, abs(z) - hz + re);
    return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - re;
}

vec2 head(vec3 p, bool fine) {
    float sh = extrude(sdEll2(p.xy, vec2(2.5, 2.3)), p.z, 0.95, 0.8);
    vec2 v = p.xy - vec2(0.0, -0.1);
    sh = smax(sh, -extrude(sdEll2(v, vec2(2.02, 1.8)), p.z - 0.95, 0.3, 0.05), 0.16);

    vec3 e = vec3(abs(p.x) - 2.6, p.y, p.z + 0.05);
    vec2 we = vec2(length(e.yz) - 0.42, abs(e.x) - 0.06);
    float ear = min(max(we.x, we.y), 0.0) + length(max(we, 0.0)) - 0.2;
    sh = smin(sh, ear, 0.05);
    if (!fine) return vec2(sh, 1.0);

    vec2 n = v / vec2(1.98, 1.76);
    float sz = p.z - 0.62 + 0.12 * dot(n, n);
    float scr = extrude(sdEll2(v, vec2(1.98, 1.76)), sz, 0.34, 0.17) * 0.9;
    return sh < scr ? vec2(sh, 1.0) : vec2(scr, 2.0);
}

#define SHOULDER vec3(1.017, 1.62, 0.05)

float body(vec3 p) {
    float lift = mix(uFeet.x, uFeet.y, smoothstep(-0.3, 0.3, p.x));
    vec3 q = p;
    q.y -= lift * (1.0 - smoothstep(0.0, 1.0, q.y));
    float d = sdRBox(q - vec3(0.0, 1.05, 0.0), vec3(0.99, 1.05, 0.72), 0.5);
    vec2 ta = vec2(abs(q.x), q.y + 0.06);
    float tri = max(dot(ta, vec2(0.33, 0.944)) - 0.3 * 0.944, -ta.y);
    d = smax(d, -max(tri, abs(q.z) - 1.4), 0.17);
    d *= 1.0 - 1.1 * max(uFeet.x, uFeet.y);

    vec2 arm = p.x > 0.0 ? uArms.zw : uArms.xy;
    float ext = p.x > 0.0 ? uArmExt.y : uArmExt.x;
    vec3 a = p;
    a.x = abs(a.x);
    a -= SHOULDER;
    float c1 = cos(arm.y), s1 = sin(arm.y);
    a.yz = mat2(c1, s1, -s1, c1) * a.yz;
    float c2 = cos(arm.x), s2 = sin(arm.x);
    a.xy = vec2(a.x * c2 + a.y * s2, -a.x * s2 + a.y * c2);
    a.y += 0.3 + 0.5 * ext;
    return smin(d, sdEll(a, vec3(0.24 - 0.03 * ext, 0.37 + 0.5 * ext, 0.25 - 0.03 * ext)), 0.06);
}

vec3 toBody(vec3 ps) {
    vec3 pr = ps;
    pr.x -= uWalkX;
    pr.y -= uHop;
    pr /= vec3(uSq.x, uSq.y, uSq.x);
    return uBody * pr;
}
vec3 toHead(vec3 pr) { return uHead * (pr - PIVOT) + PIVOT - HEAD_C; }

#define HEAD_B vec3(2.9, 2.32, 1.0)
#define BODY_C vec3(0.0, uBodyBox.x, 0.0)
#define BODY_B uBodyBox.yzw
#define REACH 1.5

vec2 sceneD(vec3 ps, bool fine) {
    float kq = min(uSq.x, uSq.y);
    vec3 pr = toBody(ps);
    vec3 ph = toHead(pr);
    float bh = sdBox(ph, HEAD_B) * kq;
    float bb = sdBox(pr - BODY_C, BODY_B) * kq;
    float far = min(bh, bb);
    if (far > REACH) return vec2(far, 1.0);
    vec2 res = vec2(1e5, 1.0);
    if (bh < bb) {
        res = head(ph, fine);
        res.x *= kq;
        if (bb < res.x) {
            float d = body(pr) * kq;
            if (d < res.x) res = vec2(d, 1.0);
        }
    } else {
        res = vec2(body(pr) * kq, 1.0);
        if (bh < res.x) {
            vec2 h = head(ph, fine);
            h.x *= kq;
            if (h.x < res.x) res = h;
        }
    }
    return res;
}

float mapD(vec3 p) { return sceneD(uW2S * p, true).x * uScale; }
float mapC(vec3 p) { return sceneD(uW2S * p, false).x * uScale; }

vec3 calcN(vec3 p, float d0, float e) {
    return normalize(vec3(
        mapD(p + vec3(e, 0.0, 0.0)),
        mapD(p + vec3(0.0, e, 0.0)),
        mapD(p + vec3(0.0, 0.0, e))) - d0);
}

vec2 boxT(vec3 ro, vec3 rd) {
    vec3 o = uW2S * ro;
    vec3 d = uW2S * rd;
    vec3 inv = 1.0 / d;
    vec3 t0 = (uBoxMin - o) * inv;
    vec3 t1 = (uBoxMax - o) * inv;
    vec3 lo = min(t0, t1), hi = max(t0, t1);
    return vec2(max(max(lo.x, lo.y), lo.z), min(min(hi.x, hi.y), hi.z));
}

vec2 slab(vec3 o, vec3 d, vec3 c, vec3 b) {
    vec3 inv = 1.0 / d;
    vec3 t0 = (c - b - o) * inv;
    vec3 t1 = (c + b - o) * inv;
    vec3 lo = min(t0, t1), hi = max(t0, t1);
    return vec2(max(max(lo.x, lo.y), lo.z), min(min(hi.x, hi.y), hi.z));
}
vec2 spanWith(vec2 s, vec2 b) {
    return b.y > max(b.x, 0.0) ? vec2(min(s.x, b.x), max(s.y, b.y)) : s;
}

float softShadow(vec3 ro, vec3 rd) {
    vec2 bt = boxT(ro, rd);
    if (bt.y <= max(bt.x, 0.0)) return 1.0;
    float t = max(bt.x, 0.03 * uScale);
    float res = 1.0;
    for (int i = 0; i < 20; i++) {
        float h = mapC(ro + rd * t);
        res = min(res, uSoft * h / t);
        t += clamp(h, 0.04 * uScale, 0.8 * uScale);
        if (res < 0.003 || t > bt.y) break;
    }
    res = clamp(res, 0.0, 1.0);
    return res * res * (3.0 - 2.0 * res);
}

float calcAO(vec3 p, vec3 n) {
    float occ = 0.0, sc = 1.0;
    for (int i = 0; i < 5; i++) {
        float h = (0.03 + 0.14 * float(i)) * uScale;
        occ += (h - mapD(p + n * h)) * sc;
        sc *= 0.72;
    }
    return mix(0.3, 1.0, clamp(1.0 - uAO * 1.5 * occ / uScale, 0.0, 1.0));
}

float skyVis(vec3 p, vec3 n) {
    vec3 dir = normalize(n + vec3(0.0, 1.0, 0.0));
    float occ = 0.0;
    for (int i = 0; i < 3; i++) {
        float h = (0.4 + 0.5 * float(i)) * uScale;
        occ += clamp(1.0 - mapC(p + dir * h) / h, 0.0, 1.0);
    }
    return 1.0 - uAO * 0.5 * occ / 3.0;
}

float eyeSD(vec2 p) {
    vec2 q = p - vec2(uEye.x, -0.5 + uEye.y);
    q.x = abs(q.x) - 0.5;
    float hy = max(0.4 * uEye.z, 0.03);
    float rect = sdRR(q, vec2(0.39, hy), min(0.13, hy));
    float arc = sdArc(q + vec2(0.0, 0.15), vec2(0.906, 0.423), 0.28, 0.07);
    return mix(rect, arc, uEye.w);
}

float hash(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
    vec3 ro = vec3(0.0, CAM_Y, uD);
    float pxk = FRAME_UNITS / (uS * uD);
    vec3 os = uW2S * ro;
    vec3 sqv = vec3(uSq.x, uSq.y, uSq.x);
    vec3 ob = uBody * ((os - vec3(uWalkX, uHop, 0.0)) / sqv);
    vec3 ohd = uHead * (ob - PIVOT) + PIVOT - HEAD_C;
    float kq = min(uSq.x, uSq.y);

    float v = 1.0 - gl_FragCoord.y / uRes.y;
    vec3 bg = mix(uBgTop, uBgBot, 1.0 - pow(1.0 - v, uCurve));

    vec3 sunFlat = normalize(vec3(uSun.x, 0.0, uSun.z) + vec3(1e-5, 0.0, 0.0));

    vec3 acc = vec3(0.0);
    float cnt = 0.0;
    bool edge = false;
    vec3 colC = bg, colO = bg;
    bool hitC = false, haveO = false;
    float idC = 0.0, tWarm = 0.0;

    for (int s = 0; s < uSamples; s++) {
        if (s > 0 && !edge) break;
        float a = 0.4636 + float(s - 1) * 1.5708;
        vec2 off = s == 0 ? vec2(0.0) : 0.395 * vec2(cos(a), sin(a));
        vec2 fc = gl_FragCoord.xy + off - 0.5 * uRes - uOff;
        vec2 q = fc / uS * FRAME_UNITS - vec2(0.0, ROLL_CY);
        q = mat2(uRoll.x, uRoll.y, -uRoll.y, uRoll.x) * q + vec2(0.0, ROLL_CY);
        vec3 rd = normalize(vec3(q, -uD));
        float tf = rd.y < 0.0 ? -ro.y / rd.y : 1e9;

        vec3 ds = uW2S * rd;
        vec3 db = uBody * (ds / sqv);
        vec2 span = vec2(1e9, -1e9);
        span = spanWith(span, slab(ohd, uHead * db, vec3(0.0), HEAD_B + 0.02));
        span = spanWith(span, slab(ob, db, BODY_C, BODY_B + 0.02));
        bool hit = false;
        float t = max(max(span.x, 0.0), tWarm);
        float tEnd = min(span.y, tf);
        float hitAt = s == 0 ? 0.25 : 0.4;
        int steps = s == 0 ? 96 : 40;
        float rmin = 1e9, near = 1e9, prevR = 1e9;
        vec2 hitD = vec2(0.0, 1.0);
        if (tEnd > t) {
            float w = 1.4, lastD = 0.0, step = 0.0;
            for (int i = 0; i < 96; i++) {
                if (i >= steps) break;
                vec2 dd = sceneD(uW2S * (ro + rd * t), true);
                float d = dd.x * uScale;
                bool fail = w > 1.0 && d + lastD < step;
                if (fail) {
                    step -= w * step;
                    w = 1.0;
                } else {
                    float fp = pxk * t;
                    if (d < hitAt * fp) { hit = true; hitD = vec2(d, dd.y); break; }
                    float r = d / fp;
                    if (s == 0 && r < 1.5 && rmin >= 1.5) tWarm = t;
                    rmin = min(rmin, r);
                    if (r > prevR) near = min(near, prevR);
                    prevR = r;
                    step = d * w;
                }
                lastD = d;
                t += step;
                if (t > tEnd) break;
            }
            if (s == 0 && hit && rmin >= 1.5) tWarm = t;
        }

        bool same = s > 0 && hit == hitC && (!hit || abs(hitD.y - idC) < 0.5);
        vec3 col = same ? colC : colO;
        if (s == 0 || (!same && !haveO)) {
            col = bg;
            vec3 n = vec3(0.0, 1.0, 0.0);
            if (hit) {
                vec3 p = ro + rd * t;
                float eps = max(0.0025 * uScale, 0.25 * pxk * t);
                n = calcN(p, hitD.x, eps);
                float ao = calcAO(p, n);
                float sv = skyVis(p, n);
                float ndl = max(dot(n, uSun), 0.0);
                float sh = ndl > 0.001 ? softShadow(p + n * (0.025 * uScale), uSun) : 0.0;
                float side = dot(n, sunFlat);
                vec3 skyFill = uSky + uSkyUp * n.y + uSkySide * max(side, 0.0) + uSkyAway * max(-side, 0.0);
                skyFill = max(skyFill, vec3(0.0)) * ao * sv;
                vec3 sunFill = uSunCol * ndl * mix(1.0, sh, uShDepth);

                if (hitD.y < 1.5) {
                    float rim = pow(1.0 - max(dot(n, -rd), 0.0), 3.0) * 0.05;
                    vec3 linC = uClay * (skyFill + sunFill) + uClay * skyFill * rim;
                    col = pow(max(linC, vec3(0.0)), vec3(1.0 / 2.2));
                } else {
                    vec3 ph = toHead(toBody(uW2S * p));
                    vec3 hvec = normalize(uSun - rd);
                    float spec = pow(max(dot(n, hvec), 0.0), 42.0) * 0.22 * mix(1.0, sh, uShDepth);
                    float fres = pow(1.0 - max(dot(n, -rd), 0.0), 4.0) * 0.14;
                    vec3 linV = uVisor * (skyFill * 0.85 + sunFill * 0.65) + uSunCol * spec + max(uSky, vec3(0.0)) * fres;
                    col = pow(max(linV, vec3(0.0)), vec3(1.0 / 2.2));

                    float ed = eyeSD(ph.xy);
                    float aa = max(pxk * t / (uScale * kq), 0.01);
                    float eyeMask = 1.0 - smoothstep(-aa, aa, ed);
                    float eyeHalo = exp(-max(ed, 0.0) * 4.2) * uGlow * 0.55;
                    col = mix(col, uEyeCol, eyeMask) + uEyeCol * eyeHalo * (1.0 - eyeMask * 0.55);
                }
            } else if (tf < 1e8 && rd.y < 0.0) {
                vec3 pf = ro + rd * tf;
                float fsh = softShadow(pf + vec3(0.0, 0.02 * uScale, 0.0), uSun);
                float footD = mapC(pf + vec3(0.0, 0.03 * uScale, 0.0));
                float contact = smoothstep(0.0, 1.05 * uScale, footD);
                float shMask = (1.0 - fsh * mix(0.68, 1.0, contact)) * uShDepth;
                float fade = 1.0 - smoothstep(22.0, 56.0, length(pf.xz));
                col = mix(bg, uShadowCol, clamp(shMask * fade * 0.85, 0.0, 1.0));
            }

            if (s == 0) {
                colC = col;
                hitC = hit;
                idC = hitD.y;
                edge = (!hit && rmin < 1.5) || (hit && (near < 1.5 || abs(dot(n, rd)) < 0.35 || hitD.y > 1.5));
            } else {
                colO = col;
                haveO = true;
            }
        }
        acc += col;
        cnt += 1.0;
    }

    vec3 finalCol = acc / max(cnt, 1.0) + (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    fragColor = vec4(clamp(finalCol, 0.0, 1.0), 1.0);
}
`;

    function deepMerge(base, patch) {
        const out = { ...base };
        if (!patch || typeof patch !== "object") return out;
        for (const k of Object.keys(patch)) {
            const v = patch[k];
            if (v && typeof v === "object" && !Array.isArray(v) && base[k] && typeof base[k] === "object") {
                out[k] = { ...base[k], ...v };
            } else if (v !== undefined) {
                out[k] = v;
            }
        }
        return out;
    }

    function boot() {
        const host = document.getElementById("scene-root") || document.body;
        const canvas = document.createElement("canvas");
        canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none;user-select:none;";
        host.appendChild(canvas);

        const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
        if (!gl) {
            host.style.background = "linear-gradient(180deg, #909EA9, #CCD0D3)";
            return;
        }

        function compile(type, src) {
            const sh = gl.createShader(type);
            gl.shaderSource(sh, src);
            gl.compileShader(sh);
            if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
                console.error("ClayRobot shader error:", gl.getShaderInfoLog(sh));
                gl.deleteShader(sh);
                return null;
            }
            return sh;
        }

        const vs = compile(gl.VERTEX_SHADER, VERT);
        const fs = compile(gl.FRAGMENT_SHADER, FRAG);
        if (!vs || !fs) return;
        const prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            console.error("ClayRobot link error:", gl.getProgramInfoLog(prog));
            return;
        }

        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const aPos = gl.getAttribLocation(prog, "aPos");
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        const uNames = [
            "uRes", "uS", "uOff", "uRoll", "uD", "uW2S", "uScale", "uHop", "uSq",
            "uBody", "uHead", "uEye", "uBoxMin", "uBoxMax",
            "uSun", "uSunCol", "uSky", "uSkyUp", "uSkySide", "uSkyAway",
            "uSoft", "uAO", "uBgTop", "uBgBot", "uCurve", "uShadowCol", "uShDepth",
            "uClay", "uVisor", "uEyeCol", "uGlow", "uWalkX", "uFeet", "uArms", "uArmExt", "uBodyBox", "uSamples",
        ];
        const U = {};
        for (const n of uNames) U[n] = gl.getUniformLocation(prog, n);

        let cfg = deepMerge(DEFAULTS, {});
        let paused = false;
        let rafId = 0;
        let levelIdx = 0;
        let slowFrames = 0;
        let fastFrames = 0;
        let W = 0, H = 0, dpr = 1;

        function resize() {
            const rect = canvas.getBoundingClientRect();
            const cw = Math.max(1, rect.width || window.innerWidth);
            const ch = Math.max(1, rect.height || window.innerHeight);
            const baseDpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
            const budgetDpr = Math.sqrt(PIXEL_BUDGET / Math.max(1, cw * ch));
            dpr = Math.min(baseDpr, budgetDpr) * LEVELS[levelIdx];
            const bw = Math.max(2, Math.round(cw * dpr));
            const bh = Math.max(2, Math.round(ch * dpr));
            if (bw !== W || bh !== H) {
                W = bw;
                H = bh;
                canvas.width = W;
                canvas.height = H;
                gl.viewport(0, 0, W, H);
            }
        }
        resize();
        window.addEventListener("resize", resize);

        // Interactive state
        const ptr = {
            active: false,
            nx: 0.5,
            ny: 0.5,
            lastMoveAt: -10,
            arrived: false,
        };

        const sp = {
            headYaw: { x: 0, v: 0 },
            headPitch: { x: 0, v: 0 },
            bodyYaw: { x: 0, v: 0 },
            bodyRoll: { x: 0, v: 0 },
            eyeX: { x: 0, v: 0 },
            eyeY: { x: 0, v: 0 },
            walkX: { x: 0, v: 0 },
            walkBlend: { x: 0, v: 0 },
            armLR: { x: ARM_REST, v: 0 },
            armLS: { x: 0, v: 0 },
            armRR: { x: ARM_REST, v: 0 },
            armRS: { x: 0, v: 0 },
            armLExt: { x: 0, v: 0 },
            armRExt: { x: 0, v: 0 },
        };

        const anim = {
            now: 0,
            lastT: 0,
            stridePhase: 0,
            nextBlink: 2.4,
            blinkStart: -10,
            nextGlance: 2.2,
            glanceX: 0,
            glanceY: 0,
            hopStart: -10,
            joyStart: -10,
            waveStart: -10,
            waveSide: 1,
            waveCooldown: -10,
            dropStart: -10,
            dropDone: true,
        };

        function triggerDrop() {
            if (cfg.animate) {
                anim.dropStart = anim.now + clamp(cfg.delay, 0, 4);
                anim.dropDone = false;
            } else {
                anim.dropDone = true;
                if (cfg.wave) triggerWave(1);
            }
        }

        function triggerHop() {
            if (clamp(cfg.response.hop, 0, 10) <= 0.05) return;
            anim.hopStart = anim.now;
            anim.joyStart = anim.now;
        }

        function triggerWave(side) {
            if (!cfg.wave) return;
            if (anim.now - anim.waveCooldown < 3.5) return;
            anim.waveStart = anim.now;
            anim.waveSide = side >= 0 ? 1 : -1;
            anim.waveCooldown = anim.now;
        }

        function onPointerNorm(nx, ny, active) {
            const wasActive = ptr.active;
            ptr.nx = clamp(nx, 0, 1);
            ptr.ny = clamp(ny, 0, 1);
            ptr.active = !!active;
            if (active) {
                ptr.lastMoveAt = anim.now;
                if (!wasActive && cfg.wave && anim.dropDone) {
                    triggerWave(ptr.nx >= 0.5 ? 1 : -1);
                }
            }
        }

        window.addEventListener("pointermove", (e) => {
            const cw = Math.max(1, window.innerWidth);
            const ch = Math.max(1, window.innerHeight);
            onPointerNorm(e.clientX / cw, e.clientY / ch, true);
        }, { passive: true });

        window.addEventListener("pointerleave", () => {
            ptr.active = false;
        }, { passive: true });

        window.addEventListener("pointerdown", (e) => {
            const cw = Math.max(1, window.innerWidth);
            const ch = Math.max(1, window.innerHeight);
            onPointerNorm(e.clientX / cw, e.clientY / ch, true);
            triggerHop();
        }, { passive: true });

        // Kick off initial greeting wave after short beat
        setTimeout(() => {
            if (cfg.animate) triggerDrop();
            else if (cfg.wave) triggerWave(1);
        }, 280);

        let dirty = true;
        function render(tsMs) {
            rafId = requestAnimationFrame(render);
            if (paused) return;

            const tSec = tsMs * 0.001;
            const rawDt = anim.lastT ? tSec - anim.lastT : 1 / 60;
            anim.lastT = tSec;
            const dt = Math.min(Math.max(rawDt, 1 / 240), 0.05);
            anim.now += dt;

            // Adaptive quality ladder
            if (rawDt > 0.036) {
                slowFrames++;
                fastFrames = 0;
                if (slowFrames > 14 && levelIdx < LEVELS.length - 1) {
                    levelIdx++;
                    slowFrames = 0;
                    resize();
                }
            } else if (rawDt < 0.019) {
                fastFrames++;
                slowFrames = 0;
                if (fastFrames > 90 && levelIdx > 0) {
                    levelIdx--;
                    fastFrames = 0;
                    resize();
                }
            }

            const now = anim.now;
            const scale = clamp(cfg.scale, 30, 180) / 100;
            const camD = clamp(cfg.advanced.cameraDistance, 14, 60);
            const aspect = W / Math.max(1, H);
            const refS = aspect >= REF_ASPECT ? H : W / REF_ASPECT;
            const offX = (clamp(cfg.placement.x, -100, 100) / 100) * W * 0.5;
            const offY = -(clamp(cfg.placement.y, -100, 100) / 100) * H * 0.5;
            const rollRad = clamp(cfg.placement.angle, -45, 45) * DEG;
            const tiltRad = clamp(cfg.placement.tilt, -35, 35) * DEG;

            // Pointer expires after 5s of stillness so robot glances/returns home gracefully
            const pointerFresh = ptr.active && (now - ptr.lastMoveAt < 5.5);

            // World-space target from cursor or idle glance
            let targetWX = 0;
            let targetWY = HEAD_Y;
            const halfVisibleW = (0.5 * W / refS) * FRAME_UNITS / Math.max(0.4, scale);
            const walkLimit = Math.max(0, halfVisibleW - WALK_MARGIN);

            if (pointerFresh) {
                const px = (ptr.nx - 0.5) * W - offX;
                const py = (0.5 - ptr.ny) * H - offY;
                const qx = (px / refS) * FRAME_UNITS;
                const qy = (py / refS) * FRAME_UNITS;
                const factor = (camD - LOOK_Z) / camD;
                targetWX = qx * factor / Math.max(0.4, scale);
                targetWY = CAM_Y + qy * factor / Math.max(0.4, scale);
            } else {
                const glanceRate = clamp(cfg.glance, 0, 10);
                if (glanceRate > 0.1 && now >= anim.nextGlance) {
                    const interval = lerp(5.5, 1.6, glanceRate / 10);
                    anim.nextGlance = now + interval * (0.65 + Math.random() * 0.7);
                    if (Math.random() < 0.35) {
                        anim.glanceX = 0;
                        anim.glanceY = 0;
                    } else {
                        anim.glanceX = (Math.random() * 2 - 1) * 3.4;
                        anim.glanceY = (Math.random() * 2 - 1) * 1.4;
                    }
                } else if (glanceRate <= 0.1) {
                    anim.glanceX = 0;
                    anim.glanceY = 0;
                }
                targetWX = sp.walkX.x + anim.glanceX;
                targetWY = HEAD_Y + anim.glanceY;
            }

            // Walking along the floor toward cursor X (or home when idle)
            const walkEnabled = !!cfg.walk && walkLimit > 0.35;
            const walkTarget = walkEnabled && pointerFresh
                ? clamp(targetWX, -walkLimit, walkLimit)
                : 0;
            const walkDelta = walkTarget - sp.walkX.x;
            const isWaving = now >= anim.waveStart && now < anim.waveStart + WAVE_UP + WAVE_HOLD + WAVE_DOWN;
            const speedUnits = lerp(1.1, 4.2, clamp(cfg.walkSpeed, 0, 10) / 10);

            let walkVel = 0;
            if (walkEnabled && !isWaving && Math.abs(walkDelta) > (Math.abs(sp.walkX.v) > 0.15 ? 0.08 : WALK_START)) {
                const dir = Math.sign(walkDelta);
                const maxV = Math.min(speedUnits, Math.abs(walkDelta) * 3.4);
                walkVel = dir * maxV;
            }
            stepSpring(sp.walkX, sp.walkX.x + walkVel * dt * 2.4, 9.0, dt);
            if (!walkEnabled) stepSpring(sp.walkX, 0, 6.0, dt);
            const curSpeed = Math.abs(sp.walkX.v);
            const walkingAmt = clamp(curSpeed / 1.4, 0, 1);
            stepSpring(sp.walkBlend, walkingAmt, 12.0, dt);
            anim.stridePhase += (sp.walkX.v / STRIDE) * Math.PI * dt;

            // Feet lift & waddle during walk
            const stSin = Math.sin(anim.stridePhase);
            const footL = Math.max(0, stSin) * STEP_LIFT * sp.walkBlend.x;
            const footR = Math.max(0, -stSin) * STEP_LIFT * sp.walkBlend.x;
            const walkBob = Math.abs(stSin) * BOB * sp.walkBlend.x;
            const walkRoll = stSin * WADDLE * sp.walkBlend.x;

            // Head & eye look targets relative to current robot position
            const dx = targetWX - sp.walkX.x;
            const dy = targetWY - HEAD_Y;
            const headGain = clamp(cfg.response.headTurn, 0, 10) / 10;
            const eyeGain = clamp(cfg.response.eyeTravel, 0, 10) / 10;
            const followOmega = lerp(4.5, 16.0, clamp(cfg.response.followSpeed, 0, 10) / 10);

            const maxYaw = 0.58 * headGain;
            const maxPitch = 0.36 * headGain;
            const desiredHeadYaw = clamp(Math.atan2(dx, LOOK_Z) * 0.95, -maxYaw, maxYaw);
            const desiredHeadPitch = clamp(Math.atan2(dy, LOOK_Z) * 0.85, -maxPitch, maxPitch);

            const walkBodyYaw = clamp(sp.walkX.v * 0.18, -WALK_TURN, WALK_TURN) * sp.walkBlend.x;
            const desiredBodyYaw = desiredHeadYaw * BODY_SHARE + walkBodyYaw;

            const desiredEyeX = clamp((dx / 4.2) * EYE_X * eyeGain, -EYE_X, EYE_X);
            const desiredEyeY = clamp(
                (dy >= 0 ? (dy / 3.4) * EYE_UP : (dy / 3.4) * EYE_DOWN) * eyeGain,
                -EYE_DOWN,
                EYE_UP
            );

            stepSpring(sp.eyeX, desiredEyeX, followOmega * 1.45, dt);
            stepSpring(sp.eyeY, desiredEyeY, followOmega * 1.45, dt);
            stepSpring(sp.headYaw, desiredHeadYaw, followOmega, dt);
            stepSpring(sp.headPitch, desiredHeadPitch, followOmega, dt);
            stepSpring(sp.bodyYaw, desiredBodyYaw, followOmega * 0.65, dt);
            stepSpring(sp.bodyRoll, walkRoll, 11.0, dt);

            // Blinking
            let eyeOpen = 1.0;
            if (cfg.blink) {
                if (now >= anim.nextBlink) {
                    anim.blinkStart = now;
                    const doubleBlink = Math.random() < 0.2;
                    anim.nextBlink = now + (doubleBlink ? 0.34 : 2.6 + Math.random() * 3.8);
                }
                const bt = (now - anim.blinkStart) / BLINK_S;
                if (bt >= 0 && bt <= 1) {
                    eyeOpen = 1.0 - Math.sin(bt * Math.PI);
                }
            }

            // Happy "^ ^" joy eyes on tap/hop
            let eyeJoy = 0;
            const jt = now - anim.joyStart;
            if (jt >= 0 && jt < JOY_S) {
                eyeJoy = smoothstep(0, 0.1, jt) * (1 - smoothstep(JOY_S - 0.25, JOY_S, jt));
            }

            // Drop-in + Hop physics (height + squash & stretch)
            let hopY = walkBob;
            let sqX = 1.0;
            let sqY = 1.0;

            if (!anim.dropDone) {
                const dtDrop = now - anim.dropStart;
                if (dtDrop < 0) {
                    hopY = DROP_FROM;
                } else if (dtDrop < DROP_S) {
                    const u = dtDrop / DROP_S;
                    hopY = DROP_FROM * (1 - u * u);
                    sqY = 1 + 0.12 * u;
                    sqX = 1 / Math.sqrt(sqY);
                } else {
                    const lt = (dtDrop - DROP_S) / LAND_S;
                    if (lt < 1) {
                        const s = Math.sin(lt * Math.PI * 2.2) * Math.exp(-lt * 4.5);
                        sqY = 1 - 0.18 * s;
                        sqX = 1 / Math.sqrt(Math.max(0.7, sqY));
                    } else {
                        anim.dropDone = true;
                        if (cfg.wave) triggerWave(1);
                    }
                }
            } else {
                const ht = now - anim.hopStart;
                const hopAmp = lerp(0, 1.85, clamp(cfg.response.hop, 0, 10) / 10);
                if (ht >= 0 && hopAmp > 0.02) {
                    if (ht < HOP_CROUCH) {
                        const u = smoothstep(0, HOP_CROUCH, ht);
                        sqY = 1 - 0.14 * u;
                        sqX = 1 / Math.sqrt(sqY);
                    } else if (ht < HOP_CROUCH + HOP_AIR) {
                        const u = (ht - HOP_CROUCH) / HOP_AIR;
                        const arc = 4 * u * (1 - u);
                        hopY += arc * hopAmp;
                        const vel = Math.abs(1 - 2 * u);
                        sqY = 1 + 0.12 * vel;
                        sqX = 1 / Math.sqrt(sqY);
                    } else if (ht < HOP_CROUCH + HOP_AIR + LAND_S) {
                        const lt = (ht - HOP_CROUCH - HOP_AIR) / LAND_S;
                        const s = Math.sin(lt * Math.PI * 2.1) * Math.exp(-lt * 4.8);
                        sqY = 1 - 0.15 * s;
                        sqX = 1 / Math.sqrt(Math.max(0.75, sqY));
                    }
                }
            }

            // Arms: walk swing or friendly wave
            let tArmLR = ARM_REST, tArmLS = stSin * ARM_SWING * sp.walkBlend.x, tArmLExt = 0;
            let tArmRR = ARM_REST, tArmRS = -stSin * ARM_SWING * sp.walkBlend.x, tArmRExt = 0;
            if (isWaving) {
                const wt = now - anim.waveStart;
                let raiseK = 0;
                let sway = 0;
                if (wt < WAVE_UP) {
                    raiseK = smoothstep(0, WAVE_UP, wt);
                } else if (wt < WAVE_UP + WAVE_HOLD) {
                    raiseK = 1;
                    sway = Math.sin((wt - WAVE_UP) * WAVE_HZ * Math.PI * 2) * WAVE_SWAY;
                } else {
                    raiseK = 1 - smoothstep(WAVE_UP + WAVE_HOLD, WAVE_UP + WAVE_HOLD + WAVE_DOWN, wt);
                }
                const raiseAngle = ARM_REST + (WAVE_RAISE + sway) * raiseK;
                if (anim.waveSide >= 0) {
                    tArmRR = raiseAngle;
                    tArmRS = 0.25 * raiseK;
                    tArmRExt = 0.85 * raiseK;
                } else {
                    tArmLR = raiseAngle;
                    tArmLS = 0.25 * raiseK;
                    tArmLExt = 0.85 * raiseK;
                }
            }
            stepSpring(sp.armLR, tArmLR, 14, dt);
            stepSpring(sp.armLS, tArmLS, 14, dt);
            stepSpring(sp.armRR, tArmRR, 14, dt);
            stepSpring(sp.armRS, tArmRS, 14, dt);
            stepSpring(sp.armLExt, tArmLExt, 13, dt);
            stepSpring(sp.armRExt, tArmRExt, 13, dt);

            // Subtle breathing at rest
            const breath = Math.sin(now * 2.1) * 0.012;
            const finalSqY = sqY + breath;
            const finalSqX = sqX - breath * 0.45;

            // Matrices
            const w2s = scaleMat3(rotX(-tiltRad), 1 / scale);
            const bodyInv = mul3(rotZ(-sp.bodyRoll.x), rotY(-sp.bodyYaw.x));
            const hRelYaw = sp.headYaw.x - sp.bodyYaw.x;
            const hRoll = hRelYaw * HEAD_ROLL;
            const headInv = mul3(rotZ(-hRoll), mul3(rotX(-sp.headPitch.x), rotY(-hRelYaw)));

            // Sun vector & lighting
            const sunAz = clamp(cfg.advanced.sunAngle, 0, 360) * DEG;
            const sunEl = clamp(cfg.advanced.sunElevation, 4, 85) * DEG;
            const sunX = Math.sin(sunAz) * Math.cos(sunEl);
            const sunY = Math.sin(sunEl);
            const sunZ = Math.cos(sunAz) * Math.cos(sunEl);
            const sunK = clamp(cfg.advanced.sunStrength, 0, 2.5);
            const skyK = clamp(cfg.advanced.skyStrength, 0, 2.5);

            const bgTop = toRGB(cfg.background.top, DEFAULTS.background.top);
            const bgBot = toRGB(cfg.background.bottom, DEFAULTS.background.bottom);
            const shCol = toRGB(cfg.background.shadow, DEFAULTS.background.shadow);
            const clayS = toRGB(cfg.colors.clay, DEFAULTS.colors.clay);
            const visorS = toRGB(cfg.colors.visor, DEFAULTS.colors.visor);
            const eyeS = toRGB(cfg.colors.eyes, DEFAULTS.colors.eyes);

            const clayLin = [
                lin(clayS[0]) / CLAY_LIN[0],
                lin(clayS[1]) / CLAY_LIN[1],
                lin(clayS[2]) / CLAY_LIN[2],
            ];
            const visorLin = [lin(visorS[0]), lin(visorS[1]), lin(visorS[2])];

            const maxExt = Math.max(sp.armLExt.x, sp.armRExt.x);
            const bodyCy = 1.18 + 0.45 * maxExt;
            const bodyBx = 1.68 + 0.85 * maxExt;
            const bodyBy = 1.32 + 0.85 * maxExt;
            const bodyBz = 1.15;

            const bxSpan = 3.35 * finalSqX + 0.5 * maxExt;
            const boxMinX = sp.walkX.x - bxSpan;
            const boxMaxX = sp.walkX.x + bxSpan;
            const boxMinY = hopY - 0.15;
            const boxMaxY = hopY + 6.7 * finalSqY;
            const boxMinZ = -2.4 * finalSqX;
            const boxMaxZ = 2.4 * finalSqX;

            // Upload uniforms & draw fullscreen triangle
            gl.useProgram(prog);
            gl.bindVertexArray(vao);
            gl.uniform2f(U.uRes, W, H);
            gl.uniform1f(U.uS, refS);
            gl.uniform2f(U.uOff, offX, offY);
            gl.uniform2f(U.uRoll, Math.cos(rollRad), Math.sin(rollRad));
            gl.uniform1f(U.uD, camD);
            gl.uniformMatrix3fv(U.uW2S, false, w2s);
            gl.uniform1f(U.uScale, scale);
            gl.uniform1f(U.uHop, hopY);
            gl.uniform2f(U.uSq, finalSqX, finalSqY);
            gl.uniformMatrix3fv(U.uBody, false, bodyInv);
            gl.uniformMatrix3fv(U.uHead, false, headInv);
            gl.uniform4f(U.uEye, sp.eyeX.x, sp.eyeY.x, eyeOpen, eyeJoy);
            gl.uniform3f(U.uBoxMin, boxMinX, boxMinY, boxMinZ);
            gl.uniform3f(U.uBoxMax, boxMaxX, boxMaxY, boxMaxZ);
            gl.uniform3f(U.uSun, sunX, sunY, sunZ);
            gl.uniform3f(U.uSunCol, SUN[0] * sunK, SUN[1] * sunK, SUN[2] * sunK);
            gl.uniform3f(U.uSky, SKY[0] * skyK, SKY[1] * skyK, SKY[2] * skyK);
            gl.uniform3f(U.uSkyUp, SKY_UP[0] * skyK, SKY_UP[1] * skyK, SKY_UP[2] * skyK);
            gl.uniform3f(U.uSkySide, SKY_SIDE[0] * skyK, SKY_SIDE[1] * skyK, SKY_SIDE[2] * skyK);
            gl.uniform3f(U.uSkyAway, SKY_AWAY[0] * skyK, SKY_AWAY[1] * skyK, SKY_AWAY[2] * skyK);
            gl.uniform1f(U.uSoft, clamp(cfg.advanced.shadowSoftness, 1.5, 24));
            gl.uniform1f(U.uAO, clamp(cfg.advanced.occlusion, 0, 2));
            gl.uniform3f(U.uBgTop, bgTop[0], bgTop[1], bgTop[2]);
            gl.uniform3f(U.uBgBot, bgBot[0], bgBot[1], bgBot[2]);
            gl.uniform1f(U.uCurve, clamp(cfg.advanced.gradientCurve, 0.4, 3.0));
            gl.uniform3f(U.uShadowCol, shCol[0], shCol[1], shCol[2]);
            gl.uniform1f(U.uShDepth, clamp(cfg.background.shadowDepth, 0, 100) / 100);
            gl.uniform3f(U.uClay, clayLin[0], clayLin[1], clayLin[2]);
            gl.uniform3f(U.uVisor, visorLin[0], visorLin[1], visorLin[2]);
            gl.uniform3f(U.uEyeCol, eyeS[0], eyeS[1], eyeS[2]);
            gl.uniform1f(U.uGlow, clamp(cfg.advanced.eyeGlow, 0, 2));
            gl.uniform1f(U.uWalkX, sp.walkX.x);
            gl.uniform2f(U.uFeet, footL, footR);
            gl.uniform4f(U.uArms, sp.armLR.x, sp.armLS.x, sp.armRR.x, sp.armRS.x);
            gl.uniform2f(U.uArmExt, sp.armLExt.x, sp.armRExt.x);
            gl.uniform4f(U.uBodyBox, bodyCy, bodyBx, bodyBy, bodyBz);
            gl.uniform1i(U.uSamples, 5);

            gl.drawArrays(gl.TRIANGLES, 0, 3);
            dirty = false;
        }

        rafId = requestAnimationFrame(render);

        // Bridge API for Plush Live Wallpaper Studio & Android APK
        const api = {
            setConfig(patch) {
                if (!patch || typeof patch !== "object") return;
                const flat = { ...patch };
                if (typeof patch.bgTop === "string") {
                    flat.background = { ...(flat.background || {}), top: patch.bgTop };
                }
                if (typeof patch.bgBottom === "string") {
                    flat.background = { ...(flat.background || {}), bottom: patch.bgBottom };
                }
                if (typeof patch.shadowColor === "string") {
                    flat.background = { ...(flat.background || {}), shadow: patch.shadowColor };
                }
                if (typeof patch.shadowDepth === "number") {
                    flat.background = { ...(flat.background || {}), shadowDepth: patch.shadowDepth };
                }
                if (typeof patch.clayColor === "string") {
                    flat.colors = { ...(flat.colors || {}), clay: patch.clayColor };
                }
                if (typeof patch.visorColor === "string") {
                    flat.colors = { ...(flat.colors || {}), visor: patch.visorColor };
                }
                if (typeof patch.eyeColor === "string") {
                    flat.colors = { ...(flat.colors || {}), eyes: patch.eyeColor };
                }
                if (typeof patch.headTurn === "number") {
                    flat.response = { ...(flat.response || {}), headTurn: patch.headTurn };
                }
                if (typeof patch.eyeTravel === "number") {
                    flat.response = { ...(flat.response || {}), eyeTravel: patch.eyeTravel };
                }
                if (typeof patch.followSpeed === "number") {
                    flat.response = { ...(flat.response || {}), followSpeed: patch.followSpeed };
                }
                if (typeof patch.hop === "number") {
                    flat.response = { ...(flat.response || {}), hop: patch.hop };
                }
                cfg = deepMerge(cfg, flat);
                dirty = true;
            },
            setPointer(nx, ny, active) {
                onPointerNorm(nx, ny, active !== false);
            },
            setPaused(v) {
                paused = !!v;
                if (!paused) anim.lastT = 0;
            },
            replay() {
                if (cfg.animate) triggerDrop();
                else {
                    triggerHop();
                    anim.waveCooldown = -10;
                    triggerWave(1);
                }
            },
            hop() {
                triggerHop();
            },
            wave() {
                anim.waveCooldown = -10;
                triggerWave(1);
            },
        };

        window.WallpaperAPI = api;
        window.PlushAPI = api;

        document.addEventListener("visibilitychange", () => {
            if (document.hidden) anim.lastT = 0;
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot, { once: true });
    } else {
        boot();
    }
})();
