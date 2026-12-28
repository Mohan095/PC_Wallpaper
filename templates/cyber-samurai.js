(() => {
    "use strict";

    /* ------------------------------------------------------------------ *
     *  Cyber Samurai — Live Wallpaper Template
     *  - Syntax-highlighted live code typing animation with scramble decode
     *  - Cyber Samurai character effects: breathing, visor flare, glitch
     *    RGB split, armor scanline sweep, katakana neon wave & 3D parallax
     *  - Dynamic Background Lighting: Dark, Bright, and Pulse (Dark <-> Bright)
     * ------------------------------------------------------------------ */

    const DEFAULT_CONFIG = {
        bgMode: "pulse",       // "dark" | "bright" | "pulse"
        brightness: 100,       // 50..180 %
        glow: 110,             // 0..200 %
        fog: 85,               // 0..150 % volumetric background fog
        accentColor: "#18F28C",
        devName: "developer_mohan",
        typingSpeed: 6,        // 1..10
        loopTyping: true,
        charEffect: 7,         // 0..10 (glitch, visor flare, kana energy)
        parallax: 6,           // 0..10
        particles: 7,          // 0..10
    };

    const cfg = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    let paused = false;

    const sceneEl = document.getElementById("scene");
    const brightWashEl = document.getElementById("bright-wash");
    const horizonGlowEl = document.getElementById("horizon-glow");
    const codeZoneEl = document.getElementById("code-zone");
    const codeBlockEl = document.getElementById("code-block");
    const miniCodeEl = document.getElementById("mini-code");
    const heroZoneEl = document.getElementById("hero-zone");
    const samuraiImgEl = document.getElementById("samurai-img");
    const glitchCyanEl = document.getElementById("glitch-cyan");
    const glitchRedEl = document.getElementById("glitch-red");
    const visorFlareEl = document.getElementById("visor-flare");
    const armorScanEl = document.getElementById("armor-scan");
    const kanaLeftEl = document.getElementById("kana-left");
    const kanaRightEl = document.getElementById("kana-right");
    const barcodeBarsEl = document.getElementById("barcode-bars");
    const fogBackCanvas = document.getElementById("fog-back-canvas");
    const fogBackCtx = fogBackCanvas ? fogBackCanvas.getContext("2d") : null;
    const fogFrontCanvas = document.getElementById("fog-front-canvas");
    const fogFrontCtx = fogFrontCanvas ? fogFrontCanvas.getContext("2d") : null;
    const fxCanvas = document.getElementById("fx-canvas");
    const ctx = fxCanvas.getContext("2d");

    function deepMerge(target, patch) {
        if (!patch || typeof patch !== "object") return target;
        for (const k of Object.keys(patch)) {
            const v = patch[k];
            if (v && typeof v === "object" && !Array.isArray(v) && target[k] && typeof target[k] === "object") {
                deepMerge(target[k], v);
            } else if (v !== undefined) {
                target[k] = v;
            }
        }
        return target;
    }

    function hexToRgb(hex) {
        const s = String(hex || "#18F28C").replace("#", "").trim();
        const full = s.length === 3 ? s.split("").map((c) => c + c).join("") : s;
        const n = parseInt(full.slice(0, 6), 16);
        if (Number.isNaN(n)) return [24, 242, 140];
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }

    function applyVisualVars() {
        const [r, g, b] = hexToRgb(cfg.accentColor);
        document.documentElement.style.setProperty("--accent", cfg.accentColor || "#18F28C");
        document.documentElement.style.setProperty("--accent-rgb", `${r}, ${g}, ${b}`);
        sceneEl.classList.toggle("bg-bright", cfg.bgMode === "bright");
    }

    // ── Barcode generator ──────────────────────────────────────────────
    const BAR_WEIGHTS = [2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1, 2, 1, 3, 1, 2, 2, 1, 3, 1, 2, 1, 2];
    barcodeBarsEl.innerHTML = BAR_WEIGHTS.map((w) => `<span style="flex:${w}"></span>`).join("");

    // ── Vertical Japanese Katakana Cyber Columns ───────────────────────
    const KANA_LEFT_BASE = ["刀", "巳", "メ", "巳", "レ", "ロ", "巳", "ト"];
    const KANA_RIGHT_BASE = ["与", "人", "爪", "ロ", "ト", "人", "i"];
    const KANA_POOL = "与人爪ロト刀巳メレアイウエオカキクケコサシスセソタチツテトナニヌネノ01";

    function buildKanaCol(container, chars) {
        container.innerHTML = "";
        return chars.map((ch) => {
            const sp = document.createElement("span");
            sp.className = "kana-char";
            sp.textContent = ch;
            sp.dataset.base = ch;
            container.appendChild(sp);
            return sp;
        });
    }
    const kanaLeftNodes = buildKanaCol(kanaLeftEl, KANA_LEFT_BASE);
    const kanaRightNodes = buildKanaCol(kanaRightEl, KANA_RIGHT_BASE);

    // ── Syntax-Highlighted Code Typing Engine ──────────────────────────
    const SCRAMBLE = "abcdefghijklmnopqrstuvwxyz0123456789_=().<>#";

    function buildCodeLines() {
        const dev = (cfg.devName || "developer_mohan").trim() || "developer_mohan";
        return [
            [
                { t: "score. ", c: "tok-muted" },
                { t: "user inspiration", c: "tok-gold" },
                { t: " = ", c: "tok-muted" },
                { t: "(done)", c: "tok-blue" },
            ],
            [
                { t: "   score. ", c: "tok-muted" },
                { t: "designer", c: "tok-cyan" },
            ],
            [
                { t: "          ", c: "tok-muted" },
                { t: dev, c: "tok-cyan" },
                { t: " = ", c: "tok-muted" },
                { t: "(done)", c: "tok-gold" },
            ],
            [
                { t: "    score. ", c: "tok-muted" },
                { t: "your experience", c: "tok-red" },
            ],
            [
                { t: "           ", c: "tok-muted" },
                { t: "makes perfect", c: "tok-red" },
                { t: " = ", c: "tok-muted" },
                { t: "(done)", c: "tok-green" },
            ],
            [
                { t: "     score. ", c: "tok-muted" },
                { t: "everything comes", c: "tok-violet" },
            ],
            [
                { t: "            ", c: "tok-muted" },
                { t: "down to practice", c: "tok-violet" },
                { t: " = ", c: "tok-muted" },
                { t: "(done)", c: "tok-gold" },
            ],
        ];
    }

    let lines = buildCodeLines();
    let totalChars = 0;
    let typedChars = 0;
    let typingTimer = 0;
    let holdTimer = 0;
    let deleting = false;

    function recalcLines() {
        lines = buildCodeLines();
        totalChars = lines.reduce((sum, segs) => sum + segs.reduce((s, x) => s + x.t.length, 0), 0);
    }
    recalcLines();

    function escapeHtml(str) {
        return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    function renderTypedCode(count, scrambleTail) {
        let rem = count;
        let html = "";
        let plain = "";
        let cursorPlaced = false;

        for (let li = 0; li < lines.length; li++) {
            const segs = lines[li];
            let lineHtml = "";
            let linePlain = "";
            for (let si = 0; si < segs.length; si++) {
                const seg = segs[si];
                if (rem <= 0) break;
                const take = Math.min(rem, seg.t.length);
                let slice = seg.t.slice(0, take);
                rem -= take;
                if (rem === 0 && scrambleTail && take > 0 && slice[take - 1] !== " ") {
                    const randCh = SCRAMBLE[Math.floor(Math.random() * SCRAMBLE.length)];
                    slice = slice.slice(0, -1) + randCh;
                }
                lineHtml += `<span class="${seg.c}">${escapeHtml(slice)}</span>`;
                linePlain += slice;
            }
            const isEndOfTyped = !cursorPlaced && (rem <= 0 || li === lines.length - 1);
            if (isEndOfTyped) {
                lineHtml += `<span class="type-cursor"></span>`;
                cursorPlaced = true;
            }
            html += `<span class="code-line">${lineHtml || " "}</span>`;
            plain += linePlain + (li < lines.length - 1 ? "\n" : "");
        }
        codeBlockEl.innerHTML = html;
        miniCodeEl.textContent = plain;
    }

    function resetTyping() {
        recalcLines();
        typedChars = 0;
        typingTimer = 0;
        holdTimer = 0;
        deleting = false;
        renderTypedCode(0, false);
    }

    // ── Particles, Volumetric Background Fog & Ambient Embers ──────────
    let W = 1280, H = 720, dpr = 1;
    const particles = [];

    // Procedural wispy cloud sprites (generated once, tinted dynamically)
    let fogTintKey = "";
    let fogSpriteAccent = null;
    let fogSpriteNeutral = null;

    function makeCloudSprite(r, g, b, seed) {
        const S = 256;
        const c = document.createElement("canvas");
        c.width = S;
        c.height = S;
        const g2 = c.getContext("2d");
        let s = seed >>> 0;
        const rnd = () => {
            s = (s * 1664525 + 1013904223) >>> 0;
            return s / 4294967296;
        };
        for (let i = 0; i < 16; i++) {
            const ang = rnd() * Math.PI * 2;
            const dist = rnd() * S * 0.22;
            const cx = S * 0.5 + Math.cos(ang) * dist;
            const cy = S * 0.5 + Math.sin(ang) * dist * 0.72;
            const rad = S * (0.20 + rnd() * 0.24);
            const a = 0.08 + rnd() * 0.10;
            const gr = g2.createRadialGradient(cx, cy, 0, cx, cy, rad);
            gr.addColorStop(0, `rgba(${r},${g},${b},${a.toFixed(3)})`);
            gr.addColorStop(0.5, `rgba(${r},${g},${b},${(a * 0.42).toFixed(3)})`);
            gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
            g2.fillStyle = gr;
            g2.beginPath();
            g2.arc(cx, cy, rad, 0, Math.PI * 2);
            g2.fill();
        }
        return c;
    }

    function ensureFogSprites(ar, ag, ab, isBright) {
        const key = `${ar},${ag},${ab},${isBright ? 1 : 0}`;
        if (key === fogTintKey && fogSpriteAccent) return;
        fogTintKey = key;
        const mixR = isBright ? Math.round(ar * 0.35 + 235 * 0.65) : Math.round(ar * 0.55 + 150 * 0.45);
        const mixG = isBright ? Math.round(ag * 0.35 + 245 * 0.65) : Math.round(ag * 0.60 + 185 * 0.40);
        const mixB = isBright ? Math.round(ab * 0.35 + 242 * 0.65) : Math.round(ab * 0.55 + 178 * 0.45);
        fogSpriteAccent = makeCloudSprite(mixR, mixG, mixB, 1337);
        fogSpriteNeutral = makeCloudSprite(isBright ? 245 : 175, isBright ? 252 : 210, isBright ? 250 : 204, 7331);
    }

    const fogClouds = [];
    for (let i = 0; i < 18; i++) {
        const front = i >= 12; // 12 deep studio wall/horizon clouds + 6 low ground-mist wisps
        fogClouds.push({
            front,
            u: (i / (front ? 6 : 12)) + Math.random() * 0.14,
            yNorm: front ? (0.64 + Math.random() * 0.28) : (0.28 + Math.random() * 0.48),
            scaleX: front ? (0.42 + Math.random() * 0.36) : (0.55 + Math.random() * 0.55),
            scaleY: front ? (0.16 + Math.random() * 0.12) : (0.26 + Math.random() * 0.22),
            speed: (front ? 0.022 : 0.011) * (0.65 + Math.random() * 0.85) * (i % 3 === 0 ? -1 : 1),
            phase: Math.random() * Math.PI * 2,
            alpha: front ? (0.26 + Math.random() * 0.22) : (0.34 + Math.random() * 0.28),
            tinted: i % 2 === 0,
        });
    }

    function resizeCanvas() {
        W = window.innerWidth || 1280;
        H = window.innerHeight || 720;
        dpr = Math.min(2, window.devicePixelRatio || 1);
        fxCanvas.width = Math.round(W * dpr);
        fxCanvas.height = Math.round(H * dpr);
        const fogScale = Math.min(1, dpr * 0.55); // soft half-res fog = silky smooth + ultra low GPU cost
        if (fogBackCanvas) {
            fogBackCanvas.width = Math.max(2, Math.round(W * fogScale));
            fogBackCanvas.height = Math.max(2, Math.round(H * fogScale));
        }
        if (fogFrontCanvas) {
            fogFrontCanvas.width = Math.max(2, Math.round(W * fogScale));
            fogFrontCanvas.height = Math.max(2, Math.round(H * fogScale));
        }
    }
    window.addEventListener("resize", resizeCanvas);
    resizeCanvas();

    function spawnParticle(x, y, burst) {
        particles.push({
            x: x ?? (W * 0.35 + Math.random() * W * 0.55),
            y: y ?? (H * (0.58 + Math.random() * 0.38)),
            vx: (Math.random() - 0.5) * (burst ? 1.8 : 0.45),
            vy: -(0.35 + Math.random() * (burst ? 2.1 : 1.05)),
            r: (burst ? 1.2 : 0.9) + Math.random() * 2.2,
            life: 0,
            maxLife: (burst ? 0.6 : 2.0) + Math.random() * (burst ? 0.8 : 2.8),
        });
    }
    for (let i = 0; i < 42; i++) spawnParticle();

    // ── Pointer & Desktop Cursor Parallax ──────────────────────────────
    const ptr = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, active: false };
    let sparkAcc = 0;

    function updatePointer(u, v, active) {
        ptr.tx = Math.max(0, Math.min(1, u));
        ptr.ty = Math.max(0, Math.min(1, v));
        ptr.active = Boolean(active);
    }

    window.addEventListener("pointermove", (e) => {
        updatePointer(e.clientX / Math.max(1, W), e.clientY / Math.max(1, H), true);
        if (cfg.particles > 0 && Math.random() < 0.35) {
            spawnParticle(e.clientX, e.clientY, true);
        }
    });
    window.addEventListener("pointerleave", () => { ptr.active = false; });
    window.addEventListener("pointerdown", (e) => {
        updatePointer(e.clientX / Math.max(1, W), e.clientY / Math.max(1, H), true);
        for (let i = 0; i < 10; i++) spawnParticle(e.clientX, e.clientY, true);
        triggerGlitchBurst();
    });

    // ── Character Glitch & Armor Scan State ────────────────────────────
    let glitchTime = 0;
    let nextGlitchAt = 2.6;
    let scanPhase = 0;
    let elapsed = 0;

    function triggerGlitchBurst() {
        if (cfg.charEffect <= 0) return;
        glitchTime = 0.24 + (cfg.charEffect / 10) * 0.14;
    }

    // ── Main 60fps Animation Loop ──────────────────────────────────────
    let lastNow = -1;

    function tick(now) {
        requestAnimationFrame(tick);
        if (paused) { lastNow = -1; return; }
        const dt = lastNow < 0 ? 0.016 : Math.min((now - lastNow) / 1000, 0.05);
        lastNow = now;
        elapsed += dt;

        // 1. Smooth pointer parallax
        const ease = 1 - Math.exp(-dt * 6);
        const goalX = ptr.active ? ptr.tx : 0.5 + Math.sin(elapsed * 0.45) * 0.06;
        const goalY = ptr.active ? ptr.ty : 0.5 + Math.cos(elapsed * 0.35) * 0.04;
        ptr.x += (goalX - ptr.x) * ease;
        ptr.y += (goalY - ptr.y) * ease;

        const px = (ptr.x - 0.5) * 2;
        const py = (ptr.y - 0.5) * 2;
        const pScale = (cfg.parallax / 10) * 18;
        codeZoneEl.style.transform = `translate3d(${(-px * pScale * 0.55).toFixed(2)}px, ${(-py * pScale * 0.45).toFixed(2)}px, 0)`;
        if (W > 820) {
            heroZoneEl.style.transform = `translate3d(${(px * pScale).toFixed(2)}px, ${(py * pScale * 0.5).toFixed(2)}px, 0)`;
        } else {
            heroZoneEl.style.transform = `translateX(52%) translate3d(${(px * pScale * 0.5).toFixed(2)}px, 0, 0)`;
        }

        // 2. Dynamic Background Lighting: Dark, Bright, or Auto Dark <-> Bright Pulse
        const glowK = Math.max(0, cfg.glow / 100);
        const baseBright = Math.max(0.4, cfg.brightness / 100);
        let pulseWave = 0;
        if (cfg.bgMode === "pulse") {
            pulseWave = 0.5 + 0.5 * Math.sin(elapsed * 0.72); // smooth Dark <-> Bright wave
            brightWashEl.style.opacity = `${(pulseWave * 0.52 * glowK).toFixed(3)}`;
            sceneEl.style.filter = `brightness(${(baseBright * (0.88 + 0.32 * pulseWave)).toFixed(3)})`;
        } else if (cfg.bgMode === "bright") {
            pulseWave = 0.85 + 0.15 * Math.sin(elapsed * 1.1);
            brightWashEl.style.opacity = `${(0.28 * glowK).toFixed(3)}`;
            sceneEl.style.filter = `brightness(${(baseBright * 1.06).toFixed(3)})`;
        } else {
            pulseWave = 0.25 + 0.12 * Math.sin(elapsed * 0.9);
            brightWashEl.style.opacity = "0";
            sceneEl.style.filter = `brightness(${baseBright.toFixed(3)})`;
        }
        horizonGlowEl.style.opacity = `${Math.min(1, (0.45 + 0.55 * pulseWave) * glowK).toFixed(3)}`;

        // 3. Code Typing Animation
        const cps = 8 + cfg.typingSpeed * 4.2;
        if (!deleting) {
            if (typedChars < totalChars) {
                typingTimer += dt * cps;
                if (typingTimer >= 1) {
                    const step = Math.floor(typingTimer);
                    typingTimer -= step;
                    typedChars = Math.min(totalChars, typedChars + step);
                    renderTypedCode(typedChars, cfg.charEffect > 2 && typedChars < totalChars);
                }
            } else {
                holdTimer += dt;
                if (cfg.loopTyping && holdTimer > 3.6) {
                    deleting = true;
                    holdTimer = 0;
                }
            }
        } else {
            typingTimer += dt * cps * 2.4;
            if (typingTimer >= 1) {
                const step = Math.floor(typingTimer);
                typingTimer -= step;
                typedChars = Math.max(0, typedChars - step);
                renderTypedCode(typedChars, false);
                if (typedChars === 0) {
                    deleting = false;
                    triggerGlitchBurst();
                }
            }
        }

        // 4. Character Effects (Visor Flare + Chromatic Glitch + Armor Scan + Katakana Wave)
        const fxK = cfg.charEffect / 10;
        const flarePulse = 0.65 + 0.35 * Math.sin(elapsed * 3.1) + (ptr.active ? 0.28 : 0);
        visorFlareEl.style.opacity = `${Math.min(1, flarePulse * (0.35 + 0.85 * fxK)).toFixed(3)}`;
        visorFlareEl.style.transform = `translate(-50%, -50%) scaleX(${(0.9 + 0.25 * flarePulse).toFixed(3)})`;

        if (fxK > 0.05) {
            nextGlitchAt -= dt;
            if (nextGlitchAt <= 0) {
                triggerGlitchBurst();
                nextGlitchAt = 2.8 + Math.random() * 3.6;
            }
            if (glitchTime > 0) {
                glitchTime -= dt;
                const amp = (4 + 12 * fxK) * (glitchTime / 0.35);
                const dx1 = (Math.random() - 0.5) * amp;
                const dy1 = (Math.random() - 0.5) * amp * 0.3;
                const y1 = Math.floor(Math.random() * 65);
                const y2 = y1 + 12 + Math.floor(Math.random() * 24);
                glitchCyanEl.style.opacity = `${(0.55 * fxK).toFixed(2)}`;
                glitchCyanEl.style.transform = `translate3d(${dx1.toFixed(1)}px, ${dy1.toFixed(1)}px, 0)`;
                glitchCyanEl.style.clipPath = `inset(${y1}% 0 ${Math.max(0, 100 - y2)}% 0)`;
                glitchRedEl.style.opacity = `${(0.42 * fxK).toFixed(2)}`;
                glitchRedEl.style.transform = `translate3d(${(-dx1 * 0.9).toFixed(1)}px, ${(-dy1).toFixed(1)}px, 0)`;
                glitchRedEl.style.clipPath = `inset(${Math.min(82, y1 + 8)}% 0 ${Math.max(0, 92 - y2)}% 0)`;
            } else {
                glitchCyanEl.style.opacity = "0";
                glitchRedEl.style.opacity = "0";
            }

            // Armor hologram scanline sweep
            scanPhase = (scanPhase + dt * 0.28) % 1;
            if (scanPhase < 0.45) {
                const p = scanPhase / 0.45;
                armorScanEl.style.top = `${14 + p * 78}%`;
                armorScanEl.style.opacity = `${(Math.sin(p * Math.PI) * 0.72 * fxK).toFixed(3)}`;
            } else {
                armorScanEl.style.opacity = "0";
            }
        } else {
            glitchCyanEl.style.opacity = "0";
            glitchRedEl.style.opacity = "0";
            armorScanEl.style.opacity = "0";
        }

        // Katakana cascading neon wave + random glyph flicker
        const waveL = (elapsed * 3.4) % (kanaLeftNodes.length + 3);
        const waveR = (elapsed * 2.9 + 2.4) % (kanaRightNodes.length + 3);
        kanaLeftNodes.forEach((node, idx) => {
            const dist = Math.abs(idx - waveL);
            const hot = fxK > 0.1 && dist < 0.85;
            node.classList.toggle("hot", hot);
            node.style.opacity = `${(0.45 + 0.55 * Math.max(0, 1 - dist * 0.45)).toFixed(2)}`;
            if (fxK > 0.25 && Math.random() < 0.012 * fxK) {
                node.textContent = KANA_POOL[Math.floor(Math.random() * KANA_POOL.length)];
                setTimeout(() => { node.textContent = node.dataset.base; }, 160);
            }
        });
        kanaRightNodes.forEach((node, idx) => {
            const dist = Math.abs(idx - waveR);
            const hot = fxK > 0.1 && dist < 0.85;
            node.classList.toggle("hot", hot);
            node.style.opacity = `${(0.45 + 0.55 * Math.max(0, 1 - dist * 0.45)).toFixed(2)}`;
            if (fxK > 0.25 && Math.random() < 0.012 * fxK) {
                node.textContent = KANA_POOL[Math.floor(Math.random() * KANA_POOL.length)];
                setTimeout(() => { node.textContent = node.dataset.base; }, 160);
            }
        });

        // 5. Render Volumetric Background & Ground Fog Layers
        const [ar, ag, ab] = hexToRgb(cfg.accentColor);
        const fogAmt = Math.max(0, (cfg.fog ?? 85) / 100);
        ensureFogSprites(ar, ag, ab, cfg.bgMode === "bright");

        if (fogBackCtx && fogFrontCtx) {
            const bw = fogBackCanvas.width, bh = fogBackCanvas.height;
            fogBackCtx.clearRect(0, 0, bw, bh);
            fogFrontCtx.clearRect(0, 0, fogFrontCanvas.width, fogFrontCanvas.height);

            if (fogAmt > 0.01) {
                const windDrift = px * 0.012;
                const brightBoost = 0.78 + 0.35 * pulseWave;
                for (let i = 0; i < fogClouds.length; i++) {
                    const cl = fogClouds[i];
                    cl.u = (cl.u + (cl.speed + windDrift) * dt + 1.6) % 1.6;
                    const tctx = cl.front ? fogFrontCtx : fogBackCtx;
                    const cw = cl.front ? fogFrontCanvas.width : bw;
                    const ch = cl.front ? fogFrontCanvas.height : bh;
                    const x = (cl.u - 0.3) * cw + Math.sin(elapsed * 0.35 + cl.phase) * cw * 0.03;
                    const y = cl.yNorm * ch + Math.cos(elapsed * 0.28 + cl.phase) * ch * 0.025;
                    const rw = cl.scaleX * cw * (0.94 + 0.08 * Math.sin(elapsed * 0.4 + cl.phase));
                    const rh = cl.scaleY * ch * (0.94 + 0.08 * Math.cos(elapsed * 0.35 + cl.phase));
                    const a = Math.min(0.85, cl.alpha * fogAmt * brightBoost);
                    tctx.save();
                    tctx.globalAlpha = a;
                    tctx.translate(x, y);
                    tctx.rotate(Math.sin(elapsed * 0.12 + cl.phase) * 0.08);
                    const sp = cl.tinted ? fogSpriteAccent : fogSpriteNeutral;
                    tctx.drawImage(sp, -rw * 0.5, -rh * 0.5, rw, rh);
                    tctx.restore();
                }
            }
        }

        // 6. Render Floating Cyber Embers on FX Canvas
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        const targetCount = Math.round(cfg.particles * 7);
        sparkAcc += dt * targetCount * 0.55;
        while (sparkAcc >= 1 && particles.length < targetCount + 25) {
            spawnParticle();
            sparkAcc -= 1;
        }
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.life += dt;
            if (p.life >= p.maxLife) {
                particles.splice(i, 1);
                continue;
            }
            p.x += p.vx * (dt * 60);
            p.y += p.vy * (dt * 60);
            p.vx += Math.sin(elapsed * 2 + i) * 0.012;
            const t = p.life / p.maxLife;
            const alpha = Math.sin(t * Math.PI) * 0.78;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, ${alpha.toFixed(3)})`;
            ctx.shadowColor = `rgba(${ar}, ${ag}, ${ab}, 0.9)`;
            ctx.shadowBlur = 10;
            ctx.fill();
        }
        ctx.shadowBlur = 0;
    }

    // Boot
    applyVisualVars();
    resetTyping();
    requestAnimationFrame(tick);

    // ── Public WallpaperAPI / PlushAPI ─────────────────────────────────
    const api = {
        setConfig(patch) {
            const prevDev = cfg.devName;
            deepMerge(cfg, patch);
            applyVisualVars();
            if (cfg.devName !== prevDev) {
                recalcLines();
                renderTypedCode(Math.min(typedChars, totalChars), false);
            }
        },
        setPointer(u, v, active) {
            updatePointer(u, v, active);
        },
        setPaused(p) {
            paused = Boolean(p);
        },
        replay() {
            resetTyping();
            triggerGlitchBurst();
        },
    };

    window.WallpaperAPI = api;
    window.PlushAPI = api;
})();
