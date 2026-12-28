/* ==========================================================================
   Keron星 藍星制空權爭奪戰：宇宙遠征篇 - sketch.js
   使用 p5.js 即時向量繪製直式捲軸空戰射擊遊戲
   特色：
   - 精細多層裝甲幾何戰機（Keron 旗艦機、偵察無人機、高速擺動機、重型砲台機、
     宇宙隕石、精英小 Boss、Giroro 紅魔旗艦）
   - 雙模式：5 關卡劇情闖關 + 高難度無盡挑戰模式
   - 衝刺殘影無敵、黃金 Keron 之星（補血 20 + 6 秒三向擴散砲）、畫面微震動、
     受擊閃白、飄浮分數、Boss 連鎖爆破接全螢幕大爆破
   - 電腦（WASD/方向鍵/Space/Q/Shift/滑鼠拖曳）與手機觸控拖曳自動連發完整適配
   ========================================================================== */

(() => {
  'use strict';

  /* ==================== 遊戲常數與關卡設定 ==================== */
  const MAX_HP = 100;
  const DASH_DURATION = 0.34;
  const DASH_COOLDOWN = 2.5;
  const TRIPLE_DURATION = 6.0;
  const MAX_PARTICLES = 240;

  const STAGE_CONFIG = [
    null,
    {
      name: '前哨偵察隊',
      intel: 'Stage 1：前哨偵察無人機編隊逼近！集中火力清除 10 架敵機。',
      quota: 10,
      spawnInterval: 1.08,
      weights: { scout: 1.0 }
    },
    {
      name: '高速擺動編隊與隕石帶',
      intel: 'Stage 2：小心高速擺動機的洋紅突進與宇宙隕石！擊破 14 個目標。',
      quota: 14,
      spawnInterval: 0.94,
      weights: { scout: 0.38, weaver: 0.38, meteor: 0.24 }
    },
    {
      name: '雙聯裝重型砲台',
      intel: 'Stage 3：重型砲台機會發射 3 向扇形電漿彈幕，善用衝刺閃避！',
      quota: 14,
      spawnInterval: 1.02,
      weights: { scout: 0.25, weaver: 0.25, heavy: 0.38, meteor: 0.12 }
    },
    {
      name: '精英護衛艦隊混合出擊',
      intel: 'Stage 4：紅魔旗艦護衛艦隊全員出擊！突破 18 架敵機防線！',
      quota: 18,
      spawnInterval: 0.84,
      weights: { scout: 0.2, weaver: 0.3, heavy: 0.34, meteor: 0.16 }
    },
    {
      name: '最終頭目戰：Giroro 紅魔旗艦',
      intel: 'Stage 5：最終頭目降臨！觀察中央核心變色，閃避扇形/雷射/圓環彈幕！',
      quota: 1,
      spawnInterval: 999,
      weights: {}
    }
  ];

  /* ==================== 遊戲狀態變數 ==================== */
  let containerEl = null;
  let cWidth = 420;
  let cHeight = 746;
  let unitScale = 1;

  // 'standby' | 'playing' | 'stageClear' | 'bossDying' | 'result'
  let gameState = 'standby';
  let mode = 'story'; // 'story' | 'endless'

  let score = 0;
  let stage = 1;
  let stageKills = 0;
  let wave = 1;
  let waveKills = 0;
  let waveTarget = 10;
  let waveBossSpawned = false;
  let totalKills = 0;
  let combo = 1;
  let comboTimer = 0;

  let spawnTimer = 0.6;
  let bannerTimer = 0;
  let bannerTitle = '';
  let bannerSub = '';
  let bannerColor = '#F2C94C';

  let shakeMag = 0;
  let megaFlash = 0;
  let hitStopTimer = 0;
  let hudPushTimer = 0;
  let bossDeathTimer = 0;
  let bossExplosionTick = 0;
  let bossRef = null;
  let globalTime = 0;

  // 實體陣列（離開畫布即回收）
  let stars = [];
  let nebulae = [];
  let playerBullets = [];
  let enemyBullets = [];
  let enemies = [];
  let powerups = [];
  let particles = [];
  let shockwaves = [];
  let floatingTexts = [];
  let afterimages = [];

  // 玩家狀態
  const player = {
    x: 210,
    y: 620,
    vx: 0,
    vy: 0,
    hp: MAX_HP,
    maxHp: MAX_HP,
    fireCooldown: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashDirX: 0,
    dashDirY: -1,
    invulnTimer: 0,
    hitFlash: 0,
    tripleTimer: 0,
    tilt: 0
  };

  // 觸控 / 滑鼠拖曳狀態
  const pointer = {
    active: false,
    id: null,
    lastX: 0,
    lastY: 0
  };

  // 便利存取音效與 UI 橋接
  function sfx() {
    return window.KeronApp && window.KeronApp.audio ? window.KeronApp.audio : null;
  }

  function ui() {
    return window.KeronApp && window.KeronApp.ui ? window.KeronApp.ui : null;
  }

  function isMobileLayout() {
    return window.innerWidth <= 768;
  }

  /* ==================== 背景星空與星雲初始化 ==================== */
  function initSpaceLayers() {
    stars = [];
    const starCount = Math.floor(Math.min(130, Math.max(70, (cWidth * cHeight) / 3600)));
    for (let i = 0; i < starCount; i++) {
      const layer = Math.random() < 0.55 ? 0 : Math.random() < 0.78 ? 1 : 2;
      stars.push({
        x: Math.random() * cWidth,
        y: Math.random() * cHeight,
        layer,
        size: layer === 0 ? random(1, 1.8) : layer === 1 ? random(1.8, 2.8) : random(2.2, 3.4),
        speed: layer === 0 ? random(28, 52) : layer === 1 ? random(80, 145) : random(210, 340),
        alpha: random(110, 245),
        twinkleOffset: random(0, TWO_PI),
        tint:
          Math.random() < 0.14
            ? [255, 224, 130]
            : Math.random() < 0.25
              ? [135, 220, 255]
              : [232, 242, 255]
      });
    }

    nebulae = [];
    for (let i = 0; i < 5; i++) {
      const palette = [
        [28, 95, 210],
        [70, 165, 90],
        [155, 42, 110],
        [34, 145, 195]
      ][i % 4];
      nebulae.push({
        x: random(0, cWidth),
        y: random(-cHeight * 0.2, cHeight * 1.1),
        r: random(cWidth * 0.35, cWidth * 0.72),
        speed: random(14, 28),
        color: palette,
        alpha: random(14, 26)
      });
    }
  }

  /* ==================== p5.js 生命週期 ==================== */
  window.setup = function () {
    containerEl = document.getElementById('p5-canvas-container');
    computeCanvasSize();

    const canvas = createCanvas(cWidth, cHeight);
    canvas.parent('p5-canvas-container');
    pixelDensity(Math.min(window.devicePixelRatio || 1, 2));

    // 禁止右鍵與觸控預設滾動行為
    canvas.elt.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.elt.addEventListener(
      'pointerdown',
      (e) => {
        if (gameState !== 'playing') return;
        e.preventDefault();
        if (sfx()) sfx().unlock();
        pointer.active = true;
        pointer.id = e.pointerId;
        pointer.lastX = e.clientX;
        pointer.lastY = e.clientY;
        try {
          canvas.elt.setPointerCapture(e.pointerId);
        } catch (_err) {
          // 忽略不支援 pointer capture 的瀏覽器
        }
      },
      { passive: false }
    );

    canvas.elt.addEventListener(
      'pointermove',
      (e) => {
        if (!pointer.active || e.pointerId !== pointer.id || gameState !== 'playing') return;
        e.preventDefault();
        const rect = canvas.elt.getBoundingClientRect();
        const scaleX = rect.width > 0 ? width / rect.width : 1;
        const scaleY = rect.height > 0 ? height / rect.height : 1;
        const dx = (e.clientX - pointer.lastX) * scaleX;
        const dy = (e.clientY - pointer.lastY) * scaleY;
        pointer.lastX = e.clientX;
        pointer.lastY = e.clientY;

        player.x += dx;
        player.y += dy;
        player.vx = dx * 28;
        player.vy = dy * 28;
        clampPlayer();
      },
      { passive: false }
    );

    const endPointer = (e) => {
      if (pointer.id !== null && e.pointerId !== undefined && e.pointerId !== pointer.id) return;
      pointer.active = false;
      pointer.id = null;
    };
    canvas.elt.addEventListener('pointerup', endPointer);
    canvas.elt.addEventListener('pointercancel', endPointer);
    canvas.elt.addEventListener('pointerleave', endPointer);

    resetPlayerPosition();
    initSpaceLayers();
    pushHud(true);
  };

  function computeCanvasSize() {
    if (!containerEl) {
      cWidth = Math.min(460, window.innerWidth);
      cHeight = Math.min(820, window.innerHeight);
    } else {
      const rect = containerEl.getBoundingClientRect();
      cWidth = Math.max(280, Math.round(rect.width || containerEl.clientWidth || 420));
      cHeight = Math.max(380, Math.round(rect.height || containerEl.clientHeight || 740));
    }
    unitScale = constrain(Math.min(cWidth, 480) / 420, 0.72, 1.15);
  }

  window.windowResized = function () {
    const prevW = cWidth;
    const prevH = cHeight;
    computeCanvasSize();
    if (cWidth !== prevW || cHeight !== prevH) {
      resizeCanvas(cWidth, cHeight);
      // 等比例保持玩家位置
      player.x = (player.x / Math.max(1, prevW)) * cWidth;
      player.y = (player.y / Math.max(1, prevH)) * cHeight;
      clampPlayer();
      if (bossRef) {
        bossRef.x = constrain(bossRef.x, bossRef.w * 0.45, cWidth - bossRef.w * 0.45);
      }
      initSpaceLayers();
    }
  };

  window.keyPressed = function () {
    if (gameState !== 'playing') return;
    if (keyCode === 81 || keyCode === SHIFT) {
      triggerDash();
    }
  };

  /* ==================== 遊戲控制對外介面 ==================== */
  function startNewGame(selectedMode) {
    mode = selectedMode === 'endless' ? 'endless' : 'story';
    score = 0;
    stage = 1;
    stageKills = 0;
    wave = 1;
    waveKills = 0;
    waveTarget = 9;
    waveBossSpawned = false;
    totalKills = 0;
    combo = 1;
    comboTimer = 0;
    spawnTimer = 0.55;
    shakeMag = 0;
    megaFlash = 0;
    hitStopTimer = 0;
    bossRef = null;
    bossDeathTimer = 0;
    bossExplosionTick = 0;

    playerBullets = [];
    enemyBullets = [];
    enemies = [];
    powerups = [];
    particles = [];
    shockwaves = [];
    floatingTexts = [];
    afterimages = [];

    player.hp = MAX_HP;
    player.maxHp = MAX_HP;
    player.fireCooldown = 0;
    player.dashTimer = 0;
    player.dashCooldown = 0;
    player.invulnTimer = 0.9;
    player.hitFlash = 0;
    player.tripleTimer = 0;
    player.tilt = 0;
    pointer.active = false;
    resetPlayerPosition();

    gameState = 'playing';
    if (mode === 'story') {
      showBanner('STAGE 1', STAGE_CONFIG[1].name, '#F2C94C', 2.0);
    } else {
      showBanner('WAVE 1', '無盡遠征開始！', '#FF6B6B', 1.9);
    }
    pushHud(true);
  }

  function stopGame() {
    gameState = 'standby';
    pointer.active = false;
    bossRef = null;
    pushHud(true);
  }

  function resetPlayerPosition() {
    player.x = cWidth * 0.5;
    player.y = cHeight * 0.8;
    player.vx = 0;
    player.vy = 0;
  }

  function clampPlayer() {
    const padX = 28 * unitScale;
    const topLimit = (isMobileLayout() ? 66 : 34) + 18 * unitScale;
    const bottomLimit = cHeight - 36 * unitScale;
    player.x = constrain(player.x, padX, cWidth - padX);
    player.y = constrain(player.y, topLimit, bottomLimit);
  }

  function showBanner(title, sub, colorHex = '#F2C94C', duration = 1.9) {
    bannerTitle = title;
    bannerSub = sub;
    bannerColor = colorHex;
    bannerTimer = duration;
  }

  function triggerDash() {
    if (gameState !== 'playing') return;
    if (player.dashCooldown > 0 || player.dashTimer > 0) return;

    let dx = 0;
    let dy = 0;
    if (keyIsDown(65) || keyIsDown(LEFT_ARROW)) dx -= 1;
    if (keyIsDown(68) || keyIsDown(RIGHT_ARROW)) dx += 1;
    if (keyIsDown(87) || keyIsDown(UP_ARROW)) dy -= 1;
    if (keyIsDown(83) || keyIsDown(DOWN_ARROW)) dy += 1;

    if (dx === 0 && dy === 0) {
      if (Math.hypot(player.vx, player.vy) > 40) {
        dx = player.vx;
        dy = player.vy;
      } else {
        dy = -1; // 預設向前衝刺
      }
    }
    const len = Math.hypot(dx, dy) || 1;
    player.dashDirX = dx / len;
    player.dashDirY = dy / len;
    player.dashTimer = DASH_DURATION;
    player.dashCooldown = DASH_COOLDOWN;
    player.invulnTimer = Math.max(player.invulnTimer, DASH_DURATION + 0.14);

    addShake(4.5);
    spawnShockwave(player.x, player.y, 12 * unitScale, 68 * unitScale, '#38D9F5', 0.28);
    if (sfx()) sfx().playDash();
    spawnFloatingText(player.x, player.y - 34 * unitScale, 'DASH!', '#66D9E8', 13 * unitScale);
  }

  /* ==================== 主迴圈 draw() ==================== */
  window.draw = function () {
    const dt = Math.min(0.05, Math.max(0.001, (deltaTime || 16.6) / 1000));
    globalTime += dt;

    // 輕微頓幀回饋
    if (hitStopTimer > 0) {
      hitStopTimer -= dt;
      renderScene();
      return;
    }

    updateSpace(dt, gameState === 'playing' || gameState === 'bossDying' ? 1.0 : 0.65);

    if (gameState === 'standby') {
      // 待機時旗艦機在畫面中央懸停巡航
      player.x = cWidth * 0.5 + Math.sin(globalTime * 1.1) * (cWidth * 0.16);
      player.y = cHeight * 0.72 + Math.cos(globalTime * 1.7) * 14;
      player.tilt = Math.cos(globalTime * 1.1) * 0.18;
      updateParticles(dt);
    } else if (gameState === 'playing') {
      updatePlayer(dt);
      updateSpawning(dt);
      updateEnemies(dt);
      updateBullets(dt);
      updatePowerups(dt);
      updateParticles(dt);
      updateTimers(dt);
      checkProgression();
    } else if (gameState === 'stageClear') {
      updatePlayer(dt);
      updateBullets(dt);
      updatePowerups(dt);
      updateParticles(dt);
      updateTimers(dt);
      if (bannerTimer <= 0) {
        advanceToNextStage();
      }
    } else if (gameState === 'bossDying') {
      updatePlayer(dt);
      updateParticles(dt);
      updateTimers(dt);
      updateBossDeathSequence(dt);
    } else if (gameState === 'result') {
      updateParticles(dt);
      updateTimers(dt);
    }

    hudPushTimer -= dt;
    if (hudPushTimer <= 0) {
      hudPushTimer = 0.06;
      pushHud(false);
    }

    renderScene();
  };

  /* ==================== 背景更新與繪製 ==================== */
  function updateSpace(dt, speedMult) {
    for (let i = 0; i < nebulae.length; i++) {
      const n = nebulae[i];
      n.y += n.speed * speedMult * dt;
      if (n.y - n.r > cHeight + 40) {
        n.y = -n.r - random(20, 80);
        n.x = random(0, cWidth);
      }
    }

    const dashBoost = player.dashTimer > 0 ? 1.85 : 1.0;
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      s.y += s.speed * speedMult * dashBoost * dt;
      if (s.y > cHeight + 12) {
        s.y = -10;
        s.x = random(0, cWidth);
      }
    }
  }

  function drawSpaceBackdrop() {
    // 深邃宇宙藍漸層背景
    const ctx = drawingContext;
    const grad = ctx.createLinearGradient(0, 0, 0, cHeight);
    grad.addColorStop(0, '#030714');
    grad.addColorStop(0.5, '#0A1633');
    grad.addColorStop(1, '#040B1F');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cWidth, cHeight);

    // 掠過星雲光暈
    noStroke();
    for (let i = 0; i < nebulae.length; i++) {
      const n = nebulae[i];
      const ng = ctx.createRadialGradient(n.x, n.y, n.r * 0.06, n.x, n.y, n.r);
      ng.addColorStop(0, `rgba(${n.color[0]}, ${n.color[1]}, ${n.color[2]}, ${(n.alpha / 255).toFixed(3)})`);
      ng.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 多層視差星空
    const dashStretch = player.dashTimer > 0 ? 2.8 : 1.0;
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const twinkle = 0.72 + 0.28 * Math.sin(globalTime * (2 + s.layer * 1.4) + s.twinkleOffset);
      fill(s.tint[0], s.tint[1], s.tint[2], s.alpha * twinkle);
      if (s.layer === 2) {
        const len = s.size * (3.2 * dashStretch);
        rect(s.x - s.size * 0.3, s.y - len * 0.5, s.size * 0.6, len, 2);
      } else {
        circle(s.x, s.y, s.size);
      }
    }

    // 極淡網點戰術掃描線
    stroke(90, 150, 255, 11);
    strokeWeight(1);
    const gridGap = 48 * unitScale;
    const offset = (globalTime * 42) % gridGap;
    for (let y = offset; y < cHeight; y += gridGap) {
      line(0, y, cWidth, y);
    }
    noStroke();
  }

  /* ==================== 玩家控制與更新 ==================== */
  function updatePlayer(dt) {
    if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    if (player.hitFlash > 0) player.hitFlash = Math.max(0, player.hitFlash - dt);
    if (player.tripleTimer > 0) player.tripleTimer = Math.max(0, player.tripleTimer - dt);
    if (player.fireCooldown > 0) player.fireCooldown = Math.max(0, player.fireCooldown - dt);

    if (player.dashTimer > 0) {
      player.dashTimer = Math.max(0, player.dashTimer - dt);
      const dashSpeed = 760 * unitScale;
      player.vx = player.dashDirX * dashSpeed;
      player.vy = player.dashDirY * dashSpeed;
      player.x += player.vx * dt;
      player.y += player.vy * dt;
      clampPlayer();

      // 衝刺殘影
      afterimages.push({
        type: 'player',
        x: player.x,
        y: player.y,
        tilt: player.tilt,
        alpha: 170,
        color: [56, 217, 245]
      });
    } else if (!pointer.active) {
      let ix = 0;
      let iy = 0;
      if (keyIsDown(65) || keyIsDown(LEFT_ARROW)) ix -= 1;
      if (keyIsDown(68) || keyIsDown(RIGHT_ARROW)) ix += 1;
      if (keyIsDown(87) || keyIsDown(UP_ARROW)) iy -= 1;
      if (keyIsDown(83) || keyIsDown(DOWN_ARROW)) iy += 1;

      if (ix !== 0 || iy !== 0) {
        const len = Math.hypot(ix, iy);
        ix /= len;
        iy /= len;
      }

      const moveSpeed = 350 * unitScale;
      player.vx = lerp(player.vx, ix * moveSpeed, 0.28);
      player.vy = lerp(player.vy, iy * moveSpeed, 0.28);
      player.x += player.vx * dt;
      player.y += player.vy * dt;
      clampPlayer();
    } else {
      player.vx *= 0.72;
      player.vy *= 0.72;
    }

    // 機身側傾動態
    const targetTilt = constrain(player.vx / (360 * unitScale), -1, 1) * 0.26;
    player.tilt = lerp(player.tilt, targetTilt, 0.22);

    // 射擊：空白鍵連發、滑鼠/觸控拖曳自動連發，或觸控裝置預設自動連發
    const isCoarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const wantsFire = keyIsDown(32) || pointer.active || isCoarse;
    if (gameState === 'playing' && wantsFire && player.fireCooldown <= 0) {
      firePlayerWeapons();
    }

    // 持續產生微小引擎尾焰粒子
    if (Math.random() < (player.dashTimer > 0 ? 0.95 : 0.45)) {
      const spread = 8.5 * unitScale;
      const side = Math.random() < 0.5 ? -spread : spread;
      addParticle({
        x: player.x + side,
        y: player.y + 24 * unitScale,
        vx: random(-22, 22),
        vy: random(150, 260) * unitScale,
        size: random(3, 6.5) * unitScale,
        life: random(0.14, 0.24),
        color: player.dashTimer > 0 ? [120, 245, 255] : [135, 225, 255],
        glow: true
      });
    }
  }

  function firePlayerWeapons() {
    const powered = player.tripleTimer > 0;
    player.fireCooldown = powered ? 0.115 : 0.135;
    const speed = 780 * unitScale;

    // 雙聯裝主砲
    const wingX = 14 * unitScale;
    const noseY = player.y - 16 * unitScale;
    if (powered) {
      // 三向擴散強化砲
      playerBullets.push(
        { x: player.x, y: noseY - 10 * unitScale, vx: 0, vy: -speed, dmg: 1.25, powered: true, r: 5.2 * unitScale },
        { x: player.x - wingX, y: noseY, vx: -155 * unitScale, vy: -speed * 0.96, dmg: 1.1, powered: true, r: 4.8 * unitScale },
        { x: player.x + wingX, y: noseY, vx: 155 * unitScale, vy: -speed * 0.96, dmg: 1.1, powered: true, r: 4.8 * unitScale }
      );
    } else {
      playerBullets.push(
        { x: player.x - wingX * 0.78, y: noseY, vx: 0, vy: -speed, dmg: 1.0, powered: false, r: 4.2 * unitScale },
        { x: player.x + wingX * 0.78, y: noseY, vx: 0, vy: -speed, dmg: 1.0, powered: false, r: 4.2 * unitScale }
      );
    }
    if (sfx()) sfx().playLaser(powered);
  }

  function damagePlayer(amount) {
    if (player.invulnTimer > 0 || gameState !== 'playing') return;
    player.hp = Math.max(0, player.hp - amount);
    player.hitFlash = 0.22;
    player.invulnTimer = 0.85;
    combo = 1;
    comboTimer = 0;
    addShake(10);
    spawnSparkBurst(player.x, player.y, 14, [255, 110, 80]);
    if (sfx()) sfx().playPlayerHit();
    spawnFloatingText(player.x, player.y - 30 * unitScale, `-${amount}`, '#FF6B6B', 15 * unitScale);

    if (player.hp <= 0) {
      triggerGameOver();
    }
  }

  /* ==================== 敵軍生成與關卡 / 波次推進 ==================== */
  function updateSpawning(dt) {
    if (mode === 'story') {
      const cfg = STAGE_CONFIG[stage];
      if (!cfg) return;
      if (stage === 5) {
        if (!bossRef) {
          spawnFinalBoss();
        }
        return;
      }
      spawnTimer -= dt;
      if (spawnTimer <= 0 && enemies.length < 10) {
        const type = pickWeighted(cfg.weights);
        spawnEnemy(type, false);
        spawnTimer = cfg.spawnInterval * random(0.76, 1.15);
      }
    } else {
      // 無盡模式：隨波次加速，定期出現強化版精英小 Boss
      const waveRate = Math.max(0.36, 1.05 - (wave - 1) * 0.085);
      if (wave >= 3 && wave % 3 === 0 && !waveBossSpawned) {
        waveBossSpawned = true;
        spawnEnemy('miniboss', true);
        showBanner(`WARNING // WAVE ${wave}`, '強化版精英小 Boss 來襲！', '#FF2E93', 2.0);
        if (sfx()) sfx().playBossAlert();
      }

      spawnTimer -= dt;
      const cap = Math.min(16, 8 + wave);
      if (spawnTimer <= 0 && enemies.length < cap) {
        const w = {
          scout: Math.max(0.14, 0.42 - wave * 0.03),
          weaver: 0.28 + Math.min(0.1, wave * 0.01),
          heavy: Math.min(0.36, 0.14 + wave * 0.03),
          meteor: 0.2
        };
        const type = pickWeighted(w);
        spawnEnemy(type, false);
        spawnTimer = waveRate * random(0.72, 1.18);
      }
    }
  }

  function pickWeighted(weights) {
    const entries = Object.entries(weights);
    let total = 0;
    for (let i = 0; i < entries.length; i++) total += entries[i][1];
    let r = Math.random() * total;
    for (let i = 0; i < entries.length; i++) {
      r -= entries[i][1];
      if (r <= 0) return entries[i][0];
    }
    return entries[0] ? entries[0][0] : 'scout';
  }

  function spawnEnemy(type, isElite) {
    const hpScale = mode === 'endless' ? 1 + (wave - 1) * 0.2 : 1 + (stage - 1) * 0.12;
    const speedScale = mode === 'endless' ? 1 + (wave - 1) * 0.075 : 1 + (stage - 1) * 0.05;
    const margin = 36 * unitScale;
    const x = random(margin, cWidth - margin);

    if (type === 'scout') {
      enemies.push({
        type: 'scout',
        x,
        y: -36 * unitScale,
        w: 36 * unitScale,
        h: 32 * unitScale,
        hp: Math.round(2 * hpScale),
        maxHp: Math.round(2 * hpScale),
        vy: random(115, 165) * unitScale * speedScale,
        vx: random(-35, 35) * unitScale,
        fireCd: random(0.9, 1.9),
        hitFlash: 0,
        score: 100,
        phase: random(0, TWO_PI)
      });
    } else if (type === 'weaver') {
      enemies.push({
        type: 'weaver',
        x,
        y: -40 * unitScale,
        w: 40 * unitScale,
        h: 38 * unitScale,
        hp: Math.round(2.5 * hpScale),
        maxHp: Math.round(2.5 * hpScale),
        baseX: x,
        amp: random(55, Math.min(115, cWidth * 0.26)),
        freq: random(2.4, 3.6),
        vy: random(150, 210) * unitScale * speedScale,
        fireCd: random(1.0, 2.0),
        trailCd: 0,
        hitFlash: 0,
        score: 180,
        phase: random(0, TWO_PI)
      });
    } else if (type === 'heavy') {
      enemies.push({
        type: 'heavy',
        x: random(56 * unitScale, cWidth - 56 * unitScale),
        y: -54 * unitScale,
        w: 58 * unitScale,
        h: 52 * unitScale,
        hp: Math.round(8 * hpScale),
        maxHp: Math.round(8 * hpScale),
        vy: random(55, 78) * unitScale * speedScale,
        stopY: random(cHeight * 0.14, cHeight * 0.34),
        vx: (Math.random() < 0.5 ? -1 : 1) * 44 * unitScale,
        fireCd: random(0.85, 1.35),
        chargeGlow: 0,
        hitFlash: 0,
        score: 360,
        phase: random(0, TWO_PI)
      });
    } else if (type === 'meteor') {
      const r = random(19, 31) * unitScale;
      const verts = [];
      const sides = Math.floor(random(8, 12));
      for (let i = 0; i < sides; i++) {
        const ang = (i / sides) * TWO_PI;
        const rad = r * random(0.76, 1.18);
        verts.push({ x: Math.cos(ang) * rad, y: Math.sin(ang) * rad });
      }
      enemies.push({
        type: 'meteor',
        x,
        y: -r * 1.6,
        w: r * 1.9,
        h: r * 1.9,
        r,
        verts,
        rot: random(0, TWO_PI),
        rotSpeed: random(-2.2, 2.2),
        hp: Math.round(4 * hpScale),
        maxHp: Math.round(4 * hpScale),
        vy: random(95, 155) * unitScale * speedScale,
        vx: random(-28, 28) * unitScale,
        hitFlash: 0,
        score: 140
      });
    } else if (type === 'miniboss' && isElite) {
      const mbHp = Math.round(48 * (1 + (wave - 3) * 0.25));
      enemies.push({
        type: 'miniboss',
        x: cWidth * 0.5,
        y: -80 * unitScale,
        targetY: Math.max(108, cHeight * 0.19),
        w: 96 * unitScale,
        h: 72 * unitScale,
        hp: mbHp,
        maxHp: mbHp,
        vx: 95 * unitScale,
        fireCd: 1.0,
        patternTick: 0,
        hitFlash: 0,
        score: 1200,
        phase: 0
      });
    }
  }

  function spawnFinalBoss() {
    const bw = Math.min(cWidth * 0.72, 300 * unitScale);
    const bh = bw * 0.56;
    bossRef = {
      type: 'boss',
      x: cWidth * 0.5,
      y: -bh,
      targetY: (isMobileLayout() ? 92 : 52) + bh * 0.62,
      w: bw,
      h: bh,
      hp: 260,
      maxHp: 260,
      vx: 72 * unitScale,
      fireCd: 1.2,
      specialCd: 2.8,
      podCd: 1.6,
      rot: 0,
      hitFlash: 0,
      phase: 1,
      score: 5000,
      entered: false
    };
    enemies.push(bossRef);
    showBanner('WARNING // FINAL BOSS', 'Giroro 紅魔旗艦降臨！', '#FF4D4D', 2.4);
    if (sfx()) sfx().playBossAlert();
  }

  function checkProgression() {
    if (mode === 'story') {
      if (stage < 5 && stageKills >= STAGE_CONFIG[stage].quota) {
        triggerStageClear();
      }
    } else {
      // 無盡波次升級
      const activeMiniBoss = enemies.some((e) => e.type === 'miniboss');
      if (waveKills >= waveTarget && !activeMiniBoss) {
        wave += 1;
        waveKills = 0;
        waveTarget = Math.round(9 + wave * 1.8);
        waveBossSpawned = false;
        showBanner(`WAVE ${wave}`, wave >= 3 ? '黃金 Keron 之星掉落提升！' : '敵軍增援速度加快！', '#F2C94C', 1.8);
        if (sfx()) sfx().playStageClear();
      }
    }
  }

  function triggerStageClear() {
    gameState = 'stageClear';
    // 過關清空敵彈並少量回血
    enemyBullets = [];
    const heal = 25;
    player.hp = Math.min(player.maxHp, player.hp + heal);
    spawnFloatingText(player.x, player.y - 38 * unitScale, `+${heal} HP`, '#95D95F', 16 * unitScale);
    showBanner(`STAGE ${stage} CLEAR`, `裝甲修復 +${heal} HP`, '#95D95F', 2.1);
    if (sfx()) sfx().playStageClear();
    pushHud(true);
  }

  function advanceToNextStage() {
    stage += 1;
    stageKills = 0;
    spawnTimer = 0.65;
    gameState = 'playing';
    if (stage === 5) {
      spawnFinalBoss();
    } else {
      showBanner(`STAGE ${stage}`, STAGE_CONFIG[stage].name, '#F2C94C', 2.0);
    }
    pushHud(true);
  }

  /* ==================== 敵機更新與彈幕 AI ==================== */
  function updateEnemies(dt) {
    const bulletMult = mode === 'endless' ? 1 + (wave - 1) * 0.065 : 1 + (stage - 1) * 0.04;

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      if (e.type === 'scout') {
        e.y += e.vy * dt;
        e.x += e.vx * dt;
        if (e.x < 24 * unitScale || e.x > cWidth - 24 * unitScale) e.vx *= -1;
        e.fireCd -= dt;
        if (e.fireCd <= 0 && e.y > 20 && e.y < cHeight * 0.7) {
          spawnEnemyBullet(e.x, e.y + 14 * unitScale, 0, 235 * unitScale * bulletMult, 5 * unitScale, '#FF5B5B');
          e.fireCd = random(1.5, 2.4);
        }
      } else if (e.type === 'weaver') {
        e.phase += e.freq * dt;
        e.y += e.vy * dt;
        e.x = e.baseX + Math.sin(e.phase) * e.amp;
        e.x = constrain(e.x, 26 * unitScale, cWidth - 26 * unitScale);
        e.trailCd -= dt;
        if (e.trailCd <= 0) {
          e.trailCd = 0.055;
          afterimages.push({
            type: 'weaver',
            x: e.x,
            y: e.y,
            w: e.w,
            h: e.h,
            alpha: 135,
            color: [255, 46, 147]
          });
        }
        e.fireCd -= dt;
        if (e.fireCd <= 0 && e.y > 24 && e.y < cHeight * 0.65) {
          aimBulletAtPlayer(e.x, e.y + 14 * unitScale, 280 * unitScale * bulletMult, 5 * unitScale, '#FF2E93');
          e.fireCd = random(1.2, 2.0);
        }
      } else if (e.type === 'heavy') {
        if (e.y < e.stopY) {
          e.y += e.vy * dt;
        } else {
          e.x += e.vx * dt;
          if (e.x < 42 * unitScale || e.x > cWidth - 42 * unitScale) e.vx *= -1;
          e.y += e.vy * 0.14 * dt;
        }
        e.fireCd -= dt;
        e.chargeGlow = e.fireCd < 0.45 ? 1 - e.fireCd / 0.45 : 0;
        if (e.fireCd <= 0 && e.y > 24 && e.y < cHeight * 0.72) {
          // 雙聯裝三向扇形電漿彈幕
          const angles = [-0.36, 0, 0.36];
          const spd = 225 * unitScale * bulletMult;
          angles.forEach((ang) => {
            spawnEnemyBullet(
              e.x,
              e.y + 18 * unitScale,
              Math.sin(ang) * spd,
              Math.cos(ang) * spd,
              6.2 * unitScale,
              '#38D9F5'
            );
          });
          e.fireCd = mode === 'endless' ? Math.max(1.05, 1.8 - wave * 0.08) : 1.75;
        }
      } else if (e.type === 'meteor') {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.rot += e.rotSpeed * dt;
      } else if (e.type === 'miniboss') {
        updateMiniBoss(e, dt, bulletMult);
      } else if (e.type === 'boss') {
        updateFinalBoss(e, dt);
      }

      // 玩家機體碰撞檢查
      const hitRad = (e.type === 'boss' ? e.w * 0.38 : e.type === 'miniboss' ? e.w * 0.42 : Math.max(e.w, e.h) * 0.42) + 12 * unitScale;
      if (dist(player.x, player.y, e.x, e.y) < hitRad) {
        damagePlayer(e.type === 'boss' || e.type === 'miniboss' ? 24 : 18);
        if (e.type !== 'boss' && e.type !== 'miniboss') {
          destroyEnemy(e, i, false);
          continue;
        }
      }

      // 離開下方畫布回收
      if (e.type !== 'boss' && e.y > cHeight + 90) {
        enemies.splice(i, 1);
      }
    }
  }

  function updateMiniBoss(e, dt, bulletMult) {
    if (e.y < e.targetY) {
      e.y += 95 * unitScale * dt;
      return;
    }
    e.phase += dt * 1.4;
    e.x += e.vx * dt;
    const pad = e.w * 0.56;
    if (e.x < pad || e.x > cWidth - pad) e.vx *= -1;
    e.x = constrain(e.x, pad, cWidth - pad);

    e.fireCd -= dt;
    if (e.fireCd <= 0) {
      e.patternTick = (e.patternTick + 1) % 2;
      if (e.patternTick === 0) {
        // 5 向扇形
        for (let k = -2; k <= 2; k++) {
          const ang = k * 0.28;
          const spd = 235 * unitScale * bulletMult;
          spawnEnemyBullet(e.x, e.y + e.h * 0.38, Math.sin(ang) * spd, Math.cos(ang) * spd, 6.2 * unitScale, '#FF2E93');
        }
      } else {
        // 10 發圓環彈
        const count = 10;
        const spd = 190 * unitScale * bulletMult;
        for (let k = 0; k < count; k++) {
          const ang = (k / count) * TWO_PI + e.phase;
          spawnEnemyBullet(e.x, e.y, Math.cos(ang) * spd, Math.sin(ang) * spd, 5.5 * unitScale, '#FFE066');
        }
      }
      e.fireCd = Math.max(0.82, 1.38 - wave * 0.05);
    }
  }

  function updateFinalBoss(b, dt) {
    b.rot += dt * (b.phase === 1 ? 1.5 : b.phase === 2 ? 2.7 : 4.2);

    if (b.y < b.targetY) {
      b.y += 88 * unitScale * dt;
      return;
    }
    b.entered = true;

    const hpPct = b.hp / b.maxHp;
    const nextPhase = hpPct > 0.66 ? 1 : hpPct > 0.33 ? 2 : 3;
    if (nextPhase !== b.phase) {
      b.phase = nextPhase;
      addShake(10);
      spawnShockwave(b.x, b.y, 18 * unitScale, b.w * 0.85, nextPhase === 2 ? '#FF2E63' : '#E599F7', 0.55);
      showBanner(`PHASE ${nextPhase}`, nextPhase === 2 ? '紅魔核心超載！雷射連發啟動' : '臨界能量爆發！圓環彈幕警報', nextPhase === 2 ? '#FF2E63' : '#E599F7', 1.6);
      if (sfx()) sfx().playBossAlert();
    }

    // 左右機動巡航
    const spdMult = b.phase === 1 ? 1.0 : b.phase === 2 ? 1.35 : 1.65;
    b.x += b.vx * spdMult * dt;
    const pad = b.w * 0.44;
    if (b.x < pad) {
      b.x = pad;
      b.vx = Math.abs(b.vx);
    } else if (b.x > cWidth - pad) {
      b.x = cWidth - pad;
      b.vx = -Math.abs(b.vx);
    }
    b.y = b.targetY + Math.sin(globalTime * 1.8) * 10 * unitScale;

    // 浮遊砲獨立射擊
    b.podCd -= dt;
    if (b.podCd <= 0) {
      const podOffset = b.w * 0.52;
      const podY = b.y + Math.sin(globalTime * 3.1) * 14 * unitScale;
      aimBulletAtPlayer(b.x - podOffset, podY, 270 * unitScale, 5.2 * unitScale, '#FF922B');
      aimBulletAtPlayer(b.x + podOffset, podY, 270 * unitScale, 5.2 * unitScale, '#FF922B');
      b.podCd = b.phase === 3 ? 1.1 : b.phase === 2 ? 1.45 : 2.1;
    }

    // 主武器彈幕（多階段）
    b.fireCd -= dt;
    if (b.fireCd <= 0) {
      if (b.phase === 1) {
        // 階段 1：5 向扇形散彈
        for (let k = -2; k <= 2; k++) {
          const ang = k * 0.27;
          spawnEnemyBullet(b.x, b.y + b.h * 0.34, Math.sin(ang) * 235 * unitScale, Math.cos(ang) * 235 * unitScale, 6.2 * unitScale, '#FF922B');
        }
        b.fireCd = 1.25;
      } else if (b.phase === 2) {
        // 階段 2：雙聯雷射連發 + 扇形
        spawnEnemyBullet(b.x - 24 * unitScale, b.y + b.h * 0.32, 0, 390 * unitScale, 5.8 * unitScale, '#FF2E63');
        spawnEnemyBullet(b.x + 24 * unitScale, b.y + b.h * 0.32, 0, 390 * unitScale, 5.8 * unitScale, '#FF2E63');
        b.fireCd = 0.65;
      } else {
        // 階段 3：雙雷射掃射
        for (let k = -1; k <= 1; k++) {
          const ang = k * 0.22 + Math.sin(globalTime * 2.4) * 0.14;
          spawnEnemyBullet(b.x, b.y + b.h * 0.3, Math.sin(ang) * 320 * unitScale, Math.cos(ang) * 320 * unitScale, 6 * unitScale, '#E599F7');
        }
        b.fireCd = 0.72;
      }
    }

    // 階段 2 / 3 特殊圓環彈幕
    b.specialCd -= dt;
    if (b.specialCd <= 0) {
      if (b.phase === 2) {
        const count = 12;
        for (let k = 0; k < count; k++) {
          const ang = (k / count) * TWO_PI + b.rot * 0.4;
          spawnEnemyBullet(b.x, b.y, Math.cos(ang) * 185 * unitScale, Math.sin(ang) * 185 * unitScale, 5.6 * unitScale, '#FF5B5B');
        }
        b.specialCd = 3.1;
      } else if (b.phase === 3) {
        const count = 16;
        for (let k = 0; k < count; k++) {
          const ang = (k / count) * TWO_PI + b.rot * 0.6;
          spawnEnemyBullet(b.x, b.y, Math.cos(ang) * 195 * unitScale, Math.sin(ang) * 195 * unitScale, 5.8 * unitScale, '#FFFFFF');
        }
        b.specialCd = 2.55;
      } else {
        b.specialCd = 3.2;
      }
    }
  }

  function spawnEnemyBullet(x, y, vx, vy, r, colorHex) {
    enemyBullets.push({ x, y, vx, vy, r, color: colorHex });
  }

  function aimBulletAtPlayer(x, y, speed, r, colorHex) {
    const dx = player.x - x;
    const dy = player.y - y;
    const len = Math.hypot(dx, dy) || 1;
    spawnEnemyBullet(x, y, (dx / len) * speed, (dy / len) * speed, r, colorHex);
  }

  /* ==================== 子彈更新與碰撞 ==================== */
  function updateBullets(dt) {
    // 玩家子彈
    for (let i = playerBullets.length - 1; i >= 0; i--) {
      const b = playerBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.y < -30 || b.x < -30 || b.x > cWidth + 30) {
        playerBullets.splice(i, 1);
        continue;
      }

      let hit = false;
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        const hitW = e.type === 'boss' ? e.w * 0.45 : e.w * 0.56;
        const hitH = e.type === 'boss' ? e.h * 0.44 : e.h * 0.56;
        if (Math.abs(b.x - e.x) < hitW + b.r && Math.abs(b.y - e.y) < hitH + b.r) {
          hit = true;
          e.hp -= b.dmg;
          e.hitFlash = 0.095;
          spawnSparkBurst(b.x, b.y, 5, b.powered ? [255, 224, 102] : [130, 235, 255]);
          if (sfx()) sfx().playHit();

          if (e.hp <= 0) {
            if (e.type === 'boss') {
              beginBossDeathSequence(e);
            } else {
              destroyEnemy(e, j, true);
            }
          }
          break;
        }
      }

      if (hit) {
        playerBullets.splice(i, 1);
      }
      if (gameState !== 'playing') return;
    }

    // 敵方子彈
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const eb = enemyBullets[i];
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;

      if (eb.y > cHeight + 30 || eb.y < -30 || eb.x < -30 || eb.x > cWidth + 30) {
        enemyBullets.splice(i, 1);
        continue;
      }

      if (dist(eb.x, eb.y, player.x, player.y) < eb.r + 9.5 * unitScale) {
        enemyBullets.splice(i, 1);
        damagePlayer(14);
      }
    }
  }

  function destroyEnemy(e, index, byPlayer) {
    enemies.splice(index, 1);
    const big = e.type === 'heavy' || e.type === 'miniboss';
    addShake(e.type === 'miniboss' ? 12 : big ? 7.5 : 4);
    spawnExplosion(e.x, e.y, e.type === 'miniboss' ? 1.8 : big ? 1.25 : 0.85, e.type === 'meteor' ? [200, 175, 145] : [255, 145, 65]);
    if (sfx()) sfx().playExplosion(e.type === 'miniboss' ? 1.65 : big ? 1.1 : 0.72);

    if (byPlayer) {
      totalKills += 1;
      comboTimer = 2.6;
      combo = Math.min(8, combo + 1);
      const gained = Math.round(e.score * (1 + (combo - 1) * 0.1));
      score += gained;
      spawnFloatingText(e.x, e.y - 10 * unitScale, `+${gained}`, e.type === 'miniboss' ? '#FFE066' : '#E6F7FF', big ? 15 * unitScale : 12 * unitScale);

      if (mode === 'story') {
        stageKills += 1;
      } else {
        waveKills += 1;
      }

      // 黃金 Keron 之星掉落機率（無盡 Wave 3 起小幅提高）
      let dropChance = e.type === 'miniboss' ? 1.0 : e.type === 'heavy' ? 0.28 : 0.14;
      if (mode === 'endless' && wave >= 3 && e.type !== 'miniboss') {
        dropChance += 0.1; // Wave 3 起掉落率提升
      }
      if (Math.random() < dropChance) {
        spawnPowerup(e.x, e.y);
      }
    }
  }

  /* ==================== Boss 連鎖爆炸 → 全螢幕大爆破 ==================== */
  function beginBossDeathSequence(b) {
    if (gameState === 'bossDying' || gameState === 'result') return;
    gameState = 'bossDying';
    enemyBullets = [];
    bossDeathTimer = 1.95;
    bossExplosionTick = 0;
    hitStopTimer = 0.09;
    addShake(14);
    spawnExplosion(b.x, b.y, 1.4, [255, 195, 90]);
    if (sfx()) sfx().playExplosion(1.4);
  }

  function updateBossDeathSequence(dt) {
    bossDeathTimer -= dt;
    bossExplosionTick -= dt;

    if (bossRef && bossDeathTimer > 0.25) {
      if (bossExplosionTick <= 0) {
        bossExplosionTick = random(0.11, 0.2);
        const rx = bossRef.x + random(-bossRef.w * 0.44, bossRef.w * 0.44);
        const ry = bossRef.y + random(-bossRef.h * 0.4, bossRef.h * 0.4);
        bossRef.hitFlash = 0.11;
        spawnExplosion(rx, ry, random(0.9, 1.5), [255, random(95, 200), 60]);
        spawnShockwave(rx, ry, 8 * unitScale, 66 * unitScale, '#FFE066', 0.34);
        addShake(11);
        if (sfx()) sfx().playExplosion(1.1);
      }
    }

    if (bossDeathTimer <= 0) {
      // 全螢幕大爆破
      if (bossRef) {
        const bx = bossRef.x;
        const by = bossRef.y;
        score += bossRef.score;
        totalKills += 1;
        spawnExplosion(bx, by, 3.0, [255, 235, 175]);
        spawnShockwave(bx, by, 20 * unitScale, cHeight * 0.85, '#FFFFFF', 0.85);
        spawnShockwave(bx, by, 14 * unitScale, cHeight * 0.65, '#FF4D4D', 0.95);
        spawnShockwave(bx, by, 10 * unitScale, cHeight * 0.48, '#F2C94C', 0.72);
        enemies = enemies.filter((e) => e !== bossRef);
        bossRef = null;
      }
      megaFlash = 1.0;
      addShake(22);
      if (sfx()) {
        sfx().playExplosion(2.4);
        setTimeout(() => sfx() && sfx().playVictory(), 280);
      }

      gameState = 'result';
      pushHud(true);
      setTimeout(() => {
        if (ui()) {
          ui().showResultOverlay({
            mode: 'story',
            victory: true,
            score,
            stage: 5,
            wave
          });
        }
      }, 950);
    }
  }

  function triggerGameOver() {
    gameState = 'result';
    pointer.active = false;
    spawnExplosion(player.x, player.y, 2.1, [255, 160, 70]);
    spawnShockwave(player.x, player.y, 12 * unitScale, 120 * unitScale, '#FF5B5B', 0.65);
    addShake(18);
    if (sfx()) {
      sfx().playExplosion(1.8);
      setTimeout(() => sfx() && sfx().playGameOver(), 220);
    }
    pushHud(true);
    setTimeout(() => {
      if (ui()) {
        ui().showResultOverlay({
          mode,
          victory: false,
          score,
          stage,
          wave
        });
      }
    }, 650);
  }

  /* ==================== 黃金 Keron 之星道具 ==================== */
  function spawnPowerup(x, y) {
    powerups.push({
      x,
      y,
      vy: 96 * unitScale,
      r: 15 * unitScale,
      rot: 0,
      pulse: random(0, TWO_PI)
    });
  }

  function updatePowerups(dt) {
    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i];
      p.y += p.vy * dt;
      p.rot += dt * 2.8;
      p.pulse += dt * 6;

      if (dist(p.x, p.y, player.x, player.y) < p.r + 22 * unitScale) {
        powerups.splice(i, 1);
        player.hp = Math.min(player.maxHp, player.hp + 20);
        player.tripleTimer = TRIPLE_DURATION;
        spawnShockwave(player.x, player.y, 10 * unitScale, 74 * unitScale, '#F2C94C', 0.42);
        spawnSparkBurst(p.x, p.y, 16, [255, 224, 90]);
        spawnFloatingText(player.x, player.y - 36 * unitScale, '+20 HP ★ 3-WAY!', '#FFE066', 14 * unitScale);
        if (sfx()) sfx().playPickup(1.0);
        continue;
      }

      if (p.y > cHeight + 40) {
        powerups.splice(i, 1);
      }
    }
  }

  /* ==================== 粒子、震動與計時器 ==================== */
  function addParticle(p) {
    if (particles.length >= MAX_PARTICLES) {
      particles.shift();
    }
    p.maxLife = p.life;
    particles.push(p);
  }

  function spawnSparkBurst(x, y, count, rgb) {
    for (let i = 0; i < count; i++) {
      const ang = random(0, TWO_PI);
      const spd = random(70, 240) * unitScale;
      addParticle({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: random(2.2, 4.8) * unitScale,
        life: random(0.16, 0.34),
        color: rgb,
        glow: true
      });
    }
  }

  function spawnExplosion(x, y, scale = 1.0, rgb = [255, 145, 55]) {
    const count = Math.min(34, Math.floor(14 * scale));
    for (let i = 0; i < count; i++) {
      const ang = random(0, TWO_PI);
      const spd = random(55, 260 * scale) * unitScale;
      addParticle({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: random(3.5, 9 * scale) * unitScale,
        life: random(0.28, 0.62),
        color: i % 3 === 0 ? [255, 245, 200] : rgb,
        glow: true
      });
    }
    spawnShockwave(x, y, 8 * unitScale, 46 * scale * unitScale, '#FFE066', 0.34);
  }

  function spawnShockwave(x, y, startR, endR, colorHex, duration) {
    shockwaves.push({ x, y, startR, endR, r: startR, color: colorHex, life: duration, maxLife: duration });
  }

  function spawnFloatingText(x, y, text, colorHex, size) {
    floatingTexts.push({ x, y, text, color: colorHex, size, vy: -52 * unitScale, life: 0.78, maxLife: 0.78 });
  }

  function addShake(amount) {
    shakeMag = Math.max(shakeMag, amount);
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }

    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const s = shockwaves[i];
      s.life -= dt;
      if (s.life <= 0) {
        shockwaves.splice(i, 1);
        continue;
      }
      const t = 1 - s.life / s.maxLife;
      s.r = lerp(s.startR, s.endR, 1 - Math.pow(1 - t, 2.2));
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const f = floatingTexts[i];
      f.life -= dt;
      if (f.life <= 0) {
        floatingTexts.splice(i, 1);
        continue;
      }
      f.y += f.vy * dt;
    }

    for (let i = afterimages.length - 1; i >= 0; i--) {
      const a = afterimages[i];
      a.alpha -= 620 * dt;
      if (a.alpha <= 0) afterimages.splice(i, 1);
    }
  }

  function updateTimers(dt) {
    if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - dt);
    if (shakeMag > 0) shakeMag = Math.max(0, shakeMag - dt * 32);
    if (megaFlash > 0) megaFlash = Math.max(0, megaFlash - dt * 1.15);
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) combo = 1;
    }
  }

  /* ==================== HUD 狀態同步 ==================== */
  function pushHud(force) {
    const appUi = ui();
    if (!appUi) return;

    let intel = '待機中：請選擇劇情闖關或無盡挑戰模式開始作戰。';
    if (gameState !== 'standby') {
      if (mode === 'story') {
        intel = STAGE_CONFIG[stage] ? STAGE_CONFIG[stage].intel : '';
      } else {
        intel = `無盡波次 Wave ${wave}：${wave >= 3 ? '黃金之星掉落加成啟動！' : '擊破敵軍提升波次！'}（剩餘 ${Math.max(0, waveTarget - waveKills)} 擊破升級）`;
      }
    }

    appUi.updateHud({
      mode: gameState === 'standby' ? 'standby' : mode,
      stage,
      wave,
      hp: player.hp,
      maxHp: player.maxHp,
      score,
      dashCooldown: player.dashCooldown,
      dashReadyPct: 1 - player.dashCooldown / DASH_COOLDOWN,
      tripleTimer: player.tripleTimer,
      kills: totalKills,
      combo,
      intel
    });
  }

  /* ==================== 繪圖總排程 ==================== */
  function renderScene() {
    push();
    // 畫面微震動
    if (shakeMag > 0.2) {
      translate(random(-shakeMag, shakeMag), random(-shakeMag, shakeMag));
    }

    drawSpaceBackdrop();

    // 衝刺與擺動機殘影
    drawAfterimages();

    // 黃金 Keron 之星
    for (let i = 0; i < powerups.length; i++) {
      drawGoldenKeronStar(powerups[i]);
    }

    // 敵機與 Boss
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.type === 'scout') drawScoutDrone(e);
      else if (e.type === 'weaver') drawFastWeaver(e);
      else if (e.type === 'heavy') drawHeavyCruiser(e);
      else if (e.type === 'meteor') drawMeteor(e);
      else if (e.type === 'miniboss') drawMiniBoss(e);
      else if (e.type === 'boss') drawFinalBoss(e);
    }

    // 玩家 Keron 旗艦機
    if (gameState !== 'result' || player.hp > 0) {
      drawPlayerShip();
    }

    // 子彈
    drawBullets();

    // 震波與粒子
    drawShockwaves();
    drawParticles();

    // 飄浮分數
    drawFloatingTexts();

    pop();

    // Boss 血條（固定於畫面上方不被震動影響）
    if (bossRef && (gameState === 'playing' || gameState === 'bossDying')) {
      drawBossHealthBar(bossRef);
    }

    // 關卡 / 波次橫幅
    if (bannerTimer > 0 && gameState !== 'standby') {
      drawCenterBanner();
    }

    // 全螢幕大爆破閃白
    if (megaFlash > 0.01) {
      fill(255, 245, 230, megaFlash * 255);
      rect(0, 0, cWidth, cHeight);
    }
  }

  /* ==================== 精細向量繪製：五芒星工具 ==================== */
  function drawStarShape(x, y, outerR, innerR, points = 5) {
    beginShape();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const ang = (i * Math.PI) / points - Math.PI / 2;
      vertex(x + Math.cos(ang) * r, y + Math.sin(ang) * r);
    }
    endShape(CLOSE);
  }

  /* ==================== 精細向量繪製：玩家 Keron 旗艦機 ==================== */
  function drawPlayerShip() {
    push();
    translate(player.x, player.y);
    rotate(player.tilt);
    const s = unitScale * 1.12;
    scale(s);

    // 衝刺無敵護盾光環
    if (player.invulnTimer > 0 && gameState === 'playing') {
      const blink = player.dashTimer > 0 ? 1 : 0.45 + 0.45 * Math.sin(globalTime * 28);
      noFill();
      stroke(player.dashTimer > 0 ? 56 : 149, player.dashTimer > 0 ? 217 : 217, player.dashTimer > 0 ? 245 : 95, 195 * blink);
      strokeWeight(2.4);
      ellipse(0, 0, 68, 72);
    }

    // 三向強化砲金色能量暈
    if (player.tripleTimer > 0) {
      noStroke();
      fill(242, 201, 76, 36 + 20 * Math.sin(globalTime * 14));
      ellipse(0, 0, 74, 62);
    }

    // 雙噴射引擎尾焰（藍白等離子，隨速度伸縮）
    const speedFactor = constrain(1 - player.vy / (450 * unitScale), 0.72, 1.55);
    const dashFlame = player.dashTimer > 0 ? 1.85 : 1.0;
    const flameLen = (16 + Math.sin(globalTime * 42) * 5) * speedFactor * dashFlame;
    [-8.5, 8.5].forEach((ex) => {
      // 外焰
      noStroke();
      fill(40, 175, 255, 200);
      beginShape();
      vertex(ex - 4.5, 20);
      vertex(ex, 20 + flameLen);
      vertex(ex + 4.5, 20);
      endShape(CLOSE);
      // 內核心白焰
      fill(235, 252, 255, 240);
      beginShape();
      vertex(ex - 2.3, 20);
      vertex(ex, 20 + flameLen * 0.62);
      vertex(ex + 2.3, 20);
      endShape(CLOSE);
    });

    // 兩翼下方雙聯裝砲管
    const gunGlow = player.tripleTimer > 0 ? '#FFE066' : '#38D9F5';
    [-14, 14].forEach((gx) => {
      fill('#2B3647');
      stroke('#101722');
      strokeWeight(1);
      rect(gx - 2.6, -15, 5.2, 22, 1.5);
      noStroke();
      fill(gunGlow);
      circle(gx, -15, 4.2);
    });

    const isFlash = player.hitFlash > 0;

    // 主複合三角翼（軍綠色底裝甲）
    fill(isFlash ? '#FFFFFF' : '#4E8232');
    stroke(isFlash ? '#FFFFFF' : '#1E3411');
    strokeWeight(1.4);
    beginShape();
    vertex(0, -32);
    vertex(9, -12);
    vertex(28, 12);
    vertex(24, 21);
    vertex(11, 16);
    vertex(0, 22);
    vertex(-11, 16);
    vertex(-24, 21);
    vertex(-28, 12);
    vertex(-9, -12);
    endShape(CLOSE);

    // 翼面亮黃色複合裝甲切塊
    if (!isFlash) {
      noStroke();
      fill('#F2C94C');
      beginShape();
      vertex(-9, -5);
      vertex(-25, 11);
      vertex(-22, 17);
      vertex(-10, 9);
      endShape(CLOSE);

      beginShape();
      vertex(9, -5);
      vertex(25, 11);
      vertex(22, 17);
      vertex(10, 9);
      endShape(CLOSE);

      // 中層軍綠亮面裝甲板
      fill('#6CA843');
      beginShape();
      vertex(0, -29);
      vertex(8, -5);
      vertex(12, 18);
      vertex(0, 14);
      vertex(-12, 18);
      vertex(-8, -5);
      endShape(CLOSE);

      // 尾翼穩定片
      fill('#33581E');
      beginShape();
      vertex(-14, 14);
      vertex(-20, 24);
      vertex(-11, 22);
      endShape(CLOSE);
      beginShape();
      vertex(14, 14);
      vertex(20, 24);
      vertex(11, 22);
      endShape(CLOSE);

      // 機頭尖銳能量導流罩與白色高光條
      fill('#FFE066');
      beginShape();
      vertex(0, -33);
      vertex(4.5, -18);
      vertex(-4.5, -18);
      endShape(CLOSE);

      fill(255, 255, 255, 220);
      beginShape();
      vertex(0, -32);
      vertex(1.6, -15);
      vertex(-1.6, -15);
      endShape(CLOSE);

      // 引擎噴口環
      fill('#1F2633');
      rect(-12, 17, 7, 5, 1.5);
      rect(5, 17, 7, 5, 1.5);

      // 中央發光青藍/翡翠綠玻璃座艙罩
      fill('#133E4D');
      stroke('#66F2D8');
      strokeWeight(1.1);
      ellipse(0, -5, 11, 19);
      noStroke();
      fill('#38E8C6');
      ellipse(0, -6, 6.8, 12.5);
      fill(255, 255, 255, 190);
      ellipse(-1.4, -9, 2.5, 5.2);

      // Keron 五芒星徽章（機腹顯眼辨識）
      fill('#F2C94C');
      stroke('#A33219');
      strokeWeight(0.8);
      drawStarShape(0, 9, 6.4, 2.9, 5);
    }

    pop();
  }

  /* ==================== 精細向量繪製：小型偵察無人機 ==================== */
  function drawScoutDrone(e) {
    push();
    translate(e.x, e.y);
    const s = unitScale;
    scale(s);

    // 微小尾焰
    noStroke();
    fill(255, 85, 65, 190);
    triangle(-5, -14, 0, -24 - Math.sin(globalTime * 35 + e.phase) * 3, 5, -14);

    const flash = e.hitFlash > 0;
    // 流線型暗藍/紫黑飛翼
    fill(flash ? '#FFFFFF' : '#1E2547');
    stroke(flash ? '#FFFFFF' : '#586BA4');
    strokeWeight(1.2);
    beginShape();
    vertex(0, 18);
    vertex(19, -4);
    vertex(14, -14);
    vertex(5, -8);
    vertex(0, -13);
    vertex(-5, -8);
    vertex(-14, -14);
    vertex(-19, -4);
    endShape(CLOSE);

    if (!flash) {
      // 上層裝甲刻面
      noStroke();
      fill('#343F73');
      beginShape();
      vertex(0, 14);
      vertex(11, -3);
      vertex(0, -9);
      vertex(-11, -3);
      endShape(CLOSE);

      // 紅色發光獨眼感測器
      fill(255, 45, 45, 70);
      circle(0, 3, 14);
      fill('#FF2E2E');
      circle(0, 3, 8);
      fill('#FFFFFF');
      circle(-1.5, 1.5, 2.6);
    }

    pop();
  }

  /* ==================== 精細向量繪製：高速擺動機 ==================== */
  function drawFastWeaver(e) {
    push();
    translate(e.x, e.y);
    const s = unitScale;
    scale(s);

    // 推進焰
    noStroke();
    fill(255, 46, 147, 190);
    triangle(-6, -15, 0, -28 - Math.sin(globalTime * 42 + e.phase) * 4, 6, -15);

    const flash = e.hitFlash > 0;
    // 前掠翼主體
    fill(flash ? '#FFFFFF' : '#2A143F');
    stroke(flash ? '#FFFFFF' : '#FF2E93');
    strokeWeight(1.3);
    beginShape();
    vertex(0, 22);
    vertex(7, 2);
    vertex(22, 10);
    vertex(16, -14);
    vertex(5, -8);
    vertex(0, -18);
    vertex(-5, -8);
    vertex(-16, -14);
    vertex(-22, 10);
    vertex(-7, 2);
    endShape(CLOSE);

    if (!flash) {
      // 兩翼霓虹洋紅光條
      stroke('#FF62B0');
      strokeWeight(2.2);
      line(-19, 8, -14, -11);
      line(19, 8, 14, -11);

      // 發光核心
      noStroke();
      fill('#FF2E93');
      beginShape();
      vertex(0, 12);
      vertex(4.5, -2);
      vertex(0, -10);
      vertex(-4.5, -2);
      endShape(CLOSE);
      fill('#FFE6F3');
      ellipse(0, 1, 3.2, 8);
    }

    pop();
  }

  /* ==================== 精細向量繪製：重型砲台機 ==================== */
  function drawHeavyCruiser(e) {
    push();
    translate(e.x, e.y);
    const s = unitScale;
    scale(s);

    // 雙引擎火焰
    noStroke();
    fill(56, 217, 245, 195);
    [-12, 12].forEach((ex) => {
      triangle(ex - 4, -22, ex, -32 - Math.sin(globalTime * 28 + e.phase) * 3, ex + 4, -22);
    });

    const flash = e.hitFlash > 0;
    // 六角重裝甲堡壘主體
    fill(flash ? '#FFFFFF' : '#354052');
    stroke(flash ? '#FFFFFF' : '#7B8FA8');
    strokeWeight(1.8);
    beginShape();
    vertex(-14, -24);
    vertex(14, -24);
    vertex(29, -3);
    vertex(18, 22);
    vertex(-18, 22);
    vertex(-29, -3);
    endShape(CLOSE);

    if (!flash) {
      // 內層裝甲與機械縫線
      fill('#222A38');
      stroke('#50617A');
      strokeWeight(1.1);
      beginShape();
      vertex(-9, -16);
      vertex(9, -16);
      vertex(19, -2);
      vertex(11, 14);
      vertex(-11, 14);
      vertex(-19, -2);
      endShape(CLOSE);

      line(-22, -3, -12, -3);
      line(12, -3, 22, -3);
      line(0, -24, 0, -14);

      // 雙門發光電漿砲口
      [-14, 14].forEach((gx) => {
        fill('#141A24');
        stroke('#6E829E');
        rect(gx - 4.5, 11, 9, 16, 2);
        noStroke();
        const glowR = 6 + e.chargeGlow * 8;
        fill(56, 217, 245, 100 + e.chargeGlow * 140);
        circle(gx, 26, glowR);
        fill('#E3FAFF');
        circle(gx, 26, 3.6 + e.chargeGlow * 2);
      });

      // 中央反應核
      fill(56, 217, 245, 80);
      circle(0, -1, 18);
      fill('#38D9F5');
      circle(0, -1, 11);
      fill('#FFFFFF');
      circle(0, -1, 5);
    }

    pop();
  }

  /* ==================== 精細向量繪製：宇宙隕石 ==================== */
  function drawMeteor(e) {
    push();
    translate(e.x, e.y);
    rotate(e.rot);
    const flash = e.hitFlash > 0;

    fill(flash ? '#FFFFFF' : '#574E4A');
    stroke(flash ? '#FFFFFF' : '#9C8D82');
    strokeWeight(1.5);
    beginShape();
    for (let i = 0; i < e.verts.length; i++) {
      vertex(e.verts[i].x, e.verts[i].y);
    }
    endShape(CLOSE);

    if (!flash) {
      noStroke();
      fill('#3B3330');
      circle(-e.r * 0.25, -e.r * 0.16, e.r * 0.45);
      circle(e.r * 0.28, e.r * 0.22, e.r * 0.34);
      fill('#7C6F66');
      circle(-e.r * 0.15, e.r * 0.3, e.r * 0.22);
    }

    pop();
  }

  /* ==================== 精細向量繪製：強化版精英小 Boss ==================== */
  function drawMiniBoss(e) {
    push();
    translate(e.x, e.y);
    const s = unitScale * 1.15;
    scale(s);

    // 雙引擎火焰
    noStroke();
    fill(255, 70, 150, 210);
    [-22, 22].forEach((ex) => {
      triangle(ex - 6, -24, ex, -39 - Math.sin(globalTime * 36) * 5, ex + 6, -24);
    });

    const flash = e.hitFlash > 0;
    fill(flash ? '#FFFFFF' : '#4C1732');
    stroke(flash ? '#FFFFFF' : '#FF4D94');
    strokeWeight(1.8);
    beginShape();
    vertex(0, 30);
    vertex(18, 18);
    vertex(44, 6);
    vertex(36, -22);
    vertex(14, -28);
    vertex(0, -18);
    vertex(-14, -28);
    vertex(-36, -22);
    vertex(-44, 6);
    vertex(-18, 18);
    endShape(CLOSE);

    if (!flash) {
      fill('#241224');
      stroke('#9C36B5');
      strokeWeight(1.2);
      ellipse(0, 0, 26, 26);

      // 旋轉核
      push();
      rotate(globalTime * 3.5);
      noFill();
      stroke('#FFE066');
      strokeWeight(2);
      arc(0, 0, 20, 20, 0, PI * 0.75);
      arc(0, 0, 20, 20, PI, PI * 1.75);
      pop();

      noStroke();
      fill('#FF2E93');
      circle(0, 0, 11);
      fill('#FFFFFF');
      circle(0, 0, 4.8);
    }

    pop();

    // 頭頂迷你 HP 條
    const bw = e.w * 0.85;
    const pct = constrain(e.hp / e.maxHp, 0, 1);
    fill(10, 15, 28, 220);
    rect(e.x - bw * 0.5, e.y - e.h * 0.66, bw, 5, 3);
    fill('#FF2E93');
    rect(e.x - bw * 0.5, e.y - e.h * 0.66, bw * pct, 5, 3);
  }

  /* ==================== 精細向量繪製：最終 Boss（Giroro 紅魔旗艦） ==================== */
  function drawFinalBoss(b) {
    push();
    translate(b.x, b.y);
    const s = b.w / 240;
    scale(s);

    const coreColor = b.phase === 1 ? '#FF922B' : b.phase === 2 ? '#FF2E63' : '#E599F7';
    const coreInner = b.phase === 3 ? '#FFFFFF' : '#FFE066';
    const flash = b.hitFlash > 0;

    // 三組大型後部推進器噴焰
    noStroke();
    const fLen = 30 + Math.sin(globalTime * 38) * 8;
    [-58, 0, 58].forEach((tx) => {
      fill(255, 70, 55, 210);
      triangle(tx - 12, -52, tx, -52 - fLen, tx + 12, -52);
      fill(255, 230, 150, 235);
      triangle(tx - 6, -52, tx, -52 - fLen * 0.58, tx + 6, -52);
    });

    // 左右浮遊砲（Wing Funnel Pods）
    const podBob = Math.sin(globalTime * 3.1) * 14;
    [-124, 124].forEach((px, idx) => {
      push();
      translate(px, podBob * (idx === 0 ? 1 : -1));
      fill(flash ? '#FFFFFF' : '#262B36');
      stroke(flash ? '#FFFFFF' : coreColor);
      strokeWeight(1.8);
      beginShape();
      vertex(0, 22);
      vertex(12, 2);
      vertex(9, -18);
      vertex(-9, -18);
      vertex(-12, 2);
      endShape(CLOSE);
      noStroke();
      fill(coreColor);
      circle(0, 10, 8);
      fill('#FFFFFF');
      circle(0, 10, 3.4);
      pop();
    });

    // 黑鐵底層巨翼裝甲
    fill(flash ? '#FFFFFF' : '#1F242F');
    stroke(flash ? '#FFFFFF' : '#631D22');
    strokeWeight(2.2);
    beginShape();
    vertex(0, 72);
    vertex(28, 46);
    vertex(78, 36);
    vertex(112, 12);
    vertex(102, -38);
    vertex(66, -56);
    vertex(22, -46);
    vertex(0, -34);
    vertex(-22, -46);
    vertex(-66, -56);
    vertex(-102, -38);
    vertex(-112, 12);
    vertex(-78, 36);
    vertex(-28, 46);
    endShape(CLOSE);

    if (!flash) {
      // 暗紅主裝甲板
      fill('#9B1C1C');
      stroke('#2E0808');
      strokeWeight(1.8);
      beginShape();
      vertex(0, 62);
      vertex(22, 34);
      vertex(64, 24);
      vertex(88, 6);
      vertex(82, -26);
      vertex(48, -42);
      vertex(0, -28);
      vertex(-48, -42);
      vertex(-82, -26);
      vertex(-88, 6);
      vertex(-64, 24);
      vertex(-22, 34);
      endShape(CLOSE);

      // 亮紅上層裝甲肋骨
      noStroke();
      fill('#C92A2A');
      beginShape();
      vertex(-48, -32);
      vertex(-74, -4);
      vertex(-54, 16);
      vertex(-30, 8);
      endShape(CLOSE);
      beginShape();
      vertex(48, -32);
      vertex(74, -4);
      vertex(54, 16);
      vertex(30, 8);
      endShape(CLOSE);

      // Giroro 招牌斜線傷痕徽記（右翼）
      stroke('#FF6B6B');
      strokeWeight(3.2);
      line(34, -22, 58, 12);

      // 裝甲細節線與主砲口
      stroke('#12151C');
      strokeWeight(1.8);
      line(-86, 6, -42, 6);
      line(42, 6, 86, 6);
      fill('#151922');
      rect(-30, 42, 12, 18, 2);
      rect(18, 42, 12, 18, 2);
      noStroke();
      fill(coreColor);
      circle(-24, 59, 6);
      circle(24, 59, 6);

      // 艦橋護目鏡
      fill('#18080A');
      stroke('#FF4D4D');
      strokeWeight(1.5);
      beginShape();
      vertex(-24, -18);
      vertex(24, -18);
      vertex(18, -32);
      vertex(-18, -32);
      endShape(CLOSE);

      // 中央巨型旋轉能量核心（隨階段變色）
      fill(coreColor);
      circle(0, 8, 46);
      fill('#140C18');
      circle(0, 8, 36);

      push();
      translate(0, 8);
      rotate(b.rot);
      stroke(coreColor);
      strokeWeight(4);
      noFill();
      for (let k = 0; k < 4; k++) {
        arc(0, 0, 32, 32, k * HALF_PI + 0.18, (k + 1) * HALF_PI - 0.18);
      }
      fill(coreColor);
      noStroke();
      drawStarShape(0, 0, 14, 7, 6);
      pop();

      fill(coreInner);
      circle(0, 8, 12 + Math.sin(globalTime * 16) * 2.2);
    }

    pop();
  }

  function drawBossHealthBar(b) {
    const topY = isMobileLayout() ? 66 : 16;
    const barW = Math.min(cWidth * 0.84, 340);
    const x = (cWidth - barW) * 0.5;
    const pct = constrain(b.hp / b.maxHp, 0, 1);

    fill(6, 10, 24, 225);
    stroke(b.phase === 3 ? '#E599F7' : '#FF4D4D');
    strokeWeight(1.6);
    rect(x, topY, barW, 14, 7);

    noStroke();
    const fillHex = b.phase === 1 ? '#FF922B' : b.phase === 2 ? '#FF2E63' : '#E599F7';
    fill(fillHex);
    rect(x + 2, topY + 2, Math.max(0, (barW - 4) * pct), 10, 5);

    fill('#FFFFFF');
    textAlign(CENTER, BOTTOM);
    textSize(Math.max(10, 11 * unitScale));
    textStyle(BOLD);
    text(`GIRORO 紅魔旗艦 [PHASE ${b.phase}]`, cWidth * 0.5, topY - 3);
    textStyle(NORMAL);
  }

  /* ==================== 黃金 Keron 之星道具繪製 ==================== */
  function drawGoldenKeronStar(p) {
    push();
    translate(p.x, p.y);
    const glowSize = p.r * (2.2 + 0.35 * Math.sin(p.pulse));
    noStroke();
    fill(242, 201, 76, 75);
    circle(0, 0, glowSize);
    rotate(p.rot);
    fill('#FFE066');
    stroke('#FFF8DC');
    strokeWeight(1.4);
    drawStarShape(0, 0, p.r, p.r * 0.45, 5);
    fill('#E03131');
    noStroke();
    circle(0, 0, p.r * 0.36);
    pop();
  }

  /* ==================== 子彈、殘影、粒子與橫幅 ==================== */
  function drawAfterimages() {
    noStroke();
    for (let i = 0; i < afterimages.length; i++) {
      const a = afterimages[i];
      push();
      translate(a.x, a.y);
      if (a.type === 'player') {
        rotate(a.tilt);
        scale(unitScale * 1.12);
        fill(a.color[0], a.color[1], a.color[2], a.alpha * 0.55);
        triangle(0, -30, 26, 16, -26, 16);
      } else {
        scale(unitScale);
        fill(a.color[0], a.color[1], a.color[2], a.alpha * 0.48);
        triangle(0, 20, 18, -12, -18, -12);
      }
      pop();
    }
  }

  function drawBullets() {
    noStroke();
    // 玩家子彈
    for (let i = 0; i < playerBullets.length; i++) {
      const b = playerBullets[i];
      if (b.powered) {
        fill(242, 201, 76, 110);
        ellipse(b.x, b.y, b.r * 2.8, b.r * 5.2);
        fill('#FFF3B0');
        rect(b.x - b.r * 0.55, b.y - b.r * 2.1, b.r * 1.1, b.r * 4.2, 4);
      } else {
        fill(56, 217, 245, 110);
        ellipse(b.x, b.y, b.r * 2.6, b.r * 4.8);
        fill('#E6FCFF');
        rect(b.x - b.r * 0.48, b.y - b.r * 1.9, b.r * 0.96, b.r * 3.8, 3);
      }
    }

    // 敵方子彈
    for (let i = 0; i < enemyBullets.length; i++) {
      const eb = enemyBullets[i];
      fill(255, 255, 255, 48);
      circle(eb.x, eb.y, eb.r * 3.0);
      fill(eb.color);
      circle(eb.x, eb.y, eb.r * 2.0);
      fill('#FFFFFF');
      circle(eb.x, eb.y, eb.r * 0.9);
    }
  }

  function drawShockwaves() {
    noFill();
    for (let i = 0; i < shockwaves.length; i++) {
      const s = shockwaves[i];
      const alpha = (s.life / s.maxLife) * 230;
      const c = color(s.color);
      c.setAlpha(alpha);
      stroke(c);
      strokeWeight(2.5 * (s.life / s.maxLife) + 0.8);
      circle(s.x, s.y, s.r * 2);
    }
    noStroke();
  }

  function drawParticles() {
    noStroke();
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const alpha = (p.life / p.maxLife) * 245;
      fill(p.color[0], p.color[1], p.color[2], alpha);
      circle(p.x, p.y, p.size * (0.4 + 0.6 * (p.life / p.maxLife)));
    }
  }

  function drawFloatingTexts() {
    textAlign(CENTER, CENTER);
    textStyle(BOLD);
    for (let i = 0; i < floatingTexts.length; i++) {
      const f = floatingTexts[i];
      const alpha = Math.min(255, (f.life / f.maxLife) * 320);
      const c = color(f.color);
      c.setAlpha(alpha);
      fill(0, 0, 0, alpha * 0.7);
      textSize(f.size);
      text(f.text, f.x + 1, f.y + 1);
      fill(c);
      text(f.text, f.x, f.y);
    }
    textStyle(NORMAL);
  }

  function drawCenterBanner() {
    const fade = Math.min(1, bannerTimer * 2.2);
    push();
    translate(cWidth * 0.5, cHeight * 0.42);
    fill(4, 10, 26, 200 * fade);
    stroke(bannerColor);
    strokeWeight(1.8);
    const bw = Math.min(cWidth * 0.9, 340);
    rect(-bw * 0.5, -36, bw, 72, 12);

    noStroke();
    textAlign(CENTER, CENTER);
    textStyle(BOLD);
    const tc = color(bannerColor);
    tc.setAlpha(255 * fade);
    fill(tc);
    textSize(clampNum(cWidth * 0.068, 18, 28));
    text(bannerTitle, 0, -10);

    fill(238, 244, 255, 240 * fade);
    textStyle(NORMAL);
    textSize(clampNum(cWidth * 0.036, 12, 15));
    text(bannerSub, 0, 18);
    pop();
  }

  function clampNum(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  /* ==================== 對外接口供 script.js 呼叫 ==================== */
  window.KeronGame = {
    start: startNewGame,
    stop: stopGame,
    triggerDash,
    resize: () => {
      if (typeof window.windowResized === 'function') {
        window.windowResized();
      }
    },
    isPlaying: () => gameState === 'playing' || gameState === 'stageClear' || gameState === 'bossDying'
  };
})();
