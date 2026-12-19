/**
 * Gerçek Zamanlı Çok Oyunculu Veritabanı Katmanı
 * Desteklenen Modlar (Öncelik Sırasıyla):
 *  1) Firebase Realtime Database (Bulut - SSE + REST + Otomatik Polling Yedekli)
 *  2) Supabase (Bulut - PostgREST + Canlı Senkronizasyon)
 *  3) Okul Ağı Sunucusu (server.py - SQLite + Anlık SSE)
 *  4) Yerel / Demo Modu (localStorage + BroadcastChannel - Çoklu Sekme & Bot Desteği)
 */

import { APP_CONFIG, DEMO_BOT_NAMES } from './config.js';

const DB_PREFS_KEY = 'kule_tango_db_config_v1';
const LOCAL_STORE_PREFIX = 'kule_tango_room_';

export function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function createDefaultRoom(code, durationSec = 600) {
  return {
    code: code.toUpperCase(),
    status: 'lobby', // lobby | running | paused | finished
    durationSec,
    startedAt: null,
    remainingSec: durationSec,
    topics: ['math', 'relational', 'logical', 'precedence'],
    resetVersion: 1,
    updatedAt: Date.now(),
    players: {},
    events: {},
  };
}

function normalizeFirebaseUrl(raw) {
  if (!raw) return '';
  const str = String(raw).trim();
  // Kullanıcı yanlışlıkla tüm firebaseConfig kodunu yapıştırdıysa databaseURL'yi otomatik ayıkla
  const match = str.match(/https?:\/\/[a-zA-Z0-9.-]+(?:firebasedatabase\.app|firebaseio\.com)[^\s"'`,}]*/);
  const url = match ? match[0] : str;
  return url
    .replace(/\/+$/, '')
    .replace(/\/rooms(\/.*)?$/i, '')
    .replace(/\.json$/i, '');
}

function normalizeSupabaseUrl(url) {
  if (!url) return '';
  return url.trim().replace(/\/+$/, '');
}

export class RealtimeManager {
  constructor() {
    this.mode = 'local'; // 'firebase' | 'supabase' | 'lan' | 'local'
    this.lanInfo = null;
    this.clockOffsetMs = 0;

    this.firebaseUrl = '';
    this.supabaseUrl = '';
    this.supabaseKey = '';

    this.currentRoomCode = null;
    this.currentState = null;
    this.listeners = new Set();

    this._eventSource = null;
    this._pollTimer = null;
    this._bc = null;
    this._botTimer = null;
    this._botsActive = false;

    this._loadConfig();
  }

  _loadConfig() {
    // 1. URL parametrelerinden kontrol (öğretmenin paylaştığı bağlantı)
    const params = new URLSearchParams(window.location.search);
    const urlFb = params.get('fb');
    const urlSb = params.get('sb');
    const urlSbk = params.get('sbk');

    if (urlFb) {
      this.firebaseUrl = normalizeFirebaseUrl(urlFb);
      this._saveLocalConfig();
      return;
    }
    if (urlSb && urlSbk) {
      this.supabaseUrl = normalizeSupabaseUrl(urlSb);
      this.supabaseKey = urlSbk.trim();
      this._saveLocalConfig();
      return;
    }

    // 2. Tarayıcı kayıtlı ayarlarından kontrol
    try {
      const saved = JSON.parse(localStorage.getItem(DB_PREFS_KEY) || '{}');
      if (saved.firebaseUrl) this.firebaseUrl = normalizeFirebaseUrl(saved.firebaseUrl);
      if (saved.supabaseUrl) this.supabaseUrl = normalizeSupabaseUrl(saved.supabaseUrl);
      if (saved.supabaseKey) this.supabaseKey = saved.supabaseKey.trim();
    } catch {}

    // 3. config.js varsayılanları
    if (!this.firebaseUrl && APP_CONFIG.FIREBASE_DATABASE_URL) {
      this.firebaseUrl = normalizeFirebaseUrl(APP_CONFIG.FIREBASE_DATABASE_URL);
    }
    if (!this.supabaseUrl && APP_CONFIG.SUPABASE_URL) {
      this.supabaseUrl = normalizeSupabaseUrl(APP_CONFIG.SUPABASE_URL);
      this.supabaseKey = APP_CONFIG.SUPABASE_ANON_KEY || '';
    }
  }

  _saveLocalConfig() {
    try {
      localStorage.setItem(
        DB_PREFS_KEY,
        JSON.stringify({
          firebaseUrl: this.firebaseUrl,
          supabaseUrl: this.supabaseUrl,
          supabaseKey: this.supabaseKey,
        })
      );
    } catch {}
  }

  async init() {
    // Önce yerel ağ sunucusu (server.py) var mı kontrol et
    if (window.location.protocol.startsWith('http')) {
      try {
        const ctrl = new AbortController();
        const tid = setTimeout(() => ctrl.abort(), 1100);
        const res = await fetch('/api/health', { signal: ctrl.signal, cache: 'no-store' });
        clearTimeout(tid);
        if (res.ok) {
          const data = await res.json();
          if (data && data.ok && data.mode === 'lan') {
            this.lanInfo = data;
            if (data.serverTime) {
              this.clockOffsetMs = data.serverTime - Date.now();
            }
          }
        }
      } catch {}
    }

    this._resolveMode();
    return {
      mode: this.mode,
      lanInfo: this.lanInfo,
      firebaseUrl: this.firebaseUrl,
      supabaseUrl: this.supabaseUrl,
    };
  }

  _resolveMode() {
    if (this.firebaseUrl) {
      this.mode = 'firebase';
    } else if (this.supabaseUrl && this.supabaseKey) {
      this.mode = 'supabase';
    } else if (this.lanInfo) {
      this.mode = 'lan';
    } else {
      this.mode = 'local';
    }
  }

  async testFirebaseConnection(rawUrl) {
    const url = normalizeFirebaseUrl(rawUrl);
    if (!url || !url.startsWith('http')) {
      return { ok: false, message: 'Geçerli bir Firebase Realtime Database URL adresi girin (https://...firebasedatabase.app).' };
    }
    try {
      const testRes = await fetch(`${url}/_ping.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ts: Date.now() }),
      });
      if (testRes.status === 401 || testRes.status === 403) {
        return {
          ok: false,
          message: 'Firebase izin hatası (401/403)! Firebase → Realtime Database → Kurallar (Rules) sekmesinde ".read": true ve ".write": true yapıp Yayınla butonuna basın.',
        };
      }
      if (!testRes.ok) {
        return { ok: false, message: `Firebase yanıt hatası (HTTP ${testRes.status}). URL adresini kontrol edin.` };
      }
      return { ok: true, url, message: 'Firebase Realtime Database bağlantısı doğrulandı!' };
    } catch {
      return { ok: false, message: 'Firebase sunucusuna ulaşılamadı. İnternet bağlantısını ve URL adresini kontrol edin.' };
    }
  }

  async setCloudConfig({ firebaseUrl = '', supabaseUrl = '', supabaseKey = '' }) {
    this.firebaseUrl = normalizeFirebaseUrl(firebaseUrl);
    this.supabaseUrl = normalizeSupabaseUrl(supabaseUrl);
    this.supabaseKey = (supabaseKey || '').trim();
    this._saveLocalConfig();
    this._resolveMode();

    if (this.currentRoomCode) {
      const code = this.currentRoomCode;
      this.unsubscribe();
      await this.subscribeRoom(code);
    }
    return this.mode;
  }

  getModeInfo() {
    if (this.mode === 'firebase') {
      return {
        mode: 'firebase',
        badge: '☁️ Firebase Canlı',
        color: '#fbbf24',
        detail: this.firebaseUrl,
      };
    }
    if (this.mode === 'supabase') {
      return {
        mode: 'supabase',
        badge: '⚡ Supabase Canlı',
        color: '#10b981',
        detail: this.supabaseUrl,
      };
    }
    if (this.mode === 'lan') {
      return {
        mode: 'lan',
        badge: '🌐 Okul Ağı (Canlı)',
        color: '#00f0ff',
        detail: (this.lanInfo?.lanUrls && this.lanInfo.lanUrls[0]) || window.location.origin,
      };
    }
    return {
      mode: 'local',
      badge: '💻 Yerel Demo Modu',
      color: '#a855f7',
      detail: 'Aynı tarayıcı sekmeleri arasında canlı senkronize (Bulut/LAN ayarı yapılmadı)',
    };
  }

  getShareUrl(roomCode) {
    const base =
      this.mode === 'lan' && this.lanInfo?.lanUrls?.length
        ? this.lanInfo.lanUrls[0]
        : `${window.location.origin}${window.location.pathname}`;
    const url = new URL(base);
    if (this.mode === 'firebase' && this.firebaseUrl) {
      url.searchParams.set('fb', this.firebaseUrl);
    } else if (this.mode === 'supabase' && this.supabaseUrl && this.supabaseKey) {
      url.searchParams.set('sb', this.supabaseUrl);
      url.searchParams.set('sbk', this.supabaseKey);
    }
    return url.toString();
  }

  getNow() {
    return Date.now() + this.clockOffsetMs;
  }

  computeRemainingSec(room) {
    if (!room) return 600;
    if (room.status === 'running' && room.startedAt) {
      const elapsed = Math.max(0, (this.getNow() - room.startedAt) / 1000);
      return Math.max(0, (room.remainingSec ?? room.durationSec ?? 600) - elapsed);
    }
    if (room.status === 'finished') return 0;
    return Math.max(0, room.remainingSec ?? room.durationSec ?? 600);
  }

  onRoomChange(fn) {
    this.listeners.add(fn);
    if (this.currentState) fn(this.currentState);
    return () => this.listeners.delete(fn);
  }

  _emit(state) {
    if (!state) return;
    if (!state.players) state.players = {};
    if (!state.events) state.events = {};
    this.currentState = state;
    for (const fn of this.listeners) {
      try {
        fn(state);
      } catch (e) {
        console.error('Room listener error:', e);
      }
    }
  }

  unsubscribe() {
    if (this._eventSource) {
      this._eventSource.close();
      this._eventSource = null;
    }
    if (this._pollTimer) {
      clearInterval(this._pollTimer);
      this._pollTimer = null;
    }
    if (this._bc) {
      this._bc.close();
      this._bc = null;
    }
    this.stopBots();
    this.currentRoomCode = null;
    this.currentState = null;
  }

  // =========================================================================
  // ODA SORGULAMA VE ABONELİK
  // =========================================================================
  async getLatestRoomCode() {
    if (this.mode === 'lan') {
      try {
        const res = await fetch('/api/rooms/latest', { cache: 'no-store' });
        const data = await res.json();
        return data.code || null;
      } catch {
        return null;
      }
    }
    if (this.mode === 'local') {
      return localStorage.getItem('kule_tango_last_room') || null;
    }
    return null;
  }

  async fetchRoom(code) {
    code = code.toUpperCase().trim();
    if (this.mode === 'lan') {
      const res = await fetch(`/api/room/${encodeURIComponent(code)}`, { cache: 'no-store' });
      if (res.status === 404) return null;
      const data = await res.json();
      if (data.room?.serverTime) {
        this.clockOffsetMs = data.room.serverTime - Date.now();
      }
      return data.room || null;
    }

    if (this.mode === 'firebase') {
      const res = await fetch(`${this.firebaseUrl}/rooms/${encodeURIComponent(code)}.json`, {
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('Firebase bağlantı hatası');
      const data = await res.json();
      return data || null;
    }

    if (this.mode === 'supabase') {
      return this._supabaseFetchRoom(code);
    }

    // Local mode
    try {
      const raw = localStorage.getItem(LOCAL_STORE_PREFIX + code);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async subscribeRoom(code) {
    code = code.toUpperCase().trim();
    this.unsubscribe();
    this.currentRoomCode = code;

    if (this.mode === 'lan') {
      const initial = await this.fetchRoom(code);
      if (initial) this._emit(initial);

      const es = new EventSource(`/api/stream?room=${encodeURIComponent(code)}`);
      es.addEventListener('state', (ev) => {
        try {
          const room = JSON.parse(ev.data);
          if (room.serverTime) {
            this.clockOffsetMs = room.serverTime - Date.now();
          }
          this._emit(room);
        } catch {}
      });
      es.onerror = () => {
        // SSE koparsa yedek polling devreye girsin
        if (!this._pollTimer) {
          this._pollTimer = setInterval(async () => {
            try {
              const r = await this.fetchRoom(code);
              if (r) this._emit(r);
            } catch {}
          }, 1500);
        }
      };
      this._eventSource = es;
      return initial;
    }

    if (this.mode === 'firebase') {
      const initial = await this.fetchRoom(code);
      if (initial) this._emit(initial);

      const startPollingFallback = () => {
        if (this._pollTimer) return;
        this._pollTimer = setInterval(async () => {
          try {
            const r = await this.fetchRoom(code);
            if (r) this._emit(r);
          } catch {}
        }, 1200);
      };

      try {
        const es = new EventSource(`${this.firebaseUrl}/rooms/${encodeURIComponent(code)}.json`);
        es.addEventListener('put', (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (msg.path === '/') {
              if (msg.data) this._emit(msg.data);
            } else {
              // Alt yol güncellemesi -> güvenli biçimde uygula
              this._applyFirebasePatch(msg.path, msg.data, false);
            }
          } catch {}
        });
        es.addEventListener('patch', (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            this._applyFirebasePatch(msg.path, msg.data, true);
          } catch {}
        });
        es.onerror = () => {
          startPollingFallback();
        };
        this._eventSource = es;
      } catch {
        startPollingFallback();
      }
      return initial;
    }

    if (this.mode === 'supabase') {
      const initial = await this.fetchRoom(code);
      if (initial) this._emit(initial);
      this._pollTimer = setInterval(async () => {
        try {
          const r = await this.fetchRoom(code);
          if (r) this._emit(r);
        } catch {}
      }, 1200);
      return initial;
    }

    // Local / BroadcastChannel Mode
    const initial = await this.fetchRoom(code);
    if (initial) this._emit(initial);

    if (typeof BroadcastChannel !== 'undefined') {
      this._bc = new BroadcastChannel(`kule_tango_${code}`);
      this._bc.onmessage = (ev) => {
        if (ev.data && ev.data.type === 'state') {
          this._emit(ev.data.room);
        }
      };
    }
    this._pollTimer = setInterval(async () => {
      const r = await this.fetchRoom(code);
      if (r && (!this.currentState || r.updatedAt !== this.currentState.updatedAt)) {
        this._emit(r);
      }
    }, 900);

    return initial;
  }

  _applyFirebasePatch(path, data, isPatch) {
    if (!this.currentState) return;
    const clone = JSON.parse(JSON.stringify(this.currentState));
    const segments = path.split('/').filter(Boolean);
    if (segments.length === 0) {
      if (isPatch && data && typeof data === 'object') {
        Object.assign(clone, data);
        this._emit(clone);
      }
      return;
    }
    let cursor = clone;
    for (let i = 0; i < segments.length - 1; i++) {
      const key = segments[i];
      if (!cursor[key] || typeof cursor[key] !== 'object') cursor[key] = {};
      cursor = cursor[key];
    }
    const lastKey = segments[segments.length - 1];
    if (data === null) {
      delete cursor[lastKey];
    } else if (isPatch && typeof data === 'object' && cursor[lastKey] && typeof cursor[lastKey] === 'object') {
      Object.assign(cursor[lastKey], data);
    } else {
      cursor[lastKey] = data;
    }
    this._emit(clone);
  }

  // =========================================================================
  // YAZMA İŞLEMLERİ (ODA, OYUNCU, OLAY, SIFIRLAMA)
  // =========================================================================
  async createRoom(code, durationSec = 600, topics = ['math', 'relational', 'logical', 'precedence']) {
    code = code.toUpperCase().trim();
    const room = createDefaultRoom(code, durationSec);
    room.topics = topics;

    if (this.mode === 'lan') {
      const res = await fetch(`/api/room/${encodeURIComponent(code)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(room),
      });
      const data = await res.json();
      this._emit(data.room);
      return data.room;
    }

    if (this.mode === 'firebase') {
      await fetch(`${this.firebaseUrl}/rooms/${encodeURIComponent(code)}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(room),
      });
      this._emit(room);
      return room;
    }

    if (this.mode === 'supabase') {
      await this._supabaseUpsertRoom(room);
      this._emit(room);
      return room;
    }

    // Local mode
    this._localSaveRoom(room);
    return room;
  }

  async updateRoomMeta(code, patch) {
    code = code.toUpperCase().trim();
    patch.updatedAt = this.getNow();

    if (this.mode === 'lan') {
      const res = await fetch(`/api/room/${encodeURIComponent(code)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (data.room) this._emit(data.room);
      return data.room;
    }

    if (this.mode === 'firebase') {
      await fetch(`${this.firebaseUrl}/rooms/${encodeURIComponent(code)}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (this.currentState && this.currentState.code === code) {
        this._emit({ ...this.currentState, ...patch });
      }
      return this.currentState;
    }

    if (this.mode === 'supabase') {
      const current = (await this.fetchRoom(code)) || createDefaultRoom(code);
      const merged = { ...current, ...patch };
      await this._supabaseUpsertRoom(merged);
      this._emit(merged);
      return merged;
    }

    // Local
    const existing = (await this.fetchRoom(code)) || createDefaultRoom(code);
    const merged = { ...existing, ...patch };
    this._localSaveRoom(merged);
    return merged;
  }

  async resetRoomSessions(code, durationSec = null) {
    code = code.toUpperCase().trim();
    const cur = (await this.fetchRoom(code)) || createDefaultRoom(code, durationSec || 600);
    const dur = durationSec || cur.durationSec || 600;
    const fresh = {
      code,
      status: 'lobby',
      durationSec: dur,
      startedAt: null,
      remainingSec: dur,
      topics: cur.topics || ['math', 'relational', 'logical', 'precedence'],
      resetVersion: (cur.resetVersion || 1) + 1,
      updatedAt: this.getNow(),
      players: {},
      events: {},
    };

    if (this.mode === 'lan') {
      const res = await fetch(`/api/room/${encodeURIComponent(code)}/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ durationSec: dur }),
      });
      const data = await res.json();
      if (data.room) this._emit(data.room);
      return data.room;
    }

    if (this.mode === 'firebase') {
      await fetch(`${this.firebaseUrl}/rooms/${encodeURIComponent(code)}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fresh),
      });
      this._emit(fresh);
      return fresh;
    }

    if (this.mode === 'supabase') {
      await this._supabaseResetRoom(fresh);
      this._emit(fresh);
      return fresh;
    }

    this._localSaveRoom(fresh);
    return fresh;
  }

  async upsertPlayer(code, player) {
    code = code.toUpperCase().trim();
    const record = {
      ...player,
      lastSeen: this.getNow(),
    };

    if (this.mode === 'lan') {
      await fetch(
        `/api/room/${encodeURIComponent(code)}/player/${encodeURIComponent(record.id)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
        }
      );
      return record;
    }

    if (this.mode === 'firebase') {
      await fetch(
        `${this.firebaseUrl}/rooms/${encodeURIComponent(code)}/players/${encodeURIComponent(record.id)}.json`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
        }
      );
      return record;
    }

    if (this.mode === 'supabase') {
      await this._supabaseUpsertPlayer(code, record);
      return record;
    }

    // Local
    const room = (await this.fetchRoom(code)) || createDefaultRoom(code);
    const prev = room.players?.[record.id] || {};
    if (prev.kicked && !record._adminOverride) {
      record.kicked = true;
    }
    delete record._adminOverride;
    room.players = room.players || {};
    room.players[record.id] = { ...prev, ...record };
    room.updatedAt = this.getNow();
    this._localSaveRoom(room);
    return room.players[record.id];
  }

  async kickPlayer(code, playerId) {
    code = code.toUpperCase().trim();
    // Önce kicked=true işaretle ki öğrencinin ekranı anında bildirim alsın
    await this.upsertPlayer(code, { id: playerId, kicked: true, _adminOverride: true });

    // Kısa süre sonra listeden tamamen kaldır
    setTimeout(async () => {
      try {
        if (this.mode === 'lan') {
          await fetch(
            `/api/room/${encodeURIComponent(code)}/player/${encodeURIComponent(playerId)}`,
            { method: 'DELETE' }
          );
        } else if (this.mode === 'firebase') {
          await fetch(
            `${this.firebaseUrl}/rooms/${encodeURIComponent(code)}/players/${encodeURIComponent(playerId)}.json`,
            { method: 'DELETE' }
          );
        } else if (this.mode === 'supabase') {
          await this._supabaseDeletePlayer(code, playerId);
        } else {
          const room = await this.fetchRoom(code);
          if (room && room.players && room.players[playerId]) {
            delete room.players[playerId];
            room.updatedAt = this.getNow();
            this._localSaveRoom(room);
          }
        }
      } catch {}
    }, 1200);
  }

  async sendEvent(code, eventData) {
    code = code.toUpperCase().trim();
    const ev = {
      id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      ts: this.getNow(),
      ...eventData,
    };

    if (this.mode === 'lan') {
      await fetch(`/api/room/${encodeURIComponent(code)}/event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ev),
      });
      return ev;
    }

    if (this.mode === 'firebase') {
      await fetch(
        `${this.firebaseUrl}/rooms/${encodeURIComponent(code)}/events/${encodeURIComponent(ev.id)}.json`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(ev),
        }
      );
      return ev;
    }

    if (this.mode === 'supabase') {
      await this._supabaseAddEvent(code, ev);
      return ev;
    }

    // Local
    const room = (await this.fetchRoom(code)) || createDefaultRoom(code);
    room.events = room.events || {};
    room.events[ev.id] = ev;
    // Son 35 olayı tut
    const sorted = Object.values(room.events).sort((a, b) => (a.ts || 0) - (b.ts || 0));
    if (sorted.length > 35) {
      room.events = {};
      sorted.slice(-35).forEach((item) => {
        room.events[item.id] = item;
      });
    }
    room.updatedAt = this.getNow();
    this._localSaveRoom(room);
    return ev;
  }

  _localSaveRoom(room) {
    try {
      localStorage.setItem(LOCAL_STORE_PREFIX + room.code, JSON.stringify(room));
      localStorage.setItem('kule_tango_last_room', room.code);
    } catch {}
    this._emit(room);
    if (this._bc) {
      this._bc.postMessage({ type: 'state', room });
    }
  }

  // =========================================================================
  // SUPABASE REST YARDIMCILARI (tt_rooms, tt_players, tt_events)
  // =========================================================================
  _sbHeaders() {
    return {
      apikey: this.supabaseKey,
      Authorization: `Bearer ${this.supabaseKey}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    };
  }

  async _supabaseFetchRoom(code) {
    const h = this._sbHeaders();
    const [rRes, pRes, eRes] = await Promise.all([
      fetch(`${this.supabaseUrl}/rest/v1/tt_rooms?code=eq.${encodeURIComponent(code)}&select=*`, { headers: h }),
      fetch(`${this.supabaseUrl}/rest/v1/tt_players?room_code=eq.${encodeURIComponent(code)}&select=*`, { headers: h }),
      fetch(`${this.supabaseUrl}/rest/v1/tt_events?room_code=eq.${encodeURIComponent(code)}&order=ts.desc&limit=30`, { headers: h }),
    ]);
    if (!rRes.ok) throw new Error('Supabase bağlantı veya tablo hatası');
    const rRows = await rRes.json();
    if (!rRows.length) return null;
    const row = rRows[0];
    const pRows = pRes.ok ? await pRes.json() : [];
    const eRows = eRes.ok ? await eRes.json() : [];

    const players = {};
    for (const pr of pRows) players[pr.player_id] = pr.data;
    const events = {};
    for (const er of eRows.reverse()) events[er.id] = er.data;

    return {
      code: row.code,
      status: row.status,
      durationSec: row.duration_sec,
      startedAt: row.started_at,
      remainingSec: row.remaining_sec,
      topics: row.topics || ['math', 'relational', 'logical', 'precedence'],
      resetVersion: row.reset_version || 1,
      updatedAt: row.updated_at || Date.now(),
      players,
      events,
    };
  }

  async _supabaseUpsertRoom(room) {
    await fetch(`${this.supabaseUrl}/rest/v1/tt_rooms`, {
      method: 'POST',
      headers: this._sbHeaders(),
      body: JSON.stringify({
        code: room.code,
        status: room.status,
        duration_sec: room.durationSec,
        started_at: room.startedAt,
        remaining_sec: room.remainingSec,
        topics: room.topics,
        reset_version: room.resetVersion,
        updated_at: room.updatedAt || Date.now(),
      }),
    });
  }

  async _supabaseResetRoom(room) {
    const h = this._sbHeaders();
    await Promise.all([
      this._supabaseUpsertRoom(room),
      fetch(`${this.supabaseUrl}/rest/v1/tt_players?room_code=eq.${encodeURIComponent(room.code)}`, {
        method: 'DELETE',
        headers: h,
      }),
      fetch(`${this.supabaseUrl}/rest/v1/tt_events?room_code=eq.${encodeURIComponent(room.code)}`, {
        method: 'DELETE',
        headers: h,
      }),
    ]);
  }

  async _supabaseUpsertPlayer(code, player) {
    await fetch(`${this.supabaseUrl}/rest/v1/tt_players`, {
      method: 'POST',
      headers: this._sbHeaders(),
      body: JSON.stringify({
        room_code: code,
        player_id: player.id,
        data: player,
        updated_at: Date.now(),
      }),
    });
  }

  async _supabaseDeletePlayer(code, playerId) {
    await fetch(
      `${this.supabaseUrl}/rest/v1/tt_players?room_code=eq.${encodeURIComponent(code)}&player_id=eq.${encodeURIComponent(playerId)}`,
      { method: 'DELETE', headers: this._sbHeaders() }
    );
  }

  async _supabaseAddEvent(code, ev) {
    await fetch(`${this.supabaseUrl}/rest/v1/tt_events`, {
      method: 'POST',
      headers: this._sbHeaders(),
      body: JSON.stringify({
        id: ev.id,
        room_code: code,
        data: ev,
        ts: ev.ts,
      }),
    });
  }

  // =========================================================================
  // DEMO BOT SİMÜLATÖRÜ (Tek başına test / önizleme için)
  // =========================================================================
  async spawnDemoBots(code) {
    code = code.toUpperCase().trim();
    this._botsActive = true;

    for (let i = 0; i < DEMO_BOT_NAMES.length; i++) {
      const b = DEMO_BOT_NAMES[i];
      await this.upsertPlayer(code, {
        id: `bot_${i + 1}`,
        name: b.name,
        branch: b.branch,
        avatar: b.avatar,
        floors: 1 + Math.floor(Math.random() * 3),
        score: 150 + Math.floor(Math.random() * 250),
        perfects: Math.floor(Math.random() * 2),
        correct: 2 + Math.floor(Math.random() * 2),
        wrong: 0,
        streak: 1,
        shield: false,
        kicked: false,
        isBot: true,
      });
    }

    if (this._botTimer) clearInterval(this._botTimer);
    this._botTimer = setInterval(async () => {
      if (!this._botsActive || !this.currentState || this.currentState.code !== code) return;
      if (this.currentState.status !== 'running') return;

      const bots = Object.values(this.currentState.players || {}).filter((p) => p.isBot && !p.kicked);
      if (!bots.length) return;

      const bot = bots[Math.floor(Math.random() * bots.length)];
      const prevLeader = Object.values(this.currentState.players || {})
        .filter((p) => !p.kicked)
        .sort((a, b) => (b.floors || 0) - (a.floors || 0) || (b.score || 0) - (a.score || 0))[0];

      const roll = Math.random();
      if (roll < 0.78) {
        const isPerfect = Math.random() < 0.38;
        bot.floors = (bot.floors || 0) + 1;
        bot.correct = (bot.correct || 0) + 1;
        bot.score = (bot.score || 0) + (isPerfect ? 75 : 25);
        if (isPerfect) bot.perfects = (bot.perfects || 0) + 1;
      } else {
        bot.wrong = (bot.wrong || 0) + 1;
      }

      await this.upsertPlayer(code, bot);

      if (prevLeader && prevLeader.id !== bot.id && (bot.floors || 0) > (prevLeader.floors || 0)) {
        await this.sendEvent(code, {
          type: 'rank',
          fromId: bot.id,
          fromName: bot.name,
          text: `🏆 ${bot.name} ${bot.floors}. kata çıkarak 1. sıraya geçti!`,
        });
      }
    }, 3400);
  }

  stopBots() {
    this._botsActive = false;
    if (this._botTimer) {
      clearInterval(this._botTimer);
      this._botTimer = null;
    }
  }
}

export const realtime = new RealtimeManager();
