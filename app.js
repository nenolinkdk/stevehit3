(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const levelEl = document.getElementById("level");
  const killsEl = document.getElementById("kills");
  const overlay = document.getElementById("overlay");
  const startBtn = document.getElementById("startBtn");
  const installBtn = document.getElementById("installBtn");
  const installHint = document.getElementById("installHint");
  const pauseBtn = document.getElementById("pauseBtn");
  const shootBtn = document.getElementById("shootBtn");
  const leftBtn = document.getElementById("leftBtn");
  const rightBtn = document.getElementById("rightBtn");
  const weaponButtons = [...document.querySelectorAll(".weapon")];

  const W = 720;
  const H = 1280;
  const groundY = 1050;
  const weapons = {
    bow: { label: "Bue", cooldown: 250, speed: 860, damage: 1, color: "#f3d071", size: 15, spread: 0, multiplier: 3 },
    pickaxe: { label: "Hakke", cooldown: 470, speed: 700, damage: 2, color: "#83d0e8", size: 20, spread: 0, multiplier: 5 },
    sword: { label: "Sværd", cooldown: 360, speed: 760, damage: 2, color: "#e9edf0", size: 18, spread: 0, multiplier: 4 },
    axe: { label: "Økse", cooldown: 620, speed: 620, damage: 3, color: "#ffb45d", size: 24, spread: 0, multiplier: 2 },
    hands: { label: "Hænder", cooldown: 190, speed: 620, damage: 1, color: "#ffd2a1", size: 18, spread: 0.18, multiplier: 1 }
  };
  const mobTypes = [
    { name: "Creeper", color: "#69be57", accent: "#22451d", hp: 1, speed: 92, size: 54, points: 2 },
    { name: "Zombie", color: "#588e5b", accent: "#3b6fb6", hp: 2, speed: 76, size: 58, points: 4 },
    { name: "Skelet", color: "#d9d2c0", accent: "#817b70", hp: 1, speed: 112, size: 50, points: 3 },
    { name: "Slim", color: "#54d36a", accent: "#2f8844", hp: 1, speed: 126, size: 44, points: 1 },
    { name: "Edder", color: "#45324e", accent: "#db334e", hp: 2, speed: 102, size: 48, points: 5 }
  ];
  const diamondType = { name: "Diamant", color: "#69ecff", accent: "#ffffff", hp: 1, speed: 86, size: 48, points: 100, bonus: true };
  let audioCtx = null;
  let deferredInstallPrompt = null;

  const state = {
    running: false,
    paused: false,
    score: 0,
    level: 1,
    kills: 0,
    lives: 5,
    weapon: "bow",
    lastShot: 0,
    spawnTimer: 0,
    shake: 0,
    time: 0,
    keys: { left: false, right: false, shoot: false },
    player: { x: W / 2, y: groundY, vx: 0, width: 70, height: 112 },
    projectiles: [],
    mobs: [],
    bursts: []
  };

  function fitCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  }

  function resetGame() {
    unlockAudio();
    state.running = true;
    state.paused = false;
    state.score = 0;
    state.level = 1;
    state.kills = 0;
    state.lives = 5;
    state.lastShot = 0;
    state.spawnTimer = 0;
    state.time = 0;
    state.player.x = W / 2;
    state.projectiles.length = 0;
    state.mobs.length = 0;
    state.bursts.length = 0;
    pauseBtn.textContent = "II";
    overlay.classList.add("hidden");
    updateStats();
  }

  function updateInstallUi(message) {
    if (!installHint) return;
    installHint.textContent = message;
  }

  function unlockAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!audioCtx) audioCtx = new AudioContext();
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  }

  function playHitSound(isBonus = false) {
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = isBonus ? "triangle" : "square";
    osc.frequency.setValueAtTime(isBonus ? 780 : 240, now);
    osc.frequency.exponentialRampToValueAtTime(isBonus ? 1180 : 150, now + 0.09);
    gain.gain.setValueAtTime(isBonus ? 0.18 : 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  function updateStats() {
    scoreEl.textContent = state.score;
    levelEl.textContent = state.level;
    killsEl.textContent = state.kills;
  }

  function shoot(now) {
    const weapon = weapons[state.weapon];
    if (!state.running || state.paused || now - state.lastShot < weapon.cooldown) return;
    state.lastShot = now;
    const baseX = state.player.x;
    const count = state.weapon === "hands" ? 2 : 1;
    for (let i = 0; i < count; i += 1) {
      const side = count === 1 ? 0 : i === 0 ? -16 : 16;
      state.projectiles.push({
        x: baseX + side,
        y: state.player.y - state.player.height + 12,
        vx: side * weapon.spread,
        vy: -weapon.speed,
        size: weapon.size,
        damage: weapon.damage,
        color: weapon.color,
        kind: state.weapon
      });
    }
  }

  function spawnMob() {
    const type = Math.random() < 0.055 ? diamondType : mobTypes[Math.floor(Math.random() * mobTypes.length)];
    const edgePadding = 48;
    const levelBoost = 1 + (state.level - 1) * 0.12;
    state.mobs.push({
      ...type,
      x: edgePadding + Math.random() * (W - edgePadding * 2),
      y: -70,
      hp: type.bonus ? type.hp : type.hp + Math.floor(state.level / 5),
      maxHp: type.bonus ? type.hp : type.hp + Math.floor(state.level / 5),
      speed: type.bonus ? type.speed : type.speed * levelBoost,
      wobble: Math.random() * Math.PI * 2
    });
  }

  function addBurst(x, y, color, amount = 8) {
    for (let i = 0; i < amount; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 70 + Math.random() * 170;
      state.bursts.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.35 + Math.random() * 0.25,
        color
      });
    }
  }

  function update(dt, now) {
    if (!state.running || state.paused) return;
    state.time += dt;
    state.level = 1 + Math.floor(state.kills / 8);

    const direction = (state.keys.right ? 1 : 0) - (state.keys.left ? 1 : 0);
    state.player.vx = direction * 430;
    state.player.x = clamp(state.player.x + state.player.vx * dt, 45, W - 45);
    if (state.keys.shoot) shoot(now);

    const spawnEvery = Math.max(0.34, 1.05 - state.level * 0.055);
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnMob();
      state.spawnTimer = spawnEvery;
    }

    for (const projectile of state.projectiles) {
      projectile.x += projectile.vx * dt;
      projectile.y += projectile.vy * dt;
    }
    state.projectiles = state.projectiles.filter((p) => p.y > -60 && p.x > -60 && p.x < W + 60);

    for (const mob of state.mobs) {
      mob.y += mob.speed * dt;
      mob.x += Math.sin(state.time * 3 + mob.wobble) * 18 * dt;
    }

    for (let mi = state.mobs.length - 1; mi >= 0; mi -= 1) {
      const mob = state.mobs[mi];
      for (let pi = state.projectiles.length - 1; pi >= 0; pi -= 1) {
        const p = state.projectiles[pi];
        const hit = Math.abs(p.x - mob.x) < mob.size * 0.58 && Math.abs(p.y - mob.y) < mob.size * 0.7;
        if (!hit) continue;
        mob.hp -= p.damage;
        state.projectiles.splice(pi, 1);
        addBurst(p.x, p.y, p.color, 4);
        playHitSound(mob.bonus);
        if (mob.hp <= 0) {
          state.mobs.splice(mi, 1);
          if (mob.bonus) {
            state.score += mob.points;
            addBurst(mob.x, mob.y, "#69ecff", 18);
          } else {
            state.kills += 1;
            state.score += mob.points * weapons[p.kind].multiplier;
            addBurst(mob.x, mob.y, mob.color, 12);
          }
          updateStats();
        }
        break;
      }
    }

    for (let i = state.mobs.length - 1; i >= 0; i -= 1) {
      const mob = state.mobs[i];
      if (mob.y > groundY - 28) {
        state.mobs.splice(i, 1);
        state.lives -= 1;
        state.shake = 0.24;
        addBurst(mob.x, groundY - 12, "#ff6a52", 10);
        if (state.lives <= 0) endGame();
      }
    }

    for (const burst of state.bursts) {
      burst.x += burst.vx * dt;
      burst.y += burst.vy * dt;
      burst.vy += 280 * dt;
      burst.life -= dt;
    }
    state.bursts = state.bursts.filter((b) => b.life > 0);
    state.shake = Math.max(0, state.shake - dt);
  }

  function endGame() {
    state.running = false;
    overlay.classList.remove("hidden");
    overlay.querySelector("h1").textContent = "Til lykke";
    overlay.querySelector("p").textContent = `Til lykke, ${state.score} points. Du skød ${state.kills} mobs.`;
    startBtn.textContent = "Spil igen";
  }

  function draw() {
    const shakeX = state.shake ? (Math.random() - 0.5) * 12 : 0;
    const shakeY = state.shake ? (Math.random() - 0.5) * 10 : 0;
    ctx.save();
    ctx.translate(shakeX, shakeY);
    drawWorld();
    for (const projectile of state.projectiles) drawProjectile(projectile);
    for (const mob of state.mobs) {
      if (mob.bonus) drawDiamond(mob);
      else drawMob(mob);
    }
    for (const burst of state.bursts) drawBurst(burst);
    drawSteve();
    drawLives();
    if (state.paused) drawPause();
    ctx.restore();
  }

  function drawWorld() {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#79b9e8");
    sky.addColorStop(0.34, "#8dd3d2");
    sky.addColorStop(0.35, "#4f96b7");
    sky.addColorStop(0.45, "#3d82a5");
    sky.addColorStop(0.46, "#5e9e52");
    sky.addColorStop(1, "#315a36");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "rgba(255,255,255,0.24)";
    block(52, 120, 110, 28);
    block(478, 184, 128, 30);
    block(290, 276, 84, 22);

    ctx.fillStyle = "rgba(255,255,255,0.22)";
    for (let x = -20; x < W; x += 58) {
      block(x, 484 + Math.sin(x) * 4, 34, 5);
    }

    drawTree(82, 520, 0.95);
    drawTree(602, 570, 0.82);
    drawTree(510, 730, 0.68);

    ctx.fillStyle = "rgba(156, 190, 155, 0.45)";
    block(136, 648, 48, 26);
    block(188, 648, 46, 26);
    block(136, 678, 46, 26);
    block(560, 826, 42, 24);
    block(606, 826, 42, 24);

    ctx.fillStyle = "#456e3e";
    for (let y = 430; y < H; y += 64) {
      for (let x = (y / 64) % 2 ? -24 : 0; x < W; x += 64) {
        ctx.fillRect(x, y, 32, 4);
      }
    }

    ctx.fillStyle = "#78523b";
    ctx.fillRect(0, groundY + 24, W, H - groundY);
    ctx.fillStyle = "#4f8b42";
    ctx.fillRect(0, groundY, W, 38);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    for (let x = 0; x < W; x += 44) ctx.fillRect(x, groundY, 22, 6);
  }

  function drawTree(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(65, 52, 37, 0.72)";
    block(-14, 20, 28, 96);
    ctx.fillStyle = "rgba(42, 113, 55, 0.58)";
    block(-52, -42, 104, 56);
    block(-70, -2, 140, 58);
    block(-44, 44, 88, 48);
    ctx.restore();
  }

  function drawLives() {
    for (let i = 0; i < 5; i += 1) {
      ctx.fillStyle = i < state.lives ? "#e94d3c" : "rgba(0,0,0,0.28)";
      block(18 + i * 34, 75, 25, 20);
      block(24 + i * 34, 69, 13, 8);
    }
  }

  function drawSteve() {
    const x = state.player.x;
    const y = state.player.y;
    const bob = Math.sin(state.time * 11) * (state.player.vx ? 4 : 0);
    ctx.fillStyle = "#3e82c4";
    block(x - 30, y - 54 + bob, 25, 54);
    block(x + 5, y - 54 - bob, 25, 54);
    ctx.fillStyle = "#48a9a6";
    block(x - 39, y - 112, 78, 58);
    ctx.fillStyle = "#d59a67";
    block(x - 30, y - 156, 60, 46);
    ctx.fillStyle = "#5b3927";
    block(x - 30, y - 163, 60, 14);
    block(x - 32, y - 149, 10, 25);
    ctx.fillStyle = "#28384a";
    block(x - 18, y - 139, 8, 8);
    block(x + 12, y - 139, 8, 8);
    ctx.fillStyle = "#6f3d2c";
    block(x - 10, y - 122, 20, 6);

    ctx.fillStyle = weapons[state.weapon].color;
    if (state.weapon === "bow") {
      ctx.strokeStyle = "#8f5a2f";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(x + 43, y - 95, 26, -1.2, 1.2);
      ctx.stroke();
    } else {
      block(x + 38, y - 105, 14, 46);
      block(x + 28, y - 112, 34, 13);
    }
  }

  function drawProjectile(p) {
    ctx.fillStyle = p.color;
    if (p.kind === "bow") {
      block(p.x - 3, p.y - 28, 6, 30);
      block(p.x - 8, p.y - 30, 16, 8);
    } else if (p.kind === "hands") {
      block(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    } else {
      block(p.x - 6, p.y - p.size, 12, p.size * 1.6);
      block(p.x - p.size * 0.6, p.y - p.size, p.size * 1.2, 12);
    }
  }

  function drawMob(mob) {
    const s = mob.size;
    const x = mob.x;
    const y = mob.y;
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(x - s * 0.48, y + s * 0.52, s * 0.96, 9);
    ctx.fillStyle = mob.color;

    if (mob.name === "Edder") {
      block(x - s * 0.5, y - s * 0.18, s, s * 0.54);
      for (let i = -1; i <= 1; i += 2) {
        block(x + i * s * 0.48, y - s * 0.05, i * s * 0.42, 8);
        block(x + i * s * 0.5, y + s * 0.18, i * s * 0.4, 8);
      }
      ctx.fillStyle = mob.accent;
      block(x - 16, y - 4, 8, 8);
      block(x + 8, y - 4, 8, 8);
    } else if (mob.name === "Slim") {
      block(x - s * 0.48, y - s * 0.42, s * 0.96, s * 0.84);
      ctx.fillStyle = mob.accent;
      block(x - 18, y - 8, 10, 10);
      block(x + 8, y - 8, 10, 10);
      block(x - 12, y + 14, 24, 6);
    } else {
      block(x - s * 0.42, y - s * 0.62, s * 0.84, s * 0.55);
      block(x - s * 0.36, y - s * 0.05, s * 0.72, s * 0.72);
      ctx.fillStyle = mob.accent;
      if (mob.name === "Creeper") {
        block(x - 18, y - 37, 10, 13);
        block(x + 8, y - 37, 10, 13);
        block(x - 7, y - 20, 14, 22);
        block(x - 18, y - 5, 10, 12);
        block(x + 8, y - 5, 10, 12);
      } else {
        block(x - 18, y - 31, 9, 9);
        block(x + 9, y - 31, 9, 9);
        block(x - 13, y - 12, 26, 7);
      }
    }

    if (mob.maxHp > 1) {
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      block(x - 28, y - s * 0.82, 56, 8);
      ctx.fillStyle = "#ffdb5a";
      block(x - 28, y - s * 0.82, 56 * (mob.hp / mob.maxHp), 8);
    }
  }

  function drawDiamond(mob) {
    const x = mob.x;
    const y = mob.y;
    const s = mob.size;
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(x - s * 0.5, y + s * 0.5, s, 8);
    ctx.fillStyle = "#69ecff";
    block(x - 22, y - 10, 44, 28);
    ctx.fillStyle = "#baf9ff";
    block(x - 13, y - 24, 26, 14);
    ctx.fillStyle = "#1ba9c5";
    block(x - 22, y + 18, 44, 12);
    block(x - 8, y - 10, 16, 40);
    ctx.fillStyle = "#ffffff";
    block(x - 14, y - 17, 10, 8);
  }

  function drawBurst(b) {
    ctx.globalAlpha = Math.max(0, b.life / 0.55);
    ctx.fillStyle = b.color;
    block(b.x - 4, b.y - 4, 8, 8);
    ctx.globalAlpha = 1;
  }

  function drawPause() {
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#f7f3df";
    ctx.textAlign = "center";
    ctx.font = "900 54px system-ui";
    ctx.fillText("Pause", W / 2, H / 2);
  }

  function block(x, y, w, h) {
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    update(dt, now);
    draw();
    requestAnimationFrame(loop);
  }

  function holdButton(button, key) {
    const on = (event) => {
      event.preventDefault();
      unlockAudio();
      state.keys[key] = true;
      if (key === "shoot") shoot(performance.now());
    };
    const off = (event) => {
      event.preventDefault();
      state.keys[key] = false;
    };
    button.addEventListener("pointerdown", on);
    button.addEventListener("pointerup", off);
    button.addEventListener("pointercancel", off);
    button.addEventListener("pointerleave", off);
  }

  holdButton(leftBtn, "left");
  holdButton(rightBtn, "right");
  holdButton(shootBtn, "shoot");

  weaponButtons.forEach((button) => {
    button.addEventListener("click", () => {
      unlockAudio();
      state.weapon = button.dataset.weapon;
      weaponButtons.forEach((item) => item.classList.toggle("selected", item === button));
    });
  });

  startBtn.addEventListener("click", resetGame);
  installBtn.addEventListener("click", async () => {
    if (!deferredInstallPrompt) {
      updateInstallUi("Tryk Chrome-menuen og vælg Føj til startskærm.");
      return;
    }
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice.catch(() => {});
    deferredInstallPrompt = null;
    installBtn.hidden = true;
  });
  pauseBtn.addEventListener("click", () => {
    if (!state.running) return;
    state.paused = !state.paused;
    pauseBtn.textContent = state.paused ? "▶" : "II";
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") state.keys.left = true;
    if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") state.keys.right = true;
    if (event.key === " " || event.key === "ArrowUp") state.keys.shoot = true;
    if (event.key.toLowerCase() === "p") pauseBtn.click();
  });
  window.addEventListener("keyup", (event) => {
    if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") state.keys.left = false;
    if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") state.keys.right = false;
    if (event.key === " " || event.key === "ArrowUp") state.keys.shoot = false;
  });

  window.addEventListener("resize", fitCanvas);
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    installBtn.hidden = false;
    updateInstallUi("Klar til installation på Android.");
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    installBtn.hidden = true;
    updateInstallUi("Installeret på telefonen.");
  });

  if (location.protocol === "file:") {
    updateInstallUi("Filen kan spilles her, men installation kræver HTTPS.");
  } else if (!window.isSecureContext && location.hostname !== "localhost") {
    updateInstallUi("Installation kræver HTTPS på Android.");
  }

  fitCanvas();
  updateStats();
  requestAnimationFrame(loop);

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
})();
