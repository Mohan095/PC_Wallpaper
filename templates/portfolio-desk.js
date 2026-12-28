(() => {
    "use strict";

    /* ------------------------------------------------------------------ *
     *  Portfolio Desk — Combined Interactive Template
     *  1. Status Dot Picker (morphing status pill + portrait + tooltip)
     *  2. Bookshelf Cover Flip (3D spine/cover flip + synced blue skill bars)
     *  3. Swinging Lanyard Badge (Verlet rope physics + drag/fling ID card)
     * ------------------------------------------------------------------ */

    const DEFAULT_AVATAR_IMG = "../assets/portfolio/avatar-default.jpg";
    const DEFAULT_BADGE_IMG = "../assets/portfolio/badge-default.jpg";

    const DEFAULT_CONFIG = {
        theme: "dark",
        background: "#000000",
        name: "Mohan",
        role: "MCA",
        bio: "Crafting real-time WebGL shaders, interactive 3D wallpapers, and tactile desktop & mobile experiences.",
        location: "India",
        badgeId: "ID · 0421",
        status: "online", // online | focus | dnd
        avatarImage: "",
        badgeImage: "",
        strapColor: "#28C840",
        cardColor: "#0E0E0E",
        accentColor: "#0A0A0A",
        bookSpeed: 50,
        autoFlip: true,
        lanyardGravity: 50,
        lanyardDamping: 50,
        lanyardSpeed: 50,
    };

    if (new URLSearchParams(window.location.search).get("wallpaper") === "1") {
        document.body.classList.add("wallpaper-mode");
    }

    const BOOKS = [
        {
            title: "3D & WebGL",
            subtitle: "94% mastery",
            label: "Skill 01",
            spineColor: "#181924",
            textColor: "#FFFFFF",
            coverColor: "#1C2538",
            desc: "Real-time GLSL shaders, Three.js 3D worlds, Kajiya-Kay fur rendering, and 60fps GPU effects.",
            bars: [
                { name: "GLSL & WebGL 2", pct: 94 },
                { name: "Three.js Scenes", pct: 90 },
                { name: "Canvas Physics", pct: 88 },
            ],
        },
        {
            title: "UI & Motion",
            subtitle: "92% mastery",
            label: "Skill 02",
            spineColor: "#EDE3CF",
            textColor: "#2A2A2A",
            coverColor: "#E4D9C2",
            desc: "Critically-damped spring choreography, glassmorphism, micro-interactions, and responsive design.",
            bars: [
                { name: "Motion Physics", pct: 92 },
                { name: "Design Systems", pct: 89 },
                { name: "Responsive UI", pct: 95 },
            ],
        },
        {
            title: "Full-Stack",
            subtitle: "88% mastery",
            label: "Skill 03",
            spineColor: "#E6DABE",
            textColor: "#2A2A2A",
            coverColor: "#E9DFC6",
            desc: "Clean vanilla JS, Python desktop integrations, Win32 engines, and offline-first web architecture.",
            bars: [
                { name: "HTML / CSS / JS", pct: 96 },
                { name: "Python & Win32", pct: 86 },
                { name: "API & Tooling", pct: 84 },
            ],
        },
        {
            title: "Mobile APK",
            subtitle: "86% mastery",
            label: "Skill 04",
            spineColor: "#A9482A",
            textColor: "#FFFFFF",
            coverColor: "#A9482A",
            desc: "Native Android WebView bridges, PixelCopy wallpaper pipelines, touch gestures, and signed APKs.",
            bars: [
                { name: "Android Java", pct: 85 },
                { name: "Touch Ergonomics", pct: 90 },
                { name: "Offline Packaging", pct: 88 },
            ],
        },
    ];

    const cfg = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    let paused = false;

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

    // ── Shared color & math helpers ────────────────────────────────────
    const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
    const lerp = (a, b, t) => a + (b - a) * t;
    const smooth = (v) => { const x = clamp(v); return x * x * (3 - 2 * x); };

    function parseColor(c) {
        if (!c || typeof c !== "string") return [0, 0, 0, 1];
        const s = c.trim();
        if (s[0] === "#") {
            let h = s.slice(1);
            if (h.length === 3 || h.length === 4) h = h.split("").map((x) => x + x).join("");
            const n = parseInt(h.slice(0, 6), 16) || 0;
            const a = h.length >= 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
            return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
        }
        const m = s.match(/rgba?\(([^)]+)\)/i);
        if (m) {
            const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
            return [p[0] || 0, p[1] || 0, p[2] || 0, p[3] ?? 1];
        }
        return [0, 0, 0, 1];
    }
    function rgba(c, a = 1) {
        const [r, g, b, al] = parseColor(c);
        return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${clamp(al * a)})`;
    }
    function mix(c1, c2, t) {
        const a = parseColor(c1), b = parseColor(c2), k = clamp(t);
        return `rgb(${Math.round(a[0] + (b[0] - a[0]) * k)},${Math.round(a[1] + (b[1] - a[1]) * k)},${Math.round(a[2] + (b[2] - a[2]) * k)})`;
    }
    function lum(c) {
        const [r, g, b] = parseColor(c);
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    }

    // ── Live clock & menu buttons ──────────────────────────────────────
    const clockEl = document.getElementById("menu-clock");
    function updateClock() {
        const d = new Date();
        clockEl.textContent = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    }
    updateClock();
    setInterval(updateClock, 15000);

    document.querySelectorAll(".menu-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            document.querySelectorAll(".menu-btn").forEach((b) => b.classList.toggle("active", b === btn));
            const focus = btn.getAttribute("data-focus");
            document.getElementById("sec-details").classList.toggle("highlight", focus === "details");
            document.getElementById("bookshelf-panel").classList.toggle("highlight", focus === "skills");
            if (focus === "badge" && lanyardApi) lanyardApi.nudge();
            if (focus === "skills" && bookshelfApi) bookshelfApi.nextBook();
        });
    });

    function syncProfileUI() {
        document.body.classList.toggle("theme-light", cfg.theme === "light");
        document.documentElement.style.setProperty("--bg", cfg.background || (cfg.theme === "light" ? "#f4f4f4" : "#000000"));
        document.getElementById("details-name").textContent = cfg.name || "Mohan";
        document.getElementById("details-role").textContent = cfg.role || "MCA";
        document.getElementById("details-bio").textContent = cfg.bio || "";
        document.getElementById("pill-loc").textContent = cfg.location || "India";
        document.getElementById("menu-brand-text").textContent = (cfg.name || "MOHAN").toUpperCase();
        const isMonoDefault = !cfg.accentColor || cfg.accentColor.toUpperCase() === "#67D8FF" || cfg.accentColor.toUpperCase() === "#0A0A0A";
        document.querySelectorAll(".blue-bar-fill").forEach((el) => {
            if (isMonoDefault) {
                el.style.background = "";
                el.style.boxShadow = "none";
            } else {
                el.style.background = cfg.accentColor;
                el.style.boxShadow = "none";
            }
        });
    }

    function updateStatusBadge(idx) {
        const meta = [
            { label: "Online", color: "#28C840" },
            { label: "Focus Mode", color: "#FFC300" },
            { label: "Do Not Disturb", color: "#FF7A1A" },
        ][idx] || { label: "Online", color: "#28C840" };
        const dot = document.getElementById("menu-status-dot");
        const chip = document.getElementById("details-status-chip");
        dot.style.background = meta.color;
        dot.style.boxShadow = `0 0 10px ${meta.color}`;
        chip.textContent = meta.label;
        chip.style.setProperty("--status-dot-color", meta.color);
    }

    function updateSkillReadout(bookIdx) {
        const b = BOOKS[bookIdx] || BOOKS[0];
        document.getElementById("skill-kicker").textContent = b.label;
        document.getElementById("skill-sub").textContent = b.subtitle;
        document.getElementById("skill-title").textContent = b.title;
        document.getElementById("skill-desc").textContent = b.desc;
        b.bars.forEach((bar, i) => {
            const lbl = document.getElementById(`bar-label-${i}`);
            const val = document.getElementById(`bar-val-${i}`);
            const fill = document.getElementById(`bar-fill-${i}`);
            if (lbl) lbl.textContent = bar.name;
            if (val) val.textContent = bar.pct + "%";
            if (fill) fill.style.width = bar.pct + "%";
        });
        // Sync right-side bento stats panel inside My Details card
        const pctNum = parseInt(b.subtitle, 10) || 90;
        const activePct = document.getElementById("stat-active-pct");
        const activeTitle = document.getElementById("stat-active-title");
        const activeFill = document.getElementById("stat-active-fill");
        if (activePct) activePct.textContent = pctNum + "%";
        if (activeTitle) activeTitle.textContent = b.title;
        if (activeFill) activeFill.style.width = pctNum + "%";
        document.querySelectorAll("#stat-book-dots .stat-dot").forEach((d, idx) => {
            d.classList.toggle("active", idx === bookIdx);
        });
    }

    const cycleBooksTile = document.getElementById("stat-cycle-books");
    if (cycleBooksTile) {
        cycleBooksTile.addEventListener("click", () => {
            if (bookshelfApi) bookshelfApi.nextBook();
        });
    }

    /* ================================================================== *
     *  COMPONENT 1: STATUS DOT PICKER (exact Originkit physics & morph)
     * ================================================================== */
    function initStatusDotPicker() {
        const root = document.getElementById("status-stage");
        const STATUS_KEYS = ["online", "focus", "dnd"];
        const STATUSES = [
            { label: "Online", color: "#28C840" },
            { label: "Focus", color: "#FFC300" },
            { label: "Do Not Disturb", color: "#FF7A1A" },
        ];
        const ADV = {
            openMs: 440, closeMs: 360, staggerMs: 40, openDelayMs: 110, closeDelayMs: 340,
            morphBlur: 6, labelBlur: 3, labelFadeMs: 220, tooltipSlideMs: 260,
            glossMs: 250, glossStrength: 75, buttonSize: 30, buttonGap: 36,
            trayPad: 5, ringSize: 28, dotSize: 19,
            tooltipGap: 7, iconSize: 54, avatarScale: 105, parallax: 6, demoRestMs: 2200,
        };

        function damp(x, v, k, target, ms, dt) {
            if (dt <= 0) return;
            const w = 5.8 / Math.max(0.001, ms / 1000);
            const q = w * dt;
            const e = 1 / (1 + q + 0.48 * q * q + 0.235 * q * q * q);
            const c = x[k] - target;
            const tmp = (v[k] + w * c) * dt;
            v[k] = (v[k] - w * tmp) * e;
            x[k] = target + (c + tmp) * e;
        }

        function buttonFill(c) {
            return `radial-gradient(120% 100% at 50% 6%, ${mix(c, "#FFFFFF", 0.26)} 0%, ${c} 55%, ${mix(c, "#000000", 0.14)} 100%)`;
        }

        function iconSvg(kind, color) {
            const ink = lum(color) > 0.65 ? "#141415" : "#FFFFFF";
            if (kind === 0) {
                return `<svg viewBox="0 0 24 24" width="100%" height="100%" style="display:block"><path d="M12 4.2c-4.97 0-9 3.13-9 7 0 2.1 1.2 3.98 3.1 5.26-.17 1.2-.7 2.3-1.6 3.24 1.9-.1 3.5-.75 4.7-1.7.9.2 1.8.3 2.8.3 4.97 0 9-3.13 9-7s-4.03-7.1-9-7.1z" fill="${ink}"/></svg>`;
            }
            if (kind === 1) {
                return `<svg viewBox="0 0 24 24" width="100%" height="100%" style="display:block"><circle cx="12" cy="12" r="8.4" stroke="${ink}" stroke-width="2.3" fill="none"/><circle cx="12" cy="12" r="4.4" stroke="${ink}" stroke-width="2.3" fill="none"/><circle cx="12" cy="12" r="1.4" fill="${ink}"/></svg>`;
            }
            return `<svg viewBox="0 0 24 24" width="100%" height="100%" style="display:block"><path d="M12 3a1.5 1.5 0 0 0-1.5 1.5v.4A5.5 5.5 0 0 0 6.5 10.3V14l-1.6 2.2a.6.6 0 0 0 .5 1h13.2a.6.6 0 0 0 .5-1L17.5 14v-3.7a5.5 5.5 0 0 0-4-5.4v-.4A1.5 1.5 0 0 0 12 3z" fill="${ink}"/><path d="M10 18.3a2 2 0 0 0 4 0z" fill="${ink}"/><line x1="4" y1="4" x2="20" y2="20" stroke="${color}" stroke-width="3.6" stroke-linecap="round"/><line x1="4" y1="4" x2="20" y2="20" stroke="${ink}" stroke-width="1.9" stroke-linecap="round"/></svg>`;
        }

        // Built-in portrait SVG (100% offline, matches Originkit's built-in Portrait)
        function portraitSvg() {
            return `<svg viewBox="0 0 200 200" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" style="display:block">
                <defs><linearGradient id="p-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E4E1C9"/><stop offset="1" stop-color="#CFE0DD"/></linearGradient></defs>
                <rect width="200" height="200" fill="url(#p-sky)"/>
                <path d="M0 92 C35 72 60 80 88 90 C115 74 145 68 175 82 L200 84 L200 200 L0 200 Z" fill="#B6C1A6"/>
                <path d="M0 112 C32 98 62 104 88 112 C120 98 155 96 200 108 L200 200 L0 200 Z" fill="#899C62"/>
                <path d="M0 132 C35 122 70 126 105 134 C140 124 170 122 200 130 L200 200 L0 200 Z" fill="#5D6E45"/>
                <path d="M38 205 C40 168 62 152 100 150 C138 152 160 168 162 205 Z" fill="#1E1A1A"/>
                <path d="M88 126 L88 151 C95 158 105 158 112 151 L112 126 Z" fill="#B8875F"/>
                <ellipse cx="73" cy="104" rx="5" ry="8" fill="#C99470"/>
                <ellipse cx="127" cy="104" rx="5" ry="8" fill="#C99470"/>
                <ellipse cx="100" cy="100" rx="27" ry="32" fill="#D9A882"/>
                <path d="M72 96 C70 72 82 60 100 60 C120 60 132 72 128 96 C124 85 118 79 100 79 C84 79 76 85 72 96 Z" fill="#2B2323"/>
                <circle cx="84" cy="70" r="8" fill="#2B2323"/><circle cx="100" cy="64" r="9" fill="#3B2C26"/><circle cx="116" cy="70" r="8" fill="#2B2323"/>
                <ellipse cx="89" cy="98" rx="2.4" ry="2.8" fill="#2B2323"/><ellipse cx="111" cy="98" rx="2.4" ry="2.8" fill="#2B2323"/>
                <path d="M73 102 C74 124 86 141 100 142 C114 141 126 124 127 102 C122 112 116 116 112 118 C106 114 94 114 88 118 C84 116 78 112 73 102 Z" fill="#3A2B25"/>
                <ellipse cx="100" cy="123" rx="8.5" ry="4.2" fill="#5A2A26"/>
                <path d="M92 121 C96 122.5 104 122.5 108 121 L107.5 123 C104 124 96 124 92.5 123 Z" fill="#F5F0E8"/>
            </svg>`;
        }

        const layerCss = "position:absolute;left:0;top:0;pointer-events:none;will-change:transform;";
        root.innerHTML = `
            <div class="sdp-av" style="${layerCss}z-index:1;border-radius:50%;transform-origin:50% 50%;overflow:hidden;">
                <div class="sdp-svg" style="position:absolute;inset:0;">${portraitSvg()}</div>
                <img class="sdp-img" alt="" draggable="false" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:none;" />
            </div>
            <div class="sdp-cap" style="${layerCss}z-index:2;box-sizing:border-box;"></div>
            ${STATUSES.map((st, i) => `
                <div class="sdp-btn" data-i="${i}" style="${layerCss}z-index:3;border-radius:50%;overflow:hidden;transform-origin:50% 50%;background:${buttonFill(st.color)};box-shadow:inset 0 1px 0 rgba(255,255,255,0.35),inset 0 -2px 5px rgba(0,0,0,0.14);display:flex;align-items:center;justify-content:center;opacity:0;">
                    <div class="sdp-ic" style="position:relative;flex:none;">${iconSvg(i, st.color)}</div>
                    <div class="sdp-gl" style="position:absolute;inset:0;opacity:0;background:linear-gradient(115deg,rgba(255,255,255,0) 32%,rgba(255,255,255,1) 50%,rgba(255,255,255,0) 68%);"></div>
                </div>
            `).join("")}
            <div class="sdp-tip" style="${layerCss}z-index:5;box-sizing:border-box;opacity:0;">
                ${STATUSES.map((st) => `<div class="sdp-lbl" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;white-space:nowrap;line-height:1;font-weight:600;opacity:0;">${st.label}</div>`).join("")}
            </div>
        `;

        const avEl = root.querySelector(".sdp-av");
        const imgEl = root.querySelector(".sdp-img");
        const capEl = root.querySelector(".sdp-cap");
        const btnEls = [...root.querySelectorAll(".sdp-btn")];
        const icEls = [...root.querySelectorAll(".sdp-ic")];
        const glEls = [...root.querySelectorAll(".sdp-gl")];
        const tipEl = root.querySelector(".sdp-tip");
        const lblEls = [...root.querySelectorAll(".sdp-lbl")];

        let measureCtx = null;
        function textW(label, fs) {
            if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
            measureCtx.font = `600 ${fs}px Inter, "Segoe UI", sans-serif`;
            return measureCtx.measureText(label).width;
        }

        const S = {
            w: 180, h: 180, simT: 0, p: 0,
            vel: { p: 0, tv: 0, tx: 0, tW: 0, px: 0, py: 0 },
            bhV: [0, 0, 0], loV: [0, 0, 0], lo: [0, 0, 0], bh: [0, 0, 0],
            openTarget: false, status: 0, tv: 0, tx: 0, tW: 0, tipInit: false, tipIdx: 0,
            glossT0: -10, lock: false, inTime: 0, outTime: 0,
            demo: false, demoT: 0, s0: 0, idle: 1e9, px: 0, py: 0,
        };
        const ptr = { inside: false, x: 0, y: 0, click: false };

        function select(i, t) {
            S.status = i;
            S.openTarget = false;
            S.lock = true;
            S.glossT0 = t + (ADV.closeMs / 1000) * 0.9;
            cfg.status = STATUS_KEYS[i];
            updateStatusBadge(i);
        }

        function setAvatarSrc(src) {
            const target = src || DEFAULT_AVATAR_IMG;
            if (target) {
                imgEl.onload = () => { imgEl.style.display = "block"; };
                imgEl.onerror = () => { imgEl.style.display = "none"; };
                imgEl.src = target;
            } else {
                imgEl.style.display = "none";
            }
        }
        setAvatarSrc("");

        const updatePtr = (clientX, clientY, inside, clicked = false) => {
            const r = root.getBoundingClientRect();
            ptr.x = clientX - r.left;
            ptr.y = clientY - r.top;
            ptr.inside = inside && ptr.x >= -24 && ptr.x <= r.width + 80 && ptr.y >= -40 && ptr.y <= r.height + 24;
            if (clicked && ptr.inside) ptr.click = true;
        };

        root.addEventListener("pointermove", (e) => updatePtr(e.clientX, e.clientY, true));
        root.addEventListener("pointerenter", (e) => updatePtr(e.clientX, e.clientY, true));
        root.addEventListener("pointerleave", () => { ptr.inside = false; });
        root.addEventListener("pointerdown", (e) => updatePtr(e.clientX, e.clientY, true, true));

        const ro = new ResizeObserver(() => {
            S.w = root.offsetWidth || 180;
            S.h = root.offsetHeight || 180;
        });
        ro.observe(root);
        S.w = root.offsetWidth || 180;
        S.h = root.offsetHeight || 180;
        updateStatusBadge(S.status);

        function tick(dt) {
            S.simT += dt;
            const t = S.simT;
            const w = S.w || 180, h = S.h || 176;
            // Centered circular avatar with zero-overlap bottom-docked morphing status tray
            const D = clamp(Math.min(w * 0.68, h * 0.64), 88, 126);
            const cx = w * 0.50;
            const cy = h * 0.42;
            const hs = ADV.avatarScale / 100;

            const b = (ADV.buttonSize / 100) * D;
            const step = (ADV.buttonGap / 100) * D;
            const pad = (ADV.trayPad / 100) * D;
            const trayW = 2 * step + b + 2 * pad;
            const trayH = b + 2 * pad;
            // Centered horizontally right below the avatar (never overlaps name on the right!)
            const x0 = -step;
            const sy = 0.52 * D;
            const trayL = -trayW / 2;
            const trayT = sy - b / 2 - pad;
            const r0 = (ADV.ringSize / 100) * D;
            const dotD = (ADV.dotSize / 100) * D;
            // Closed dot sits cleanly at the lower-right rim of the circular avatar
            const dX = 0.34 * D;
            const dY = 0.34 * D;
            const slots = [x0, 0, step];

            const p0 = clamp(S.p);
            const rx = ptr.x - cx - S.px;
            const ry = ptr.y - cy - S.py;
            const avR = (D / 2) * (1 + (hs - 1) * p0);
            const capL0 = lerp(dX - r0 / 2, trayL, p0);
            const capT0 = lerp(dY - r0 / 2, trayT, p0);
            const capW0 = lerp(r0, trayW, p0);
            const capH0 = lerp(r0, trayH, p0);
            const m = 0.10 * D;
            const inCap = rx > capL0 - m && rx < capL0 + capW0 + m && ry > capT0 - m && ry < capT0 + capH0 + m;
            const inBridge = p0 > 0.4 && Math.abs(rx) < trayW * 0.55 && ry > 0 && ry < capT0 + capH0;
            const inZone = ptr.inside && (Math.hypot(rx, ry) < avR + m * 0.5 || inCap || inBridge);

            let hitIdx = -1;
            const hm = m * 0.6;
            if (ptr.inside && p0 > 0.6 && rx > trayL - hm && rx < trayL + trayW + hm && ry > trayT - hm && ry < trayT + trayH + hm) {
                hitIdx = clamp(Math.round((rx - x0) / step), 0, 2);
            }

            if (ptr.inside) S.idle = 0;
            else S.idle += dt;

            const demoOn = !ptr.inside && S.idle * 1000 >= ADV.demoRestMs;
            if (demoOn && !S.demo) { S.demo = true; S.demoT = 0; S.s0 = S.status; }
            if (!demoOn) S.demo = false;

            let wantOpen = S.openTarget;
            let hovWant = -1;
            if (S.demo) {
                const prev = S.demoT;
                let tt = prev + dt;
                const A = (S.s0 + 1) % 3;
                const H = (A + 1) % 3;
                if (prev < 2.8 && tt >= 2.8) select(A, t);
                if (prev < 6.6 && tt >= 6.6) select(S.s0, t);
                if (tt >= 7.4) { tt -= 7.4; S.s0 = S.status; }
                S.demoT = tt;
                wantOpen = (tt >= 0.73 && tt < 2.8) || (tt >= 4.13 && tt < 6.6);
                if (tt >= 1.5 && tt < 2.8) hovWant = tt < 2.15 ? H : A;
                else if (tt >= 4.85 && tt < 6.6) hovWant = tt < 5.55 ? H : S.s0;
            } else {
                if (inZone) { S.outTime = 0; if (!S.lock) S.inTime += dt; }
                else { S.inTime = 0; S.outTime += dt; S.lock = false; }
                if (!S.openTarget && !S.lock && S.inTime * 1000 >= ADV.openDelayMs) wantOpen = true;
                if (S.openTarget && S.outTime * 1000 >= ADV.closeDelayMs) wantOpen = false;
                hovWant = hitIdx;
                if (ptr.click) {
                    if (hitIdx >= 0) { select(hitIdx, t); wantOpen = false; hovWant = -1; }
                    else if (inZone && !S.openTarget) { wantOpen = true; S.lock = false; }
                }
            }
            ptr.click = false;
            S.openTarget = wantOpen;
            damp(S, S.vel, "p", wantOpen ? 1 : 0, wantOpen ? ADV.openMs : ADV.closeMs, dt);
            const p = clamp(S.p);
            const hov = S.openTarget && p > 0.85 ? hovWant : -1;

            const gx = ptr.inside ? clamp((ptr.x - cx) / (w * 0.5), -1, 1) : 0;
            const gy = ptr.inside ? clamp((ptr.y - cy) / (h * 0.5), -1, 1) : 0;
            damp(S, S.vel, "px", gx * ADV.parallax, 750, dt);
            damp(S, S.vel, "py", gy * ADV.parallax, 750, dt);

            const light = cfg.theme === "light";
            avEl.style.width = `${D}px`;
            avEl.style.height = `${D}px`;
            avEl.style.transform = `translate3d(${cx - D / 2 + S.px * 0.6}px, ${cy - D / 2 + S.py * 0.6}px, 0) scale(${1 + (hs - 1) * p})`;
            avEl.style.border = light ? "3px solid rgba(12,12,14,0.85)" : "3px solid rgba(255,255,255,0.22)";
            avEl.style.boxShadow = `0 ${0.08 * D}px ${0.22 * D}px rgba(0,0,0,0.55), 0 0 0 1px ${light ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.08)"}`;

            const ox = cx + S.px, oy = cy + S.py;
            const cL = lerp(dX - r0 / 2, trayL, p);
            const cT = lerp(dY - r0 / 2, trayT, p);
            const cW = lerp(r0, trayW, p);
            const cH = lerp(r0, trayH, p);
            capEl.style.width = `${cW}px`;
            capEl.style.height = `${cH}px`;
            capEl.style.borderRadius = `${cH / 2}px`;
            capEl.style.transform = `translate3d(${ox + cL}px, ${oy + cT}px, 0)`;
            capEl.style.background = light ? "rgba(255,255,255,0.96)" : "rgba(18,18,22,0.96)";
            capEl.style.border = light ? "1px solid rgba(20,20,24,0.16)" : "1px solid rgba(255,255,255,0.18)";
            capEl.style.boxShadow = `0 ${0.04 * D}px ${0.14 * D}px rgba(0,0,0,0.5)`;

            const stg = ADV.staggerMs / ADV.openMs;
            const motion = 4 * p * (1 - p);
            for (let i = 0; i < 3; i++) {
                const el = btnEls[i];
                const anchor = i === S.status;
                const ve = smooth(anchor ? 1 : clamp((p - stg * i) / Math.max(0.05, 1 - 2 * stg)));
                const bx = lerp(dX, slots[i], p);
                const by = lerp(dY, sy, p);
                const sz = lerp(dotD, b, p) * (anchor ? 1 : lerp(0.6, 1, ve));
                damp(S.bh, S.bhV, i, hov === i ? 1 : 0, 220, dt);
                const bh = clamp(S.bh[i]);
                const blur = ADV.morphBlur * (anchor ? 0.22 * motion : 1 - ve + 0.35 * motion);
                el.style.width = `${sz}px`;
                el.style.height = `${sz}px`;
                el.style.transform = `translate3d(${ox + bx - sz / 2}px, ${oy + by - sz / 2}px, 0) scale(${1 + 0.04 * bh})`;
                el.style.opacity = `${anchor ? 1 : ve}`;
                el.style.filter = `blur(${blur.toFixed(2)}px) brightness(${1 + 0.08 * bh})`;
                el.style.zIndex = anchor ? "4" : "3";

                const isz = (ADV.iconSize / 100) * sz;
                icEls[i].style.width = `${isz}px`;
                icEls[i].style.height = `${isz}px`;
                icEls[i].style.opacity = `${anchor ? smooth((p - 0.35) / 0.65) : 1}`;

                const g = (t - S.glossT0) / (ADV.glossMs / 1000);
                if (anchor && g >= 0 && g <= 1) {
                    glEls[i].style.opacity = `${Math.sin(Math.PI * g) * 0.75}`;
                    glEls[i].style.transform = `translateX(${lerp(-110, 110, g)}%)`;
                } else {
                    glEls[i].style.opacity = "0";
                }
            }

            const fs = Math.max(10.5, D * 0.105);
            const th = fs * 2.2;
            const padX = fs * 1.25;
            if (hov >= 0) S.tipIdx = hov;
            const idx = S.tipIdx;
            const tW = textW(STATUSES[idx].label, fs) + 2 * padX;
            const txT = tW >= trayW ? trayL + trayW / 2 : clamp(slots[idx], trayL + tW / 2, trayL + trayW - tW / 2);
            damp(S, S.vel, "tv", hov >= 0 ? 1 : 0, ADV.labelFadeMs, dt);
            if (hov >= 0) {
                for (let i = 0; i < 3; i++) damp(S.lo, S.loV, i, hov === i ? 1 : 0, ADV.labelFadeMs, dt);
            }
            if (!S.tipInit || S.tv < 0.02) {
                S.tx = txT; S.tW = tW; S.vel.tx = 0; S.vel.tW = 0; S.tipInit = true;
            } else {
                damp(S, S.vel, "tx", txT, ADV.tooltipSlideMs, dt);
                damp(S, S.vel, "tW", tW, ADV.tooltipSlideMs, dt);
            }
            const tve = clamp(S.tv);
            const tyC = trayT + trayH + (ADV.tooltipGap / 100) * D + th / 2;
            tipEl.style.visibility = tve < 0.03 ? "hidden" : "visible";
            tipEl.style.width = `${S.tW}px`;
            tipEl.style.height = `${th}px`;
            tipEl.style.borderRadius = `${th / 2}px`;
            tipEl.style.transform = `translate3d(${ox + S.tx - S.tW / 2}px, ${oy + tyC - th / 2 - (1 - tve) * 5}px, 0)`;
            tipEl.style.opacity = `${tve}`;
            tipEl.style.background = light ? "#111114" : "#FFFFFF";
            tipEl.style.border = light ? "1px solid rgba(255,255,255,0.16)" : "1px solid rgba(255,255,255,0.9)";
            tipEl.style.boxShadow = "0 6px 18px rgba(0,0,0,0.45)";
            for (let i = 0; i < 3; i++) {
                lblEls[i].style.fontSize = `${fs}px`;
                lblEls[i].style.color = light ? "#FFFFFF" : "#0A0A0A";
                lblEls[i].style.opacity = `${clamp(S.lo[i])}`;
            }
            root.style.cursor = (hitIdx >= 0 || inZone) ? "pointer" : "default";
        }

        return {
            tick,
            setAvatarSrc,
            setStatus(key) {
                const idx = STATUS_KEYS.indexOf(key);
                if (idx >= 0 && idx !== S.status) select(idx, S.simT);
            },
            setVirtualPointer(clientX, clientY, active) {
                updatePtr(clientX, clientY, active, false);
            },
        };
    }

    /* ================================================================== *
     *  COMPONENT 2: BOOKSHELF COVER FLIP (exact Originkit 3D flip)
     * ================================================================== */
    function initBookshelf() {
        const root = document.getElementById("bookshelf-stage");
        const n = BOOKS.length;

        function bezier(x1, y1, x2, y2) {
            const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
            const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
            const sx = (t) => ((ax * t + bx) * t + cx) * t;
            const sy = (t) => ((ay * t + by) * t + cy) * t;
            const dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
            return (x) => {
                if (x <= 0) return 0;
                if (x >= 1) return 1;
                let t = x;
                for (let i = 0; i < 8; i++) {
                    const e = sx(t) - x, d = dx(t);
                    if (Math.abs(e) < 1e-5 || Math.abs(d) < 1e-6) break;
                    t -= e / d;
                }
                return sy(clamp(t, 0, 1));
            };
        }
        const OPEN_EASE = bezier(0.38, 0.25, 0.28, 0.98);
        const CLOSE_EASE = bezier(0.1, 0, 0.38, 0.98);
        const OPEN_D0 = OPEN_EASE(1e-4) / 1e-4;
        const CLOSE_D0 = CLOSE_EASE(1e-4) / 1e-4;
        const FLAT_EPS = 1e-4;
        const FACE_SS = 2;

        function starPath(cx, cy, r) {
            let d = "";
            for (let k = 0; k < 12; k++) {
                const a = -Math.PI / 2 + (k * Math.PI) / 6;
                const rr = k % 2 ? r * 0.5 : r;
                d += (k ? "L" : "M") + (cx + Math.cos(a) * rr).toFixed(2) + " " + (cy + Math.sin(a) * rr).toFixed(2);
            }
            return d + "Z";
        }

        function coverArtSvg(variant, ink, star, bg, idx) {
            const [c1, c2, c3] = ink;
            if (variant === 0) {
                const stars = [[50,76],[45,80.5],[55,80.5],[40,85],[50,85],[60,85],[35,89.5],[45,89.5],[55,89.5],[65,89.5],[42,94],[50,94],[58,94]];
                const wing = "M48 44 C42 30 30 16 8 10 C14 18 16 24 22 30 C14 28 8 30 4 34 C14 36 22 40 28 46 C20 46 14 50 12 54 C24 52 36 54 46 58 Z";
                return `<svg viewBox="0 0 100 100" width="100%" height="100%"><g><path d="${wing}" fill="${c2}"/><g transform="translate(100 0) scale(-1 1)"><path d="${wing}" fill="${c2}"/></g><path d="M45 62 L50 72 L55 62 Z" fill="${c2}"/><ellipse cx="50" cy="52" rx="6" ry="13" fill="${c2}"/><circle cx="50" cy="36" r="5" fill="${c1}"/><path d="M51 37 L57 39 L51 41 Z" fill="${star}"/>${stars.map(([x, y]) => `<path d="${starPath(x, y, 2.2)}" fill="${star}"/>`).join("")}</g></svg>`;
            }
            if (variant === 1) {
                return `<svg viewBox="0 0 100 100" width="100%" height="100%"><g><path d="M14 100 C18 78 34 70 50 70 C66 70 82 78 86 100 Z" fill="${c2}"/><path d="M42 70 L50 84 L58 70" fill="${c1}" stroke="${c3}" stroke-width="0.6"/><rect x="45" y="58" width="10" height="13" fill="${c1}"/><ellipse cx="50" cy="46" rx="14" ry="18" fill="${c1}" stroke="${c3}" stroke-width="0.8"/><path d="M34 30 C34 12 66 12 66 30 Z" fill="${c3}"/><ellipse cx="50" cy="30" rx="26" ry="4.5" fill="${c3}"/></g></svg>`;
            }
            if (variant === 2) {
                const gId = `bsg-${idx}`;
                return `<svg viewBox="0 0 100 100" width="100%" height="100%"><defs><radialGradient id="${gId}" cx="38%" cy="34%" r="70%"><stop offset="0%" stop-color="${c1}"/><stop offset="70%" stop-color="${c2}"/><stop offset="100%" stop-color="${c3}"/></radialGradient></defs><circle cx="50" cy="54" r="34" fill="url(#${gId})" stroke="${c3}" stroke-width="0.8"/><ellipse cx="50" cy="54" rx="14" ry="34" fill="none" stroke="${c3}" stroke-width="0.6" opacity="0.7"/><ellipse cx="50" cy="54" rx="26" ry="34" fill="none" stroke="${c3}" stroke-width="0.6" opacity="0.7"/><path d="M54 19 L68 23 L66 35 L52 33 Z" fill="${bg}"/></svg>`;
            }
            let rays = "";
            for (let k = 0; k < 32; k++) {
                const a = (k / 32) * Math.PI * 2, r2 = k % 2 ? 32 : 40;
                rays += `<line x1="${50 + Math.cos(a) * 19}" y1="${50 + Math.sin(a) * 19}" x2="${50 + Math.cos(a) * r2}" y2="${50 + Math.sin(a) * r2}" stroke="${c1}" stroke-width="0.8" opacity="0.85"/>`;
            }
            return `<svg viewBox="0 0 100 100" width="100%" height="100%"><circle cx="50" cy="50" r="44" fill="none" stroke="${c2}" stroke-width="0.6"/>${rays}<circle cx="50" cy="50" r="14" fill="${star}" stroke="${c3}" stroke-width="0.6"/></svg>`;
        }

        const st = {
            es: BOOKS.map((_, i) => (i === 0 ? 1 : 0)),
            vel: BOOKS.map(() => 0),
            tw: BOOKS.map((_, i) => ({ from: i === 0 ? 1 : 0, to: i === 0 ? 1 : 0, t: 0, dur: 0.5, open: true, v0: 0 })),
            lift: BOOKS.map(() => 0),
            active: 0, autoIdx: 0, holdT: 0, idleT: 0, pointerIn: false, hovered: -1, py: 0, ty: 0,
            lastReported: -1,
        };

        let W = 400, H = 260;
        let geo = null;
        let slotEls = [], bookEls = [], shadowEls = [], coverEls = [], spineEls = [], coverFaceEls = [], spineFaceEls = [];
        let floorGlow = null, floorLine = null;

        function computeGeom() {
            const k = 1.16;
            const swRatio = 0.145;
            const cwRatio = 0.69;
            const gapRatio = 0.032;
            const rowRatio = (n - 1) * (swRatio + gapRatio) + k * cwRatio;
            const hs = Math.max(80, Math.min((W * 0.88) / rowRatio, (H * 0.72) / k));
            const sw = hs * swRatio;
            const cw = hs * cwRatio;
            const gap = hs * gapRatio;
            const rowOpenW = hs * rowRatio;
            const startX = (W - rowOpenW) / 2;
            const floorY = H * 0.54 + (hs * k) / 2;
            return {
                n, hs, sw, cw, gap, k, W, H, startX, floorY,
                boxH: hs * k * 1.1,
                P: 1600 * (hs / 440),
            };
        }

        function rowLayout(g, es) {
            const out = [];
            let x = g.startX;
            for (let i = 0; i < g.n; i++) {
                const e = es[i] ?? 0;
                const th = (e * Math.PI) / 2;
                const m = 1 + (g.k - 1) * e;
                const w = m * (g.sw * Math.cos(th) + g.cw * Math.sin(th));
                out.push({ x, w, th, m, e });
                x += w + g.gap;
            }
            return out;
        }

        function faceOpacities(g, L) {
            const c = Math.cos(L.th), s = Math.sin(L.th);
            const x0 = L.w / 2;
            const proj = (x, z) => x0 + ((x - x0) * g.P) / Math.max(1, g.P - z);
            const dz = g.sw * s;
            const hinge = proj(L.m * g.sw * c, L.m * g.sw * s - dz);
            const xf = L.m * (g.sw * c + g.cw * s), zf = L.m * (g.sw * s - g.cw * c) - dz;
            const fade = (w, full) => `${clamp((w / Math.max(1e-3, L.m * full) - 0.15) / 0.25)}`;
            return { spineOpacity: fade(hinge - proj(0, -dz), g.sw), coverOpacity: fade(proj(xf, zf) - hinge, g.cw) };
        }

        function buildDOM() {
            W = root.offsetWidth || 400;
            H = root.offsetHeight || 260;
            geo = computeGeom();
            const g = geo;
            const floorX = g.startX - g.gap * 4;
            const floorW = (g.n - 1) * (g.sw + g.gap) + g.k * g.cw + g.gap * 8;
            const mask = "linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent)";

            root.innerHTML = "";
            floorGlow = document.createElement("div");
            Object.assign(floorGlow.style, {
                position: "absolute", left: `${floorX}px`, top: `${g.floorY}px`, width: `${floorW}px`, height: `${g.hs * 0.18}px`,
                background: "linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0) 100%)",
                WebkitMaskImage: mask, maskImage: mask, pointerEvents: "none",
            });
            floorLine = document.createElement("div");
            Object.assign(floorLine.style, {
                position: "absolute", left: `${floorX}px`, top: `${g.floorY}px`, width: `${floorW}px`, height: "1px",
                background: "rgba(255,255,255,0.22)",
                WebkitMaskImage: mask, maskImage: mask, pointerEvents: "none",
            });
            root.append(floorGlow, floorLine);

            slotEls = []; bookEls = []; shadowEls = []; coverEls = []; spineEls = []; coverFaceEls = []; spineFaceEls = [];

            BOOKS.forEach((b, i) => {
                const sh = document.createElement("div");
                Object.assign(sh.style, {
                    position: "absolute", left: "0", top: "0", pointerEvents: "none",
                    background: "radial-gradient(ellipse at center, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.35) 45%, rgba(0,0,0,0) 72%)",
                });
                root.appendChild(sh);
                shadowEls.push(sh);

                const coverText = lum(b.coverColor) > 0.55 ? "#1A1A1A" : "#FFFFFF";
                const ink = lum(b.coverColor) > 0.55 ? ["#FBF6EA", "#A99C86", "#4A4136"] : ["#D2D0CC", "#8E949D", "#2F3442"];
                const strip = g.cw * 0.06;
                const inset = strip + g.cw * 0.1;

                const slot = document.createElement("div");
                slot.style.cssText = "position:absolute;left:0;top:0;pointer-events:none;";

                const book = document.createElement("div");
                book.style.cssText = `position:absolute;left:0;bottom:0;width:${g.sw}px;height:${g.hs}px;transform-style:preserve-3d;transform-origin:0px 100% 0px;`;

                const ssWrap = document.createElement("div");
                ssWrap.style.cssText = `position:absolute;left:0;bottom:0;width:${g.sw}px;height:${g.hs}px;zoom:${FACE_SS};transform:scale3d(${1/FACE_SS},${1/FACE_SS},${1/FACE_SS});transform-origin:0px 100% 0px;transform-style:preserve-3d;`;

                // Spine face
                const spineFace = document.createElement("div");
                spineFace.style.cssText = `position:absolute;left:0;bottom:0;width:${g.sw}px;height:${g.hs}px;background:${b.spineColor};border-radius:1px;overflow:hidden;backface-visibility:hidden;-webkit-backface-visibility:hidden;`;
                const spineIn = document.createElement("div");
                spineIn.style.cssText = "position:absolute;inset:0;";
                spineIn.innerHTML = `
                    <div style="position:absolute;inset:0;background:linear-gradient(90deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0) ${g.sw * 0.12}px, rgba(0,0,0,0) ${g.sw * 0.55}px, rgba(0,0,0,0.14) 100%), linear-gradient(180deg, rgba(0,0,0,0) 72%, rgba(0,0,0,0.1) 100%);"></div>
                    <div style="position:absolute;top:${g.hs * 0.05}px;bottom:${g.hs * 0.14}px;left:0;right:0;display:flex;justify-content:center;overflow:hidden;">
                        <span style="writing-mode:vertical-rl;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-height:100%;font-family:Georgia,serif;font-weight:500;font-size:${g.sw * 0.44}px;line-height:1;color:${b.textColor};opacity:0.92;">${b.title}</span>
                    </div>
                    <div style="position:absolute;left:0;right:0;bottom:${g.hs * 0.035}px;text-align:center;font-family:Georgia,serif;font-style:italic;font-size:${g.sw * 0.28}px;line-height:1;color:${b.textColor};opacity:0.48;">S</div>
                `;
                spineFace.appendChild(spineIn);

                // Cover face
                const coverFace = document.createElement("div");
                coverFace.style.cssText = `position:absolute;left:${g.sw - 1}px;bottom:0;width:${g.cw + 1}px;height:${g.hs}px;transform-origin:0% 50%;backface-visibility:hidden;-webkit-backface-visibility:hidden;background:linear-gradient(180deg, ${mix(b.coverColor, "#FFFFFF", 0.08)} 0%, ${b.coverColor} 100%);overflow:hidden;color:${coverText};`;
                const coverIn = document.createElement("div");
                coverIn.style.cssText = "position:absolute;inset:0;";
                coverIn.innerHTML = `
                    <div style="position:absolute;left:${inset}px;right:${g.cw * 0.08}px;top:${g.hs * 0.07}px;height:${g.hs * 0.5}px;display:flex;align-items:center;justify-content:center;">
                        ${coverArtSvg(i % 4, ink, "#D9A55A", b.coverColor, i)}
                    </div>
                    <div style="position:absolute;left:0;top:0;bottom:0;width:${strip}px;background:${mix(b.coverColor, "#000000", 0.1)};border-right:1px solid rgba(255,255,255,0.14);display:flex;justify-content:center;padding-top:${g.hs * 0.04}px;overflow:hidden;">
                        <span style="writing-mode:vertical-rl;white-space:nowrap;font-family:Georgia,serif;font-weight:500;font-size:${g.cw * 0.036}px;line-height:1;opacity:0.75;">${b.title}</span>
                    </div>
                    <div style="position:absolute;left:${inset}px;right:${g.cw * 0.08}px;bottom:${g.hs * 0.13}px;">
                        <div style="font-family:Inter,sans-serif;font-weight:600;font-size:${g.cw * 0.052}px;line-height:1.2;opacity:0.8;margin-bottom:${g.cw * 0.02}px;">${b.label}</div>
                        <div style="font-family:Georgia,serif;font-size:${g.cw * 0.135}px;line-height:1.08;">${b.title}</div>
                    </div>
                    <div style="position:absolute;left:${inset}px;bottom:${g.hs * 0.05}px;display:flex;align-items:center;gap:${g.cw * 0.03}px;font-family:Inter,sans-serif;font-size:${g.cw * 0.045}px;opacity:0.7;">
                        <span style="width:${g.cw * 0.06}px;height:1px;background:currentColor;"></span>
                        <span>${b.subtitle}</span>
                    </div>
                    <div style="position:absolute;right:0;top:0;bottom:0;width:1px;background:rgba(255,255,255,0.2);"></div>
                `;
                coverFace.appendChild(coverIn);

                ssWrap.append(spineFace, coverFace);
                book.appendChild(ssWrap);
                slot.appendChild(book);
                root.appendChild(slot);

                slotEls.push(slot);
                bookEls.push(book);
                spineFaceEls.push(spineFace);
                spineEls.push(spineIn);
                coverFaceEls.push(coverFace);
                coverEls.push(coverIn);
            });
        }

        function handlePointer(clientX, clientY, inside, clicked = false) {
            if (!geo) return;
            const r = root.getBoundingClientRect();
            const x = clientX - r.left;
            const y = clientY - r.top;
            if (!inside || x < 0 || x > r.width || y < 0 || y > r.height) {
                st.pointerIn = false;
                st.hovered = -1;
                st.py = 0;
                return;
            }
            st.pointerIn = true;
            st.idleT = 0;
            const mid = geo.floorY - (geo.hs * geo.k) / 2;
            st.py = clamp((y - mid) / ((geo.hs * geo.k) / 2), -1, 1);
            const targets = Array.from({ length: n }, (_, i) => (i === st.active ? 1 : 0));
            const L = rowLayout(geo, targets);
            for (let i = 0; i < L.length; i++) {
                if (x >= L[i].x - geo.gap && x <= L[i].x + L[i].w + geo.gap) {
                    st.hovered = i;
                    if (clicked) { st.active = i; st.autoIdx = i; st.holdT = 0; }
                    return;
                }
            }
            st.hovered = -1;
        }

        root.addEventListener("pointermove", (e) => handlePointer(e.clientX, e.clientY, true));
        root.addEventListener("pointerenter", (e) => handlePointer(e.clientX, e.clientY, true));
        root.addEventListener("pointerdown", (e) => handlePointer(e.clientX, e.clientY, true, true));
        root.addEventListener("pointerleave", () => { st.pointerIn = false; st.hovered = -1; st.py = 0; });

        const ro = new ResizeObserver(() => buildDOM());
        ro.observe(root);
        buildDOM();
        updateSkillReadout(0);

        function tick(dt) {
            if (!geo) return;
            const rate = Math.max(0, (cfg.bookSpeed ?? 50) / 50);
            if (st.pointerIn && st.hovered >= 0) {
                st.active = st.hovered;
                st.autoIdx = st.hovered;
                st.holdT = 0;
            } else if (cfg.autoFlip && rate > 0) {
                st.holdT += dt * rate;
                if (st.holdT >= 2.8) {
                    st.autoIdx = (st.active + 1) % n;
                    st.active = st.autoIdx;
                    st.holdT = 0;
                }
            }

            if (st.active >= 0 && st.active !== st.lastReported) {
                st.lastReported = st.active;
                updateSkillReadout(st.active);
            }

            for (let i = 0; i < n; i++) {
                const tw = st.tw[i];
                const target = i === st.active ? 1 : 0;
                if (tw.to !== target) {
                    tw.from = st.es[i];
                    tw.to = target;
                    tw.t = 0;
                    tw.open = target > tw.from;
                    const base = tw.open ? 0.53 : 0.67;
                    tw.dur = Math.max(0.05, base * Math.abs(target - tw.from));
                    const v = st.vel[i] / Math.max(1e-3, rate);
                    tw.v0 = Math.abs(v) > 0.05 ? v - ((target - tw.from) * (tw.open ? OPEN_D0 : CLOSE_D0)) / tw.dur : 0;
                }
                const prev = st.es[i];
                if (rate > 0) {
                    tw.t += dt * rate;
                    const u = Math.min(1, tw.t / tw.dur);
                    const ez = tw.open ? OPEN_EASE(u) : CLOSE_EASE(u);
                    const carry = tw.v0 * tw.dur * u * (1 - u) * (1 - u);
                    st.es[i] = clamp(tw.from + (tw.to - tw.from) * ez + carry, 0, 1);
                }
                st.vel[i] = dt > 0 ? (st.es[i] - prev) / dt : 0;
                const lt = st.pointerIn && st.hovered === i ? 1 : 0;
                st.lift[i] += (lt - st.lift[i]) * (1 - Math.exp(-dt * 8));
            }
            st.ty += (st.py - st.ty) * (1 - Math.exp(-dt * 6));

            const L = rowLayout(geo, st.es);
            const settled = st.es.every((e) => e <= FLAT_EPS || e >= 1 - FLAT_EPS);
            for (let i = 0; i < n; i++) {
                const slot = L[i];
                const liftPx = 0.03 * geo.hs * st.lift[i];
                const tiltDeg = 6 * st.ty * st.lift[i];
                const still = Math.abs(tiltDeg) < 0.01;
                const closed = still && slot.e < FLAT_EPS;
                const open = still && slot.e > 1 - FLAT_EPS;
                const flat = closed || open;
                const px = (v) => (settled ? Math.round(v) : v);

                const se = slotEls[i], be = bookEls[i], sh = shadowEls[i];
                if (se) {
                    se.style.transform = flat ? `translate(${px(slot.x)}px, ${px(geo.floorY - geo.boxH)}px)` : `translate3d(${slot.x}px, ${geo.floorY - geo.boxH}px, 0px)`;
                    se.style.width = `${Math.max(1, slot.w)}px`;
                    se.style.height = `${geo.boxH}px`;
                    se.style.perspective = flat ? "none" : `${geo.P}px`;
                    se.style.perspectiveOrigin = `${slot.w / 2}px ${geo.boxH * 0.55}px`;
                }
                if (be) {
                    be.style.transform = flat
                        ? `translateY(${-liftPx}px)${open ? ` scale(${slot.m})` : ""}`
                        : `translateY(${-liftPx}px) translateZ(${-geo.sw * Math.sin(slot.th)}px) scale(${slot.m}) rotateX(${tiltDeg}deg) rotateY(${(-slot.th * 180) / Math.PI}deg)`;
                    be.style.transformStyle = flat ? "flat" : "preserve-3d";
                }
                if (sh) {
                    sh.style.transform = `translate3d(${slot.x - slot.w * 0.08}px, ${geo.floorY - geo.hs * 0.035}px, 0px)`;
                    sh.style.width = `${slot.w * 1.16}px`;
                    sh.style.height = `${geo.hs * (0.07 + 0.03 * slot.e)}px`;
                    sh.style.opacity = `${0.55 * (0.6 + 0.4 * slot.e)}`;
                }
                const op = faceOpacities(geo, slot);
                if (coverFaceEls[i]) {
                    coverFaceEls[i].style.visibility = closed ? "hidden" : "visible";
                    coverFaceEls[i].style.transform = open ? `translateX(${1 - geo.sw}px)` : "rotateY(90deg)";
                }
                if (coverEls[i]) coverEls[i].style.opacity = op.coverOpacity;
                if (spineFaceEls[i]) spineFaceEls[i].style.visibility = open ? "hidden" : "visible";
                if (spineEls[i]) spineEls[i].style.opacity = op.spineOpacity;
            }
        }

        return {
            tick,
            nextBook() {
                st.autoIdx = (st.active + 1) % n;
                st.active = st.autoIdx;
                st.holdT = 0;
            },
            setVirtualPointer(clientX, clientY, active) {
                handlePointer(clientX, clientY, active, false);
            },
        };
    }

    /* ================================================================== *
     *  COMPONENT 3: SWINGING LANYARD ID BADGE (exact Verlet rope physics)
     * ================================================================== */
    function initSwingingLanyard() {
        const root = document.getElementById("lanyard-stage");
        const canvas = document.getElementById("lanyard-canvas");
        const ctx = canvas.getContext("2d");

        const N = 12;
        const SUB = 1 / 240;
        const SLOT_Y = 27;
        const MAX_SLOT_BEND = (32 * Math.PI) / 180;
        const MIN_CRIMP_ANGLE = (105 * Math.PI) / 180;
        const ADV = {
            hover: 50, stretch: 50, dragStiffness: 50, ropeWeight: 30, iterations: 12,
            anchorY: -4, strapSpread: 96, strapWidth: 14, strapSheen: 32, clipLength: 82,
            clipColor: "#B0B2BA", holderWidth: 64, holderColor: "#F4F5F7", holderOpacity: 95,
            holderRadius: 11, borderColor: "#D2D4DA", insertTop: 62, insertMargin: 13,
            holeSize: 20, gloss: 36, shadowColor: "#000000", shadowOpacity: 50,
            shadowBlur: 24, shadowX: 12, shadowY: 20,
        };

        const iJ = N, iRA = N + 1, iP = 2 * N + 1, iB = 2 * N + 2;
        const pts = Array.from({ length: iB + 1 }, () => ({ x: 0, y: 0, px: 0, py: 0, im: 1 }));
        const leftIdx = [...Array.from({ length: N }, (_, k) => k), iJ];
        const rightIdx = [...Array.from({ length: N }, (_, k) => iRA + k), iJ];

        let W = 380, H = 720, dpr = 1, acc = 0, ready = false;
        let ptrX = 0, ptrY = 0, over = 0, overTarget = 0, userDrag = null;
        let customImg = null;

        function setBadgeSrc(src) {
            const target = src || DEFAULT_BADGE_IMG;
            if (!target) { customImg = null; return; }
            const im = new Image();
            im.decoding = "async";
            im.onload = () => { customImg = im; };
            im.onerror = () => {
                if (target !== DEFAULT_BADGE_IMG) {
                    setBadgeSrc(DEFAULT_BADGE_IMG);
                } else {
                    customImg = null;
                }
            };
            im.src = target;
        }
        setBadgeSrc("");

        function rr(x, y, w, h, r) {
            const k = Math.max(0, Math.min(r, w / 2, h / 2));
            ctx.beginPath();
            ctx.moveTo(x + k, y);
            ctx.arcTo(x + w, y, x + w, y + h, k);
            ctx.arcTo(x + w, y + h, x, y + h, k);
            ctx.arcTo(x, y + h, x, y, k);
            ctx.arcTo(x, y, x + w, y, k);
            ctx.closePath();
        }

        function geom() {
            const sz = clamp(Math.min(H * 0.48, W * 0.92), 230, 390);
            const s = sz / 400;
            const cx = W / 2;
            const ay = (ADV.anchorY / 100) * H;
            const jy = clamp(H * 0.30, 90, H * 0.36);
            const spread = Math.min(ADV.strapSpread * s, W * 0.36);
            const clipLen = ADV.clipLength * s;
            const slotY = SLOT_Y * s;
            const hH = sz;
            const hW = (sz * ADV.holderWidth) / 100;
            const stick = hH - slotY;
            const segL = Math.hypot(spread, jy - ay) / N;
            const minJB = Math.sqrt(clipLen * clipLen + stick * stick + 2 * clipLen * stick * Math.cos(MAX_SLOT_BEND));
            const minSP = Math.sqrt(segL * segL + clipLen * clipLen - 2 * segL * clipLen * Math.cos(MIN_CRIMP_ANGLE));
            return { s, cx, ay, jy, spread, clipLen, slotY, hH, hW, stick, segL, minJB, minSP };
        }

        function place(G) {
            for (let k = 0; k <= N; k++) {
                const t = k / N;
                const l = pts[leftIdx[k]];
                l.x = G.cx - G.spread * (1 - t);
                l.y = G.ay + (G.jy - G.ay) * t;
                const r = pts[rightIdx[k]];
                r.x = G.cx + G.spread * (1 - t);
                r.y = G.ay + (G.jy - G.ay) * t;
            }
            pts[iP].x = G.cx; pts[iP].y = G.jy + G.clipLen;
            pts[iB].x = G.cx; pts[iB].y = G.jy + G.clipLen + G.stick;
            for (const p of pts) { p.px = p.x; p.py = p.y; }
        }

        function satisfy(a, b, rest) {
            const dx = b.x - a.x, dy = b.y - a.y;
            const d = Math.hypot(dx, dy) || 1e-6;
            const w = a.im + b.im;
            if (!w) return;
            const diff = (d - rest) / (d * w);
            a.x += dx * diff * a.im; a.y += dy * diff * a.im;
            b.x -= dx * diff * b.im; b.y -= dy * diff * b.im;
        }
        function soft(a, b, rest, k) {
            const dx = b.x - a.x, dy = b.y - a.y;
            const d = Math.hypot(dx, dy) || 1e-6;
            const w = a.im + b.im;
            if (!w) return;
            const diff = ((d - rest) / (d * w)) * k;
            a.x += dx * diff * a.im; a.y += dy * diff * a.im;
            b.x -= dx * diff * b.im; b.y -= dy * diff * b.im;
        }
        function apart(a, b, minD) {
            const dx = b.x - a.x, dy = b.y - a.y;
            const d = Math.hypot(dx, dy) || 1e-6;
            if (d >= minD) return;
            const w = a.im + b.im;
            if (!w) return;
            const diff = (d - minD) / (d * w);
            a.x += dx * diff * a.im; a.y += dy * diff * a.im;
            b.x -= dx * diff * b.im; b.y -= dy * diff * b.im;
        }
        function tether(A, p, maxD) {
            const dx = p.x - A.x, dy = p.y - A.y;
            const d = Math.hypot(dx, dy);
            if (d > maxD && d > 0) { p.x = A.x + (dx / d) * maxD; p.y = A.y + (dy / d) * maxD; }
        }
        function grabPoint(t, lx) {
            const P = pts[iP], B = pts[iB];
            const len = Math.hypot(B.x - P.x, B.y - P.y) || 1;
            const ux = (B.x - P.x) / len, uy = (B.y - P.y) / len;
            return { x: P.x + ux * t * len + uy * lx, y: P.y + uy * t * len - ux * lx };
        }
        function keepIn(G) {
            const P = pts[iP], B = pts[iB], pad = 10, hw = G.hW / 2;
            const xOk = W > G.hW + 2 * pad, yOk = H > G.hH + 2 * pad;
            if (!xOk && !yOk) return;
            for (const t of [-G.slotY / G.stick, 1]) {
                for (const side of [-1, 1]) {
                    const len = Math.hypot(B.x - P.x, B.y - P.y) || 1;
                    const ux = (B.x - P.x) / len, uy = (B.y - P.y) / len;
                    const cx = P.x + ux * t * len + uy * side * hw;
                    const cy = P.y + uy * t * len - ux * side * hw;
                    let dx = 0, dy = 0;
                    if (xOk) dx = Math.max(0, pad - cx) + Math.min(0, W - pad - cx);
                    if (yOk) dy = Math.max(0, pad - cy) + Math.min(0, H - pad - cy);
                    if (!dx && !dy) continue;
                    const den = (1 - t) * (1 - t) + t * t;
                    P.x += (dx * (1 - t)) / den; P.y += (dy * (1 - t)) / den;
                    B.x += (dx * t) / den; B.y += (dy * t) / den;
                }
            }
        }

        function step(h, G, settling) {
            const ropeIm = 1 / Math.max(0.02, (ADV.ropeWeight / 100) * 0.5);
            for (let i = 0; i < pts.length; i++) pts[i].im = ropeIm;
            pts[iP].im = 1; pts[iB].im = 1;
            const LA = pts[0], RA = pts[iRA];
            LA.im = 0; RA.im = 0;
            LA.x = LA.px = G.cx - G.spread; LA.y = LA.py = G.ay;
            RA.x = RA.px = G.cx + G.spread; RA.y = RA.py = G.ay;

            const g = 15 * H * (Math.max(0, cfg.lanyardGravity) / 50);
            const c = settling ? 12 : 2 * (Math.max(0, cfg.lanyardDamping) / 50);
            const keep = Math.exp(-c * h);
            const maxStep = H * 0.04;
            for (const p of pts) {
                if (p.im === 0) continue;
                let vx = (p.x - p.px) * keep, vy = (p.y - p.py) * keep;
                const sp = Math.hypot(vx, vy);
                if (sp > maxStep) { vx *= maxStep / sp; vy *= maxStep / sp; }
                p.px = p.x; p.py = p.y;
                p.x += vx; p.y += vy + g * h * h;
            }

            const grab = settling ? null : userDrag;
            if (!settling && !grab && over > 0.001) {
                pts[iB].x += (ptrX - pts[iB].x) * 10 * over * h * h;
            }
            if (grab) {
                const P = pts[iP], B = pts[iB];
                const gp = grabPoint(grab.t, grab.lx);
                const f = 1 - Math.exp(-20 * h);
                const dX = (grab.tx - gp.x) * f, dY = (grab.ty - gp.y) * f;
                const t = grab.t, den = (1 - t) * (1 - t) + t * t;
                P.x += (dX * (1 - t)) / den; P.y += (dY * (1 - t)) / den;
                B.x += (dX * t) / den; B.y += (dY * t) / den;
            }

            const iters = ADV.iterations;
            const give = ADV.stretch / 100;
            const kIter = 1 - Math.pow(0.12 * give, 1 / iters);
            const reach = 1 + 0.5 * give;
            for (let it = 0; it < iters; it++) {
                for (let k = 0; k < N; k++) {
                    soft(pts[leftIdx[k]], pts[leftIdx[k + 1]], G.segL, kIter);
                    soft(pts[rightIdx[k]], pts[rightIdx[k + 1]], G.segL, kIter);
                }
                satisfy(pts[iJ], pts[iP], G.clipLen);
                satisfy(pts[iP], pts[iB], G.stick);
                for (let k = 1; k <= N; k++) {
                    tether(LA, pts[leftIdx[k]], k * G.segL * reach);
                    tether(RA, pts[rightIdx[k]], k * G.segL * reach);
                }
                satisfy(pts[leftIdx[N - 1]], pts[rightIdx[N - 1]], 0);
                apart(pts[iJ], pts[iB], G.minJB);
                apart(pts[leftIdx[N - 1]], pts[iP], G.minSP);
                apart(pts[rightIdx[N - 1]], pts[iP], G.minSP);
                satisfy(pts[iJ], pts[iP], G.clipLen);
                satisfy(pts[iP], pts[iB], G.stick);
                keepIn(G);
            }
        }

        function settle() {
            const G = geom();
            place(G);
            for (let i = 0; i < 400; i++) step(SUB, G, true);
            // Give a gentle initial welcome sway
            pts[iB].px -= 1.8;
        }

        const smoothCurve = (e, first) => {
            if (first) ctx.moveTo(e[0][0], e[0][1]);
            else ctx.lineTo(e[0][0], e[0][1]);
            for (let i = 1; i < e.length - 1; i++) {
                ctx.quadraticCurveTo(e[i][0], e[i][1], (e[i][0] + e[i + 1][0]) / 2, (e[i][1] + e[i + 1][1]) / 2);
            }
            ctx.lineTo(e[e.length - 1][0], e[e.length - 1][1]);
        };

        function strapEdges(list, base, width, restSeg, sMerge, sFull) {
            const m = list.length;
            const L = [], R = [], wf = [], fade = [];
            const sUp = new Array(m);
            sUp[m - 1] = 0;
            for (let i = m - 2; i >= 0; i--) sUp[i] = sUp[i + 1] + Math.hypot(list[i + 1].x - list[i].x, list[i + 1].y - list[i].y);
            for (let i = 0; i < m; i++) {
                const a = list[Math.max(0, i - 1)], b = list[Math.min(m - 1, i + 1)];
                const tx = b.x - a.x, ty = b.y - a.y, tl = Math.hypot(tx, ty) || 1;
                let dev = Math.abs(Math.atan2(ty, tx) - base);
                while (dev > Math.PI) dev = Math.abs(dev - Math.PI * 2);
                const turn = 0.84 + 0.16 * Math.abs(Math.cos(Math.min(dev * 1.2, Math.PI / 2)));
                const ratio = tl / Math.max(1e-3, restSeg * (i === 0 || i === m - 1 ? 1 : 2));
                const k = clamp((sUp[i] - sMerge) / Math.max(1e-3, sFull - sMerge));
                const fd = k * k * (3 - 2 * k);
                const f = 1 - (1 - turn * clamp(1 - (ratio - 1) * 1.2, 0.72, 1)) * fd;
                wf.push(f); fade.push(fd);
                const nx = -ty / tl, ny = tx / tl, hw = (width / 2) * f;
                L.push([list[i].x + nx * hw, list[i].y + ny * hw]);
                R.push([list[i].x - nx * hw, list[i].y - ny * hw]);
            }
            return { list, L, R, wf, fade };
        }

        function drawStraps(left, right, baseL, baseR, width, color, sheen, restSeg) {
            const m = left.length, J = left[m - 1], S = left[m - 2];
            const stem = Math.hypot(S.x - J.x, S.y - J.y);
            const lx = left[m - 3].x - S.x, ly = left[m - 3].y - S.y;
            const rx = right[m - 3].x - S.x, ry = right[m - 3].y - S.y;
            const c = (lx * rx + ly * ry) / ((Math.hypot(lx, ly) * Math.hypot(rx, ry)) || 1);
            const half = Math.acos(clamp(c, -1, 1)) / 2;
            const crotch = stem + Math.min(4 * width, width / 2 / Math.max(0.05, Math.sin(half)));
            const sMerge = crotch + 0.5 * width, sFull = sMerge + 2.5 * width;
            const A = strapEdges(left, baseL, width, restSeg, sMerge, sFull);
            const B = strapEdges(right, baseR, width, restSeg, sMerge, sFull);

            for (const st of [A, B]) {
                ctx.beginPath();
                smoothCurve(st.L, true);
                smoothCurve([...st.R].reverse(), false);
                ctx.closePath();
                ctx.fillStyle = color;
                ctx.fill();
                if (sheen > 0) {
                    ctx.beginPath();
                    smoothCurve(st.L.map((l, i) => [l[0] + (st.R[i][0] - l[0]) * 0.3, l[1] + (st.R[i][1] - l[1]) * 0.3]), true);
                    ctx.strokeStyle = `rgba(255,255,255,${sheen * 0.25})`;
                    ctx.lineWidth = width * 0.22;
                    ctx.lineJoin = "round";
                    ctx.stroke();
                }
            }
        }

        function drawClip(G, cardAng, front) {
            const J = pts[iJ], P = pts[iP], Sl = pts[leftIdx[N - 1]], Sr = pts[rightIdx[N - 1]];
            const s = G.s;
            const L = Math.hypot(P.x - J.x, P.y - J.y) || 1;
            const ux = (P.x - J.x) / L, uy = (P.y - J.y) / L;
            const ang = Math.atan2(uy, ux) - Math.PI / 2;
            const silver = ADV.clipColor;
            const light = mix(silver, "#FFFFFF", 0.7);
            const dark = mix(silver, "#000000", 0.5);

            const T = { x: J.x + ux * 0.3 * L, y: J.y + uy * 0.3 * L };
            const Bt = { x: P.x - Math.sin(cardAng) * 2 * s, y: P.y + Math.cos(cardAng) * 2 * s };
            const ry = Math.max(4 * s, Math.hypot(Bt.x - T.x, Bt.y - T.y) / 2);
            const rx = ry * 0.55;
            const ringW = 4.2 * s;
            const ringAng = Math.atan2(Bt.y - T.y, Bt.x - T.x) - Math.PI / 2;

            const wire = (a0, a1, sh) => {
                ctx.lineCap = "round";
                ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, a0, a1);
                ctx.strokeStyle = mix(dark, "#000000", sh); ctx.lineWidth = ringW; ctx.stroke();
                ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, a0, a1);
                ctx.strokeStyle = mix(silver, "#000000", sh); ctx.lineWidth = ringW * 0.62; ctx.stroke();
                ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, a0 + 0.12, a1 - 0.12);
                ctx.strokeStyle = `rgba(255,255,255,${0.75 * (1 - sh)})`; ctx.lineWidth = ringW * 0.2; ctx.stroke();
            };

            ctx.save();
            ctx.translate((T.x + Bt.x) / 2, (T.y + Bt.y) / 2);
            ctx.rotate(ringAng);
            if (!front) { wire(-Math.PI / 2, Math.PI / 2, 0.3); ctx.restore(); return; }
            wire(Math.PI / 2, Math.PI * 1.5, 0);
            ctx.restore();

            ctx.save();
            ctx.translate(J.x, J.y);
            ctx.rotate(ang);
            const strapW = ADV.strapWidth * s;
            const sx = (Sl.x + Sr.x) / 2 - J.x, sy = (Sl.y + Sr.y) / 2 - J.y;
            const tabLen = Math.min(Math.hypot(sx, sy) || 1, strapW * 0.25);
            ctx.save();
            ctx.rotate(-ang);
            ctx.rotate(Math.atan2(sy, sx) + Math.PI / 2);
            ctx.fillStyle = cfg.strapColor;
            rr(-strapW / 2, -tabLen, strapW, tabLen + 0.05 * L, strapW * 0.15);
            ctx.fill();
            ctx.restore();

            ctx.lineWidth = 0.034 * L; ctx.strokeStyle = dark;
            ctx.beginPath(); ctx.ellipse(0, 0.245 * L, 0.05 * L, 0.065 * L, 0, 0, Math.PI * 2); ctx.stroke();

            const cw = strapW * 1.55, ch = 0.22 * L;
            const gM = ctx.createLinearGradient(-cw / 2, 0, cw / 2, 0);
            gM.addColorStop(0, light); gM.addColorStop(0.35, silver); gM.addColorStop(0.75, mix(silver, "#000000", 0.2)); gM.addColorStop(1, dark);
            ctx.fillStyle = gM;
            rr(-cw / 2, -0.03 * L, cw, ch, 0.05 * L);
            ctx.fill();
            ctx.restore();
        }

        function drawCard(G, ang) {
            const s = G.s, P = pts[iP], top = -G.slotY, left = -G.hW / 2, r = ADV.holderRadius * s;
            ctx.save();
            ctx.translate(P.x, P.y);
            ctx.rotate(ang);

            const holeR = (ADV.holeSize / 2) * s;
            const holeX = Math.min(80 * s, G.hW / 2 - holeR - 6 * s);
            const sleevePath = () => {
                rr(left, top, G.hW, G.hH, r);
                for (const hx of [-holeX, holeX]) { ctx.moveTo(hx + holeR, 0); ctx.arc(hx, 0, holeR, 0, Math.PI * 2); }
                const sw = 30 * s, sh = 6.5 * s;
                ctx.moveTo(-sw + sh, -sh); ctx.lineTo(sw - sh, -sh);
                ctx.arc(sw - sh, 0, sh, -Math.PI / 2, Math.PI / 2);
                ctx.lineTo(-sw + sh, sh); ctx.arc(-sw + sh, 0, sh, Math.PI / 2, Math.PI * 1.5);
                ctx.closePath();
            };

            // Holder sleeve
            ctx.globalAlpha = ADV.holderOpacity / 100;
            ctx.fillStyle = ADV.holderColor;
            sleevePath();
            ctx.fill("evenodd");
            ctx.globalAlpha = 1;

            // Inner ID insert (matching sketch: photo box + ID title + line!)
            const m = ADV.insertMargin * s;
            const ix = left + m, iy = top + ADV.insertTop * s;
            const iw = G.hW - 2 * m, ih = G.hH - ADV.insertTop * s - 10 * s;

            ctx.save();
            rr(ix, iy, iw, ih, 8 * s);
            ctx.clip();
            ctx.fillStyle = cfg.cardColor || "#14161D";
            ctx.fillRect(ix, iy, iw, ih);

            // Photo frame inside the ID card
            const pad = 14 * s;
            const px = ix + pad, py = iy + pad;
            const pw = iw - pad * 2, ph = ih * 0.56;
            ctx.save();
            rr(px, py, pw, ph, 10 * s);
            ctx.clip();
            if (customImg && customImg.complete && customImg.naturalWidth > 0) {
                const sc = Math.max(pw / customImg.naturalWidth, ph / customImg.naturalHeight);
                const dw = customImg.naturalWidth * sc, dh = customImg.naturalHeight * sc;
                ctx.imageSmoothingQuality = "high";
                ctx.drawImage(customImg, px + (pw - dw) / 2, py + (ph - dh) * 0.25, dw, dh);
            } else {
                // Stylized clean ID avatar graphic (matches the sketch's green ID portrait box!)
                const bgG = ctx.createLinearGradient(px, py, px + pw, py + ph);
                bgG.addColorStop(0, mix(cfg.strapColor, "#0B0D12", 0.72));
                bgG.addColorStop(1, "#0B0D12");
                ctx.fillStyle = bgG;
                ctx.fillRect(px, py, pw, ph);
                ctx.fillStyle = rgba(cfg.strapColor, 0.25);
                ctx.beginPath(); ctx.arc(px + pw / 2, py + ph * 0.42, pw * 0.22, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = "#F4F2EE";
                ctx.beginPath(); ctx.arc(px + pw / 2, py + ph * 0.37, pw * 0.14, 0, Math.PI * 2); ctx.fill();
                ctx.beginPath(); ctx.arc(px + pw / 2, py + ph * 0.92, pw * 0.30, Math.PI, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
            ctx.lineWidth = 1.6 * s;
            ctx.strokeStyle = rgba(cfg.strapColor, 0.75);
            rr(px, py, pw, ph, 10 * s);
            ctx.stroke();

            // ID Card Name, Role & Accent Stripe
            const textColor = lum(cfg.cardColor || "#14161D") > 0.55 ? "#141418" : "#F5F3EF";
            const subColor = lum(cfg.cardColor || "#14161D") > 0.55 ? "rgba(20,20,24,0.62)" : "rgba(245,243,239,0.65)";
            ctx.textAlign = "center";
            ctx.fillStyle = textColor;
            ctx.font = `700 ${Math.round(18 * s)}px "Segoe UI", Inter, sans-serif`;
            ctx.fillText((cfg.name || "Mohan").slice(0, 18), ix + iw / 2, py + ph + 28 * s);
            ctx.fillStyle = subColor;
            ctx.font = `500 ${Math.round(11 * s)}px "Segoe UI", Inter, sans-serif`;
            ctx.fillText((cfg.role || "3D Developer").slice(0, 26), ix + iw / 2, py + ph + 46 * s);

            // Signature green horizontal ID bar (straight from the sketch!)
            const barW = iw * 0.52, barH = 4 * s;
            ctx.fillStyle = cfg.strapColor;
            rr(ix + (iw - barW) / 2, py + ph + 60 * s, barW, barH, 3 * s);
            ctx.fill();

            ctx.fillStyle = subColor;
            ctx.font = `600 ${Math.round(9.5 * s)}px monospace`;
            ctx.fillText(cfg.badgeId || "ID · 0421", ix + iw / 2, iy + ih - 14 * s);
            ctx.restore();

            // Sleeve holes, slot rim & weld line
            ctx.lineWidth = 1.4 * s;
            ctx.strokeStyle = ADV.borderColor;
            for (const hx of [-holeX, holeX]) { ctx.beginPath(); ctx.arc(hx, 0, holeR, 0, Math.PI * 2); ctx.stroke(); }
            rr(-30 * s, -6.5 * s, 60 * s, 13 * s, 6.5 * s); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(left + 3 * s, top + 48 * s); ctx.lineTo(-left - 3 * s, top + 48 * s); ctx.stroke();

            // Specular gloss band
            const gl = ADV.gloss / 100;
            const sp = 0.35 + Math.sin(ang) * 1.1 + over * ((ptrX - P.x) / Math.max(1, W)) * 0.6;
            if (sp > -0.15 && sp < 1.15) {
                const bg = ctx.createLinearGradient(left, top, -left, top + G.hH);
                bg.addColorStop(clamp(sp - 0.14), "rgba(255,255,255,0)");
                bg.addColorStop(clamp(sp), `rgba(255,255,255,${0.42 * gl})`);
                bg.addColorStop(clamp(sp + 0.14), "rgba(255,255,255,0)");
                ctx.fillStyle = bg;
                sleevePath();
                ctx.fill("evenodd");
            }

            ctx.lineWidth = 2 * s;
            ctx.strokeStyle = ADV.borderColor;
            rr(left, top, G.hW, G.hH, r);
            ctx.stroke();
            ctx.restore();
        }

        function draw(G) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, W, H);
            const s = G.s, P = pts[iP], B = pts[iB];
            const ang = Math.atan2(B.y - P.y, B.x - P.x) - Math.PI / 2;
            const left = leftIdx.map((i) => pts[i]);
            const right = rightIdx.map((i) => pts[i]);
            const strapW = ADV.strapWidth * s;
            const baseL = Math.atan2(G.jy - G.ay, G.spread);
            const baseR = Math.atan2(G.jy - G.ay, -G.spread);

            // Soft card shadow
            ctx.save();
            ctx.shadowColor = "rgba(0,0,0,0.48)";
            ctx.shadowBlur = ADV.shadowBlur * s * dpr;
            ctx.shadowOffsetX = ADV.shadowX * s * dpr;
            ctx.shadowOffsetY = ADV.shadowY * s * dpr;
            ctx.translate(P.x, P.y);
            ctx.rotate(ang);
            ctx.fillStyle = "rgba(0,0,0,0.35)";
            rr(-G.hW / 2, -G.slotY, G.hW, G.hH, ADV.holderRadius * s);
            ctx.fill();
            ctx.restore();

            drawStraps(left, right, baseL, baseR, strapW, cfg.strapColor, ADV.strapSheen / 100, G.segL);
            drawClip(G, ang, false);
            drawCard(G, ang);
            drawClip(G, ang, true);
        }

        function resize() {
            const w = root.offsetWidth || 360;
            const h = root.offsetHeight || 680;
            const changed = w !== W || h !== H;
            W = w; H = h;
            dpr = Math.min(2, window.devicePixelRatio || 1);
            canvas.width = Math.round(W * dpr);
            canvas.height = Math.round(H * dpr);
            if (changed || !ready) { settle(); ready = true; }
            draw(geom());
        }

        function hitCard(x, y) {
            const G = geom(), P = pts[iP], B = pts[iB];
            const len = Math.hypot(B.x - P.x, B.y - P.y) || 1;
            const ux = (B.x - P.x) / len, uy = (B.y - P.y) / len;
            const dx = x - P.x, dy = y - P.y;
            const lx = dx * uy - dy * ux, ly = dx * ux + dy * uy;
            if (Math.abs(lx) <= G.hW / 2 + 12 && ly >= -G.slotY - 12 && ly <= G.stick + 12) {
                return { t: clamp(ly / G.stick, 0.02, 1), lx };
            }
            return null;
        }

        const local = (clientX, clientY) => {
            const r = root.getBoundingClientRect();
            return [clientX - r.left, clientY - r.top, clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom];
        };

        root.addEventListener("pointerdown", (e) => {
            const [x, y] = local(e.clientX, e.clientY);
            const hit = hitCard(x, y);
            if (!hit) return;
            userDrag = { t: hit.t, lx: hit.lx, tx: x, ty: y };
            try { root.setPointerCapture(e.pointerId); } catch {}
            root.style.cursor = "grabbing";
            e.preventDefault();
        });
        root.addEventListener("pointermove", (e) => {
            const [x, y] = local(e.clientX, e.clientY);
            ptrX = x; ptrY = y; overTarget = 1;
            if (userDrag) { userDrag.tx = x; userDrag.ty = y; return; }
            root.style.cursor = hitCard(x, y) ? "grab" : "default";
        });
        root.addEventListener("pointerleave", () => { if (!userDrag) overTarget = 0; });
        const endDrag = () => { userDrag = null; root.style.cursor = "default"; };
        window.addEventListener("pointerup", endDrag);
        window.addEventListener("pointercancel", endDrag);

        const ro = new ResizeObserver(resize);
        ro.observe(root);
        resize();

        function tick(dt) {
            if (!ready) return;
            const G = geom();
            over += (overTarget - over) * (1 - Math.exp(-dt * 6));
            acc += dt * (Math.max(0, cfg.lanyardSpeed) / 50);
            let k = 0;
            while (acc >= SUB && k < 24) {
                step(SUB, G, false);
                acc -= SUB;
                k++;
            }
            if (k >= 24) acc = 0;
            draw(G);
        }

        return {
            tick,
            setBadgeSrc,
            nudge() { pts[iB].px -= 3.6; },
            setVirtualPointer(clientX, clientY, active) {
                const [x, y, inside] = local(clientX, clientY);
                if (active && inside) { ptrX = x; ptrY = y; overTarget = 1; }
                else if (!userDrag) { overTarget = 0; }
            },
        };
    }

    // ── Boot all 3 integrated widgets + single unified rAF loop ────────
    syncProfileUI();
    const statusApi = initStatusDotPicker();
    const bookshelfApi = initBookshelf();
    const lanyardApi = initSwingingLanyard();

    let lastNow = -1;
    function loop(now) {
        requestAnimationFrame(loop);
        if (paused) { lastNow = -1; return; }
        const dt = lastNow < 0 ? 0.016 : Math.min((now - lastNow) / 1000, 1 / 20);
        lastNow = now;
        statusApi.tick(dt);
        bookshelfApi.tick(dt);
        lanyardApi.tick(dt);
    }
    requestAnimationFrame(loop);

    // ── Direct ID Badge photo upload & drag-drop support ───────────────
    const badgeInput = document.getElementById("badge-file-input");
    if (badgeInput) {
        badgeInput.addEventListener("change", (e) => {
            const f = e.target.files && e.target.files[0];
            if (!f) return;
            const r = new FileReader();
            r.onload = () => {
                cfg.badgeImage = String(r.result || "");
                lanyardApi.setBadgeSrc(cfg.badgeImage);
                lanyardApi.nudge();
            };
            r.readAsDataURL(f);
        });
    }
    const lanyardCol = document.getElementById("sec-badge");
    if (lanyardCol) {
        lanyardCol.addEventListener("dragover", (e) => { e.preventDefault(); });
        lanyardCol.addEventListener("drop", (e) => {
            e.preventDefault();
            const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
            if (!f || !f.type.startsWith("image/")) return;
            const r = new FileReader();
            r.onload = () => {
                cfg.badgeImage = String(r.result || "");
                lanyardApi.setBadgeSrc(cfg.badgeImage);
                lanyardApi.nudge();
            };
            r.readAsDataURL(f);
        });
    }

    // ── Public Wallpaper / Studio API ──────────────────────────────────
    const api = {
        setConfig(patch) {
            deepMerge(cfg, patch);
            syncProfileUI();
            if (patch && "status" in patch) statusApi.setStatus(cfg.status);
            if (patch && "avatarImage" in patch) statusApi.setAvatarSrc(cfg.avatarImage);
            if (patch && "badgeImage" in patch) lanyardApi.setBadgeSrc(cfg.badgeImage);
        },
        setPointer(u, v, active) {
            const cx = u * window.innerWidth;
            const cy = v * window.innerHeight;
            statusApi.setVirtualPointer(cx, cy, active);
            bookshelfApi.setVirtualPointer(cx, cy, active);
            lanyardApi.setVirtualPointer(cx, cy, active);
        },
        setPaused(p) {
            paused = Boolean(p);
        },
        replay() {
            lanyardApi.nudge();
            bookshelfApi.nextBook();
        },
    };

    window.WallpaperAPI = api;
    window.PlushAPI = api;
})();
