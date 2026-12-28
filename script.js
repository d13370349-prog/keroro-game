/* ==========================================================================
   Keron星 藍星制空權爭奪戰：宇宙遠征篇 - script.js
   負責：
   1. Web Audio API 即時合成音效系統（無任何外部音檔）
   2. localStorage 本地排行榜（預設 3 筆 Keron 假資料、前 10 名持久化、黃色高亮）
   3. Scrollytelling 捲動視差、IntersectionObserver 淡入、右側出擊進度條
   4. UI 狀態切換、雙模式啟動、HUD 更新、手機觸控 DASH 按鈕與防捲動鍵盤監聽
   ========================================================================== */

(() => {
  'use strict';

  /* ==================== 1. Web Audio API 合成音效引擎 ==================== */
  class SynthAudio {
    constructor() {
      this.ctx = null;
      this.noiseBuffer = null;
      this.muted = false;
      this.lastLaserTime = 0;
      this.lastHitTime = 0;
      this.lastExplosionTime = 0;
    }

    ensureContext() {
      if (this.muted) return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.noiseBuffer = this.createNoiseBuffer();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    unlock() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    }

    createNoiseBuffer() {
      if (!this.ctx) return null;
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * 1.0);
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    toggleMute() {
      this.muted = !this.muted;
      if (!this.muted) {
        this.unlock();
        this.playPickup(0.5);
      }
      return this.muted;
    }

    isMuted() {
      return this.muted;
    }

    // 雷射發射音效
    playLaser(powered = false) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      if (now - this.lastLaserTime < 0.065) return;
      this.lastLaserTime = now;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = powered ? 'sawtooth' : 'triangle';

      const base = powered ? 1040 : 880;
      const jitter = (Math.random() - 0.5) * 90;
      osc.frequency.setValueAtTime(base + jitter, now);
      osc.frequency.exponentialRampToValueAtTime(powered ? 240 : 190, now + 0.09);

      gain.gain.setValueAtTime(0.065, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    }

    // 命中火花音效
    playHit() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      if (now - this.lastHitTime < 0.045) return;
      this.lastHitTime = now;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1450 + Math.random() * 350, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.045);

      gain.gain.setValueAtTime(0.032, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
    }

    // 衝刺推進音效
    playDash() {
      const ctx = this.ensureContext();
      if (!ctx || !this.noiseBuffer) return;
      const now = ctx.currentTime;

      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(2.6, now);
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.exponentialRampToValueAtTime(2200, now + 0.16);
      filter.frequency.exponentialRampToValueAtTime(480, now + 0.3);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.31);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.32);

      // 高頻渦輪音
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.18);
      oscGain.gain.setValueAtTime(0.06, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    }

    // 爆炸低頻音（size: 0.5 小型 ~ 1.0 標準 ~ 2.4 Boss 大爆破）
    playExplosion(size = 1.0) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      if (size <= 1.0 && now - this.lastExplosionTime < 0.04) return;
      this.lastExplosionTime = now;

      const dur = Math.min(1.15, 0.28 + size * 0.24);
      const vol = Math.min(0.24, 0.09 + size * 0.05);

      // 低頻下沉震波
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(140 / Math.max(0.7, size * 0.6), now);
      sub.frequency.exponentialRampToValueAtTime(28, now + dur);

      subGain.gain.setValueAtTime(vol, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + dur + 0.02);

      // 低通雜訊爆裂
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1200 + size * 300, now);
        lp.frequency.exponentialRampToValueAtTime(120, now + dur);

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(vol * 0.85, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        src.connect(lp);
        lp.connect(nGain);
        nGain.connect(ctx.destination);
        src.start(now);
        src.stop(now + dur + 0.02);
      }
    }

    // 玩家受擊
    playPlayerHit() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.24);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    }

    // 拾取黃金 Keron 之星
    playPickup(volScale = 1) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.055;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.075 * volScale, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.17);
      });
    }

    // 關卡過關音效
    playStageClear() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const seq = [
        { f: 523.25, t: 0, d: 0.12 },
        { f: 659.25, t: 0.11, d: 0.12 },
        { f: 783.99, t: 0.22, d: 0.14 },
        { f: 1046.5, t: 0.36, d: 0.38 }
      ];
      seq.forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.f, now + n.t);
        gain.gain.setValueAtTime(0.095, now + n.t);
        gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.t);
        osc.stop(now + n.t + n.d + 0.02);
      });
    }

    // 全破關勝利音效
    playVictory() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const melody = [
        { f: 523.25, t: 0, d: 0.15 },
        { f: 659.25, t: 0.14, d: 0.15 },
        { f: 783.99, t: 0.28, d: 0.15 },
        { f: 1046.5, t: 0.42, d: 0.26 },
        { f: 987.77, t: 0.66, d: 0.14 },
        { f: 1046.5, t: 0.8, d: 0.6 }
      ];
      melody.forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.f, now + n.t);
        gain.gain.setValueAtTime(0.11, now + n.t);
        gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.t);
        osc.stop(now + n.t + n.d + 0.03);
      });
    }

    // Boss 降臨警報
    playBossAlert() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      for (let i = 0; i < 3; i++) {
        const t = now + i * 0.34;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(440, t);
        osc.frequency.linearRampToValueAtTime(220, t + 0.28);
        gain.gain.setValueAtTime(0.07, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.31);
      }
    }

    // 任務失敗音效
    playGameOver() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [392, 349.23, 311.13, 220];
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.16;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.2);
        gain.gain.setValueAtTime(0.08, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.25);
      });
    }
  }

  /* ==================== 2. localStorage 排行榜系統 ==================== */
  const STORAGE_KEY = 'keron_expedition_leaderboard_v1';
  const MAX_RECORDS = 10;

  const DEFAULT_RECORDS = [
    { id: 'seed-keroro', name: 'Keroro', score: 4500, wave: 6 },
    { id: 'seed-giroro', name: 'Giroro', score: 3200, wave: 4 },
    { id: 'seed-tamama', name: 'Tamama', score: 1800, wave: 2 }
  ];

  const Leaderboard = {
    lastHighlightId: null,

    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_RECORDS));
          return DEFAULT_RECORDS.slice();
        }
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed) || parsed.length === 0) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_RECORDS));
          return DEFAULT_RECORDS.slice();
        }
        return parsed
          .filter((item) => item && typeof item.score === 'number')
          .sort((a, b) => b.score - a.score || b.wave - a.wave)
          .slice(0, MAX_RECORDS);
      } catch (_err) {
        return DEFAULT_RECORDS.slice();
      }
    },

    add(rawName, score, wave) {
      const cleanName = String(rawName || '')
        .trim()
        .slice(0, 12) || 'Keron 新兵';
      const entry = {
        id: 'rec-' + Date.now() + '-' + Math.floor(Math.random() * 10000),
        name: cleanName,
        score: Math.max(0, Math.floor(Number(score) || 0)),
        wave: Math.max(1, Math.floor(Number(wave) || 1))
      };

      const list = this.load();
      list.push(entry);
      list.sort((a, b) => b.score - a.score || b.wave - a.wave);
      const top10 = list.slice(0, MAX_RECORDS);
      const rankIndex = top10.findIndex((item) => item.id === entry.id);

      this.lastHighlightId = rankIndex >= 0 ? entry.id : null;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(top10));
      } catch (_err) {
        // localStorage 不可用時仍保留記憶體顯示
      }

      return {
        list: top10,
        rank: rankIndex >= 0 ? rankIndex + 1 : -1,
        entry
      };
    },

    renderTo(tbodyEl, highlightId = this.lastHighlightId) {
      if (!tbodyEl) return;
      const list = this.load();
      tbodyEl.innerHTML = '';

      list.forEach((item, idx) => {
        const tr = document.createElement('tr');
        const rank = idx + 1;
        if (highlightId && item.id === highlightId) {
          tr.classList.add('is-highlight');
        }

        const tdRank = document.createElement('td');
        tdRank.textContent = rank <= 3 ? `#${rank}` : String(rank);
        if (rank === 1) tdRank.classList.add('lb-rank-1');
        if (rank === 2) tdRank.classList.add('lb-rank-2');
        if (rank === 3) tdRank.classList.add('lb-rank-3');

        const tdName = document.createElement('td');
        tdName.textContent = item.name;

        const tdScore = document.createElement('td');
        tdScore.textContent = Number(item.score).toLocaleString('en-US');

        const tdWave = document.createElement('td');
        tdWave.textContent = `Wave ${item.wave}`;

        tr.appendChild(tdRank);
        tr.appendChild(tdName);
        tr.appendChild(tdScore);
        tr.appendChild(tdWave);
        tbodyEl.appendChild(tr);
      });
    },

    renderAll(highlightId = this.lastHighlightId) {
      this.renderTo(document.getElementById('prologue-leaderboard-body'), highlightId);
      this.renderTo(document.getElementById('result-leaderboard-body'), highlightId);
    }
  };

  /* ==================== 3. DOM 快取與狀態管理 ==================== */
  const audio = new SynthAudio();
  let currentMode = 'story';
  let lastResult = null;
  let scoreSubmitted = false;

  const dom = {
    body: document.body,
    btnMute: document.getElementById('btn-mute'),
    muteIcon: document.getElementById('mute-icon'),
    muteText: document.getElementById('mute-text'),
    btnMuteMobile: document.getElementById('btn-mute-mobile'),
    progressFill: document.getElementById('progress-fill'),
    progressNodes: Array.from(document.querySelectorAll('.progress-node')),
    chapters: Array.from(document.querySelectorAll('.story-chapter, #game-section')),
    revealBlocks: Array.from(document.querySelectorAll('.reveal-block')),
    parallaxEls: Array.from(document.querySelectorAll('[data-speed]')),
    gameSection: document.getElementById('game-section'),
    startOverlay: document.getElementById('start-overlay'),
    resultOverlay: document.getElementById('result-overlay'),
    resultKicker: document.getElementById('result-kicker'),
    resultTitle: document.getElementById('result-title'),
    resultSubtitle: document.getElementById('result-subtitle'),
    resultScore: document.getElementById('result-score'),
    resultProgressLabel: document.getElementById('result-progress-label'),
    resultProgress: document.getElementById('result-progress'),
    endlessSubmitZone: document.getElementById('endless-submit-zone'),
    scoreForm: document.getElementById('score-submit-form'),
    nameInput: document.getElementById('player-name-input'),
    btnSubmitScore: document.getElementById('btn-submit-score'),
    formFeedback: document.getElementById('form-feedback'),
    btnRetryMode: document.getElementById('btn-retry-mode'),
    btnSwitchMode: document.getElementById('btn-switch-mode'),
    btnHudRestart: document.getElementById('btn-hud-restart'),
    btnHudPrologue: document.getElementById('btn-hud-prologue'),
    btnBackStart: document.getElementById('btn-back-prologue-start'),
    btnBackResult: document.getElementById('btn-back-prologue-result'),
    btnTouchDash: document.getElementById('btn-touch-dash'),
    touchDashRing: document.getElementById('touch-dash-ring'),
    touchDashCd: document.getElementById('touch-dash-cd'),
    // HUD Desktop
    hudModeD: document.getElementById('hud-mode-desktop'),
    hudStageLabelD: document.getElementById('hud-stage-label-desktop'),
    hudStageD: document.getElementById('hud-stage-desktop'),
    hudHpNumD: document.getElementById('hud-hp-num-desktop'),
    hudHpRoleD: document.getElementById('hud-hp-role-desktop'),
    hudHpFillD: document.getElementById('hud-hp-fill-desktop'),
    hudScoreD: document.getElementById('hud-score-desktop'),
    hudDashTextD: document.getElementById('hud-dash-text-desktop'),
    hudDashFillD: document.getElementById('hud-dash-fill-desktop'),
    hudBuffTextD: document.getElementById('hud-buff-text-desktop'),
    hudBuffFillD: document.getElementById('hud-buff-fill-desktop'),
    hudIntelD: document.getElementById('hud-intel-desktop'),
    hudKillsD: document.getElementById('hud-kills-desktop'),
    // HUD Mobile
    hudStageM: document.getElementById('hud-stage-mobile'),
    hudHpNumM: document.getElementById('hud-hp-num-mobile'),
    hudHpFillM: document.getElementById('hud-hp-fill-mobile'),
    hudScoreM: document.getElementById('hud-score-mobile')
  };

  function syncMuteUI() {
    const muted = audio.isMuted();
    if (dom.muteIcon) dom.muteIcon.textContent = muted ? '🔇' : '🔊';
    if (dom.muteText) dom.muteText.textContent = muted ? 'MUTED' : 'SFX ON';
    if (dom.btnMute) dom.btnMute.classList.toggle('is-muted', muted);
    if (dom.btnMuteMobile) dom.btnMuteMobile.textContent = muted ? '🔇' : '🔊';
  }

  function handleMuteClick() {
    audio.toggleMute();
    syncMuteUI();
  }

  function isTouchLikeDevice() {
    return (
      window.matchMedia('(max-width: 768px)').matches ||
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0
    );
  }

  function setTouchControlsVisible(active) {
    if (!dom.btnTouchDash) return;
    const show = Boolean(active) && isTouchLikeDevice();
    dom.btnTouchDash.classList.toggle('is-visible', show);
  }

  /* ==================== 4. HUD 與疊層控制 API ==================== */
  const hudCache = {};

  function setHpBarState(el, pct) {
    if (!el) return;
    el.style.width = `${pct}%`;
    el.classList.toggle('is-low', pct <= 30);
    el.classList.toggle('is-mid', pct > 30 && pct <= 60);
  }

  function updateHud(state) {
    const modeText = state.mode === 'endless' ? 'ENDLESS MODE' : state.mode === 'story' ? 'STORY CAMPAIGN' : 'STANDBY';
    if (hudCache.mode !== modeText) {
      hudCache.mode = modeText;
      if (dom.hudModeD) dom.hudModeD.textContent = modeText;
    }

    const stageLabel = state.mode === 'endless' ? 'WAVE PROGRESS' : 'STAGE PROGRESS';
    if (hudCache.stageLabel !== stageLabel) {
      hudCache.stageLabel = stageLabel;
      if (dom.hudStageLabelD) dom.hudStageLabelD.textContent = stageLabel;
    }

    const stageStr = state.mode === 'endless' ? `W-${state.wave}` : `${state.stage} / 5`;
    if (hudCache.stageStr !== stageStr) {
      hudCache.stageStr = stageStr;
      if (dom.hudStageD) dom.hudStageD.textContent = stageStr;
      if (dom.hudStageM) dom.hudStageM.textContent = state.mode === 'endless' ? `W${state.wave}` : `S${state.stage}`;
    }

    const hp = Math.max(0, Math.round(state.hp));
    const maxHp = Math.max(1, Math.round(state.maxHp));
    const hpPct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
    if (hudCache.hp !== hp) {
      hudCache.hp = hp;
      if (dom.hudHpNumD) dom.hudHpNumD.textContent = `${hp} / ${maxHp}`;
      if (dom.hudHpNumM) dom.hudHpNumM.textContent = String(hp);
      if (dom.hudHpRoleD) dom.hudHpRoleD.setAttribute('aria-valuenow', String(hp));
      setHpBarState(dom.hudHpFillD, hpPct);
      setHpBarState(dom.hudHpFillM, hpPct);
    }

    const score = Math.floor(state.score);
    if (hudCache.score !== score) {
      hudCache.score = score;
      if (dom.hudScoreD) dom.hudScoreD.textContent = String(score).padStart(6, '0');
      if (dom.hudScoreM) dom.hudScoreM.textContent = score.toLocaleString('en-US');
    }

    const dashReadyPct = Math.max(0, Math.min(100, state.dashReadyPct * 100));
    const dashText = state.dashCooldown > 0.05 ? `${state.dashCooldown.toFixed(1)}s` : 'READY';
    if (hudCache.dashText !== dashText) {
      hudCache.dashText = dashText;
      if (dom.hudDashTextD) dom.hudDashTextD.textContent = dashText;
      if (dom.touchDashCd) dom.touchDashCd.textContent = dashText;
      if (dom.btnTouchDash) dom.btnTouchDash.classList.toggle('is-cooling', state.dashCooldown > 0.05);
    }
    if (dom.hudDashFillD) dom.hudDashFillD.style.width = `${dashReadyPct}%`;
    if (dom.touchDashRing) {
      const deg = Math.round(dashReadyPct * 3.6);
      dom.touchDashRing.style.background = `conic-gradient(${state.dashCooldown > 0.05 ? '#38d9f5' : '#f2c94c'} ${deg}deg, rgba(255,255,255,0.14) 0deg)`;
    }

    const buffPct = Math.max(0, Math.min(100, (state.tripleTimer / 6.0) * 100));
    const buffText = state.tripleTimer > 0.05 ? `${state.tripleTimer.toFixed(1)}s` : 'OFF';
    if (hudCache.buffText !== buffText) {
      hudCache.buffText = buffText;
      if (dom.hudBuffTextD) dom.hudBuffTextD.textContent = buffText;
    }
    if (dom.hudBuffFillD) dom.hudBuffFillD.style.width = `${buffPct}%`;

    const killsStr = `${state.kills} / x${state.combo}`;
    if (hudCache.killsStr !== killsStr) {
      hudCache.killsStr = killsStr;
      if (dom.hudKillsD) dom.hudKillsD.textContent = killsStr;
    }

    if (state.intel && hudCache.intel !== state.intel) {
      hudCache.intel = state.intel;
      if (dom.hudIntelD) dom.hudIntelD.textContent = state.intel;
    }
  }

  function enterGame(mode = 'story') {
    audio.unlock();
    currentMode = mode === 'endless' ? 'endless' : 'story';
    dom.body.classList.add('game-active');
    dom.startOverlay.classList.add('hidden');
    dom.resultOverlay.classList.add('hidden');
    setTouchControlsVisible(true);

    // 等待 fixed 版面生效後立即重算 p5.js 畫布尺寸並開戰
    window.requestAnimationFrame(() => {
      if (window.KeronGame && typeof window.KeronGame.resize === 'function') {
        window.KeronGame.resize();
      }
      if (window.KeronGame && typeof window.KeronGame.start === 'function') {
        window.KeronGame.start(currentMode);
      }
    });
  }

  function exitToPrologue() {
    if (window.KeronGame && typeof window.KeronGame.stop === 'function') {
      window.KeronGame.stop();
    }
    setTouchControlsVisible(false);
    dom.body.classList.remove('game-active');
    dom.resultOverlay.classList.add('hidden');
    dom.startOverlay.classList.remove('hidden');
    Leaderboard.renderAll();

    const target = document.getElementById('chapter-3') || document.getElementById('chapter-1');
    if (target) {
      setTimeout(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    }
  }

  function showResultOverlay(result) {
    lastResult = result;
    scoreSubmitted = false;
    setTouchControlsVisible(false);

    dom.resultTitle.classList.remove('is-victory', 'is-gameover');
    if (result.victory) {
      dom.resultKicker.textContent = 'MISSION ACCOMPLISHED';
      dom.resultTitle.textContent = '藍星制空權奪回！';
      dom.resultTitle.classList.add('is-victory');
      dom.resultSubtitle.textContent = 'Giroro 紅魔旗艦已全面瓦解，Keron 旗艦凱旋歸航！';
    } else if (result.mode === 'endless') {
      dom.resultKicker.textContent = 'ENDLESS REPORT';
      dom.resultTitle.textContent = '遠征記錄結算';
      dom.resultTitle.classList.add('is-gameover');
      dom.resultSubtitle.textContent = '輸入你的王牌代號，將這次戰績寫入本機前 10 名排行榜！';
    } else {
      dom.resultKicker.textContent = 'SIGNAL LOST';
      dom.resultTitle.textContent = 'GAME OVER';
      dom.resultTitle.classList.add('is-gameover');
      dom.resultSubtitle.textContent = '戰機護盾歸零，已啟動緊急躍遷脫離戰區。';
    }

    dom.resultScore.textContent = Math.floor(result.score).toLocaleString('en-US');
    if (result.mode === 'endless') {
      dom.resultProgressLabel.textContent = 'REACHED WAVE';
      dom.resultProgress.textContent = `Wave ${result.wave}`;
      dom.endlessSubmitZone.classList.remove('hidden');
      dom.btnSubmitScore.disabled = false;
      dom.nameInput.disabled = false;
      dom.nameInput.value = '';
      dom.formFeedback.textContent = '';
      Leaderboard.renderTo(document.getElementById('result-leaderboard-body'), null);
    } else {
      dom.resultProgressLabel.textContent = 'REACHED STAGE';
      dom.resultProgress.textContent = `Stage ${result.stage} / 5`;
      dom.endlessSubmitZone.classList.add('hidden');
    }

    dom.btnSwitchMode.textContent =
      result.mode === 'story' ? '挑戰無盡模式（排行榜）' : '前往劇情闖關（5 關卡）';

    dom.resultOverlay.classList.remove('hidden');
  }

  /* ==================== 5. 視差捲動與右側進度條 ==================== */
  let ticking = false;

  function updateParallax() {
    ticking = false;
    if (dom.body.classList.contains('game-active')) return;

    const scrollY = window.scrollY || window.pageYOffset || 0;
    const vh = window.innerHeight || 1;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
    const progress = Math.max(0, Math.min(1, scrollY / maxScroll));

    if (dom.progressFill) {
      dom.progressFill.style.height = `${progress * 100}%`;
    }

    // 驅動視差層平滑位移
    for (let i = 0; i < dom.parallaxEls.length; i++) {
      const el = dom.parallaxEls[i];
      const speed = parseFloat(el.getAttribute('data-speed')) || 0;
      const host = el.closest('.story-chapter');
      if (!host) continue;
      const rect = host.getBoundingClientRect();
      // 僅對靠近視窗的章節計算位移
      if (rect.bottom < -vh || rect.top > vh * 2) continue;
      const centerOffset = rect.top + rect.height * 0.5 - vh * 0.5;
      const yShift = Math.max(-110, Math.min(110, centerOffset * speed));
      if (el.classList.contains('reveal-block') && !el.classList.contains('is-visible')) {
        continue;
      }
      el.style.transform = `translate3d(0, ${yShift.toFixed(1)}px, 0)`;
    }

    // 更新右側進度節點高亮
    let activeId = 'chapter-1';
    for (let i = 0; i < dom.chapters.length; i++) {
      const sec = dom.chapters[i];
      const rect = sec.getBoundingClientRect();
      if (rect.top <= vh * 0.45) {
        activeId = sec.id;
      }
    }
    dom.progressNodes.forEach((node) => {
      node.classList.toggle('is-active', node.getAttribute('data-target') === activeId);
    });
  }

  function requestParallaxUpdate() {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(updateParallax);
    }
  }

  function setupObservers() {
    if ('IntersectionObserver' in window) {
      const revealIO = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
            }
          });
        },
        { threshold: 0.14 }
      );
      dom.revealBlocks.forEach((el) => revealIO.observe(el));
    } else {
      dom.revealBlocks.forEach((el) => el.classList.add('is-visible'));
    }

    window.addEventListener('scroll', requestParallaxUpdate, { passive: true });
    window.addEventListener('resize', () => {
      requestParallaxUpdate();
      if (dom.body.classList.contains('game-active')) {
        setTouchControlsVisible(true);
      }
    });
    updateParallax();
  }

  /* ==================== 6. 事件綁定 ==================== */
  function bindEvents() {
    if (dom.btnMute) dom.btnMute.addEventListener('click', handleMuteClick);
    if (dom.btnMuteMobile) dom.btnMuteMobile.addEventListener('click', handleMuteClick);

    // 任意啟動按鈕
    document.querySelectorAll('[data-launch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-launch') || 'story';
        enterGame(mode);
      });
    });

    if (dom.btnRetryMode) {
      dom.btnRetryMode.addEventListener('click', () => {
        enterGame(currentMode);
      });
    }

    if (dom.btnSwitchMode) {
      dom.btnSwitchMode.addEventListener('click', () => {
        enterGame(currentMode === 'story' ? 'endless' : 'story');
      });
    }

    if (dom.btnHudRestart) {
      dom.btnHudRestart.addEventListener('click', () => {
        enterGame(currentMode);
      });
    }

    if (dom.btnHudPrologue) dom.btnHudPrologue.addEventListener('click', exitToPrologue);
    if (dom.btnBackStart) dom.btnBackStart.addEventListener('click', exitToPrologue);
    if (dom.btnBackResult) dom.btnBackResult.addEventListener('click', exitToPrologue);

    // 排行榜登記表單
    if (dom.scoreForm) {
      dom.scoreForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (scoreSubmitted || !lastResult || lastResult.mode !== 'endless') return;
        const name = dom.nameInput.value.trim();
        const saved = Leaderboard.add(name, lastResult.score, lastResult.wave);
        scoreSubmitted = true;
        dom.btnSubmitScore.disabled = true;
        dom.nameInput.disabled = true;

        Leaderboard.renderAll(saved.entry.id);
        audio.playPickup(0.8);

        if (saved.rank > 0) {
          dom.formFeedback.textContent = `已登記！${saved.entry.name} 榮登第 #${saved.rank} 名（已黃色高亮標示）`;
        } else {
          dom.formFeedback.textContent = `戰績已記錄，但未進入前 10 名，再挑戰一次吧！`;
        }
      });
    }

    // 手機觸控右下角 DASH 圓形按鈕
    if (dom.btnTouchDash) {
      const fireDash = (e) => {
        e.preventDefault();
        e.stopPropagation();
        audio.unlock();
        if (window.KeronGame && typeof window.KeronGame.triggerDash === 'function') {
          window.KeronGame.triggerDash();
        }
      };
      dom.btnTouchDash.addEventListener('pointerdown', fireDash);
      dom.btnTouchDash.addEventListener('touchstart', fireDash, { passive: false });
    }

    // 全域鍵盤防捲動（空白鍵 / 方向鍵），但輸入框內完全不攔截
    window.addEventListener(
      'keydown',
      (e) => {
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        audio.unlock();
        const playing = window.KeronGame && typeof window.KeronGame.isPlaying === 'function' && window.KeronGame.isPlaying();
        const isGameNavKey =
          e.code === 'Space' ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight';

        if (playing && isGameNavKey) {
          e.preventDefault();
        }
      },
      { passive: false }
    );

    // 首次互動解鎖 Web Audio
    window.addEventListener('pointerdown', () => audio.unlock(), { once: true, passive: true });
  }

  /* ==================== 7. 對外暴露介面供 sketch.js 呼叫 ==================== */
  window.KeronApp = {
    audio,
    leaderboard: Leaderboard,
    ui: {
      enterGame,
      exitToPrologue,
      updateHud,
      showResultOverlay,
      setTouchControlsVisible
    }
  };

  /* ==================== 8. 初始化 ==================== */
  document.addEventListener('DOMContentLoaded', () => {
    syncMuteUI();
    Leaderboard.renderAll();
    setupObservers();
    bindEvents();
  });
})();
