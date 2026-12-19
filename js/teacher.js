/**
 * Öğretmen Kontrol Paneli Modülü (Şifre: gg1234)
 * - Oda kodsuz ortak sınıf lobisi yönetimi
 * - Süre ayarı (varsayılan 10 dk), Başlat / Duraklat / Devam Et / Bitir
 * - Aktif öğrencileri canlı izleme & uygunsuz adları tek tıkla çıkarma
 * - Tüm oturumları temizleme / yeni yarış başlatma
 * - İlk 3 Kule Şampiyonu konfetili Podyum & CSV dışa aktarma
 * - Bulut veritabanı (Firebase / Supabase) ve 200+ soru havuzu önizleme
 */

import { APP_CONFIG, TOPICS, getAvatarById } from './config.js';
import { QUESTION_BANK } from './questions.js';
import { realtime } from './realtime.js';
import { sound } from './sound.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function sortPlayers(playersObj) {
  return Object.values(playersObj || {})
    .filter((p) => p && !p.kicked)
    .sort((a, b) => {
      if ((b.floors || 0) !== (a.floors || 0)) return (b.floors || 0) - (a.floors || 0);
      if ((b.score || 0) !== (a.score || 0)) return (b.score || 0) - (a.score || 0);
      return (b.perfects || 0) - (a.perfects || 0);
    });
}

export function renderPodiumStage(container, players) {
  if (!container) return;
  if (!players.length) {
    container.innerHTML = `<div class="muted-sm">Sıralama için henüz oyuncu verisi bulunmuyor.</div>`;
    return;
  }

  const order = [
    { idx: 1, place: 2, medal: '🥈' },
    { idx: 0, place: 1, medal: '👑' },
    { idx: 2, place: 3, medal: '🥉' },
  ];

  container.innerHTML = order
    .map(({ idx, place, medal }) => {
      const p = players[idx];
      if (!p) return '';
      const av = getAvatarById(p.avatar);
      return `
        <div class="podium-slot place-${place}">
          <div class="podium-crown">${medal}</div>
          <div class="podium-avatar" style="background:${av.bg}">${av.svg}</div>
          <div class="podium-name">${escapeHtml(p.name)}</div>
          <div class="podium-meta">${escapeHtml(p.branch)} • ${p.floors || 0} Kat</div>
          <div class="podium-pedestal">
            <div class="pedestal-rank">#${place}</div>
            <div class="pedestal-score">${p.score || 0} Skor</div>
          </div>
        </div>
      `;
    })
    .join('');
}

export function renderLeaderboardRows(tbody, players) {
  if (!tbody) return;
  if (!players.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="muted-sm" style="text-align:center;padding:22px;">Bu filtrede henüz öğrenci bulunmuyor.</td></tr>`;
    return;
  }

  tbody.innerHTML = players
    .map((p, i) => {
      const av = getAvatarById(p.avatar);
      const rankBadge = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`;
      return `
        <tr>
          <td><strong>${rankBadge}</strong></td>
          <td>
            <div class="table-player-cell">
              <span class="mini-avatar" style="background:${av.bg}">${av.svg}</span>
              <span>${escapeHtml(p.name)}</span>
            </div>
          </td>
          <td><span class="branch-badge">${escapeHtml(p.branch)}</span></td>
          <td><strong style="color:#f97316">${p.floors || 0} Kat</strong></td>
          <td>⭐ ${p.perfects || 0}</td>
          <td><span style="color:#15803d;font-weight:700">${p.correct || 0}D</span> / <span style="color:#dc2626;font-weight:700">${p.wrong || 0}Y</span></td>
          <td><strong style="color:#2563eb">${p.score || 0}</strong></td>
        </tr>
      `;
    })
    .join('');
}

export function exportLeaderboardCSV(roomCode, players) {
  const header = ['Sira', 'Ogrenci', 'Sinif', 'EnYuksekKat', 'TamIsabet', 'Dogru', 'Yanlis', 'Skor'];
  const rows = players.map((p, i) => [
    i + 1,
    `"${String(p.name || '').replace(/"/g, '""')}"`,
    `"${String(p.branch || '')}"`,
    p.floors || 0,
    p.perfects || 0,
    p.correct || 0,
    p.wrong || 0,
    p.score || 0,
  ]);
  const csv = '\uFEFF' + [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kule-bloxx-${roomCode || 'sonuc'}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export class TeacherController {
  constructor({ showView, showToast, openFullPodium, updateConnectionBadge }) {
    this.showView = showView;
    this.showToast = showToast;
    this.openFullPodium = openFullPodium;
    this.updateConnectionBadge = updateConnectionBadge;

    this.authenticated = false;
    this.active = false;
    this.roomCode = APP_CONFIG.DEFAULT_ROOM_CODE;
    this.roomState = null;
    this.selectedDurationMin = APP_CONFIG.DEFAULT_DURATION_MIN;
    this.podiumBranchFilter = 'Tümü';
    this.questionTopicFilter = 'all';
    this._timerTick = null;

    this._bindEvents();
    this._renderQuestionPreview();
  }

  _bindEvents() {
    document.getElementById('btn-open-teacher').addEventListener('click', () => {
      sound.playClick();
      if (this.authenticated) {
        this.openPanel();
      } else {
        document.getElementById('teacher-auth-error').classList.add('hidden');
        document.getElementById('input-teacher-pass').value = '';
        document.getElementById('modal-teacher-auth').classList.remove('hidden');
        setTimeout(() => document.getElementById('input-teacher-pass').focus(), 60);
      }
    });

    document.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.getAttribute('data-close-modal');
        document.getElementById(id)?.classList.add('hidden');
      });
    });

    document.getElementById('teacher-auth-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const val = document.getElementById('input-teacher-pass').value.trim();
      if (val === APP_CONFIG.TEACHER_PASSWORD) {
        this.authenticated = true;
        document.getElementById('modal-teacher-auth').classList.add('hidden');
        this.showToast('Öğretmen paneline giriş yapıldı.', 'success');
        this.openPanel();
      } else {
        document.getElementById('teacher-auth-error').classList.remove('hidden');
        sound.playLoseHeart();
      }
    });

    document.getElementById('t-btn-exit').addEventListener('click', () => {
      this.active = false;
      this._stopTimerLoop();
      this.showView('login');
    });

    document.querySelectorAll('.teacher-tabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playClick();
        const tab = btn.dataset.tab;
        document.querySelectorAll('.teacher-tabs .tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('active', p.id === `t-pane-${tab}`));
      });
    });

    document.querySelectorAll('.dur-btn').forEach((btn) => {
      btn.addEventListener('click', () => this._setDurationMin(parseInt(btn.dataset.min, 10)));
    });
    document.getElementById('t-custom-min').addEventListener('change', (e) => {
      const val = Math.max(1, Math.min(60, parseInt(e.target.value, 10) || 10));
      e.target.value = val;
      this._setDurationMin(val);
    });

    const copyLink = async () => {
      const url = realtime.getShareUrl(this.roomCode);
      try {
        await navigator.clipboard.writeText(url);
        this.showToast('Öğrenci katılım linki kopyalandı!', 'success');
      } catch {
        prompt('Öğrencilerle paylaşılacak bağlantı:', url);
      }
    };
    document.getElementById('t-btn-copy-link').addEventListener('click', copyLink);
    document.getElementById('btn-projector-copy').addEventListener('click', copyLink);

    document.getElementById('t-btn-projector').addEventListener('click', () => {
      this._updateProjectorModal();
      document.getElementById('modal-projector').classList.remove('hidden');
    });

    document.getElementById('t-btn-start').addEventListener('click', () => this.startRace());
    document.getElementById('t-btn-pause').addEventListener('click', () => this.pauseRace());
    document.getElementById('t-btn-resume').addEventListener('click', () => this.resumeRace());
    document.getElementById('t-btn-finish').addEventListener('click', () => this.finishRace());

    document.getElementById('t-btn-bots').addEventListener('click', async () => {
      await realtime.spawnDemoBots(this.roomCode);
      this.showToast('5 Demo öğrenci botu sınıfa eklendi!', 'success');
    });

    document.getElementById('t-btn-reset-all').addEventListener('click', async () => {
      if (!confirm('Tüm öğrenci oturumları temizlenecek ve yeni yarış için lobi sıfırlanacak. Emin misiniz?')) {
        return;
      }
      realtime.stopBots();
      await realtime.resetRoomSessions(this.roomCode, this.selectedDurationMin * 60);
      this.showToast('Tüm oturumlar temizlendi. Yeni sınıf giriş yapabilir!', 'success');
    });

    document.getElementById('t-btn-open-full-podium').addEventListener('click', () => {
      if (this.roomState) this.openFullPodium(this.roomState);
    });
    document.getElementById('t-btn-export-csv').addEventListener('click', () => {
      if (!this.roomState) return;
      exportLeaderboardCSV(this.roomCode, sortPlayers(this.roomState.players));
    });

    document.getElementById('t-btn-save-db').addEventListener('click', async () => {
      const fb = document.getElementById('t-firebase-url').value.trim();
      const sb = document.getElementById('t-supabase-url').value.trim();
      const sbk = document.getElementById('t-supabase-key').value.trim();
      try {
        if (fb) {
          const check = await realtime.testFirebaseConnection(fb);
          if (!check.ok) {
            this.showToast(check.message, 'error');
            return;
          }
          document.getElementById('t-firebase-url').value = check.url;
        }
        await realtime.setCloudConfig({ firebaseUrl: fb, supabaseUrl: sb, supabaseKey: sbk });
        this.updateConnectionBadge();
        this._renderDbStatus();
        await this._loadOrCreateRoom(APP_CONFIG.DEFAULT_ROOM_CODE);
        this.showToast(`Bağlantı doğrulandı: ${realtime.getModeInfo().badge}`, 'success');
      } catch {
        this.showToast('Veritabanı bağlantı hatası. URL ve erişim kurallarını kontrol edin.', 'error');
      }
    });

    document.getElementById('t-btn-clear-db').addEventListener('click', async () => {
      document.getElementById('t-firebase-url').value = '';
      document.getElementById('t-supabase-url').value = '';
      document.getElementById('t-supabase-key').value = '';
      await realtime.setCloudConfig({ firebaseUrl: '', supabaseUrl: '', supabaseKey: '' });
      this.updateConnectionBadge();
      this._renderDbStatus();
      this.showToast('Bulut veritabanı ayarı temizlendi.', 'warn');
    });
  }

  async openPanel() {
    this.active = true;
    this.showView('teacher');
    this._renderDbStatus();
    this._fillDbInputs();
    await this._loadOrCreateRoom(APP_CONFIG.DEFAULT_ROOM_CODE);
    this._startTimerLoop();
  }

  async _loadOrCreateRoom(code) {
    this.roomCode = code.toUpperCase();
    try {
      let existing = await realtime.fetchRoom(this.roomCode);
      if (!existing) {
        existing = await realtime.createRoom(this.roomCode, this.selectedDurationMin * 60);
      }
      await realtime.subscribeRoom(this.roomCode);
      this.onRoomUpdate(existing);
    } catch (err) {
      this.showToast('Lobi yüklenirken hata: ' + err.message, 'error');
    }
  }

  async _setDurationMin(min) {
    this.selectedDurationMin = min;
    document.getElementById('t-custom-min').value = min;
    document.querySelectorAll('.dur-btn').forEach((b) => {
      b.classList.toggle('active', parseInt(b.dataset.min, 10) === min);
    });
    if (this.roomState && this.roomState.status === 'lobby') {
      await realtime.updateRoomMeta(this.roomCode, {
        durationSec: min * 60,
        remainingSec: min * 60,
      });
    }
  }

  async startRace() {
    const durSec = this.selectedDurationMin * 60;
    await realtime.updateRoomMeta(this.roomCode, {
      status: 'running',
      durationSec: durSec,
      remainingSec: durSec,
      startedAt: realtime.getNow(),
    });
    sound.playCorrect();
    this.showToast('Yarışma BAŞLADI! Tüm öğrencilerin ekranında oyun açıldı.', 'success');
  }

  async pauseRace() {
    if (!this.roomState) return;
    const rem = realtime.computeRemainingSec(this.roomState);
    await realtime.updateRoomMeta(this.roomCode, {
      status: 'paused',
      remainingSec: rem,
      startedAt: null,
    });
    this.showToast('Yarışma duraklatıldı.', 'warn');
  }

  async resumeRace() {
    if (!this.roomState) return;
    const rem = Math.max(1, this.roomState.remainingSec ?? this.selectedDurationMin * 60);
    await realtime.updateRoomMeta(this.roomCode, {
      status: 'running',
      remainingSec: rem,
      startedAt: realtime.getNow(),
    });
    this.showToast('Yarışma devam ediyor!', 'success');
  }

  async finishRace() {
    await realtime.updateRoomMeta(this.roomCode, {
      status: 'finished',
      remainingSec: 0,
      startedAt: null,
    });
    sound.playVictory();
    this.showToast('Yarışma bitirildi! Konfetili Podyum tüm ekranlara yansıtıldı.', 'success');
  }

  _startTimerLoop() {
    this._stopTimerLoop();
    this._timerTick = setInterval(async () => {
      if (!this.active || !this.roomState) return;
      const rem = realtime.computeRemainingSec(this.roomState);
      const text = formatTime(rem);
      document.getElementById('t-timer-display').textContent = text;
      const projTimer = document.getElementById('projector-timer');
      if (projTimer) projTimer.textContent = text;
      if (this.roomState.status === 'running' && rem <= 0) {
        await this.finishRace();
      }
    }, 350);
  }

  _stopTimerLoop() {
    if (this._timerTick) {
      clearInterval(this._timerTick);
      this._timerTick = null;
    }
  }

  onRoomUpdate(room) {
    if (!room) return;
    this.roomState = room;
    if (!this.active) return;

    this.roomCode = room.code;
    document.getElementById('t-room-code').textContent = 'SINIF LOBİSİ';
    document.getElementById('t-timer-display').textContent = formatTime(realtime.computeRemainingSec(room));

    const statusMap = {
      lobby: ['LOBİDE', 'status-lobby'],
      running: ['YARIŞ DEVAM EDİYOR', 'status-running'],
      paused: ['DURAKLATILDI', 'status-paused'],
      finished: ['TAMAMLANDI', 'status-finished'],
    };
    const [stText, stCls] = statusMap[room.status] || statusMap.lobby;
    const stEl = document.getElementById('t-room-status');
    stEl.textContent = stText;
    stEl.className = `status-pill ${stCls}`;

    document.getElementById('t-btn-start').classList.toggle('hidden', room.status === 'running' || room.status === 'paused');
    document.getElementById('t-btn-pause').classList.toggle('hidden', room.status !== 'running');
    document.getElementById('t-btn-resume').classList.toggle('hidden', room.status !== 'paused');

    this._renderTopicToggles(room.topics || ['math', 'relational', 'logical', 'precedence']);

    const players = sortPlayers(room.players);
    document.getElementById('t-player-count').textContent = players.length;

    const tbody = document.getElementById('t-players-tbody');
    if (!players.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="muted-sm" style="text-align:center;padding:24px;">Henüz katılan öğrenci yok. Öğrenciler sınıflarını seçip giriş yaptıkça burada canlı görünecektir.</td></tr>`;
    } else {
      tbody.innerHTML = players
        .map((p, idx) => {
          const av = getAvatarById(p.avatar);
          return `
            <tr>
              <td><strong>#${idx + 1}</strong></td>
              <td>
                <div class="table-player-cell">
                  <span class="mini-avatar" style="background:${av.bg}">${av.svg}</span>
                  <span>${escapeHtml(p.name)}</span>
                  ${p.isBot ? '<span class="muted-sm">(Bot)</span>' : ''}
                </div>
              </td>
              <td><span class="branch-badge">${escapeHtml(p.branch)}</span></td>
              <td><strong style="color:#f97316">${p.floors || 0} Kat</strong></td>
              <td><span style="color:#15803d;font-weight:700">${p.correct || 0}D</span> / <span style="color:#dc2626;font-weight:700">${p.wrong || 0}Y</span></td>
              <td><strong style="color:#2563eb">${p.score || 0}</strong></td>
              <td>
                <button type="button" class="btn-red-outline btn-kick" data-pid="${escapeHtml(p.id)}" data-pname="${escapeHtml(p.name)}">
                  🚫 Çıkar
                </button>
              </td>
            </tr>
          `;
        })
        .join('');

      tbody.querySelectorAll('.btn-kick').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await realtime.kickPlayer(this.roomCode, btn.dataset.pid);
          this.showToast(`"${btn.dataset.pname}" lobiden çıkarıldı.`, 'warn');
        });
      });
    }

    const events = Object.values(room.events || {})
      .sort((a, b) => (b.ts || 0) - (a.ts || 0))
      .slice(0, 16);
    const feedEl = document.getElementById('t-feed-list');
    feedEl.innerHTML = events.length
      ? events.map((ev) => `<div class="teacher-feed-item">${escapeHtml(ev.text || '')}</div>`).join('')
      : `<div class="muted-sm">Yarışma başladığında liderlik değişimleri burada akacak.</div>`;

    this._renderTeacherPodium(players);
    this._updateProjectorModal();
  }

  _renderTopicToggles(activeTopics) {
    const set = new Set(activeTopics);
    const wrap = document.getElementById('t-topic-toggles');
    wrap.innerHTML = Object.values(TOPICS)
      .map(
        (t) =>
          `<button type="button" class="topic-chip ${set.has(t.id) ? 'active' : ''}" data-topic="${t.id}">${t.icon} ${t.short}</button>`
      )
      .join('');

    wrap.querySelectorAll('.topic-chip').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const tid = btn.dataset.topic;
        const next = new Set(activeTopics);
        if (next.has(tid)) {
          if (next.size <= 1) {
            this.showToast('En az 1 konu grubu seçili olmalıdır.', 'warn');
            return;
          }
          next.delete(tid);
        } else {
          next.add(tid);
        }
        await realtime.updateRoomMeta(this.roomCode, { topics: Array.from(next) });
      });
    });
  }

  _renderTeacherPodium(allPlayers) {
    const branches = ['Tümü', ...Array.from(new Set(allPlayers.map((p) => p.branch).filter(Boolean))).sort()];
    if (!branches.includes(this.podiumBranchFilter)) this.podiumBranchFilter = 'Tümü';

    const fWrap = document.getElementById('t-podium-filters');
    fWrap.innerHTML = branches
      .map(
        (b) =>
          `<button type="button" class="filter-chip ${b === this.podiumBranchFilter ? 'active' : ''}" data-b="${escapeHtml(b)}">${escapeHtml(b)}</button>`
      )
      .join('');
    fWrap.querySelectorAll('.filter-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.podiumBranchFilter = btn.dataset.b;
        this._renderTeacherPodium(allPlayers);
      });
    });

    const filtered =
      this.podiumBranchFilter === 'Tümü'
        ? allPlayers
        : allPlayers.filter((p) => p.branch === this.podiumBranchFilter);

    renderPodiumStage(document.getElementById('t-podium-stage'), filtered);
    renderLeaderboardRows(document.getElementById('t-podium-tbody'), filtered);
  }

  _updateProjectorModal() {
    document.getElementById('projector-url').textContent = realtime.getShareUrl(this.roomCode);
    document.getElementById('projector-players').textContent = sortPlayers(this.roomState?.players).length;
    document.getElementById('projector-timer').textContent = formatTime(
      realtime.computeRemainingSec(this.roomState)
    );
  }

  _fillDbInputs() {
    document.getElementById('t-firebase-url').value = realtime.firebaseUrl || '';
    document.getElementById('t-supabase-url').value = realtime.supabaseUrl || '';
    document.getElementById('t-supabase-key').value = realtime.supabaseKey || '';
  }

  _renderDbStatus() {
    const info = realtime.getModeInfo();
    const lanList = realtime.lanInfo?.lanUrls?.length
      ? `<div class="mt-12"><strong>Sınıf Bilgisayarları İçin Ağ Adresi:</strong><br/><code>${escapeHtml(realtime.lanInfo.lanUrls.join('  veya  '))}</code></div>`
      : '';
    document.getElementById('t-db-status-box').innerHTML = `
      <div><strong>Aktif Mod:</strong> <span style="color:#0369a1;font-weight:800;">${escapeHtml(info.badge)}</span></div>
      <div><strong>Bağlantı Noktası:</strong> <code>${escapeHtml(info.detail)}</code></div>
      ${lanList}
    `;
  }

  _renderQuestionPreview() {
    document.getElementById('t-q-total-title').textContent = `📚 9. Sınıf Soru Bankası (${QUESTION_BANK.length} Benzersiz Soru)`;
    const filters = [
      { id: 'all', label: `Tümü (${QUESTION_BANK.length})` },
      ...Object.values(TOPICS).map((t) => ({
        id: t.id,
        label: `${t.icon} ${t.short} (${QUESTION_BANK.filter((q) => q.topic === t.id).length})`,
      })),
    ];

    const fWrap = document.getElementById('t-q-filters');
    fWrap.innerHTML = filters
      .map(
        (f) =>
          `<button type="button" class="filter-chip ${f.id === this.questionTopicFilter ? 'active' : ''}" data-qf="${f.id}">${f.label}</button>`
      )
      .join('');
    fWrap.querySelectorAll('.filter-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.questionTopicFilter = btn.dataset.qf;
        this._renderQuestionPreview();
      });
    });

    const list =
      this.questionTopicFilter === 'all'
        ? QUESTION_BANK
        : QUESTION_BANK.filter((q) => q.topic === this.questionTopicFilter);

    document.getElementById('t-questions-list').innerHTML = list
      .map((q, i) => {
        const topic = TOPICS[q.topic];
        return `
          <div class="q-prev-card">
            <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
              <span style="color:${topic.color};font-weight:800;font-size:0.74rem;">${topic.icon} ${topic.short}</span>
              <span class="muted-sm">#${i + 1}</span>
            </div>
            <div><strong>${escapeHtml(q.prompt)}</strong></div>
            ${q.code ? `<div class="q-prev-code">${escapeHtml(q.code)}</div>` : ''}
            <div class="q-prev-ans">✓ Doğru Cevap: ${escapeHtml(q.options[q.answerIndex])}</div>
          </div>
        `;
      })
      .join('');
  }
}
