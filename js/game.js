(function() {
    "use strict";
    var TAU = Math.PI * 2;

    function clamp(v, a, b) {
        return v < a ? a : v > b ? b : v;
    }

    function lerp(a, b, t) {
        return a + (b - a) * t;
    }

    function rand(a, b) {
        return a + Math.random() * (b - a);
    }

    function randi(a, b) {
        return Math.floor(rand(a, b + 1));
    }

    function pick(a) {
        return a[Math.floor(Math.random() * a.length)];
    }

    var CAM = 12,
        VIEW = 95;
    var canvas = document.getElementById("game");
    var ctx = canvas.getContext("2d");
    var hudEl = document.getElementById("hud");
    var menuEl = document.getElementById("menu");
    var pauseEl = document.getElementById("pauseOverlay");
    var overEl = document.getElementById("gameover");
    var scoreEl = document.getElementById("scoreVal");
    var coinEl = document.getElementById("coinVal");
    var distEl = document.getElementById("distVal");
    var floatersEl = document.getElementById("floaters");
    var swipeHintEl = document.getElementById("swipeHint");
    var menuBestEl = document.getElementById("menuBest");
    var goScoreEl = document.getElementById("goScore");
    var goDistEl = document.getElementById("goDist");
    var goCoinsEl = document.getElementById("goCoins");
    var goBestEl = document.getElementById("goBest");
    var newRecordEl = document.getElementById("newRecord");
    var badgeShield = document.getElementById("badgeShield");
    var badgeMagnet = document.getElementById("badgeMagnet");
    var badgeDouble = document.getElementById("badgeDouble");
    var magnetBar = document.getElementById("magnetBar");
    var doubleBar = document.getElementById("doubleBar");
    var coinChipEl = document.getElementById("coinBox");
    var muteBtns = document.querySelectorAll(".muteBtn");

    /* ==================== AUDIO ==================== */
    var AudioSys = {
        ctx: null,
        master: null,
        musicG: null,
        sfxG: null,
        noiseBuf: null,
        muted: (function() {
            try {
                return localStorage.getItem("nrr_mute") === "1";
            } catch (e) {
                return false;
            }
        })(),
        musicOn: false,
        step: 0,
        nextT: 0,
        ensure: function() {
            if (this.ctx) {
                if (this.ctx.state === "suspended") this.ctx.resume();
                return;
            }
            var AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            var c = this.ctx = new AC();
            this.master = c.createGain();
            this.master.gain.value = this.muted ? 0 : 0.9;
            this.master.connect(c.destination);
            this.musicG = c.createGain();
            this.musicG.gain.value = 0.34;
            this.musicG.connect(this.master);
            this.sfxG = c.createGain();
            this.sfxG.gain.value = 0.9;
            this.sfxG.connect(this.master);
            var len = c.sampleRate;
            var buf = c.createBuffer(1, len, c.sampleRate);
            var d = buf.getChannelData(0);
            for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
            this.noiseBuf = buf;
            var self = this;
            setInterval(function() {
                self.schedule();
            }, 40);
        },
        setMuted: function(m) {
            this.muted = m;
            try {
                localStorage.setItem("nrr_mute", m ? "1" : "0");
            } catch (e) {}
            if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.03);
        },
        toggleMute: function() {
            this.setMuted(!this.muted);
        },
        tone: function(freq, dur, type, vol, t, dest, slideTo) {
            if (!this.ctx || this.muted) return;
            var c = this.ctx,
                o = c.createOscillator(),
                g = c.createGain();
            o.type = type;
            o.frequency.setValueAtTime(freq, t);
            if (slideTo && slideTo > 0) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            o.connect(g);
            g.connect(dest || this.sfxG);
            o.start(t);
            o.stop(t + dur + 0.05);
        },
        noise: function(dur, vol, freq, type, t, q, dest) {
            if (!this.ctx || this.muted) return;
            var c = this.ctx,
                t0 = (t != null ? t : c.currentTime);
            var src = c.createBufferSource();
            src.buffer = this.noiseBuf;
            src.loop = true;
            var f = c.createBiquadFilter();
            f.type = type || "lowpass";
            f.frequency.value = freq || 800;
            f.Q.value = q || 0.7;
            var g = c.createGain();
            g.gain.setValueAtTime(vol, t0);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            src.connect(f);
            f.connect(g);
            g.connect(dest || this.sfxG);
            src.start(t0);
            src.stop(t0 + dur + 0.05);
        },
        coin: function() {
            if (!this.ctx || this.muted) return;
            var t = this.ctx.currentTime;
            this.tone(988, 0.07, "sine", 0.32, t);
            this.tone(1319, 0.13, "sine", 0.28, t + 0.06);
        },
        jump: function() {
            if (!this.ctx || this.muted) return;
            var t = this.ctx.currentTime;
            this.tone(280, 0.22, "sawtooth", 0.15, t, this.sfxG, 780);
            this.noise(0.16, 0.09, 2200, "highpass", t);
        },
        slide: function() {
            if (!this.ctx || this.muted) return;
            var t = this.ctx.currentTime;
            this.noise(0.22, 0.20, 480, "lowpass", t, 0.7);
            this.tone(160, 0.2, "sine", 0.16, t, this.sfxG, 70);
        },
        land: function() {
            if (!this.ctx || this.muted) return;
            var t = this.ctx.currentTime;
            this.tone(95, 0.09, "sine", 0.12, t, this.sfxG, 55);
        },
        crash: function() {
            if (!this.ctx || this.muted) return;
            var t = this.ctx.currentTime;
            this.noise(0.55, 0.5, 700, "lowpass", t, 0.6);
            this.noise(0.3, 0.28, 2400, "highpass", t);
            this.tone(130, 0.5, "sine", 0.45, t, this.sfxG, 32);
        },
        power: function() {
            if (!this.ctx || this.muted) return;
            var t = this.ctx.currentTime;
            var ns = [523, 659, 784, 1047];
            for (var i = 0; i < ns.length; i++) this.tone(ns[i], 0.12, "square", 0.13, t + i * 0.07);
        },
        shieldHit: function() {
            if (!this.ctx || this.muted) return;
            var t = this.ctx.currentTime;
            this.tone(1175, 0.09, "square", 0.2, t);
            this.tone(880, 0.16, "triangle", 0.22, t + 0.05);
            this.noise(0.2, 0.14, 3200, "highpass", t);
        },
        whoosh: function() {
            if (!this.ctx || this.muted) return;
            var t = this.ctx.currentTime;
            this.noise(0.7, 0.28, 900, "bandpass", t, 1.4);
        },
        ui: function() {
            if (!this.ctx || this.muted) return;
            var t = this.ctx.currentTime;
            this.tone(660, 0.06, "square", 0.11, t);
        },
        jingle: function() {
            if (!this.ctx || this.muted) return;
            var t = this.ctx.currentTime;
            var seq = [
                [659, 0],
                [523, 0.16],
                [392, 0.32],
                [330, 0.48]
            ];
            for (var i = 0; i < seq.length; i++) this.tone(seq[i][0], 0.22, "square", 0.15, t + seq[i][1]);
        },
        startMusic: function() {
            if (!this.ctx) return;
            this.step = 0;
            this.nextT = this.ctx.currentTime + 0.1;
            this.musicOn = true;
            if (this.musicG) this.musicG.gain.setTargetAtTime(0.34, this.ctx.currentTime, 0.05);
        },
        stopMusic: function() {
            this.musicOn = false;
        },
        duck: function(on) {
            if (!this.ctx || !this.musicG) return;
            this.musicG.gain.setTargetAtTime(on ? 0.11 : 0.34, this.ctx.currentTime, 0.08);
        },
        schedule: function() {
            if (!this.ctx || !this.musicOn) return;
            var c = this.ctx;
            while (this.nextT < c.currentTime + 0.18) {
                this.playStep(this.step, this.nextT);
                this.step = (this.step + 1) % 64;
                this.nextT += 60 / 118 / 2;
            }
        },
        playStep: function(step, t) {
            var bar = Math.floor(step / 8) % 4,
                s = step % 8;
            var roots = [45, 41, 48, 43],
                chords = [
                    [57, 60, 64],
                    [53, 57, 60],
                    [60, 64, 67],
                    [55, 59, 62]
                ];
            var root = roots[bar],
                chord = chords[bar];
            var F = function(m) {
                return 440 * Math.pow(2, (m - 69) / 12);
            };
            if (s === 0 || s === 4) this.tone(150, 0.13, "sine", 0.5, t, this.musicG, 42);
            if (s % 2 === 1) this.noise(0.045, 0.09, 7000, "highpass", t, 0.8, this.musicG);
            if (s === 4) this.noise(0.12, 0.18, 1800, "bandpass", t, 1.1, this.musicG);
            if (s === 0 || s === 3 || s === 6) this.tone(F(root), 0.24, "triangle", 0.38, t, this.musicG);
            if (s === 0) this.tone(F(root) / 2, 0.5, "sawtooth", 0.15, t, this.musicG);
            var arp = [chord[2], chord[1], chord[2], chord[0]];
            this.tone(F(arp[s % 4] + 12), 0.13, "square", 0.05, t, this.musicG);
        }
    };

    /* ==================== STATE ==================== */
    var S = {
        mode: "menu",
        dist: 0,
        speed: 13,
        score: 0,
        coins: 0,
        best: 0,
        entities: [],
        particles: [],
        shake: 0,
        flashRed: 0,
        flashCyan: 0,
        shield: false,
        magnetT: 0,
        doubleT: 0,
        spawnDist: 0,
        nextGap: 40,
        time: 0,
        crashT: 0,
        newBest: false,
        nextMile: 300,
        hintShown: false
    };
    try {
        S.best = parseInt(localStorage.getItem("nrr_best") || "0", 10) || 0;
    } catch (e) {}
    var P = {
        x: 0,
        lane: 0,
        y: 0,
        vy: 0,
        sliding: false,
        slideT: 0,
        runPhase: 0,
        ghosts: [],
        alive: true
    };

    function reset() {
        S.dist = 0;
        S.score = 0;
        S.coins = 0;
        S.speed = 13;
        S.entities = [];
        S.particles = [];
        S.shake = 0;
        S.flashRed = 0;
        S.flashCyan = 0;
        S.shield = false;
        S.magnetT = 0;
        S.doubleT = 0;
        S.spawnDist = 0;
        S.nextGap = 42;
        S.time = 0;
        S.crashT = 0;
        S.newBest = false;
        S.nextMile = 300;
        P.x = 0;
        P.lane = 0;
        P.y = 0;
        P.vy = 0;
        P.sliding = false;
        P.slideT = 0;
        P.runPhase = 0;
        P.ghosts = [];
        P.alive = true;
    }

    /* ==================== LAYOUT ==================== */
    var W = 0,
        H = 0,
        DPR = 1,
        cx = 0,
        horizonY = 0,
        groundY = 0,
        laneGap = 0,
        trackHalfW = 0,
        PXM = 84;
    var skyCache = null,
        vignetteCache = null;
    var cityTotal = 2600,
        farB = [],
        midB = [];
    var stars = [],
        clouds = [];
    for (var si = 0; si < 90; si++) stars.push({
        x: Math.random(),
        y: Math.random() * 0.55,
        s: rand(0.6, 1.8),
        p: rand(0, TAU),
        v: rand(1.4, 4.2)
    });
    for (var cl = 0; cl < 5; cl++) clouds.push({
        x: Math.random(),
        y: rand(0.05, 0.20),
        s: rand(0.75, 1.6),
        sp: rand(0.004, 0.011)
    });
    /* negative-z perspective so passed obstacles sweep past */
    var scaleAt = function(z) {
        return CAM / (CAM + Math.max(z, -2.2));
    };
    var groundYAt = function(z) {
        return horizonY + (groundY - horizonY) * scaleAt(z);
    };
    var xAt = function(laneX, z) {
        return cx + laneX * laneGap * scaleAt(z);
    };

    function genWins(w, h, p) {
        var wins = [];
        var cols = clamp(Math.floor(w / 20), 3, 7);
        var rows = Math.floor(h / 30);
        for (var i = 0; i < cols; i++)
            for (var j = 0; j < rows; j++)
                if (Math.random() < p) wins.push({
                    dx: 6 + i * (w - 12) / cols,
                    dy: 8 + j * (h - 16) / rows,
                    warm: Math.random() < 0.62
                });
        return wins;
    }

    function buildCity() {
        cityTotal = Math.max(2400, W + 400);
        farB = [];
        var x = 0;
        while (x < cityTotal) {
            var w = rand(60, 140),
                h = rand(0.09, 0.18) * H; /* shorter skyline so the sun reads clearly */
            farB.push({
                x: x,
                w: w,
                h: h,
                win: genWins(w, h, 0.30),
                ant: false
            });
            x += w + rand(10, 36);
        }
        midB = [];
        x = -60;
        while (x < cityTotal) {
            var w2 = rand(70, 150),
                h2 = rand(0.12, 0.24) * H;
            midB.push({
                x: x,
                w: w2,
                h: h2,
                ant: Math.random() < 0.45,
                win: genWins(w2, h2, 0.40)
            });
            x += w2 + rand(12, 42);
        }
    }

    function buildSkyCache() {
        skyCache = document.createElement("canvas");
        skyCache.width = Math.max(2, Math.round(W * DPR));
        skyCache.height = Math.max(2, Math.round((horizonY + 4) * DPR));
        var c = skyCache.getContext("2d");
        c.setTransform(DPR, 0, 0, DPR, 0, 0);
        var g = c.createLinearGradient(0, 0, 0, horizonY + 4);
        g.addColorStop(0, "#070417");
        g.addColorStop(0.45, "#1c0f3d");
        g.addColorStop(0.75, "#4a1d5e");
        g.addColorStop(1, "#a33b63");
        c.fillStyle = g;
        c.fillRect(0, 0, W, horizonY + 4);
        /* centered synthwave sun with a warm halo — heading is straight at the sun */
        var sunX = cx,
            sunY = horizonY - H * 0.05,
            r = H * 0.17;
        var rg = c.createRadialGradient(sunX, sunY, r * 0.15, sunX, sunY, r * 2.4);
        rg.addColorStop(0, "rgba(255,170,90,0.55)");
        rg.addColorStop(0.45, "rgba(255,110,120,0.25)");
        rg.addColorStop(1, "rgba(255,90,140,0)");
        c.fillStyle = rg;
        c.fillRect(0, 0, W, horizonY + 4);
        var sg = c.createLinearGradient(0, sunY - r, 0, sunY + r);
        sg.addColorStop(0, "#ffd76a");
        sg.addColorStop(0.55, "#ff8e53");
        sg.addColorStop(1, "#ff3d7f");
        c.fillStyle = sg;
        c.beginPath();
        c.arc(sunX, sunY, r, 0, TAU);
        c.fill();
        c.save();
        c.beginPath();
        c.arc(sunX, sunY, r, 0, TAU);
        c.clip();
        c.fillStyle = "rgba(23,6,38,0.92)";
        var sy = sunY + r * 0.10,
            th = Math.max(2, r * 0.055);
        while (sy < sunY + r) {
            c.fillRect(sunX - r, sy, r * 2, th);
            sy += th * 3.4;
            th *= 1.5;
        }
        c.restore();
        c.fillStyle = "rgba(255,140,90,0.55)";
        c.fillRect(0, horizonY - 1.5, W, 3);
    }

    function buildVignette() {
        vignetteCache = document.createElement("canvas");
        vignetteCache.width = Math.max(2, Math.round(W * DPR));
        vignetteCache.height = Math.max(2, Math.round(H * DPR));
        var c = vignetteCache.getContext("2d");
        c.setTransform(DPR, 0, 0, DPR, 0, 0);
        var g = c.createRadialGradient(cx, H * 0.55, Math.min(W, H) * 0.42, cx, H * 0.55, Math.max(W, H) * 0.78);
        g.addColorStop(0, "rgba(4,2,12,0)");
        g.addColorStop(1, "rgba(4,2,12,0.62)");
        c.fillStyle = g;
        c.fillRect(0, 0, W, H);
    }

    function resize() {
        DPR = Math.min(window.devicePixelRatio || 1, 2);
        W = window.innerWidth;
        H = window.innerHeight;
        cx = W / 2; /* locked center: the heading never drifts sideways */
        canvas.width = Math.round(W * DPR);
        canvas.height = Math.round(H * DPR);
        canvas.style.width = W + "px";
        canvas.style.height = H + "px";
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        horizonY = H * 0.30;
        groundY = H * 0.80;
        laneGap = Math.min(W * 0.155, 185);
        trackHalfW = laneGap * 1.72;
        PXM = Math.max(56, H * 0.098);
        buildSkyCache();
        buildVignette();
        buildCity();
    }

    function rr(x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    /* ==================== SPRITES & PARTICLES ==================== */
    var SPR = {};

    function makeSprites() {
        var coin = document.createElement("canvas");
        coin.width = 72;
        coin.height = 72;
        var c = coin.getContext("2d");
        var g = c.createRadialGradient(36, 36, 6, 36, 36, 34);
        g.addColorStop(0, "rgba(255,215,110,0.55)");
        g.addColorStop(1, "rgba(255,215,110,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, 72, 72);
        c.fillStyle = "#b8860b";
        c.beginPath();
        c.arc(36, 36, 19, 0, TAU);
        c.fill();
        c.fillStyle = "#ffd76a";
        c.beginPath();
        c.arc(36, 36, 16.5, 0, TAU);
        c.fill();
        c.fillStyle = "#ffe9a8";
        c.beginPath();
        c.arc(36, 36, 12, 0, TAU);
        c.fill();
        c.fillStyle = "#d89b1d";
        c.beginPath();
        c.moveTo(36, 26);
        c.lineTo(40, 32.5);
        c.lineTo(47, 36);
        c.lineTo(40, 39.5);
        c.lineTo(36, 46);
        c.lineTo(32, 39.5);
        c.lineTo(25, 36);
        c.lineTo(32, 32.5);
        c.closePath();
        c.fill();
        SPR.coin = coin;
    }

    function addP(p) {
        if (S.particles.length < 380) S.particles.push(p);
    }

    function burst(x, y, colors, n, spd, grav, size, life) {
        for (var i = 0; i < n; i++) {
            var a = rand(0, TAU),
                v = rand(spd * 0.35, spd);
            addP({
                type: "dot",
                x: x,
                y: y,
                vx: Math.cos(a) * v,
                vy: Math.sin(a) * v - rand(40, 160),
                g: grav,
                life: rand(life * 0.6, life),
                max: life,
                size: rand(size * 0.6, size * 1.4),
                color: pick(colors)
            });
        }
    }

    function smokeP(x, y, n, col) {
        for (var i = 0; i < n; i++) addP({
            type: "smoke",
            x: x + rand(-14, 14),
            y: y + rand(-10, 10),
            vx: rand(-30, 30),
            vy: rand(-70, -25),
            g: -40,
            life: rand(0.5, 1.1),
            max: 1.1,
            size: rand(10, 22),
            color: col || "rgba(160,160,190,0.35)"
        });
    }

    function debrisP(x, y, n) {
        for (var i = 0; i < n; i++) addP({
            type: "debris",
            x: x,
            y: y,
            vx: rand(-260, 260),
            vy: rand(-380, -80),
            g: 760,
            life: rand(0.5, 0.95),
            max: 0.95,
            size: rand(4, 10),
            color: pick(["#ff8e53", "#ffd76a", "#ff3d7f", "#fff"]),
            rot: rand(0, TAU),
            vr: rand(-9, 9)
        });
    }

    function ringP(x, y, color) {
        addP({
            type: "ring",
            x: x,
            y: y,
            vx: 0,
            vy: 0,
            g: 0,
            life: 0.45,
            max: 0.45,
            size: 6,
            color: color
        });
    }

    function sparkle(x, y) {
        burst(x, y, ["#ffd76a", "#ffe9a8", "#fff"], 10, 210, 520, 3.4, 0.5);
    }

    function dust(x, y) {
        smokeP(x, y - 2, 5, "rgba(150,150,180,0.28)");
    }

    function explosion(x, y) {
        burst(x, y - 30, ["#ffd76a", "#ff8e53", "#ff3d7f", "#fff"], 26, 380, 620, 5, 0.75);
        smokeP(x, y - 20, 10);
        debrisP(x, y - 24, 10);
        ringP(x, y - 30, "#ffd76a");
    }

    function updateParticles(dt) {
        for (var i = S.particles.length - 1; i >= 0; i--) {
            var p = S.particles[i];
            p.life -= dt;
            if (p.life <= 0) {
                S.particles.splice(i, 1);
                continue;
            }
            p.vy += (p.g || 0) * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.vr) p.rot += p.vr * dt;
        }
    }

    /* ==================== SPAWNING ==================== */
    function nextGapMeters() {
        var d = clamp(S.dist / 1600, 0, 1);
        return rand(26, 40) - d * 14 + rand(0, 6);
    }

    function spawnPattern() {
        var d = clamp(S.dist / 1600, 0, 1);
        var r = Math.random();
        if (r < 0.24) spawnCoinArc();
        else if (r < 0.42) spawnLow(d);
        else if (r < 0.55) spawnHigh();
        else if (r < 0.70 && d > 0.12) spawnTrain();
        else if (r < 0.82 && d > 0.20) spawnGap();
        else if (r < 0.90 && d > 0.05) spawnPower();
        else spawnCoinArc();
    }

    function spawnCoinArc() {
        var lane = randi(-1, 1),
            n = 5,
            arc = Math.random() < 0.5,
            z0 = VIEW + rand(4, 30);
        for (var i = 0; i < n; i++) {
            var h = arc ? 1.05 + 1.35 * Math.sin(Math.PI * i / (n - 1)) : 1.05;
            S.entities.push({
                type: "coin",
                lane: lane,
                z: z0 + i * 2.0,
                h: h,
                ph: rand(0, TAU)
            });
        }
    }

    function spawnLow(d) {
        var lane = randi(-1, 1),
            type = Math.random() < 0.55 ? "hurdle" : "car";
        S.entities.push({
            type: type,
            lane: lane,
            z: VIEW + rand(0, 15),
            len: type === "car" ? 2.4 : 0.8,
            clearance: type === "car" ? 0.85 : 0.74,
            ph: rand(0, TAU)
        });
        if (d > 0.3 && Math.random() < 0.4) {
            var lane2 = randi(-1, 1);
            if (lane2 === lane) lane2 = (lane + 2) % 3 - 1;
            S.entities.push({
                type: Math.random() < 0.5 ? "hurdle" : "car",
                lane: lane2,
                z: VIEW + rand(0, 15),
                len: 0.8,
                clearance: 0.74,
                ph: rand(0, TAU)
            });
        }
    }

    function spawnHigh() {
        S.entities.push({
            type: "sign",
            lane: 0,
            z: VIEW + rand(0, 15),
            len: 0.8,
            ph: rand(0, TAU)
        });
    }

    function spawnTrain() {
        var safeLane = randi(-1, 1);
        S.entities.push({
            type: "train",
            lane: 0,
            z: VIEW + rand(0, 12),
            len: rand(12, 17),
            safeLane: safeLane,
            ph: 0,
            smokeT: 0
        });
    }

    function spawnGap() {
        var len = Math.min(S.speed * 0.24 + 1.0, 8.5);
        S.entities.push({
            type: "gap",
            lane: 0,
            z: VIEW + rand(0, 10),
            len: len,
            ph: rand(0, TAU)
        });
    }

    function spawnPower() {
        var lane = randi(-1, 1);
        S.entities.push({
            type: "power",
            power: pick(["shield", "magnet", "double"]),
            lane: lane,
            z: VIEW + rand(0, 10),
            h: 1.0,
            ph: rand(0, TAU)
        });
    }

    function applyPower(e) {
        if (e.power === "shield") {
            S.shield = true;
            showFloat("SHIELD ON", "#4dffe0");
        } else if (e.power === "magnet") {
            S.magnetT = 7;
            showFloat("MAGNET!", "#7bd8ff");
        } else {
            S.doubleT = 8;
            showFloat("2x COINS!", "#ffe74c");
        }
        AudioSys.power();
    }

    function collect(e) {
        S.coins++;
        var pts = S.doubleT > 0 ? 50 : 25;
        S.score += pts;
        var sx = xAt(e.lane, e.z),
            sy = groundYAt(e.z) - e.h * PXM * scaleAt(e.z);
        sparkle(sx, sy);
        AudioSys.coin();
        coinPulse();
    }

    /* ==================== INPUT ==================== */
    var Input = {
        left: function() {
            if (P.lane > -1) {
                P.lane--;
                AudioSys.ui();
            }
        },
        right: function() {
            if (P.lane < 1) {
                P.lane++;
                AudioSys.ui();
            }
        },
        laneTo: function(l) {
            if (l !== P.lane) {
                P.lane = l;
                AudioSys.ui();
            }
        },
        jump: function() {
            if (S.mode !== "playing" || !P.alive || P.sliding || P.y > 0) return;
            P.vy = 8.6;
            AudioSys.jump();
        },
        slide: function() {
            if (S.mode !== "playing" || !P.alive || P.sliding || P.y > 0) return;
            P.sliding = true;
            P.slideT = 0.6;
            AudioSys.slide();
        }
    };

    /* ==================== CRASH / FLOW ==================== */
    function hitObstacle(obs) {
        if (S.shield) {
            S.shield = false;
            S.flashCyan = 1;
            S.shake = Math.max(S.shake, 10);
            S.score += 40;
            var sx = (obs.type === "train" || obs.type === "gap" || obs.type === "sign") ? cx : xAt(obs.lane, obs.z);
            var sy = (obs.type === "gap") ? groundY - 10 : groundY - 60;
            explosion(sx, sy);
            AudioSys.shieldHit();
            showFloat("BLOCKED +40", "#4dffe0");
            obs.done = true;
            return;
        }
        crash();
    }

    function crash() {
        S.mode = "crashing";
        S.crashT = 0;
        S.shake = 26;
        S.flashRed = 1;
        P.alive = false;
        AudioSys.stopMusic();
        AudioSys.crash();
        explosion(xAt(P.x, 0), groundY);
    }

    function finishCrash() {
        var sc = Math.floor(S.score);
        S.newBest = sc > S.best;
        if (S.newBest) {
            S.best = sc;
            try {
                localStorage.setItem("nrr_best", String(sc));
            } catch (e) {}
        }
        goScoreEl.textContent = sc;
        goDistEl.textContent = Math.floor(S.dist) + "m";
        goCoinsEl.textContent = S.coins;
        goBestEl.textContent = S.best;
        if (S.newBest) newRecordEl.classList.remove("hidden");
        else newRecordEl.classList.add("hidden");
        menuBestEl.textContent = S.best;
        modeShow("over");
        S.mode = "gameover";
        AudioSys.jingle();
    }

    /* ==================== UPDATE ==================== */
    function step(dt) {
        S.time += dt;
        for (var ci = 0; ci < clouds.length; ci++) {
            var c = clouds[ci];
            c.x += c.sp * dt;
            if (c.x > 1.2) c.x = -0.2;
        }
        if (S.mode === "menu") {
            S.dist += 7 * dt;
            P.runPhase += dt * 11;
            updateParticles(dt);
            return;
        }
        if (S.mode === "paused" || S.mode === "gameover") return;
        if (S.mode === "crashing") {
            S.crashT += dt;
            S.shake = Math.max(0, 24 * (1 - S.crashT * 1.1));
            updateParticles(dt);
            if (S.crashT >= 1.0) finishCrash();
            return;
        }
        S.speed = Math.min(13 + S.dist * 0.011, 34);
        S.dist += S.speed * dt;
        S.score += S.speed * dt;
        S.spawnDist += S.speed * dt;
        if (S.spawnDist >= S.nextGap) {
            spawnPattern();
            S.spawnDist = 0;
            S.nextGap = nextGapMeters();
        }
        if (S.dist >= S.nextMile) {
            showFloat("SPEED UP!", "#19f0e6");
            S.nextMile += 300;
            if (S.nextMile > 3000) S.nextMile = S.dist + 400;
        }
        if (S.magnetT > 0) S.magnetT -= dt;
        if (S.doubleT > 0) S.doubleT -= dt;
        P.runPhase += dt * (9 + S.speed * 0.85);
        if (P.sliding) {
            P.slideT -= dt;
            if (P.slideT <= 0) P.sliding = false;
        }
        if (P.y > 0 || P.vy > 0) {
            P.vy -= 26 * dt;
            P.y += P.vy * dt;
            if (P.y <= 0) {
                P.y = 0;
                P.vy = 0;
                dust(xAt(P.x, 0), groundY);
                AudioSys.land();
            }
        }
        P.x += (P.lane - P.x) * Math.min(1, dt * 11);
        if (S.speed > 19 || S.doubleT > 0) P.ghosts.push({
            x: P.x,
            y: P.y,
            life: 0.30,
            slide: P.sliding
        });
        for (var gi = P.ghosts.length - 1; gi >= 0; gi--) {
            P.ghosts[gi].life -= dt;
            if (P.ghosts[gi].life <= 0) P.ghosts.splice(gi, 1);
        }
        if (P.ghosts.length > 14) P.ghosts.splice(0, P.ghosts.length - 14);
        var speed = S.speed;
        for (var i = S.entities.length - 1; i >= 0; i--) {
            var e = S.entities[i];
            e.z -= speed * dt;
            e.ph = (e.ph || 0) + dt;
            if (e.type === "coin") {
                if (S.magnetT > 0 && e.z < 11 && e.z > -2 && Math.abs(e.lane - P.x) < 2.6) {
                    e.lane += (P.lane - e.lane) * Math.min(1, dt * 9);
                    e.h += ((P.y + 1.0) - e.h) * Math.min(1, dt * 9);
                }
                if (Math.abs(e.z) < 1.5 && Math.abs(e.lane - P.x) < 0.55 && Math.abs(e.h - (P.y + 1.0)) < 0.85) {
                    collect(e);
                    S.entities.splice(i, 1);
                    continue;
                }
            } else if (e.type === "power") {
                if (Math.abs(e.z) < 1.5 && Math.abs(e.lane - P.x) < 0.6) {
                    applyPower(e);
                    S.entities.splice(i, 1);
                    continue;
                }
            } else if (e.type === "train") {
                if (!e.wooshed && e.z < 2) {
                    e.wooshed = true;
                    AudioSys.whoosh();
                }
                if (e.z > 0.5) {
                    e.smokeT = (e.smokeT || 0) + dt;
                    if (e.smokeT > 0.14 && e.z < VIEW) {
                        e.smokeT = 0;
                        var sx = xAt(pick([-1.5, 1.5]), e.z);
                        smokeP(sx, groundYAt(e.z) - 2.4 * PXM * scaleAt(e.z), 1, "rgba(150,150,190,0.25)");
                    }
                }
            }
            if (e.done) {
                S.entities.splice(i, 1);
                continue;
            }
            var len = (e.len != null) ? e.len : 0.8;
            if (e.z + len < -0.7) {
                S.entities.splice(i, 1);
                continue;
            }
        }
        for (var j = 0; j < S.entities.length; j++) {
            var o = S.entities[j];
            var len2 = (o.len != null) ? o.len : 0.8;
            if (!o.passed && o.z + len2 <= 0.0) {
                o.passed = true;
                if (o.type === "train") {
                    S.score += 60;
                    showFloat("CLEAN PASS +60", "#ffd76a");
                } else if (o.type === "gap") {
                    S.score += 20;
                } else {
                    S.score += 15;
                }
            }
            var inZ = o.z < 0.95 && o.z + len2 > -1.2;
            if (!inZ) continue;
            if (o.type === "coin" || o.type === "power") continue;
            var laneOv;
            if (o.type === "sign" || o.type === "gap" || o.type === "train") laneOv = true;
            else laneOv = Math.abs(o.lane - P.x) < 0.62;
            if (!laneOv) continue;
            if (o.type === "hurdle" || o.type === "car") {
                if (P.y < o.clearance) {
                    hitObstacle(o);
                    if (S.mode !== "playing") return;
                }
            } else if (o.type === "sign") {
                if (!P.sliding) {
                    hitObstacle(o);
                    if (S.mode !== "playing") return;
                }
            } else if (o.type === "gap") {
                if (o.z < 0.15 && o.z + len2 > -0.15 && P.y < 0.22) {
                    hitObstacle(o);
                    if (S.mode !== "playing") return;
                }
            } else if (o.type === "train") {
                if (Math.abs(P.x - o.safeLane) > 0.5) {
                    hitObstacle(o);
                    if (S.mode !== "playing") return;
                }
            }
        }
        for (var k = S.entities.length - 1; k >= 0; k--) {
            if (S.entities[k].done) S.entities.splice(k, 1);
        }
        updateParticles(dt);
        S.shake *= Math.exp(-6 * dt);
        S.flashRed = Math.max(0, S.flashRed - dt * 2.4);
        S.flashCyan = Math.max(0, S.flashCyan - dt * 2.4);
        updateHUD();
    }

    /* ==================== RENDER ==================== */
    function drawSky() {
        ctx.drawImage(skyCache, 0, 0, W, horizonY + 4);
        for (var i = 0; i < stars.length; i++) {
            var st = stars[i];
            var a = 0.35 + 0.65 * Math.abs(Math.sin(S.time * st.v + st.p));
            ctx.fillStyle = "rgba(255,255,255," + (a * 0.85).toFixed(3) + ")";
            ctx.fillRect(st.x * W, st.y * horizonY * 0.9, st.s, st.s);
        }
        ctx.fillStyle = "rgba(190,140,220,0.13)";
        for (var i2 = 0; i2 < clouds.length; i2++) {
            var c = clouds[i2];
            var cy = c.y * H,
                cw = 130 * c.s,
                chh = 26 * c.s;
            var px2 = (c.x * (W * 1.3) - W * 0.15);
            ctx.beginPath();
            ctx.ellipse(px2, cy, cw, chh, 0, 0, TAU);
            ctx.ellipse(px2 + cw * 0.55, cy + 6, cw * 0.55, chh * 0.75, 0, 0, TAU);
            ctx.ellipse(px2 - cw * 0.55, cy + 8, cw * 0.5, chh * 0.7, 0, 0, TAU);
            ctx.fill();
        }
    }

    function drawCityLayer(arr, color, baseY) {
        for (var i = 0; i < arr.length; i++) {
            var b = arr[i];
            if (b.x > W + 60) continue;
            ctx.fillStyle = color;
            ctx.fillRect(b.x, baseY - b.h, b.w, b.h);
            if (b.ant) {
                ctx.fillRect(b.x + b.w * 0.5 - 1, baseY - b.h - 18, 2, 18);
                if (Math.sin(S.time * 3 + b.x) > 0) {
                    ctx.fillStyle = "#ff4d6d";
                    ctx.fillRect(b.x + b.w * 0.5 - 2, baseY - b.h - 21, 4, 4);
                }
            }
            for (var j = 0; j < b.win.length; j++) {
                var wn = b.win[j];
                ctx.fillStyle = wn.warm ? "rgba(255,210,130,0.85)" : "rgba(140,220,255,0.75)";
                ctx.fillRect(b.x + wn.dx, baseY - b.h + wn.dy, 5, 7);
            }
        }
    }

    function drawPoles() {
        var spacing = 22,
            start = Math.floor(S.dist / spacing) * spacing;
        for (var wz = start; wz < S.dist + VIEW; wz += spacing) {
            var z = wz - S.dist;
            if (z < 2) continue;
            var s = scaleAt(z),
                gy = groundYAt(z),
                pxPer = PXM * s,
                ph = 4.6 * pxPer;
            for (var side = -1; side <= 1; side += 2) {
                var x = xAt(side * 2.05, z);
                ctx.strokeStyle = "#120c26";
                ctx.lineWidth = Math.max(1.5, 0.11 * pxPer);
                ctx.beginPath();
                ctx.moveTo(x, gy);
                ctx.lineTo(x, gy - ph);
                ctx.lineTo(x - side * 0.95 * pxPer, gy - ph);
                ctx.stroke();
                var lx = x - side * 0.95 * pxPer;
                var lc = side < 0 ? "#19f0e6" : "#ff4dd8";
                if (z < 40) {
                    ctx.save();
                    ctx.shadowColor = lc;
                    ctx.shadowBlur = 10;
                    ctx.fillStyle = lc;
                    ctx.beginPath();
                    ctx.arc(lx, gy - ph, Math.max(1.5, 0.10 * pxPer), 0, TAU);
                    ctx.fill();
                    ctx.restore();
                } else {
                    ctx.fillStyle = lc;
                    ctx.beginPath();
                    ctx.arc(lx, gy - ph, Math.max(1.5, 0.10 * pxPer), 0, TAU);
                    ctx.fill();
                }
            }
        }
    }

    function drawPitEdge(z) {
        if (z <= 0.05 || z >= 55) return;
        var scale = scaleAt(z),
            edgeY = groundYAt(z),
            edgeHalfWidth = trackHalfW * 1.86 * scale,
            edgeHeight = Math.max(2, 0.10 * PXM * scale),
            stripeHeight = Math.max(2, 0.06 * PXM * scale);
        ctx.fillStyle = "rgba(255,60,80,0.85)";
        ctx.fillRect(cx - edgeHalfWidth, edgeY - edgeHeight, edgeHalfWidth * 2, edgeHeight);
        var stripes = 10,
            stripeWidth = edgeHalfWidth * 2 / stripes;
        for (var i = 0; i < stripes; i++) {
            ctx.fillStyle = i % 2 ? "#151024" : "#ffd23d";
            ctx.fillRect(cx - edgeHalfWidth + i * stripeWidth, edgeY - edgeHeight - stripeHeight, stripeWidth * 0.6, stripeHeight);
        }
    }

    function drawPit(e) {
        var z0 = Math.max(e.z, 0.05),
            z1 = Math.min(e.z + e.len, VIEW);
        if (z1 <= z0) return;
        var y0 = groundYAt(z1),
            y1 = groundYAt(z0);
        var w0 = trackHalfW * 1.86 * scaleAt(z1),
            w1 = trackHalfW * 1.86 * scaleAt(z0);
        ctx.fillStyle = "#030108";
        ctx.beginPath();
        ctx.moveTo(cx - w0, y0);
        ctx.lineTo(cx + w0, y0);
        ctx.lineTo(cx + w1, y1);
        ctx.lineTo(cx - w1, y1);
        ctx.closePath();
        ctx.fill();
        drawPitEdge(e.z);
        drawPitEdge(e.z + e.len);
    }

    function drawTrack() {
        var y0 = groundYAt(VIEW),
            y1 = groundY + 4;
        var xL0 = xAt(-1.86, VIEW),
            xR0 = xAt(1.86, VIEW);
        var xL1 = xAt(-1.86, 0),
            xR1 = xAt(1.86, 0);
        var g = ctx.createLinearGradient(0, y0, 0, y1);
        g.addColorStop(0, "#2a1a44");
        g.addColorStop(1, "#120a22");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(xL0, y0);
        ctx.lineTo(xR0, y0);
        ctx.lineTo(xR1, y1);
        ctx.lineTo(xL1, y1);
        ctx.closePath();
        ctx.fill();
        /* FIXED: rungs scroll toward the viewer */
        var rungSpacing = 3.4;
        var rungOff = S.dist % rungSpacing;
        for (var z = 3 - rungOff; z < VIEW; z += rungSpacing) {
            if (z < 0.15) continue;
            var s = scaleAt(z),
                y = groundYAt(z),
                w = trackHalfW * 2 * s;
            var hgt = Math.max(1, 0.14 * PXM * s);
            ctx.fillStyle = "rgba(10,6,20," + (0.55 * clamp(1.3 - z / VIEW, 0.2, 1)).toFixed(3) + ")";
            ctx.fillRect(cx - w / 2, y - hgt / 2, w, hgt);
        }
        /* FIXED: rail dashes scroll toward the viewer */
        var dashSpacing = 5.5;
        var dashOff = S.dist % dashSpacing;
        for (var bi = 0; bi < 2; bi++) {
            var lx = bi === 0 ? -0.5 : 0.5;
            for (var z2 = 2 - dashOff; z2 < VIEW; z2 += dashSpacing) {
                if (z2 < 0.6) continue;
                var s1 = scaleAt(z2),
                    s2 = scaleAt(z2 + 2.6);
                var x1 = xAt(lx, z2),
                    yA = groundYAt(z2);
                var x2 = xAt(lx, z2 + 2.6),
                    yB = groundYAt(z2 + 2.6);
                ctx.strokeStyle = "rgba(160,150,220," + (0.34 * (1 - z2 / VIEW)).toFixed(3) + ")";
                ctx.lineWidth = Math.max(1, 3 * s1);
                ctx.beginPath();
                ctx.moveTo(x1, yA);
                ctx.lineTo(x2, yB);
                ctx.stroke();
            }
        }
        for (var side = -1; side <= 1; side += 2) {
            var col = side < 0 ? "#19f0e6" : "#ff4dd8";
            var xe0 = xAt(side * 1.72, VIEW),
                xe1 = xAt(side * 1.72, 0);
            var wTop = Math.max(0.8, 0.05 * PXM * scaleAt(VIEW)),
                wBot = Math.max(2, 0.09 * PXM);
            ctx.save();
            ctx.shadowColor = col;
            ctx.shadowBlur = 15;
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.moveTo(xe0 - wTop, groundYAt(VIEW));
            ctx.lineTo(xe0 + wTop, groundYAt(VIEW));
            ctx.lineTo(xe1 + wBot, groundY + 4);
            ctx.lineTo(xe1 - wBot, groundY + 4);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }
        for (var i = 0; i < S.entities.length; i++) {
            var e = S.entities[i];
            if (e.type === "gap") drawPit(e);
        }
    }

    function drawShadow(sx, sy, w, alpha) {
        ctx.fillStyle = "rgba(0,0,0," + alpha.toFixed(3) + ")";
        ctx.beginPath();
        ctx.ellipse(sx, sy, w, w * 0.30, 0, 0, TAU);
        ctx.fill();
    }

    function drawCoin(e) {
        var s = scaleAt(e.z),
            gy = groundYAt(e.z);
        var bob = Math.sin(e.ph * 3) * 0.07;
        var x = xAt(e.lane, e.z),
            y = gy - (e.h + bob) * PXM * s;
        drawShadow(x, gy + 2, 0.24 * PXM * s, 0.22);
        var r = 0.30 * PXM * s;
        var spin = Math.max(0.18, Math.abs(Math.cos(e.ph * 5.2)));
        ctx.drawImage(SPR.coin, x - r * spin, y - r, r * 2 * spin, r * 2);
    }

    function drawPower(e) {
        var s = scaleAt(e.z),
            gy = groundYAt(e.z);
        var bob = Math.sin(e.ph * 3.1) * 0.12;
        var x = xAt(e.lane, e.z),
            y = gy - (e.h + bob) * PXM * s;
        var r = 0.34 * PXM * s;
        var pulse = 1 + 0.12 * Math.sin(e.ph * 6);
        drawShadow(x, gy + 2, 0.3 * PXM * s, 0.25);
        ctx.save();
        ctx.shadowColor = e.power === "shield" ? "#4dffe0" : (e.power === "magnet" ? "#7bd8ff" : "#ffe74c");
        ctx.shadowBlur = 14;
        drawPowerIcon(e.power, x, y, r * 2 * pulse);
        ctx.restore();
    }

    function drawPowerIcon(type, x, y, size) {
        var r = size / 2;
        ctx.save();
        ctx.translate(x, y);
        if (type === "shield") {
            ctx.fillStyle = "#0e3b3a";
            ctx.strokeStyle = "#4dffe0";
            ctx.lineWidth = r * 0.12;
            ctx.beginPath();
            ctx.moveTo(0, -r);
            ctx.lineTo(r * 0.78, -r * 0.66);
            ctx.lineTo(r * 0.78, r * 0.28);
            ctx.quadraticCurveTo(r * 0.78, r * 0.8, 0, r);
            ctx.quadraticCurveTo(-r * 0.78, r * 0.8, -r * 0.78, r * 0.28);
            ctx.lineTo(-r * 0.78, -r * 0.66);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = "#4dffe0";
            ctx.beginPath();
            ctx.moveTo(0, -r * 0.5);
            ctx.lineTo(r * 0.2, -r * 0.05);
            ctx.lineTo(r * 0.55, -r * 0.02);
            ctx.lineTo(r * 0.28, r * 0.22);
            ctx.lineTo(r * 0.38, r * 0.6);
            ctx.lineTo(0, r * 0.36);
            ctx.lineTo(-r * 0.38, r * 0.6);
            ctx.lineTo(-r * 0.28, r * 0.22);
            ctx.lineTo(-r * 0.55, -r * 0.02);
            ctx.lineTo(-r * 0.2, -r * 0.05);
            ctx.closePath();
            ctx.fill();
        } else if (type === "magnet") {
            ctx.lineWidth = r * 0.34;
            ctx.strokeStyle = "#ff3b5c";
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.arc(0, -r * 0.05, r * 0.5, Math.PI, 0, false);
            ctx.stroke();
            ctx.fillStyle = "#e8eef7";
            ctx.fillRect(-r * 0.78, -r * 0.05, r * 0.42, r * 0.46);
            ctx.fillRect(r * 0.36, -r * 0.05, r * 0.42, r * 0.46);
        } else {
            ctx.fillStyle = "#ffe74c";
            ctx.strokeStyle = "#a57400";
            ctx.lineWidth = r * 0.08;
            ctx.beginPath();
            ctx.moveTo(r * 0.28, -r);
            ctx.lineTo(-r * 0.34, r * 0.05);
            ctx.lineTo(r * 0.02, r * 0.05);
            ctx.lineTo(-r * 0.24, r);
            ctx.lineTo(r * 0.4, -r * 0.1);
            ctx.lineTo(r * 0.0, -r * 0.1);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }
        ctx.restore();
    }

    function drawHurdle(e) {
        var s = scaleAt(e.z),
            gy = groundYAt(e.z),
            x = xAt(e.lane, e.z);
        var w = laneGap * 0.86 * s,
            h = 0.74 * PXM * s;
        drawShadow(x, gy + 2, w * 0.52, 0.34);
        ctx.fillStyle = "#1c1530";
        ctx.fillRect(x - w * 0.42, gy - h * 0.62, w * 0.09, h * 0.62);
        ctx.fillRect(x + w * 0.33, gy - h * 0.62, w * 0.09, h * 0.62);
        var by = gy - h,
            bh = h * 0.46;
        ctx.save();
        ctx.beginPath();
        rr(x - w / 2, by, w, bh, bh * 0.25);
        ctx.clip();
        ctx.fillStyle = "#ffd23d";
        ctx.fillRect(x - w / 2, by, w, bh);
        ctx.fillStyle = "#241433";
        for (var i = -4; i < 6; i++) {
            ctx.beginPath();
            ctx.moveTo(x - w / 2 + i * w * 0.22, by);
            ctx.lineTo(x - w / 2 + i * w * 0.22 + w * 0.12, by);
            ctx.lineTo(x - w / 2 + i * w * 0.22 + w * 0.12 - bh, by + bh);
            ctx.lineTo(x - w / 2 + i * w * 0.22 - bh, by + bh);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
        ctx.strokeStyle = "rgba(255,210,61,0.9)";
        ctx.lineWidth = Math.max(1, 2 * s);
        ctx.beginPath();
        rr(x - w / 2, by, w, bh, bh * 0.25);
        ctx.stroke();
    }

    function drawCar(e) {
        var s = scaleAt(e.z),
            gy = groundYAt(e.z),
            x = xAt(e.lane, e.z);
        var w = laneGap * 1.02 * s,
            h = 0.85 * PXM * s;
        drawShadow(x, gy + 2, w * 0.55, 0.38);
        var wheelR = 0.17 * PXM * s;
        ctx.fillStyle = "#0d0a18";
        ctx.beginPath();
        ctx.arc(x - w * 0.26, gy - wheelR * 0.7, wheelR, 0, TAU);
        ctx.arc(x + w * 0.26, gy - wheelR * 0.7, wheelR, 0, TAU);
        ctx.fill();
        ctx.fillStyle = "#3a3355";
        ctx.beginPath();
        ctx.arc(x - w * 0.26, gy - wheelR * 0.7, wheelR * 0.45, 0, TAU);
        ctx.arc(x + w * 0.26, gy - wheelR * 0.7, wheelR * 0.45, 0, TAU);
        ctx.fill();
        var bodyG = ctx.createLinearGradient(0, gy - h, 0, gy);
        bodyG.addColorStop(0, "#ff6ea0");
        bodyG.addColorStop(1, "#a1234b");
        ctx.fillStyle = bodyG;
        ctx.beginPath();
        rr(x - w / 2, gy - h * 0.62, w, h * 0.5, h * 0.12);
        ctx.fill();
        ctx.beginPath();
        rr(x - w * 0.30, gy - h * 0.98, w * 0.60, h * 0.44, h * 0.10);
        ctx.fill();
        ctx.fillStyle = "#9df1ff";
        ctx.beginPath();
        rr(x - w * 0.24, gy - h * 0.92, w * 0.48, h * 0.28, h * 0.08);
        ctx.fill();
        ctx.fillStyle = "#ffe9a8";
        ctx.beginPath();
        ctx.arc(x - w * 0.38, gy - h * 0.30, Math.max(1.5, h * 0.06), 0, TAU);
        ctx.arc(x + w * 0.38, gy - h * 0.30, Math.max(1.5, h * 0.06), 0, TAU);
        ctx.fill();
        if (Math.sin(S.time * 9 + e.ph) > 0) {
            ctx.save();
            ctx.shadowColor = "#ff4d6d";
            ctx.shadowBlur = 12;
            ctx.fillStyle = "#ff4d6d";
            ctx.beginPath();
            ctx.arc(x, gy - h * 1.02, Math.max(2, h * 0.08), 0, TAU);
            ctx.fill();
            ctx.restore();
        }
    }

    function drawSign(e) {
        var s = scaleAt(e.z),
            gy = groundYAt(e.z);
        var halfW = trackHalfW * 1.02 * s;
        var postW = Math.max(2, 0.20 * PXM * s);
        drawShadow(cx, gy + 2, halfW, 0.22);
        var pL = xAt(-1.866, e.z),
            pR = xAt(1.866, e.z);
        ctx.fillStyle = "#241833";
        ctx.fillRect(pL - postW / 2, gy - 2.55 * PXM * s, postW, 2.55 * PXM * s);
        ctx.fillRect(pR - postW / 2, gy - 2.55 * PXM * s, postW, 2.55 * PXM * s);
        ctx.fillStyle = "#19f0e6";
        ctx.fillRect(pL - postW / 2, gy - 2.55 * PXM * s, Math.max(1, postW * 0.2), 2.55 * PXM * s);
        ctx.fillStyle = "#ff4dd8";
        ctx.fillRect(pR + postW * 0.3, gy - 2.55 * PXM * s, Math.max(1, postW * 0.2), 2.55 * PXM * s);
        var panelH = 1.05 * PXM * s,
            panelBottom = gy - 1.32 * PXM * s;
        ctx.save();
        ctx.shadowColor = "#ffd23d";
        ctx.shadowBlur = 12;
        ctx.fillStyle = "#171027";
        ctx.fillRect(cx - halfW, panelBottom - panelH, halfW * 2, panelH);
        ctx.restore();
        ctx.strokeStyle = "#ffd23d";
        ctx.lineWidth = Math.max(1.5, 3 * s);
        ctx.strokeRect(cx - halfW, panelBottom - panelH, halfW * 2, panelH);
        ctx.fillStyle = "#ffd23d";
        var n = 5;
        for (var i = 0; i < n; i++) {
            var fx = cx - halfW + halfW * 2 * (i + 0.5) / n;
            var cw = halfW * 0.22,
                chh = panelH * 0.42,
                cy = panelBottom - panelH * 0.55;
            ctx.beginPath();
            ctx.moveTo(fx - cw, cy);
            ctx.lineTo(fx + cw, cy);
            ctx.lineTo(fx, cy + chh);
            ctx.closePath();
            ctx.fill();
        }
    }


    function drawTrain(e) {
        var zFace = Math.max(e.z, 0.12);
        var z2 = Math.min(e.z + e.len, VIEW);
        if (z2 <= zFace) return;
        var s2 = scaleAt(z2),
            gy2 = groundYAt(z2);
        var halfWLane = 1.72 * 1.06; /* train half-width in lane units (~1.82) */
        var gapHalfLane = 0.52; /* safe lane half-width in lane units */
        var gapLLane = e.safeLane - gapHalfLane,
            gapRLane = e.safeLane + gapHalfLane;
        /* front face dissolves as it reaches the camera; roof stays */
        var frontAlpha = clamp((e.z - 0.06) / 0.55, 0, 1);
        var showFace = frontAlpha > 0.01;
        var sFace = scaleAt(zFace),
            gyFace = groundYAt(zFace);
        var hgtFace = 2.7 * PXM * sFace;
        var hgt2 = 2.7 * PXM * s2;
        var xL = xAt(-halfWLane, zFace),
            xR = xAt(halfWLane, zFace);
        var xGLI = xAt(gapLLane, zFace),
            xGIR = xAt(gapRLane, zFace);
        var xL2 = xAt(-halfWLane, z2),
            xR2 = xAt(halfWLane, z2);
        var xGLI2 = xAt(gapLLane, z2),
            xGIR2 = xAt(gapRLane, z2);
        var segs = [];
        if (e.safeLane > -1) segs.push([xL, xGLI, xL2, xGLI2]);
        if (e.safeLane < 1) segs.push([xGIR, xR, xGIR2, xR2]);
        /* roof segments leave the safe lane open */
        var roofGrad = ctx.createLinearGradient(0, gy2 - hgt2, 0, gyFace - hgtFace);
        roofGrad.addColorStop(0, "#1b1330");
        roofGrad.addColorStop(1, "#372451");
        ctx.fillStyle = roofGrad;
        for (var r = 0; r < segs.length; r++) {
            var rx0 = segs[r][0],
                rx1 = segs[r][1],
                rbx0 = segs[r][2],
                rbx1 = segs[r][3];
            if (rx1 - rx0 < 4) continue;
            ctx.beginPath();
            ctx.moveTo(rx0, gyFace - hgtFace);
            ctx.lineTo(rx1, gyFace - hgtFace);
            ctx.lineTo(rbx1, gy2 - hgt2);
            ctx.lineTo(rbx0, gy2 - hgt2);
            ctx.closePath();
            ctx.fill();
            /* rim light on the roof's front edge */
            ctx.strokeStyle = "rgba(150,130,220,0.30)";
            ctx.lineWidth = Math.max(1, 2 * sFace);
            ctx.beginPath();
            ctx.moveTo(rx0, gyFace - hgtFace);
            ctx.lineTo(rx1, gyFace - hgtFace);
            ctx.stroke();
        }
        if (!showFace) return;
        ctx.save();
        ctx.globalAlpha = frontAlpha;
        /* shadow under the body segments (not across the passage) */
        for (var i = 0; i < segs.length; i++) {
            var sx0 = segs[i][0],
                sx1 = segs[i][1];
            if (sx1 - sx0 < 8) continue;
            drawShadow((sx0 + sx1) / 2, gyFace + 3, (sx1 - sx0) / 2 * 1.06, 0.36);
        }
        /* short ground marker keeps the safe passage readable without covering the track */
        var guideZ = Math.max(0.05, e.z - Math.min(5, e.z * 0.3));
        var gyGuide = groundYAt(guideZ);
        var gX0a = xAt(gapLLane, guideZ),
            gX0b = xAt(gapRLane, guideZ);
        ctx.fillStyle = "rgba(46,255,150,0.08)";
        ctx.beginPath();
        ctx.moveTo(xGLI, gyFace);
        ctx.lineTo(xGIR, gyFace);
        ctx.lineTo(gX0b, gyGuide);
        ctx.lineTo(gX0a, gyGuide);
        ctx.closePath();
        ctx.fill();
        /* face segments */
        for (var j = 0; j < segs.length; j++) {
            var fx0 = segs[j][0],
                fx1 = segs[j][1];
            if (fx1 - fx0 < 4) continue;
            var fw = fx1 - fx0;
            var bodyG = ctx.createLinearGradient(0, gyFace - hgtFace, 0, gyFace);
            bodyG.addColorStop(0, "#4a3664");
            bodyG.addColorStop(1, "#1e1530");
            ctx.fillStyle = bodyG;
            ctx.beginPath();
            rr(fx0, gyFace - hgtFace, fw, hgtFace, 6 * sFace);
            ctx.fill();
            ctx.strokeStyle = "rgba(10,6,20,0.6)";
            ctx.lineWidth = Math.max(1, 2 * sFace);
            ctx.beginPath();
            rr(fx0, gyFace - hgtFace, fw, hgtFace, 6 * sFace);
            ctx.stroke();
            /* window band */
            var inset = Math.min(fw * 0.12, 26 * sFace);
            if (fw - 2 * inset > 6) {
                var bandY = gyFace - hgtFace * 0.82,
                    bandH = hgtFace * 0.30;
                var winG = ctx.createLinearGradient(0, bandY, 0, bandY + bandH);
                winG.addColorStop(0, "#c9f7ff");
                winG.addColorStop(1, "#2ea8c8");
                ctx.fillStyle = winG;
                ctx.beginPath();
                rr(fx0 + inset, bandY, fw - 2 * inset, bandH, 4 * sFace);
                ctx.fill();
                var nDiv = Math.max(1, Math.round((fw - 2 * inset) / (laneGap * 0.42 * sFace)));
                ctx.fillStyle = "#221738";
                for (var d = 1; d < nDiv; d++) {
                    var dxx = fx0 + inset + (fw - 2 * inset) * d / nDiv;
                    ctx.fillRect(dxx - 1.5 * sFace, bandY, 3 * sFace, bandH);
                }
            }
            /* hazard stripe along the bottom edge */
            var sh = hgtFace * 0.12,
                sy2 = gyFace - sh;
            ctx.save();
            ctx.beginPath();
            ctx.rect(fx0, sy2, fw, sh);
            ctx.clip();
            var stripeW = Math.max(6, laneGap * 0.18 * sFace);
            var kIdx = 0;
            for (var kx = fx0 - stripeW * 2; kx < fx1 + stripeW; kx += stripeW * 2) {
                ctx.fillStyle = (kIdx % 2) ? "#ffd23d" : "#151024";
                kIdx++;
                ctx.beginPath();
                ctx.moveTo(kx, sy2);
                ctx.lineTo(kx + stripeW, sy2);
                ctx.lineTo(kx + stripeW - sh * 1.1, sy2 + sh);
                ctx.lineTo(kx - sh * 1.1, sy2 + sh);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();
            /* headlight — one per segment */
            if (fw > 34) {
                ctx.save();
                ctx.shadowColor = "#ffe9a8";
                ctx.shadowBlur = 14;
                ctx.fillStyle = "#ffe9a8";
                ctx.beginPath();
                ctx.arc((fx0 + fx1) / 2, gyFace - hgtFace * 0.235, Math.max(2, hgtFace * 0.045), 0, TAU);
                ctx.fill();
                ctx.restore();
            }
        }
        /* passage hologram — inside the gap, at the train's z */
        var gL = xGLI,
            gR = xGIR,
            gapW = gR - gL;
        if (gapW > 4) {
            var holoTop = gyFace - Math.min(hgtFace * 0.92, 240),
                holoBot = gyFace;
            var alpha = 0.55 + 0.3 * Math.sin(S.time * 6);
            var hg = ctx.createLinearGradient(0, holoTop, 0, holoBot);
            hg.addColorStop(0, "rgba(46,255,150,0.05)");
            hg.addColorStop(0.72, "rgba(46,255,150,0.20)");
            hg.addColorStop(1, "rgba(46,255,150,0.34)");
            ctx.fillStyle = hg;
            ctx.fillRect(gL, holoTop, gapW, holoBot - holoTop);
            ctx.strokeStyle = "rgba(46,255,150," + alpha.toFixed(3) + ")";
            ctx.lineWidth = Math.max(1.5, 2.5 * sFace);
            ctx.strokeRect(gL, holoTop, gapW, holoBot - holoTop);
            ctx.fillStyle = "rgba(46,255,150," + alpha.toFixed(3) + ")";
            var cw = Math.min(gapW * 0.28, 44),
                chH = Math.min(Math.max(4, hgtFace * 0.075), 22);
            for (var m = 0; m < 3; m++) {
                var cy = holoTop + (holoBot - holoTop) * (0.20 + m * 0.27);
                ctx.beginPath();
                ctx.moveTo(gL + gapW / 2 - cw, cy);
                ctx.lineTo(gL + gapW / 2 + cw, cy);
                ctx.lineTo(gL + gapW / 2, cy + chH * 1.6);
                ctx.closePath();
                ctx.fill();
            }
        }
        ctx.restore();
    }

    function drawEntity(e) {
        switch (e.type) {
            case "coin":
                drawCoin(e);
                break;
            case "power":
                drawPower(e);
                break;
            case "hurdle":
                drawHurdle(e);
                break;
            case "car":
                drawCar(e);
                break;
            case "sign":
                drawSign(e);
                break;
            case "train":
                drawTrain(e);
                break;
        }
    }

    function drawLeg(hipX, airborne, sw, ch, far) {
        var thighL = ch * 0.22,
            shinL = ch * 0.21;
        var a1 = 0,
            a2 = 0,
            direction = sw < 0 ? -1 : (sw > 0 ? 1 : 0),
            swing = Math.abs(sw),
            strideOffset = sw * ch * 0.08,
            depthScale = 1 + sw * 0.14;
        if (airborne) {
            a1 = direction * (0.6 + swing * 0.45);
            a2 = a1 + direction * (1.5 + swing * 0.2);
        }
        ctx.save();
        ctx.translate(hipX, -ch * 0.40);
        ctx.rotate(a1);
        ctx.fillStyle = far ? "#171a2e" : "#232744";
        rr(-ch * 0.052, 0, ch * 0.104, thighL, ch * 0.05);
        ctx.fill();
        ctx.translate(0, thighL);
        if (!airborne) {
            ctx.translate(0, strideOffset);
            ctx.scale(depthScale, depthScale);
        }
        ctx.rotate(a2 - a1);
        ctx.fillStyle = far ? "#14162a" : "#1e2240";
        rr(-ch * 0.047, 0, ch * 0.094, shinL, ch * 0.047);
        ctx.fill();
        ctx.translate(0, shinL);
        ctx.rotate(-a2);
        ctx.fillStyle = far ? "#c9a300" : "#ffe74c";
        rr(-ch * 0.062, -ch * 0.02, ch * 0.13, ch * 0.085, ch * 0.04);
        ctx.fill();
        ctx.restore();
    }

    function drawArm(side, motion, ch, shoulderY, airborne) {
        ctx.save();
        ctx.translate(side * ch * 0.185, shoulderY + ch * 0.05);
        if (airborne) {
            ctx.rotate(motion);
        } else {
            ctx.translate(0, motion * ch * 0.08);
            ctx.scale(1 + motion * 0.12, 1 + motion * 0.12);
        }
        ctx.fillStyle = "#0da598";
        var len = ch * 0.30;
        rr(-ch * 0.045, 0, ch * 0.09, len * 0.72, ch * 0.045);
        ctx.fill();
        ctx.fillStyle = "#f2b283";
        ctx.beginPath();
        ctx.arc(0, len * 0.74, ch * 0.05, 0, TAU);
        ctx.fill();
        ctx.restore();
    }

    function drawChar(ch, ph, airborne, sliding) {
        if (sliding) {
            drawSlidePose(ch);
            return;
        }
        var legLen = ch * 0.40;
        var swA = Math.sin(ph),
            swB = Math.sin(ph + Math.PI);
        drawLeg(-ch * 0.055, airborne, airborne ? swB * 1.2 : swB, ch, true);
        drawLeg(ch * 0.055, airborne, airborne ? swA * 1.2 : swA, ch, false);
        var tw = ch * 0.34,
            th = ch * 0.36;
        var torsoY = -legLen - th + 2;
        var grad = ctx.createLinearGradient(0, torsoY, 0, torsoY + th);
        grad.addColorStop(0, "#19e0c8");
        grad.addColorStop(1, "#0b7d86");
        ctx.fillStyle = grad;
        rr(-tw / 2, torsoY, tw, th, ch * 0.10);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.fillRect(-tw / 2, torsoY + th * 0.42, tw, Math.max(2, ch * 0.028));
        var bw = tw * 0.74,
            bh = th * 0.85;
        var bx = -bw / 2,
            by = torsoY + th * 0.10;
        var pg = ctx.createLinearGradient(0, by, 0, by + bh);
        pg.addColorStop(0, "#ff6ea0");
        pg.addColorStop(1, "#b12b5e");
        ctx.fillStyle = pg;
        rr(bx, by, bw, bh, ch * 0.07);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.30)";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#8f2149";
        rr(bx + bw * 0.22, by + bh * 0.55, bw * 0.56, bh * 0.34, ch * 0.05);
        ctx.fill();
        ctx.strokeStyle = "#4ef3ff";
        ctx.lineWidth = 2;
        ctx.save();
        ctx.shadowColor = "#4ef3ff";
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.moveTo(bx + bw * 0.14, by + bh * 0.30);
        ctx.lineTo(bx + bw * 0.86, by + bh * 0.30);
        ctx.stroke();
        ctx.restore();
        drawArm(-1, airborne ? 2.3 : swA, ch, torsoY, airborne);
        drawArm(1, airborne ? -2.3 : swB, ch, torsoY, airborne);
        var hr = ch * 0.115,
            hy = torsoY - hr * 1.15;
        ctx.fillStyle = "#f2b283";
        ctx.beginPath();
        ctx.arc(0, hy, hr, 0, TAU);
        ctx.fill();
        ctx.fillStyle = "#272c47";
        ctx.beginPath();
        ctx.arc(0, hy, hr, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#ff4dd8";
        ctx.fillRect(-hr, hy - hr * 0.18, hr * 2, Math.max(2.5, ch * 0.022));
        ctx.fillStyle = "#19f0e6";
        ctx.beginPath();
        ctx.arc(0, hy - hr * 0.92, Math.max(2, ch * 0.02), 0, TAU);
        ctx.fill();
    }

    function drawSlidePose(ch) {
        var bw = ch * 0.40,
            bh = ch * 0.24;
        ctx.fillStyle = "#171a2e";
        rr(-ch * 0.20, -ch * 0.22, ch * 0.14, ch * 0.22, ch * 0.05);
        ctx.fill();
        rr(ch * 0.06, -ch * 0.22, ch * 0.14, ch * 0.22, ch * 0.05);
        ctx.fill();
        ctx.fillStyle = "#ffe74c";
        rr(-ch * 0.23, -ch * 0.06, ch * 0.20, ch * 0.07, ch * 0.03);
        ctx.fill();
        rr(ch * 0.03, -ch * 0.06, ch * 0.20, ch * 0.07, ch * 0.03);
        ctx.fill();
        var pg = ctx.createLinearGradient(0, -ch * 0.54, 0, -ch * 0.30);
        pg.addColorStop(0, "#ff6ea0");
        pg.addColorStop(1, "#b12b5e");
        ctx.fillStyle = pg;
        rr(-bw / 2, -ch * 0.54, bw, bh, ch * 0.10);
        ctx.fill();
        ctx.fillStyle = "#8f2149";
        rr(-bw * 0.3, -ch * 0.50, bw * 0.6, bh * 0.4, ch * 0.05);
        ctx.fill();
        var hr = ch * 0.11;
        ctx.fillStyle = "#f2b283";
        ctx.beginPath();
        ctx.arc(ch * 0.10, -ch * 0.63, hr, 0, TAU);
        ctx.fill();
        ctx.fillStyle = "#272c47";
        ctx.beginPath();
        ctx.arc(ch * 0.10, -ch * 0.63, hr, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#ff4dd8";
        ctx.fillRect(ch * 0.10 - hr, -ch * 0.63 - hr * 0.18, hr * 2, Math.max(2.5, ch * 0.02));
    }

    function drawPlayer() {
        if (!P.alive && S.mode === "crashing") return;
        var px = xAt(P.x, 0),
            footY = groundY,
            jumpPx = P.y * PXM;
        var shScale = clamp(1 - P.y * 0.32, 0.32, 1);
        ctx.save();
        ctx.translate(px, footY + 5);
        ctx.scale(shScale, shScale);
        ctx.fillStyle = "rgba(0,0,0,0.42)";
        ctx.beginPath();
        ctx.ellipse(0, 0, 44, 12, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
        for (var i = 0; i < P.ghosts.length; i++) {
            var gp = P.ghosts[i];
            var gx = xAt(gp.x, 0),
                gy = groundY - gp.y * PXM - 92;
            ctx.save();
            ctx.globalAlpha = Math.max(0, gp.life) * 0.55;
            ctx.translate(gx, gy);
            ctx.fillStyle = "#19f0e6";
            rr(-17, -26, 34, 84, 16);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(0, -38, 15, 0, TAU);
            ctx.fill();
            ctx.restore();
        }
        var ch = 1.86 * PXM;
        var airborne = P.y > 0.02;
        ctx.save();
        ctx.translate(px, footY - jumpPx);
        drawChar(ch, P.runPhase, airborne, P.sliding);
        ctx.restore();
    }

    function drawParticles() {
        for (var i = 0; i < S.particles.length; i++) {
            var p = S.particles[i];
            var a = clamp(p.life / p.max, 0, 1);
            if (p.type === "dot") {
                ctx.globalAlpha = a;
                ctx.fillStyle = p.color;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size * a + 1, 0, TAU);
                ctx.fill();
            } else if (p.type === "smoke") {
                ctx.globalAlpha = a * 0.8;
                ctx.fillStyle = p.color;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size * (2 - a), 0, TAU);
                ctx.fill();
            } else if (p.type === "debris") {
                ctx.globalAlpha = a;
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                ctx.fillStyle = p.color;
                ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
                ctx.restore();
            } else if (p.type === "ring") {
                ctx.globalAlpha = a;
                ctx.strokeStyle = p.color;
                ctx.lineWidth = 3 * a + 1;
                ctx.beginPath();
                ctx.arc(p.x, p.y, (1 - a) * 90 + 8, 0, TAU);
                ctx.stroke();
            }
        }
        ctx.globalAlpha = 1;
    }

    function drawLighting() {
        var px = xAt(P.x, 0),
            py = groundY - P.y * PXM - 70;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        var g = ctx.createRadialGradient(px, py, 24, px, py, 330);
        g.addColorStop(0, "rgba(140,240,255,0.13)");
        g.addColorStop(1, "rgba(140,240,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
        if (vignetteCache) ctx.drawImage(vignetteCache, 0, 0, W, H);
        if (S.speed > 20 && S.mode === "playing") {
            var n = 10;
            ctx.save();
            ctx.globalAlpha = 0.16;
            for (var i = 0; i < n; i++) {
                var side = Math.random() < 0.5 ? -1 : 1;
                var x = cx + side * rand(W * 0.18, W * 0.55);
                var y = rand(H * 0.15, H);
                var len = rand(30, 90) * (S.speed / 34);
                ctx.strokeStyle = "#cfe9ff";
                ctx.lineWidth = rand(1, 2.4);
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(x + side * len * 0.4, y + len);
                ctx.stroke();
            }
            ctx.restore();
        }
        if (S.flashRed > 0) {
            ctx.fillStyle = "rgba(255,40,60," + (S.flashRed * 0.4).toFixed(3) + ")";
            ctx.fillRect(0, 0, W, H);
        }
        if (S.flashCyan > 0) {
            ctx.fillStyle = "rgba(77,255,224," + (S.flashCyan * 0.30).toFixed(3) + ")";
            ctx.fillRect(0, 0, W, H);
        }
    }

    function render() {
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0); /* FIXED: hard-reset so no stray rotate/scale ever skews the heading */
        ctx.fillStyle = "#070417";
        ctx.fillRect(0, 0, W, H);
        ctx.save();
        if (S.shake > 0.15) ctx.translate(rand(-S.shake, S.shake), rand(-S.shake, S.shake) * 0.6);
        drawSky();
        drawCityLayer(farB, "#241743", horizonY + 3);
        drawCityLayer(midB, "#160e2e", horizonY + 4);
        drawPoles();
        drawTrack();
        var sorted = S.entities.slice().sort(function(a, b) {
            return b.z - a.z;
        });
        for (var i = 0; i < sorted.length; i++) drawEntity(sorted[i]);
        drawPlayer();
        drawParticles();
        drawLighting();
        ctx.restore();
    }

    /* ==================== HUD / FLOW ==================== */
    var lastScore = -1,
        lastCoins = -1,
        lastDist = "";

    function coinPulse() {
        if (!coinChipEl) return;
        coinChipEl.classList.remove("pulse");
        void coinChipEl.offsetWidth;
        coinChipEl.classList.add("pulse");
    }

    function showFloat(txt, color) {
        if (!floatersEl) return;
        var d = document.createElement("div");
        d.className = "floater";
        d.textContent = txt;
        if (color) d.style.color = color;
        d.style.left = (50 + rand(-9, 9)) + "%";
        floatersEl.appendChild(d);
        setTimeout(function() {
            if (d.parentNode) d.parentNode.removeChild(d);
        }, 1200);
    }

    function updateHUD() {
        var sc = Math.floor(S.score);
        if (sc !== lastScore) {
            scoreEl.textContent = sc;
            lastScore = sc;
        }
        if (S.coins !== lastCoins) {
            coinEl.textContent = S.coins;
            lastCoins = S.coins;
        }
        var dstr = Math.floor(S.dist) + "m  ·  " + Math.round(S.speed * 3.6) + " km/h";
        if (dstr !== lastDist) {
            distEl.textContent = dstr;
            lastDist = dstr;
        }
        if (badgeShield) badgeShield.style.display = S.shield ? "flex" : "none";
        if (badgeMagnet) {
            badgeMagnet.style.display = S.magnetT > 0 ? "flex" : "none";
            if (S.magnetT > 0 && magnetBar) magnetBar.style.transform = "scaleX(" + (S.magnetT / 7).toFixed(3) + ")";
        }
        if (badgeDouble) {
            badgeDouble.style.display = S.doubleT > 0 ? "flex" : "none";
            if (S.doubleT > 0 && doubleBar) doubleBar.style.transform = "scaleX(" + (S.doubleT / 8).toFixed(3) + ")";
        }
    }

    function setMutedLabels() {
        var label = AudioSys.muted ? "SOUND OFF" : "SOUND ON";
        muteBtns.forEach(function(b) {
            b.textContent = label;
        });
    }

    function modeShow(which) {
        menuEl.classList.add("hidden");
        pauseEl.classList.add("hidden");
        overEl.classList.add("hidden");
        hudEl.classList.add("hidden");
        if (which === "menu") {
            menuEl.classList.remove("hidden");
            menuBestEl.textContent = S.best;
        } else if (which === "pause") {
            pauseEl.classList.remove("hidden");
            hudEl.classList.remove("hidden");
        } else if (which === "over") {
            overEl.classList.remove("hidden");
        } else if (which === "hud") {
            hudEl.classList.remove("hidden");
        }
    }

    function isTouchDevice() {
        return ("ontouchstart" in window) || (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    }

    function startGame() {
        AudioSys.ensure();
        AudioSys.startMusic();
        AudioSys.duck(false);
        AudioSys.ui();
        reset();
        S.mode = "playing";
        modeShow("hud");
        if (isTouchDevice() && !S.hintShown) {
            S.hintShown = true;
            if (swipeHintEl) swipeHintEl.classList.remove("hidden");
            setTimeout(function() {
                if (swipeHintEl) swipeHintEl.classList.add("hidden");
            }, 3600);
        }
    }

    function toMenu() {
        AudioSys.ensure();
        AudioSys.startMusic();
        reset();
        S.mode = "menu";
        modeShow("menu");
    }

    function pauseGame() {
        if (S.mode !== "playing") return;
        S.mode = "paused";
        AudioSys.duck(true);
        modeShow("pause");
        AudioSys.ui();
    }

    function resumeGame() {
        if (S.mode !== "paused") return;
        S.mode = "playing";
        AudioSys.duck(false);
        modeShow("hud");
        AudioSys.ui();
    }

    function togglePause() {
        if (S.mode === "playing") pauseGame();
        else if (S.mode === "paused") resumeGame();
    }

    function bindBtn(el, fn) {
        if (!el) return;
        el.addEventListener("pointerdown", function(ev) {
            ev.preventDefault();
            fn();
        });
    }

    function bindClick(id, fn) {
        var el = document.getElementById(id);
        if (el) el.addEventListener("click", fn);
    }
    var last = performance.now();

    function loop(now) {
        var dt = clamp((now - last) / 1000, 0, 0.05);
        last = now;
        step(dt);
        render();
        requestAnimationFrame(loop);
    }

    function boot() {
        resize();
        makeSprites();
        setMutedLabels();
        if (S.best > 0) menuBestEl.textContent = S.best;
        requestAnimationFrame(loop);
    }
    window.addEventListener("resize", resize);
    bindClick("playBtn", startGame);
    bindClick("retryBtn", startGame);
    bindClick("resumeBtn", resumeGame);
    bindClick("restartBtn", startGame);
    bindClick("menuBtn3", toMenu);
    bindClick("menuBtn2", toMenu);
    bindClick("pauseBtn", togglePause);
    muteBtns.forEach(function(b) {
        b.addEventListener("click", function() {
            AudioSys.ensure();
            AudioSys.toggleMute();
            setMutedLabels();
        });
    });
    window.addEventListener("keydown", function(ev) {
        var k = ev.code;
        if (k === "ArrowLeft" || k === "ArrowRight" || k === "ArrowUp" || k === "ArrowDown" || k === "Space") ev.preventDefault();
        if (k === "ArrowLeft" || k === "KeyA") {
            if (S.mode === "playing") Input.left();
        } else if (k === "ArrowRight" || k === "KeyD") {
            if (S.mode === "playing") Input.right();
        } else if (k === "ArrowUp" || k === "KeyW" || k === "Space") {
            if (S.mode === "playing") Input.jump();
            else if (S.mode === "menu" || S.mode === "gameover") startGame();
        } else if (k === "ArrowDown" || k === "KeyS") {
            if (S.mode === "playing") Input.slide();
        } else if (k === "KeyP" || k === "Escape") {
            togglePause();
        } else if (k === "Enter") {
            if (S.mode === "menu" || S.mode === "gameover") startGame();
        } else if (k === "KeyR") {
            if (S.mode === "gameover" || S.mode === "paused") startGame();
        } else if (k === "KeyM") {
            AudioSys.ensure();
            AudioSys.toggleMute();
            setMutedLabels();
        }
    });
    var shell = document.getElementById("shell");
    var touchBtnsEl = document.getElementById("touchBtns");
    var touchStart = null;
    shell.addEventListener("touchstart", function(ev) {
        if (touchBtnsEl.contains(ev.target)) {
            touchStart = null;
            return;
        }
        var t = ev.changedTouches[0];
        touchStart = {
            x: t.clientX,
            y: t.clientY,
            time: Date.now()
        };
    }, {
        passive: true
    });
    shell.addEventListener("touchmove", function(ev) {
        ev.preventDefault();
    }, {
        passive: false
    });
    shell.addEventListener("touchend", function(ev) {
        if (!touchStart) return;
        if (touchBtnsEl.contains(ev.target)) {
            touchStart = null;
            return;
        }
        var t = ev.changedTouches[0];
        var dx = t.clientX - touchStart.x,
            dy = t.clientY - touchStart.y;
        var dt = Date.now() - touchStart.time;
        touchStart = null;
        if (S.mode !== "playing") {
            if (dt < 350) startGame();
            return;
        }
        var abs = Math.abs(dx) + Math.abs(dy);
        if (abs < 24) {
            Input.jump();
            return;
        }
        if (Math.abs(dy) > Math.abs(dx)) {
            if (dy < 0) Input.jump();
            else Input.slide();
        } else {
            if (dx < 0) Input.left();
            else Input.right();
        }
    }, {
        passive: true
    });
    document.addEventListener("contextmenu", function(ev) {
        if (ev.target === canvas) ev.preventDefault();
    });
    document.addEventListener("visibilitychange", function() {
        if (document.hidden && S.mode === "playing") pauseGame();
    });
    bindBtn(document.getElementById("tLeft"), function() {
        if (S.mode === "playing") Input.left();
    });
    bindBtn(document.getElementById("tRight"), function() {
        if (S.mode === "playing") Input.right();
    });
    bindBtn(document.getElementById("tJump"), function() {
        if (S.mode === "playing") Input.jump();
        else startGame();
    });
    bindBtn(document.getElementById("tSlide"), function() {
        if (S.mode === "playing") Input.slide();
    });
    boot();
})();