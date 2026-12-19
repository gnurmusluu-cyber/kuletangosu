/**
 * Kule Bloxx — Ana Uygulama ve Oyun Döngüsü Kontrolcüsü
 */

import { APP_CONFIG, AVATARS, CLASS_BRANCHES, TOPICS, getAvatarById, renderAvatarSvg } from './config.js';
import { createShuffledDeck } from './questions.js';
import { realtime } from './realtime.js';
import { sound } from './sound.js';
import { TowerEngine } from './towerEngine.js';
import {
  TeacherController,
  escapeHtml,
  formatTime,
  sortPlayers,
  renderPodiumStage,
  renderLeaderboardRows,
  exportLeaderboardCSV,
} from './teacher.js';

const SESSION_KEY = 'kule_bloxx_student_session_v2';

class KuleBloxxApp {
  constructor() {
    this.currentView = 'login';
    this.selectedAvatarId = AVATARS[0].id;
    this.session = null;

    // Anlık deneme + rekor verileri
    this.currentFloors = 0;
    this.currentScore = 0;
    this.hearts = APP_CONFIG.MAX_HEARTS;

    this.recordStats = {
      floors: 0,    // Liderlik tablosundaki en yüksek kat (rekor)
      score: 0,     // En yüksek skor
      perfects: 0,
      correct: 0,
      wrong: 0,
    };

    // Oyun durumu
    this.roomState = null;
    this.towerEngine = null;
    this.deck = [];
    this.deckIndex = 0;
    this.currentQuestion = null;
    this.questionCount = 0;
    this.phase = 'idle'; // 'idle' | 'question' | 'feedback' | 'drop' | 'resolving' | 'gameover'
    this.activeTopicsKey = '';
    this.seenEvents = new Set();
    this.lastLeaderId = null;
    this.podiumBranchFilter = 'Tümü';
    this._gameTimerLoop = null;
    this._rankBannerTimeout = null;
    this._confettiRaf = null;
    this._podiumShownForRoom = false;

    this.teacher = new TeacherController({
      showView: (v) => this.showView(v),
      showToast: (msg, type) => this.showToast(msg, type),
      openFullPodium: (room) => this.showPodium(room),
      updateConnectionBadge: () => this.updateConnectionBadge(),
    });
  }

  async init() {
    this._populateLoginForm();
    this._bindGlobalEvents();

    await realtime.init();
    this.updateConnectionBadge();
    realtime.onRoomChange((room) => this._handleRoomUpdate(room));

    await this._tryRestoreSession();
  }

  updateConnectionBadge() {
    const info = realtime.getModeInfo();
    const pill = document.getElementById('conn-pill');
    pill.textContent = info.badge;
    pill.title = info.detail;
  }

  showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateX(18px)';
      el.style.transition = 'all 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3200);
  }

  showView(viewName) {
    this.currentView = viewName;
    document.querySelectorAll('.view').forEach((v) => {
      v.classList.toggle('active', v.id === `view-${viewName}`);
    });

    const resetBtn = document.getElementById('btn-global-reset');
    resetBtn.classList.toggle('hidden', !this.session || viewName === 'login' || viewName === 'teacher');

    if (viewName !== 'podium') this._stopConfetti();
    if (viewName === 'game' && this.towerEngine) {
      setTimeout(() => this.towerEngine.resize(), 40);
    }
  }

  // =========================================================================
  // GİRİŞ VE OTURUM YÖNETİMİ
  // =========================================================================
  _populateLoginForm() {
    const branchSel = document.getElementById('input-branch');
    branchSel.innerHTML = CLASS_BRANCHES.map((b) => `<option value="${b}">${b}</option>`).join('');

    const grid = document.getElementById('avatar-grid');
    grid.innerHTML = AVATARS.map(
      (av, idx) => `
        <div class="avatar-option ${idx === 0 ? 'selected' : ''}" data-avatar="${av.id}" role="button" tabindex="0">
          <div class="avatar-thumb" style="background:${av.bg}">${renderAvatarSvg(av.id, idx === 0 ? 'happy' : 'idle')}</div>
          <span>${av.name}</span>
        </div>
      `
    ).join('');

    grid.querySelectorAll('.avatar-option').forEach((card) => {
      const pick = () => {
        sound.playClick();
        this.selectedAvatarId = card.dataset.avatar;
        grid.querySelectorAll('.avatar-option').forEach((c) => {
          const isSelected = c === card;
          c.classList.toggle('selected', isSelected);
          const thumb = c.querySelector('.avatar-thumb');
          if (thumb) {
            thumb.innerHTML = renderAvatarSvg(c.dataset.avatar, isSelected ? 'happy' : 'idle');
          }
        });
      };
      card.addEventListener('click', pick);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          pick();
        }
      });
    });
  }

  _bindGlobalEvents() {
    document.getElementById('btn-sound-toggle').addEventListener('click', () => {
      const muted = sound.toggleMute();
      document.getElementById('sound-icon').textContent = muted ? '🔇' : '🔊';
      if (!muted) sound.playClick();
    });

    document.getElementById('brand-home').addEventListener('click', () => {
      if (this.currentView === 'teacher') {
        this.teacher.active = false;
        this.showView(this.session ? 'lobby' : 'login');
      }
    });

    const doReset = () => this.resetStudentSession('Oturum sıfırlandı. Yeni öğrenci giriş yapabilir!');
    document.getElementById('btn-global-reset').addEventListener('click', doReset);
    document.getElementById('btn-lobby-reset').addEventListener('click', doReset);
    document.getElementById('btn-podium-new-student').addEventListener('click', doReset);

    // Öğrenci giriş formu (Oda kodu yok — Ad-Soyad + Sınıf + Avatar)
    document.getElementById('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      sound.init();
      const name = document.getElementById('input-student-name').value.trim();
      const branch = document.getElementById('input-branch').value;
      if (!name || name.length < 2) {
        this.showToast('Lütfen Ad-Soyadınızı yazın.', 'warn');
        return;
      }
      await this.joinRoomAsStudent({
        roomCode: APP_CONFIG.DEFAULT_ROOM_CODE,
        name,
        branch,
        avatar: this.selectedAvatarId,
      });
    });

    // Tek başına hızlı demo
    document.getElementById('btn-quick-demo').addEventListener('click', async () => {
      sound.init();
      const typedName = document.getElementById('input-student-name').value.trim() || 'Öğrenci 1';
      const branch = document.getElementById('input-branch').value || '9-A';
      const demoCode = 'DEMO' + Math.floor(10 + Math.random() * 89);

      await realtime.createRoom(demoCode, 10 * 60);
      await realtime.subscribeRoom(demoCode);
      await realtime.spawnDemoBots(demoCode);
      await this.joinRoomAsStudent({
        roomCode: demoCode,
        name: typedName,
        branch,
        avatar: this.selectedAvatarId,
      });
      await realtime.updateRoomMeta(demoCode, {
        status: 'running',
        durationSec: 10 * 60,
        remainingSec: 10 * 60,
        startedAt: realtime.getNow(),
      });
      this.showToast('Demo Arenası başladı! 5 bot rakibe karşı gökdelenini kur!', 'success');
    });

    // Kule sahnesine tıklama -> Blok bırak
    document.getElementById('canvas-stage').addEventListener('pointerdown', (e) => {
      if (e.target.closest('.stage-overlay')) return;
      if (this.currentView === 'game' && this.phase === 'drop') {
        this._handleDropAction();
      }
    });

    // Klavye kısayolları: Space -> Katı bırak, 1-3 -> Şık seç
    window.addEventListener('keydown', (e) => {
      if (this.currentView !== 'game') return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (e.code === 'Space') {
        if (this.phase === 'drop') {
          e.preventDefault();
          this._handleDropAction();
        }
        return;
      }

      if (this.phase === 'question' && ['1', '2', '3'].includes(e.key)) {
        const idx = parseInt(e.key, 10) - 1;
        const btns = document.querySelectorAll('#q-options .q-opt-btn');
        if (btns[idx] && !btns[idx].disabled) {
          btns[idx].click();
        }
      }
    });

    // 3 Can bitti -> Tekrar Başla
    document.getElementById('btn-retry-tower').addEventListener('click', () => {
      sound.playClick();
      this._restartCurrentRun();
    });

    // Podyum butonları
    document.getElementById('btn-podium-export').addEventListener('click', () => {
      if (!this.roomState) return;
      exportLeaderboardCSV(this.roomState.code, sortPlayers(this.roomState.players));
    });
    document.getElementById('btn-podium-fullscreen').addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });
  }

  async _tryRestoreSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || !saved.roomCode || !saved.playerId) return;

      const room = await realtime.fetchRoom(saved.roomCode);
      if (!room || (room.resetVersion || 1) !== (saved.resetVersion || 1)) {
        localStorage.removeItem(SESSION_KEY);
        return;
      }
      const existing = room.players?.[saved.playerId];
      if (existing?.kicked) {
        localStorage.removeItem(SESSION_KEY);
        return;
      }

      this.session = saved;
      if (existing) {
        this.recordStats = {
          floors: existing.floors || 0,
          score: existing.score || 0,
          perfects: existing.perfects || 0,
          correct: existing.correct || 0,
          wrong: existing.wrong || 0,
        };
      }
      await realtime.subscribeRoom(saved.roomCode);
      this._enterLobbyOrGame(room);
    } catch {}
  }

  async joinRoomAsStudent({ roomCode, name, branch, avatar }) {
    const btn = document.getElementById('btn-join-lobby');
    btn.disabled = true;
    btn.textContent = '⏳ Lobiye bağlanılıyor...';

    try {
      let room = await realtime.fetchRoom(roomCode);
      if (!room) {
        room = await realtime.createRoom(roomCode, APP_CONFIG.DEFAULT_DURATION_MIN * 60);
      }

      const playerId = 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
      this.session = {
        playerId,
        roomCode,
        name,
        branch,
        avatar,
        resetVersion: room.resetVersion || 1,
        joinedAt: realtime.getNow(),
      };
      this.currentFloors = 0;
      this.currentScore = 0;
      this.hearts = APP_CONFIG.MAX_HEARTS;
      this.recordStats = { floors: 0, score: 0, perfects: 0, correct: 0, wrong: 0 };
      this.questionCount = 0;
      this.deck = [];
      this.deckIndex = 0;
      this.seenEvents.clear();
      this.lastLeaderId = null;
      this._podiumShownForRoom = false;

      Object.keys(room.events || {}).forEach((id) => this.seenEvents.add(id));
      localStorage.setItem(SESSION_KEY, JSON.stringify(this.session));

      await realtime.subscribeRoom(roomCode);
      await realtime.upsertPlayer(roomCode, {
        id: playerId,
        name,
        branch,
        avatar,
        ...this.recordStats,
        kicked: false,
      });

      sound.playCorrect();
      this._enterLobbyOrGame(room);
    } catch (err) {
      this.showToast('Bağlantı hatası: ' + err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = '🏗️ LOBİYE KATIL';
    }
  }

  resetStudentSession(toastMsg = null) {
    localStorage.removeItem(SESSION_KEY);
    this.session = null;
    this.phase = 'idle';
    this._stopGameTimerLoop();
    realtime.stopBots();
    if (!this.teacher.active) realtime.unsubscribe();
    if (this.towerEngine) this.towerEngine.reset();
    document.getElementById('input-student-name').value = '';
    this.showView('login');
    if (toastMsg) this.showToast(toastMsg, 'warn');
  }

  _enterLobbyOrGame(room) {
    if (!this.session) return;
    this.roomState = room;
    if (room.status === 'running' || room.status === 'paused') {
      this._startGameView(room);
    } else if (room.status === 'finished') {
      this.showPodium(room);
    } else {
      this._renderLobby(room);
      this.showView('lobby');
    }
  }

  // =========================================================================
  // CANLI ODA SENKRONİZASYONU VE LİDERLİK DEĞİŞİM BİLDİRİMİ
  // =========================================================================
  _handleRoomUpdate(room) {
    if (!room) return;
    this.roomState = room;

    if (this.teacher.active) {
      this.teacher.onRoomUpdate(room);
    }

    if (!this.session || this.session.roomCode !== room.code) return;

    if ((room.resetVersion || 1) > (this.session.resetVersion || 1)) {
      this.resetStudentSession('Öğretmen yeni yarış için tüm oturumları temizledi. Tekrar giriş yapabilirsin!');
      return;
    }

    const me = room.players?.[this.session.playerId];
    if (me && me.kicked) {
      this.resetStudentSession('Öğretmen tarafından lobiden çıkarıldın.');
      return;
    }

    this._processIncomingEvents(room.events || {});

    if (room.status === 'lobby') {
      if (this.currentView !== 'lobby' && !this.teacher.active) {
        this._stopGameTimerLoop();
        this.showView('lobby');
      }
      this._renderLobby(room);
    } else if (room.status === 'running' || room.status === 'paused') {
      if (!this.teacher.active) {
        if (this.currentView !== 'game') {
          this._startGameView(room);
        }
        document.getElementById('pause-overlay').classList.toggle('hidden', room.status !== 'paused');
        this._updateLiveLeaderboard(room);
      }
    } else if (room.status === 'finished') {
      if (!this.teacher.active) {
        this._stopGameTimerLoop();
        if (!this._podiumShownForRoom) {
          this._podiumShownForRoom = true;
          sound.playVictory();
          this.showPodium(room);
        } else if (this.currentView === 'podium') {
          this._renderPodiumContent(room);
        }
      }
    }
  }

  _processIncomingEvents(eventsObj) {
    const sorted = Object.values(eventsObj).sort((a, b) => (a.ts || 0) - (b.ts || 0));
    for (const ev of sorted) {
      if (!ev || !ev.id || this.seenEvents.has(ev.id)) continue;
      this.seenEvents.add(ev.id);
      if (ev.ts && this.session && ev.ts < this.session.joinedAt - 2000) continue;
      if (ev.text && this.currentView === 'game') {
        this._showRankBanner(ev.text);
      }
    }
  }

  _showRankBanner(text) {
    const banner = document.getElementById('rank-banner');
    if (!banner) return;
    banner.textContent = text;
    banner.classList.remove('hidden');
    if (this._rankBannerTimeout) clearTimeout(this._rankBannerTimeout);
    this._rankBannerTimeout = setTimeout(() => {
      banner.classList.add('hidden');
    }, 3800);
  }

  _renderLobby(room) {
    document.getElementById('lobby-branch-badge').textContent = this.session.branch;
    const av = getAvatarById(this.session.avatar);
    document.getElementById('lobby-self-card').innerHTML = `
      <span class="mini-avatar" style="width:42px;height:42px;background:${av.bg}">${av.svg}</span>
      <div>
        <div style="font-weight:800;">${escapeHtml(this.session.name)}</div>
        <div class="muted-sm">${escapeHtml(this.session.branch)} • ${av.name}</div>
      </div>
    `;

    const players = sortPlayers(room.players);
    document.getElementById('lobby-player-count').textContent = players.length;
    document.getElementById('lobby-players-list').innerHTML = players
      .map((p) => {
        const pav = getAvatarById(p.avatar);
        const isSelf = p.id === this.session.playerId;
        return `
          <div class="lobby-player-chip ${isSelf ? 'is-self' : ''}">
            <span class="mini-avatar" style="background:${pav.bg}">${pav.svg}</span>
            <div style="min-width:0;">
              <div style="font-weight:800;font-size:0.85rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                ${escapeHtml(p.name)} ${isSelf ? '(Sen)' : ''}
              </div>
              <div class="muted-sm" style="font-size:0.72rem;">${escapeHtml(p.branch)}</div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // =========================================================================
  // TOWER BLOXX OYUN DÖNGÜSÜ
  // =========================================================================
  _startGameView(room) {
    this.showView('game');
    this._podiumShownForRoom = false;

    const av = getAvatarById(this.session.avatar);
    const hudAv = document.getElementById('hud-avatar');
    hudAv.style.background = av.bg;
    this._setAvatarMood('idle');
    document.getElementById('hud-name').textContent = this.session.name;
    document.getElementById('hud-branch').textContent = this.session.branch;

    if (!this.towerEngine) {
      const canvas = document.getElementById('tower-canvas');
      this.towerEngine = new TowerEngine(canvas, {
        onDrop: () => sound.playDrop(),
        onPlaced: (res) => this._onBlockPlaced(res),
        onMiss: () => this._onBlockMissed(),
        onBalloonRescue: () => sound.playBalloonRescue(),
      });
    } else {
      this.towerEngine.resize();
    }

    // 200+ benzersiz soruluk tekrarsız deste oluştur
    const topicsKey = JSON.stringify(room.topics || ['math', 'relational', 'logical', 'precedence']);
    if (!this.deck.length || this.activeTopicsKey !== topicsKey) {
      this.activeTopicsKey = topicsKey;
      this.deck = createShuffledDeck(room.topics);
      this.deckIndex = 0;
    }

    this._updateHud();
    this._updateLiveLeaderboard(room);
    document.getElementById('pause-overlay').classList.toggle('hidden', room.status !== 'paused');
    document.getElementById('gameover-overlay').classList.add('hidden');

    this._startGameTimerLoop();

    if (this.phase === 'idle') {
      this._showNextQuestion();
    }
  }

  _setAvatarMood(mood = 'idle', bubbleText = null, durationMs = 1900) {
    if (!this.session) return;
    const hudAv = document.getElementById('hud-avatar');
    const bubble = document.getElementById('hud-mood-bubble');
    if (!hudAv) return;

    if (this._moodTimer) {
      clearTimeout(this._moodTimer);
      this._moodTimer = null;
    }

    hudAv.innerHTML = renderAvatarSvg(this.session.avatar, mood);
    hudAv.classList.remove('mood-happy', 'mood-celebrate', 'mood-sad');
    void hudAv.offsetWidth; // Animasyonu sıfırdan başlat

    if (mood === 'happy') hudAv.classList.add('mood-happy');
    else if (mood === 'celebrate') hudAv.classList.add('mood-celebrate');
    else if (mood === 'sad') hudAv.classList.add('mood-sad');

    if (bubble) {
      if (bubbleText && mood !== 'idle') {
        bubble.textContent = bubbleText;
        bubble.className = `mood-bubble ${
          mood === 'celebrate' ? 'bubble-celebrate' : mood === 'sad' ? 'bubble-sad' : ''
        }`;
        bubble.classList.remove('hidden');
      } else {
        bubble.classList.add('hidden');
      }
    }

    if (mood !== 'idle') {
      this._moodTimer = setTimeout(() => {
        this._setAvatarMood('idle');
      }, durationMs);
    }
  }

  _restartCurrentRun() {
    this.currentFloors = 0;
    this.currentScore = 0;
    this.hearts = APP_CONFIG.MAX_HEARTS;
    this.towerEngine.reset();
    document.getElementById('gameover-overlay').classList.add('hidden');
    this._setAvatarMood('happy', 'Yeniden başlıyoruz! 🚀', 1500);
    this._updateHud();
    this._showNextQuestion();
  }

  _startGameTimerLoop() {
    this._stopGameTimerLoop();
    this._gameTimerLoop = setInterval(() => {
      if (!this.roomState || this.currentView !== 'game') return;
      const rem = realtime.computeRemainingSec(this.roomState);
      const timerEl = document.getElementById('hud-timer');
      const box = document.getElementById('hud-timer-box');
      timerEl.textContent = formatTime(rem);
      box.classList.toggle('urgent', rem <= 60 && rem > 0 && this.roomState.status === 'running');

      if (this.roomState.status === 'running' && rem <= 0) {
        if (!this._podiumShownForRoom) {
          this._podiumShownForRoom = true;
          sound.playVictory();
          this.showPodium(this.roomState);
        }
      }
    }, 250);
  }

  _stopGameTimerLoop() {
    if (this._gameTimerLoop) {
      clearInterval(this._gameTimerLoop);
      this._gameTimerLoop = null;
    }
  }

  _showNextQuestion() {
    if (!this.roomState || this.roomState.status === 'finished') return;
    if (this.hearts <= 0) {
      this._triggerGameOver();
      return;
    }

    // 200+ sorunun tamamı bitmeden asla tekrar etmez
    if (this.deckIndex >= this.deck.length) {
      this.deck = createShuffledDeck(this.roomState.topics);
      this.deckIndex = 0;
    }

    this.currentQuestion = this.deck[this.deckIndex++];
    this.questionCount += 1;
    this.phase = 'question';

    const topic = TOPICS[this.currentQuestion.topic] || TOPICS.math;
    const badge = document.getElementById('q-topic-badge');
    badge.textContent = `${topic.icon} ${topic.short}`;
    badge.style.color = topic.color;
    badge.style.borderColor = topic.color;

    document.getElementById('q-counter').textContent = `Soru #${this.questionCount}`;
    document.getElementById('q-prompt').textContent = this.currentQuestion.prompt;

    const codeEl = document.getElementById('q-code');
    if (this.currentQuestion.code) {
      codeEl.textContent = this.currentQuestion.code;
      codeEl.classList.remove('hidden');
    } else {
      codeEl.classList.add('hidden');
    }

    const fbEl = document.getElementById('q-feedback');
    fbEl.classList.add('hidden');
    fbEl.className = 'q-feedback hidden';

    const optsEl = document.getElementById('q-options');
    optsEl.innerHTML = this.currentQuestion.options
      .map(
        (opt, i) => `
          <button type="button" class="q-opt-btn" data-idx="${i}">
            <span class="q-opt-key">${i + 1}</span>
            <span>${escapeHtml(opt)}</span>
          </button>
        `
      )
      .join('');

    optsEl.querySelectorAll('.q-opt-btn').forEach((btn) => {
      btn.addEventListener('click', () => this._handleAnswer(parseInt(btn.dataset.idx, 10), btn));
    });

    document.getElementById('q-crane-ready').classList.add('hidden');
    document.getElementById('q-active-body').classList.remove('hidden');
    document.getElementById('drop-prompt').classList.add('hidden');
  }

  _handleAnswer(selectedIdx, clickedBtn) {
    if (this.phase !== 'question' || !this.currentQuestion) return;
    if (this.roomState?.status !== 'running') return;

    this.phase = 'feedback';
    const allBtns = document.querySelectorAll('#q-options .q-opt-btn');
    allBtns.forEach((b) => (b.disabled = true));

    const isCorrect = selectedIdx === this.currentQuestion.answerIndex;
    const fbEl = document.getElementById('q-feedback');

    if (isCorrect) {
      clickedBtn.classList.add('opt-correct');
      sound.playCorrect();
      const happyLines = ['Süpersin! 🎉', 'Harika! 🌟', 'İşte bu! 🚀', 'Aferin! 💪', 'Doğru! ✨'];
      this._setAvatarMood('happy', happyLines[Math.floor(Math.random() * happyLines.length)], 1800);

      this.recordStats.correct += 1;
      this.currentScore += 10;
      if (this.currentScore > this.recordStats.score) {
        this.recordStats.score = this.currentScore;
      }

      this._updateHud();
      this._syncMyStats();

      // Doğru cevap -> Vinç kancasına apartman katı (veya 5'in katında Özel Tema katı) yüklenir!
      setTimeout(() => {
        if (this.currentView !== 'game') return;
        const milestone = this.towerEngine.startCrane();
        const readyBox = document.getElementById('q-crane-ready');
        const iconEl = readyBox.querySelector('.crane-ready-icon');
        const titleEl = readyBox.querySelector('h3');
        const descEl = readyBox.querySelector('p');
        if (milestone) {
          iconEl.textContent = milestone.icon;
          titleEl.textContent = `ÖZEL KAT: ${milestone.name.toUpperCase()}!`;
          descEl.textContent = `${this.currentFloors + 1}. kat özel temalı! Kuleye oturt ve +25 bonus kazan:`;
        } else {
          iconEl.textContent = '🏗️';
          titleEl.textContent = 'HARİKA! VİNÇ HAZIR!';
          descEl.textContent = 'Kancadaki renkli apartman katını kulenin tam üzerine indirmek için:';
        }
        document.getElementById('q-active-body').classList.add('hidden');
        readyBox.classList.remove('hidden');
        document.getElementById('drop-prompt').classList.remove('hidden');
        this.phase = 'drop';
      }, 240);
    } else {
      clickedBtn.classList.add('opt-wrong');
      if (allBtns[this.currentQuestion.answerIndex]) {
        allBtns[this.currentQuestion.answerIndex].classList.add('opt-correct');
      }

      sound.playLoseHeart();
      const sadLines = ['Ah be! Devam 💪', 'Bir dahakine! 😊', 'Sorun değil! 🌟', 'Yaklaştın! 💡'];
      this._setAvatarMood('sad', sadLines[Math.floor(Math.random() * sadLines.length)], 1900);
      this.recordStats.wrong += 1;
      this.hearts = Math.max(0, this.hearts - 1);
      this.towerEngine.triggerWrongShake();

      this._updateHud();
      this._syncMyStats();

      fbEl.textContent = `💔 Yanlış! ${this.currentQuestion.hint}`;
      fbEl.className = 'q-feedback fb-wrong';
      fbEl.classList.remove('hidden');

      setTimeout(() => {
        if (this.currentView !== 'game' || this.roomState?.status === 'finished') return;
        if (this.hearts <= 0) {
          this._triggerGameOver();
        } else {
          this._showNextQuestion();
        }
      }, 1450);
    }
  }

  _handleDropAction() {
    if (this.phase !== 'drop' || !this.towerEngine) return;
    if (this.roomState?.status !== 'running') return;
    if (this.towerEngine.dropBlock()) {
      this.phase = 'resolving';
      document.getElementById('drop-prompt').classList.add('hidden');
    }
  }

  async _onBlockPlaced(res) {
    this.currentFloors = res.floors;

    const milestoneBonus = res.milestone ? 25 : 0;
    if (res.perfect) {
      this.recordStats.perfects += 1;
      this.currentScore += 75 + milestoneBonus; // +25 kat + 50 Tam İsabet (+25 özel tema)
      sound.playPerfect(res.perfectStreak || 1);
      const msg = res.milestone
        ? `${res.milestone.icon} ${res.milestone.name}! ⭐`
        : '⭐ TAM İSABET! +50';
      this._setAvatarMood('celebrate', msg, 2200);
    } else if (res.milestone) {
      this.currentScore += 25 + milestoneBonus;
      sound.playPerfect(1);
      this._setAvatarMood('celebrate', `${res.milestone.icon} ${res.milestone.name}! +25`, 2100);
    } else {
      this.currentScore += 25;
      sound.playPlace();
      this._setAvatarMood('happy', 'Güzel Kat! 🏗️', 1400);
    }

    const prevLeader = sortPlayers(this.roomState?.players)[0];
    const brokeFloorRecord = this.currentFloors > this.recordStats.floors;
    if (brokeFloorRecord) this.recordStats.floors = this.currentFloors;
    if (this.currentScore > this.recordStats.score) this.recordStats.score = this.currentScore;

    this._updateHud();
    await this._syncMyStats();

    // 1. sıraya geçtiyse tüm sınıfa canlı bildirim gönder!
    if (
      brokeFloorRecord &&
      this.currentFloors >= 2 &&
      prevLeader &&
      prevLeader.id !== this.session.playerId &&
      this.currentFloors > (prevLeader.floors || 0)
    ) {
      sound.playRankUp();
      this._broadcastEvent({
        type: 'rank',
        text: `🏆 ${this.session.name} ${this.currentFloors}. kata çıkarak 1. sıraya geçti!`,
      });
    }

    setTimeout(() => {
      if (this.currentView === 'game' && this.roomState?.status !== 'finished') {
        this._showNextQuestion();
      }
    }, 520);
  }

  _onBlockMissed() {
    sound.playLoseHeart();
    this._setAvatarMood('sad', 'Balonla uçtu! 🎈', 1800);
    this.hearts = Math.max(0, this.hearts - 1);
    this._updateHud();

    setTimeout(() => {
      if (this.currentView !== 'game' || this.roomState?.status === 'finished') return;
      if (this.hearts <= 0) {
        this._triggerGameOver();
      } else {
        this._showNextQuestion();
      }
    }, 850);
  }

  _triggerGameOver() {
    this.phase = 'gameover';
    document.getElementById('drop-prompt').classList.add('hidden');
    document.getElementById('q-crane-ready').classList.add('hidden');
    document.getElementById('gameover-summary').innerHTML = `
      Bu denemede <strong>${this.currentFloors} Kat</strong> çıktın ve <strong>${this.currentScore}</strong> skor yaptın.<br/>
      En yüksek rekorun (<strong>${this.recordStats.floors} Kat</strong>) liderlik tablosunda güvende!
    `;
    document.getElementById('gameover-overlay').classList.remove('hidden');
  }

  _updateHud() {
    document.getElementById('hud-floors-big').textContent = this.currentFloors;
    document.getElementById('hud-score-val').textContent = this.currentScore;
    document.getElementById('hud-best-floors').textContent = `${this.recordStats.floors} Kat`;
    document.getElementById('hud-perfects').textContent = this.recordStats.perfects;
    document.getElementById('hud-correct').textContent = this.recordStats.correct;

    // 3 Kırmızı Kalp göstergesi
    const heartEls = document.querySelectorAll('#hud-hearts .heart-icon');
    heartEls.forEach((el, i) => {
      el.classList.toggle('lost', i >= this.hearts);
    });
  }

  async _syncMyStats() {
    if (!this.session) return;
    try {
      await realtime.upsertPlayer(this.session.roomCode, {
        id: this.session.playerId,
        name: this.session.name,
        branch: this.session.branch,
        avatar: this.session.avatar,
        ...this.recordStats,
        kicked: false,
      });
    } catch {}
  }

  async _broadcastEvent(payload) {
    if (!this.session) return;
    try {
      await realtime.sendEvent(this.session.roomCode, {
        fromId: this.session.playerId,
        fromName: this.session.name,
        ...payload,
      });
    } catch {}
  }

  // =========================================================================
  // SAĞ KENAR: CANLI SINIF LİDERLİK ŞERİDİ (TOP 5 + KENDİ SIRASI)
  // =========================================================================
  _updateLiveLeaderboard(room) {
    const players = sortPlayers(room.players);
    const selfId = this.session?.playerId;

    // Lider değiştiyse yerel ekranda da bildir
    if (players.length > 0 && (players[0].floors || 0) >= 2) {
      if (this.lastLeaderId && this.lastLeaderId !== players[0].id) {
        this._showRankBanner(`🏆 ${players[0].name} ${players[0].floors}. kata çıkarak 1. sıraya geçti!`);
      }
      this.lastLeaderId = players[0].id;
    }

    document.getElementById('lb-total-count').textContent = players.length;

    const top5 = players.slice(0, 5);
    const renderItem = (p, idx) => {
      const av = getAvatarById(p.avatar);
      const isSelf = p.id === selfId;
      const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
      const cls = ['lb-item', idx === 0 ? 'is-first' : '', isSelf ? 'is-self' : ''].filter(Boolean).join(' ');
      return `
        <div class="${cls}">
          <div class="lb-rank">${medal}</div>
          <span class="mini-avatar" style="width:30px;height:30px;background:${av.bg}">${av.svg}</span>
          <div class="lb-info">
            <div class="lb-name">${escapeHtml(p.name)}</div>
            <div class="lb-branch">${escapeHtml(p.branch)}</div>
          </div>
          <div class="lb-score-col">
            <div class="lb-kat">${p.floors || 0} Kat</div>
            <div class="lb-pts">${p.score || 0} p</div>
          </div>
        </div>
      `;
    };

    document.getElementById('live-top5-list').innerHTML = top5.length
      ? top5.map((p, i) => renderItem(p, i)).join('')
      : `<div class="muted-sm" style="text-align:center;padding:16px;">Katılımcılar bekleniyor...</div>`;

    // Kendi sırası Top 5 dışındaysa alt kutuda sabitle
    const myIdx = players.findIndex((p) => p.id === selfId);
    const selfBox = document.getElementById('live-self-rank-box');
    if (myIdx >= 5) {
      selfBox.innerHTML = `<div class="lbl-xs" style="margin-bottom:5px;">SENİN SIRAN</div>${renderItem(players[myIdx], myIdx)}`;
      selfBox.classList.remove('hidden');
    } else {
      selfBox.classList.add('hidden');
    }
  }

  // =========================================================================
  // KONFETİLİ PODYUM
  // =========================================================================
  showPodium(room) {
    this.roomState = room;
    this.podiumBranchFilter = 'Tümü';
    this.showView('podium');
    this._renderPodiumContent(room);
    this._startConfetti();
  }

  _renderPodiumContent(room) {
    const allPlayers = sortPlayers(room.players);
    document.getElementById('podium-subtitle').textContent = `Canlı Sınıf Yarışması • ${allPlayers.length} Yarışmacı`;

    const branches = ['Tümü', ...Array.from(new Set(allPlayers.map((p) => p.branch).filter(Boolean))).sort()];
    if (!branches.includes(this.podiumBranchFilter)) this.podiumBranchFilter = 'Tümü';

    const fWrap = document.getElementById('podium-branch-filters');
    fWrap.innerHTML = branches
      .map(
        (b) =>
          `<button type="button" class="filter-chip ${b === this.podiumBranchFilter ? 'active' : ''}" data-b="${escapeHtml(b)}">${escapeHtml(b)}</button>`
      )
      .join('');
    fWrap.querySelectorAll('.filter-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.podiumBranchFilter = btn.dataset.b;
        this._renderPodiumContent(room);
      });
    });

    const filtered =
      this.podiumBranchFilter === 'Tümü'
        ? allPlayers
        : allPlayers.filter((p) => p.branch === this.podiumBranchFilter);

    renderPodiumStage(document.getElementById('podium-stage'), filtered);
    renderLeaderboardRows(document.getElementById('podium-table-body'), filtered);
  }

  _startConfetti() {
    this._stopConfetti();
    const canvas = document.getElementById('confetti-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#f97316', '#facc15', '#3b82f6', '#ef4444', '#22c55e', '#a855f7'];
    const pieces = Array.from({ length: 120 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * -canvas.height,
      w: 8 + Math.random() * 7,
      h: 5 + Math.random() * 5,
      vy: 2 + Math.random() * 3.6,
      vx: -1.6 + Math.random() * 3.2,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.14,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vRot;
        if (p.y > canvas.height + 20) {
          p.y = -15;
          p.x = Math.random() * canvas.width;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      this._confettiRaf = requestAnimationFrame(tick);
    };
    this._confettiRaf = requestAnimationFrame(tick);
  }

  _stopConfetti() {
    if (this._confettiRaf) {
      cancelAnimationFrame(this._confettiRaf);
      this._confettiRaf = null;
    }
  }
}

const app = new KuleBloxxApp();
app.init();
