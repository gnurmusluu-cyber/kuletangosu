/**
 * Klasik "Tower Bloxx" 2D Vektörel Çizgi Film / Arcade Fizik Motoru
 * - Turkuaz-açık mavi gündüz gökyüzü, beyaz bulutlar, pastel yeşil-mavi şehir silüeti
 * - Siyah halat, sarı-siyah çapraz çizgili vinç makarası (kasnak) ve çelik kanca
 * - Kemerli mavi camlı pencereleri ve pervazları olan kırmızı, turuncu, sarı, mavi apartman katları
 * - İlk kat kapılı zemin kat
 * - Gerçekçi sarkaç (pendulum) salınımı, Tam İsabet (+50) ve kule denge (sway) fiziği
 */

const BLOCK_W = 128;
const BLOCK_H = 58;
const PERFECT_TOLERANCE = 13.5;
const MAX_SAFE_OFFSET = 58;

const FLOOR_THEMES = [
  { main: '#ef4444', dark: '#dc2626', light: '#f87171', trim: '#fef3c7', awning: '#b91c1c' }, // Kırmızı
  { main: '#f97316', dark: '#ea580c', light: '#fb923c', trim: '#fffbeb', awning: '#c2410c' }, // Turuncu
  { main: '#facc15', dark: '#eab308', light: '#fde047', trim: '#ffffff', awning: '#ca8a04' }, // Sarı
  { main: '#3b82f6', dark: '#2563eb', light: '#60a5fa', trim: '#eff6ff', awning: '#1d4ed8' }, // Mavi
];

export const MILESTONE_THEMES = [
  { id: 'castle', icon: '🏰', name: 'Ortaçağ Şatosu', main: '#94a3b8', dark: '#64748b', light: '#cbd5e1', trim: '#e2e8f0', awning: '#2563eb' },
  { id: 'palace', icon: '🕌', name: 'Altın Saray',    main: '#fef3c7', dark: '#eab308', light: '#fffbeb', trim: '#facc15', awning: '#d97706' },
  { id: 'pagoda', icon: '⛩️', name: 'Uzakdoğu Pagodası', main: '#dc2626', dark: '#991b1b', light: '#f87171', trim: '#14b8a6', awning: '#0f766e' },
  { id: 'candy',  icon: '🍬', name: 'Şekerleme Evi',  main: '#f472b6', dark: '#db2777', light: '#fbcfe8', trim: '#ffffff', awning: '#ec4899' },
  { id: 'temple', icon: '🏛️', name: 'Antik Tapınak',  main: '#f8fafc', dark: '#cbd5e1', light: '#ffffff', trim: '#fde047', awning: '#eab308' },
  { id: 'space',  icon: '🚀', name: 'Uzay İstasyonu', main: '#e0f2fe', dark: '#0284c7', light: '#ffffff', trim: '#38bdf8', awning: '#0369a1' },
];

export function getMilestoneTheme(floorNum) {
  if (!floorNum || floorNum <= 0 || floorNum % 5 !== 0) return null;
  const idx = (Math.floor(floorNum / 5) - 1) % MILESTONE_THEMES.length;
  return MILESTONE_THEMES[idx];
}

const SKIN_TONES = ['#fed7aa', '#fde68a', '#f5cfa0', '#d6a57c'];
const HAIR_COLORS = ['#1e293b', '#78350f', '#b45309', '#451a03', '#dc2626'];
const SHIRT_COLORS = ['#ef4444', '#22c55e', '#3b82f6', '#a855f7', '#f97316', '#ec4899'];
const CAT_COLORS = ['#fb923c', '#94a3b8', '#f8fafc', '#334155', '#facc15'];
const BIRD_COLORS = ['#38bdf8', '#facc15', '#fb7185', '#4ade80'];

function createWindowOccupants(isGround) {
  const slots = isGround ? 2 : 3;
  const pool = ['person', 'cat', 'bird', 'person', 'flower', 'cat', 'bird', 'empty'];
  const list = [];
  let hasAlive = false;
  for (let i = 0; i < slots; i++) {
    let type = pool[Math.floor(Math.random() * pool.length)];
    // Her katta en az 1 canlı karakter (insan, kedi veya kuş) olsun!
    if (i === slots - 1 && !hasAlive) {
      type = ['person', 'cat', 'bird'][Math.floor(Math.random() * 3)];
    }
    if (type === 'person' || type === 'cat' || type === 'bird') hasAlive = true;
    list.push({
      type,
      skin: SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)],
      hair: HAIR_COLORS[Math.floor(Math.random() * HAIR_COLORS.length)],
      shirt: SHIRT_COLORS[Math.floor(Math.random() * SHIRT_COLORS.length)],
      catColor: CAT_COLORS[Math.floor(Math.random() * CAT_COLORS.length)],
      birdColor: BIRD_COLORS[Math.floor(Math.random() * BIRD_COLORS.length)],
      phase: Math.random() * Math.PI * 2,
    });
  }
  return list;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpColor(hexA, hexB, t) {
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, t));
  const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, t));
  const bl = Math.round(lerp(a & 255, b & 255, t));
  return `rgb(${r},${g},${bl})`;
}

export class TowerEngine {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.callbacks = callbacks;

    this.width = 580;
    this.height = 560;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.rafId = null;
    this.lastTime = performance.now();
    this.time = 0;

    // Kule verisi (xOffset: bir önceki kata göre göreceli kayma, localX: temel merkezine göre toplam kayma)
    this.blocks = [];
    this.perfectStreak = 0;
    this.imbalance = 0; // Kayık oturan katlardan biriken denge sallantısı
    this.swayTime = 0;
    this.impactBounce = 0; // Kat oturduğunda hafif yaylanma

    // Sarkaç ve vinç durumu: 'idle' | 'swinging' | 'dropping'
    this.state = 'idle';
    this.pendulumPhase = 0;
    this.pendulumAngle = 0;
    this.activeBlock = null;

    // Kamera (dünya yüksekliği; 0 = zemin)
    this.cameraAlt = 0;
    this.targetCameraAlt = 0;
    this.shake = 0;

    // Düşen ıskalanmış bloklar, partiküller ve uçuşan yazılar
    this.fallingMisses = [];
    this.particles = [];
    this.floatingTexts = [];
    this.shockwaves = [];

    this._initScenery();
    this.reset();
    this.resize();

    this._resizeObserver = new ResizeObserver(() => this.resize());
    if (this.canvas.parentElement) {
      this._resizeObserver.observe(this.canvas.parentElement);
    }

    this._loop = this._loop.bind(this);
    this.rafId = requestAnimationFrame(this._loop);
  }

  _initScenery() {
    // Yavaşça süzülen beyaz bulutlar
    this.clouds = Array.from({ length: 11 }, (_, i) => ({
      x: (i / 11) * 1.3 - 0.15,
      y: 0.08 + (i % 5) * 0.16 + Math.random() * 0.05,
      scale: 0.65 + (i % 4) * 0.25,
      speed: 0.008 + (i % 3) * 0.006,
      altLayer: Math.floor(i / 4), // Farklı yükseklik katmanları
    }));

    // Alttaki pastel yeşil-mavi şehir silüeti binaları
    this.cityBuildings = [
      { x: 0.01, w: 0.09, h: 115, tone: '#7dd3c8', win: '#e0f7fa' },
      { x: 0.09, w: 0.08, h: 155, tone: '#67c3c9', win: '#ecfeff' },
      { x: 0.16, w: 0.10, h: 95,  tone: '#86d8c5', win: '#f0fdfa' },
      { x: 0.25, w: 0.08, h: 140, tone: '#5eb6c7', win: '#e0f2fe' },
      { x: 0.32, w: 0.09, h: 85,  tone: '#7fd4c0', win: '#ecfeff' },
      { x: 0.42, w: 0.10, h: 130, tone: '#6bc4cc', win: '#e0f7fa' },
      { x: 0.54, w: 0.09, h: 105, tone: '#85d6c2', win: '#f0fdfa' },
      { x: 0.62, w: 0.10, h: 165, tone: '#59b2c6', win: '#e0f2fe' },
      { x: 0.72, w: 0.08, h: 120, tone: '#74cbc6', win: '#ecfeff' },
      { x: 0.80, w: 0.11, h: 148, tone: '#62bcd0', win: '#e0f7fa' },
      { x: 0.90, w: 0.10, h: 108, tone: '#7fd4c0', win: '#f0fdfa' },
    ];

    // Gökyüzünde süzülen sevimli kuşlar / balonlar (yükseldikçe)
    this.birds = Array.from({ length: 4 }, (_, i) => ({
      x: Math.random(),
      y: 0.2 + i * 0.14,
      speed: 0.025 + Math.random() * 0.02,
      wingPhase: Math.random() * Math.PI * 2,
    }));
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    this.width = Math.max(300, Math.floor(rect.width));
    this.height = Math.max(380, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
  }

  destroy() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this._resizeObserver) this._resizeObserver.disconnect();
  }

  reset() {
    this.blocks = [];
    this.perfectStreak = 0;
    this.imbalance = 0;
    this.swayTime = 0;
    this.impactBounce = 0;
    this.state = 'idle';
    this.activeBlock = null;
    this.cameraAlt = 0;
    this.targetCameraAlt = 0;
    this.shake = 0;
    this.fallingMisses = [];
    this.particles = [];
    this.floatingTexts = [];
    this.shockwaves = [];
  }

  getFloorCount() {
    return this.blocks.length;
  }

  /**
   * Kule denge salınımı: kat sayısı ve kayıklık arttıkça kule sağa-sola gerçekçi sallanır
   */
  _getTowerSwayX(floorIndex) {
    if (this.blocks.length < 2) return 0;
    const heightRatio = (floorIndex + 1) / Math.max(4, this.blocks.length);
    const baseAmp = Math.min(46, this.imbalance * 0.95 + Math.max(0, this.blocks.length - 3) * 1.35);
    return Math.sin(this.swayTime * 1.85) * baseAmp * heightRatio * heightRatio;
  }

  _getBlockWorldCenterX(index) {
    const b = this.blocks[index];
    return b.localX + this._getTowerSwayX(index);
  }

  _getTopSupportCenterX() {
    if (this.blocks.length === 0) return 0;
    return this._getBlockWorldCenterX(this.blocks.length - 1);
  }

  _getPendulumMetrics() {
    const pivotX = this.width / 2;
    const pivotY = 0;
    const cableLen = Math.min(138, Math.max(92, this.height * 0.22));
    const pulleyX = pivotX + Math.sin(this.pendulumAngle) * cableLen;
    const pulleyY = pivotY + Math.cos(this.pendulumAngle) * cableLen;
    // Blok, kancadan 2 ince halatla 34px aşağıda asılı durur
    const blockCenterX = pulleyX + Math.sin(this.pendulumAngle) * 58;
    const blockCenterY = pulleyY + Math.cos(this.pendulumAngle) * 58;
    return { pivotX, pivotY, cableLen, pulleyX, pulleyY, blockCenterX, blockCenterY };
  }

  /**
   * Doğru cevap sonrası vinç kancasına renkli apartman katı (veya 5'in katında Özel Tema katı) yükler
   */
  startCrane() {
    const floorNum = this.blocks.length + 1;
    const milestone = getMilestoneTheme(floorNum);
    const theme = milestone || FLOOR_THEMES[(floorNum - 1) % FLOOR_THEMES.length];
    this.state = 'swinging';
    // Rastgele soldan veya sağdan akıcı başlasın
    this.pendulumPhase = Math.random() > 0.5 ? -1.1 : 1.1;
    this.activeBlock = {
      floor: floorNum,
      theme,
      special: milestone ? milestone.id : null,
      milestone,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: 0,
      isGround: floorNum === 1,
      occupants: createWindowOccupants(floorNum === 1),
    };
    this._updateCameraTarget();
    return milestone;
  }

  /**
   * BOŞLUK veya tıklama ile asılı apartman katını serbest bırakır
   */
  dropBlock() {
    if (this.state !== 'swinging' || !this.activeBlock) return false;
    const pm = this._getPendulumMetrics();
    const worldPos = this._screenToWorld(pm.blockCenterX, pm.blockCenterY);

    // Sarkaçtan serbest bırakıldığında dikey düşüş (çok hafif doğal ataletle)
    const swingSpeed = 1.65 + Math.min(this.blocks.length * 0.055, 1.35);
    const maxAngle = Math.min(0.68, 0.48 + this.blocks.length * 0.012);
    const angularVel = Math.cos(this.pendulumPhase) * maxAngle * swingSpeed;
    const tangentialVx = angularVel * (pm.cableLen + 58) * 0.18;

    this.activeBlock.x = worldPos.wx;
    this.activeBlock.y = worldPos.wy; // blok merkez yüksekliği
    this.activeBlock.vx = Math.max(-65, Math.min(65, tangentialVx));
    this.activeBlock.vy = -60;
    this.activeBlock.angle = this.pendulumAngle * 0.35;
    this.state = 'dropping';

    if (this.callbacks.onDrop) this.callbacks.onDrop();
    return true;
  }

  _updateCameraTarget() {
    const towerHeight = this.blocks.length * BLOCK_H;
    // İlk 2 katta şehir silüeti görünsün, yükseldikçe yumuşak yukarı kaysın
    this.targetCameraAlt = Math.max(0, towerHeight - this.height * 0.26);
  }

  _worldToScreen(wx, wy) {
    const groundY = this.height - 54;
    const sx = this.width / 2 + wx;
    const sy = groundY - (wy - this.cameraAlt);
    return { sx, sy };
  }

  _screenToWorld(sx, sy) {
    const groundY = this.height - 54;
    const wx = sx - this.width / 2;
    const wy = groundY - sy + this.cameraAlt;
    return { wx, wy };
  }

  _resolveLanding() {
    const ab = this.activeBlock;
    if (!ab) return;

    const supportX = this._getTopSupportCenterX();
    const dx = ab.x - supportX;
    const absDx = Math.abs(dx);

    // Durum 1: Kuleyi ıskaladı -> Tam yere düşecekken renkli balonlarla güvenle havaya yükselir! (1 Can gider)
    if (absDx > MAX_SAFE_OFFSET) {
      this.fallingMisses.push({
        x: ab.x,
        y: ab.y,
        vx: dx >= 0 ? 45 : -45,
        vy: -135,
        angle: dx >= 0 ? 0.14 : -0.14,
        vAngle: dx >= 0 ? 0.85 : -0.85,
        theme: ab.theme,
        special: ab.special,
        floor: ab.floor,
        isGround: ab.isGround,
        occupants: ab.occupants,
        phase: 'falling',     // 'falling' -> 'balloon'
        fallTimer: 0,
        balloonScale: 0,
        swayPhase: Math.random() * Math.PI * 2,
        alpha: 1,
      });
      this.activeBlock = null;
      this.state = 'idle';
      this.perfectStreak = 0;
      this.shake = 5; // Çok hafif yumuşak sarsıntı

      const alt = this.blocks.length * BLOCK_H + 58;
      this._spawnFloatingText('🎈 BALONLA UÇTU! -1 CAN', ab.x * 0.5, alt, '#ec4899', 22);
      if (this.callbacks.onMiss) {
        this.callbacks.onMiss({ floors: this.blocks.length });
      }
      return;
    }

    // Durum 2: TAM İSABET! (+50 Bonus, blok kenetlenir ve parlar)
    const isPerfect = absDx <= PERFECT_TOLERANCE;
    const prevLocalX = this.blocks.length > 0 ? this.blocks[this.blocks.length - 1].localX : 0;
    const placedLocalX = isPerfect ? prevLocalX : prevLocalX + dx;

    if (isPerfect) {
      this.perfectStreak += 1;
      // Tam isabet kuleyi biraz dengeler!
      this.imbalance = Math.max(0, this.imbalance * 0.8);
    } else {
      this.perfectStreak = 0;
      // Kayık yerleşim kulenin sağa-sola sallanma genliğini artırır
      this.imbalance = Math.min(42, this.imbalance + absDx * 0.24);
    }

    const floorNum = this.blocks.length + 1;
    this.blocks.push({
      floor: floorNum,
      localX: placedLocalX,
      theme: ab.theme,
      special: ab.special,
      milestone: ab.milestone,
      isGround: floorNum === 1,
      occupants: ab.occupants,
      perfect: isPerfect,
      glowTimer: isPerfect || ab.special ? 1.0 : 0,
    });

    this.activeBlock = null;
    this.state = 'idle';
    this.impactBounce = 7;
    this._updateCameraTarget();

    const landAlt = floorNum * BLOCK_H;
    const liveX = this._getBlockWorldCenterX(this.blocks.length - 1);

    if (isPerfect) {
      this._spawnStars(liveX, landAlt - 8, ab.milestone ? 30 : 22);
      this.shockwaves.push({
        x: liveX,
        y: landAlt - BLOCK_H / 2,
        r: 20,
        maxR: 120,
        alpha: 1,
      });
      const streakTxt = this.perfectStreak > 1 ? ` x${this.perfectStreak}` : '';
      const label = ab.milestone
        ? `${ab.milestone.icon} ${ab.milestone.name.toUpperCase()} + TAM İSABET!`
        : `⭐ TAM İSABET! +50${streakTxt}`;
      this._spawnFloatingText(label, liveX, landAlt + 28, '#f59e0b', ab.milestone ? 21 : 25);
    } else if (ab.milestone) {
      this._spawnStars(liveX, landAlt - 8, 20);
      this._spawnFloatingText(`${ab.milestone.icon} ${ab.milestone.name.toUpperCase()}! +25`, liveX, landAlt + 26, '#7c3aed', 21);
    } else {
      this._spawnDust(liveX, landAlt - BLOCK_H, 10);
      this._spawnFloatingText(`+1 KAT`, liveX, landAlt + 22, '#2563eb', 21);
    }

    if (this.callbacks.onPlaced) {
      this.callbacks.onPlaced({
        perfect: isPerfect,
        perfectStreak: this.perfectStreak,
        floors: this.blocks.length,
        offset: absDx,
        milestone: ab.milestone || null,
      });
    }
  }

  _spawnStars(x, y, count = 20) {
    const colors = ['#facc15', '#fb923c', '#ffffff', '#38bdf8'];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 170;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd + 55,
        size: 5 + Math.random() * 6,
        color: colors[i % colors.length],
        life: 0.65 + Math.random() * 0.4,
        maxLife: 1.05,
        gravity: 300,
        star: true,
        rot: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 9,
      });
    }
  }

  _spawnDust(x, y, count = 10) {
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.particles.push({
        x: x + side * (25 + Math.random() * 35),
        y,
        vx: side * (35 + Math.random() * 60),
        vy: 20 + Math.random() * 45,
        size: 6 + Math.random() * 7,
        color: 'rgba(255,255,255,0.85)',
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        gravity: 40,
        star: false,
        rot: 0,
        vRot: 0,
      });
    }
  }

  _spawnFloatingText(text, x, y, color = '#f97316', size = 23) {
    this.floatingTexts.push({
      text,
      x,
      y,
      vy: 56,
      color,
      size,
      life: 1.35,
      maxLife: 1.35,
    });
  }

  triggerWrongShake() {
    this.shake = 10;
    const alt = this.blocks.length * BLOCK_H + 65;
    this._spawnFloatingText('💔 YANLIŞ CEVAP! -1 CAN', 0, alt, '#ef4444', 22);
  }

  _update(dt) {
    this.time += dt;
    this.swayTime += dt;

    // Kamera yumuşak kaydırma
    this.cameraAlt = lerp(this.cameraAlt, this.targetCameraAlt, Math.min(1, dt * 4.5));
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 32);
    if (this.impactBounce > 0) this.impactBounce = Math.max(0, this.impactBounce - dt * 28);

    // Sarkaç hareketi (kanca her zaman yumuşak sallanır; blok yüklüyse daha enerjik!)
    const swingSpeed =
      this.state === 'swinging'
        ? 1.65 + Math.min(this.blocks.length * 0.055, 1.35)
        : 1.05;
    const maxAngle =
      this.state === 'swinging'
        ? Math.min(0.68, 0.48 + this.blocks.length * 0.012)
        : 0.22;
    this.pendulumPhase += dt * swingSpeed;
    this.pendulumAngle = Math.sin(this.pendulumPhase) * maxAngle;

    // Düşen blok fiziği
    if (this.state === 'dropping' && this.activeBlock) {
      const ab = this.activeBlock;
      ab.vy -= 1480 * dt;
      ab.x += ab.vx * dt;
      ab.y += ab.vy * dt;
      ab.angle = lerp(ab.angle, 0, Math.min(1, dt * 10));

      const targetCenterY = this.blocks.length * BLOCK_H + BLOCK_H / 2;
      if (ab.y <= targetCenterY) {
        ab.y = targetCenterY;
        this._resolveLanding();
      }
    }

    // Parlama sayaçları
    for (const b of this.blocks) {
      if (b.glowTimer > 0) b.glowTimer = Math.max(0, b.glowTimer - dt * 1.5);
    }

    // Iskalanıp tam yere düşecekken balonlarla havaya yükselen katlar
    for (let i = this.fallingMisses.length - 1; i >= 0; i--) {
      const m = this.fallingMisses[i];
      if (m.phase === 'falling') {
        m.fallTimer += dt;
        m.vy -= 520 * dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.angle += m.vAngle * dt;

        // Yere değmeden hemen önce (veya 0.26 sn sonra) renkli balonlar açılır!
        const minSafeAlt = this.cameraAlt + 44;
        if (m.fallTimer >= 0.26 || m.y <= minSafeAlt) {
          m.y = Math.max(m.y, minSafeAlt);
          m.phase = 'balloon';
          m.vy = 20;
          this._spawnStars(m.x, m.y + BLOCK_H / 2 + 28, 12);
          if (this.callbacks.onBalloonRescue) this.callbacks.onBalloonRescue();
        }
      } else {
        // Balonla huzurla gökyüzüne yüksel!
        m.balloonScale = lerp(m.balloonScale, 1, Math.min(1, dt * 11));
        m.vy = lerp(m.vy, 148, Math.min(1, dt * 3.8));
        m.vx = lerp(m.vx, Math.sin(this.time * 2.6 + m.swayPhase) * 32, Math.min(1, dt * 3));
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.angle = lerp(m.angle, Math.sin(this.time * 2.6 + m.swayPhase) * 0.06, Math.min(1, dt * 6));

        const screenPos = this._worldToScreen(m.x, m.y);
        if (screenPos.sy < -130) {
          m.alpha -= dt * 2.5;
        }
        if (m.alpha <= 0) this.fallingMisses.splice(i, 1);
      }
    }

    // Partiküller
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vRot * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    // Şok dalgaları
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.r = lerp(s.r, s.maxR, dt * 7);
      s.alpha -= dt * 1.9;
      if (s.alpha <= 0) this.shockwaves.splice(i, 1);
    }

    // Uçuşan yazılar
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.vy *= 0.95;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    // Bulutlar ve kuşlar
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > 1.22) c.x = -0.22;
    }
    for (const b of this.birds) {
      b.x += b.speed * dt;
      b.wingPhase += dt * 7;
      if (b.x > 1.12) {
        b.x = -0.12;
        b.y = 0.14 + Math.random() * 0.42;
      }
    }
  }

  // =========================================================================
  // 2D VEKTÖREL ÇİZGİ FİLM ÇİZİM METOTLARI
  // =========================================================================
  _drawBackground(ctx) {
    const climbT = Math.min(1, this.cameraAlt / 1200);
    // Turkuaz-açık mavi gündüz gökyüzü (yükseldikçe parlak yüksek irtifa mavisine geçer)
    const topCol = lerpColor('#22c6e8', '#1d8cf8', climbT);
    const midCol = lerpColor('#7de2f4', '#67c8ff', climbT);
    const botCol = lerpColor('#d4f8fc', '#bae6fd', climbT);

    const skyGrad = ctx.createLinearGradient(0, 0, 0, this.height);
    skyGrad.addColorStop(0, topCol);
    skyGrad.addColorStop(0.58, midCol);
    skyGrad.addColorStop(1, botCol);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Sıcak güneş parıltısı (sağ üst arka plan)
    ctx.save();
    const sunX = this.width * 0.84;
    const sunY = this.height * 0.16 + this.cameraAlt * 0.04;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 85);
    sunGlow.addColorStop(0, 'rgba(255, 251, 214, 0.95)');
    sunGlow.addColorStop(0.45, 'rgba(254, 240, 138, 0.42)');
    sunGlow.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 85, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Yavaşça süzülen kabarık beyaz bulutlar (paralaks ile kayar)
    for (const c of this.clouds) {
      const cx = c.x * this.width;
      const parallaxY = ((c.y * this.height + this.cameraAlt * (0.14 + c.altLayer * 0.05)) % (this.height + 120)) - 40;
      this._drawCartoonCloud(ctx, cx, parallaxY, c.scale);
    }

    // Uzak gökyüzü kuşları
    ctx.save();
    ctx.strokeStyle = 'rgba(15, 76, 117, 0.45)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (const bird of this.birds) {
      const bx = bird.x * this.width;
      const by = bird.y * this.height;
      const flap = Math.sin(bird.wingPhase) * 4;
      ctx.beginPath();
      ctx.moveTo(bx - 7, by + flap);
      ctx.quadraticCurveTo(bx - 3, by - 4, bx, by);
      ctx.quadraticCurveTo(bx + 3, by - 4, bx + 7, by + flap);
      ctx.stroke();
    }
    ctx.restore();

    // Pastel yeşil-mavi şehir silüeti (zemin yakındayken görünür, yükseldikçe aşağı iner)
    const cityShiftY = this.cameraAlt * 0.55;
    if (cityShiftY < this.height + 200) {
      ctx.save();
      ctx.translate(0, cityShiftY);

      // Arka pastel tepeler
      ctx.fillStyle = '#99e6cf';
      ctx.beginPath();
      ctx.moveTo(0, this.height);
      ctx.quadraticCurveTo(this.width * 0.25, this.height - 145, this.width * 0.52, this.height - 85);
      ctx.quadraticCurveTo(this.width * 0.78, this.height - 155, this.width, this.height - 95);
      ctx.lineTo(this.width, this.height);
      ctx.closePath();
      ctx.fill();

      // Pencereli pastel yeşil-mavi şehir binaları
      for (const b of this.cityBuildings) {
        const bx = b.x * this.width;
        const bw = b.w * this.width;
        const bh = b.h;
        const by = this.height - bh - 42;

        ctx.fillStyle = b.tone;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh + 46, [6, 6, 0, 0]);
        ctx.fill();

        // Çatı şeridi
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(bx + 3, by + 3, bw - 6, 4);

        // Küçük pencereler
        ctx.fillStyle = b.win;
        const cols = Math.max(2, Math.floor((bw - 10) / 13));
        const rows = Math.max(2, Math.floor((bh - 18) / 17));
        const padX = (bw - cols * 11) / 2;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            ctx.beginPath();
            ctx.roundRect(bx + padX + c * 11, by + 13 + r * 16, 7, 10, 2);
            ctx.fill();
          }
        }
      }

      // Ön çimenlik & yol şeridi
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(0, this.height - 54, this.width, 16);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(0, this.height - 54, this.width, 4);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(0, this.height - 38, this.width, 42);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(0, this.height - 38, this.width, 5);

      ctx.restore();
    }
  }

  _drawCartoonCloud(ctx, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Alt gölge
    ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.beginPath();
    ctx.roundRect(-42, 6, 86, 20, 10);
    ctx.fill();

    // Beyaz bulut kümesi
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.beginPath();
    ctx.arc(-24, 6, 17, 0, Math.PI * 2);
    ctx.arc(-4, -5, 24, 0, Math.PI * 2);
    ctx.arc(22, 2, 19, 0, Math.PI * 2);
    ctx.arc(36, 9, 13, 0, Math.PI * 2);
    ctx.roundRect(-36, 4, 78, 18, 9);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Kemerli mavi camlı pencereli, pervazlı çizgi film apartman katı
   */
  _drawApartmentBlock(ctx, cx, cy, angle, theme, opts = {}) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    const w = BLOCK_W;
    const h = BLOCK_H;
    const x = -w / 2;
    const y = -h / 2;

    // Parlama (Tam İsabet anında)
    if (opts.glowTimer > 0) {
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = 24 * opts.glowTimer;
    }

    // Özel 5. kat teması arka yan eklentileri (kule burçları, güneş panelleri, kıvrık çatılar)
    if (opts.special) {
      this._drawSpecialDecorBack(ctx, x, y, w, h, opts.special);
    }

    // Ana apartman gövdesi
    ctx.fillStyle = theme.main;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 4);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Sol parlak cephe / sağ gölge cephe (2D çizgi film derinliği)
    ctx.fillStyle = theme.light;
    ctx.fillRect(x + 2, y + 6, 12, h - 12);
    ctx.fillStyle = theme.dark;
    ctx.fillRect(x + w - 13, y + 6, 11, h - 12);

    // Yatay doku (Şatoda taş duvar örüntüsü, normal katta sıva çizgisi)
    if (opts.special === 'castle') {
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.25)';
      ctx.lineWidth = 1.4;
      for (let ry = y + 14; ry < y + h - 8; ry += 14) {
        ctx.beginPath();
        ctx.moveTo(x + 3, ry);
        ctx.lineTo(x + w - 3, ry);
        ctx.stroke();
      }
      for (let rx = x + 22; rx < x + w - 10; rx += 26) {
        ctx.beginPath();
        ctx.moveTo(rx, y + 6);
        ctx.lineTo(rx, y + 20);
        ctx.moveTo(rx + 12, y + 20);
        ctx.lineTo(rx + 12, y + 34);
        ctx.moveTo(rx, y + 34);
        ctx.lineTo(rx, y + 48);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + h * 0.5);
      ctx.lineTo(x + w - 4, y + h * 0.5);
      ctx.stroke();
    }

    // Gövde dış kontur
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 4);
    ctx.stroke();

    // Üst çatı / kat pervazı (çıkıntılı krem taş şerit)
    ctx.fillStyle = theme.trim;
    ctx.beginPath();
    ctx.roundRect(x - 5, y - 3, w + 10, 9, 3);
    ctx.fill();
    ctx.stroke();

    // Alt taban pervazı
    ctx.fillStyle = theme.trim;
    ctx.beginPath();
    ctx.roundRect(x - 3, y + h - 6, w + 6, 7, 2);
    ctx.fill();
    ctx.stroke();

    const occ = opts.occupants || [];
    if (opts.isGround) {
      // İLK KAT (ZEMİN KAT): Ortada kemerli kapı + yanlarda 2 kemerli pencere
      this._drawArchedWindow(ctx, -38, 1, 22, 28, occ[0]);
      this._drawArchedWindow(ctx, 38, 1, 22, 28, occ[1]);
      this._drawEntranceDoor(ctx, 0, 5, 28, 36, theme.awning);
    } else {
      // ÜST KATLAR: 3 adet kemerli mavi camlı pencere + el sallayan insanlar, kediler, kuşlar
      this._drawArchedWindow(ctx, -38, 1, 24, 30, occ[0]);
      this._drawArchedWindow(ctx, 0, 1, 24, 30, occ[1]);
      this._drawArchedWindow(ctx, 38, 1, 24, 30, occ[2]);
    }

    // Özel 5. kat teması ön süslemeleri (mazgal, altın kemer, fener, krema, sütunlar, neon)
    if (opts.special) {
      this._drawSpecialDecorFront(ctx, x, y, w, h, opts.special);
    }

    ctx.restore();
  }

  _drawSpecialDecorBack(ctx, x, y, w, h, special) {
    ctx.save();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.2;

    if (special === 'castle') {
      // İki yanda çıkıntılı taş şato burçları + dalgalanan bayraklar
      const flagWave = Math.sin(this.time * 6.5) * 3;
      [-1, 1].forEach((side) => {
        const tx = side === -1 ? x - 16 : x + w;
        // Burç gövdesi
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.roundRect(tx, y + 2, 16, h - 4, 3);
        ctx.fill();
        ctx.stroke();
        // Koni mavi burç çatısı
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.moveTo(tx - 3, y + 3);
        ctx.lineTo(tx + 8, y - 16);
        ctx.lineTo(tx + 19, y + 3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Dalgalanan kırmızı şato bayrağı
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(tx + 8, y - 16);
        ctx.lineTo(tx + 8, y - 28);
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(tx + 8, y - 28);
        ctx.lineTo(tx + 22, y - 24 + flagWave);
        ctx.lineTo(tx + 8, y - 19);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
    } else if (special === 'palace') {
      // İki yanda altın kubbeli saray kulecikleri
      [-1, 1].forEach((side) => {
        const px = side === -1 ? x - 15 : x + w;
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.roundRect(px, y + 4, 15, h - 6, 3);
        ctx.fill();
        ctx.stroke();
        // Altın soğan kubbe
        const cx = px + 7.5;
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(cx, y + 2, 9.5, Math.PI, 0);
        ctx.quadraticCurveTo(cx + 8, y - 10, cx, y - 15);
        ctx.quadraticCurveTo(cx - 8, y - 10, cx - 9.5, y + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Altın alem topuzu
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(cx, y - 17, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    } else if (special === 'pagoda') {
      // İki yana kıvrık uzanan turkuaz pagoda saçakları
      ctx.fillStyle = '#14b8a6';
      ctx.beginPath();
      ctx.moveTo(x - 24, y - 8);
      ctx.quadraticCurveTo(x - 8, y + 4, x + w + 8, y + 4);
      ctx.quadraticCurveTo(x + w + 18, y + 1, x + w + 24, y - 8);
      ctx.lineTo(x + w + 16, y + 9);
      ctx.lineTo(x - 16, y + 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (special === 'candy') {
      // İki yanda dev lolipop şekerleri
      [-1, 1].forEach((side) => {
        const lx = side === -1 ? x - 12 : x + w + 12;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(lx, y + h - 6);
        ctx.lineTo(lx, y + 10);
        ctx.stroke();
        ctx.fillStyle = side === -1 ? '#38bdf8' : '#facc15';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(lx, y + 8, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Spiral şeker çizgisi
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(lx, y + 8, 6, 0, Math.PI * 1.45);
        ctx.stroke();
      });
    } else if (special === 'space') {
      // İki yanda mavi güneş panelleri ve yanıp sönen uzay ışıkları
      [-1, 1].forEach((side) => {
        const sx = side === -1 ? x - 26 : x + w + 2;
        ctx.fillStyle = '#1d4ed8';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(sx, y + 14, 24, 28, 3);
        ctx.fill();
        ctx.stroke();
        // Panel ızgara çizgileri
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(sx + 8, y + 14);
        ctx.lineTo(sx + 8, y + 42);
        ctx.moveTo(sx + 16, y + 14);
        ctx.lineTo(sx + 16, y + 42);
        ctx.moveTo(sx, y + 28);
        ctx.lineTo(sx + 24, y + 28);
        ctx.stroke();
        // Yanıp sönen uzay feneri
        const blink = Math.sin(this.time * 6 + side) > 0;
        ctx.fillStyle = blink ? '#38bdf8' : '#facc15';
        ctx.beginPath();
        ctx.arc(side === -1 ? sx : sx + 24, y + 14, 3.2, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    ctx.restore();
  }

  _drawSpecialDecorFront(ctx, x, y, w, h, special) {
    ctx.save();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;

    if (special === 'castle') {
      // Üst kenarda şato mazgal dişleri (crenellations)
      ctx.fillStyle = '#cbd5e1';
      for (let mx = x - 2; mx <= x + w - 12; mx += 18) {
        ctx.beginPath();
        ctx.roundRect(mx, y - 9, 11, 8, 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (special === 'palace') {
      // Altın saray oymalı pervaz ve parlak yıldız rozetleri
      ctx.fillStyle = '#facc15';
      for (let gx = x + 10; gx <= x + w - 10; gx += 22) {
        ctx.beginPath();
        ctx.arc(gx, y + 5, 4.5, 0, Math.PI);
        ctx.fill();
        ctx.stroke();
      }
      // Köşelerde altın süs kolonları
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(x + 2, y + 7, 5, h - 14);
      ctx.fillRect(x + w - 7, y + 7, 5, h - 14);
    } else if (special === 'pagoda') {
      // Saçak uçlarından sallanan kırmızı kağıt fenerler!
      const sway = Math.sin(this.time * 4) * 3;
      [-1, 1].forEach((side) => {
        const lx = side === -1 ? x - 14 : x + w + 14;
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(lx, y + 8);
        ctx.lineTo(lx + sway, y + 18);
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.ellipse(lx + sway, y + 24, 6.5, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.fillRect(lx + sway - 4, y + 15.5, 8, 2.5);
        ctx.fillRect(lx + sway - 4, y + 31, 8, 2.5);
      });
    } else if (special === 'candy') {
      // Çatıdan sarkan beyaz krema damlaları + renkli şekerlemeler
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 2);
      ctx.lineTo(x + w + 4, y - 2);
      ctx.lineTo(x + w + 4, y + 7);
      for (let cx = x + w - 4; cx >= x; cx -= 16) {
        ctx.quadraticCurveTo(cx - 4, y + 16, cx - 8, y + 7);
        ctx.quadraticCurveTo(cx - 12, y + 12, cx - 16, y + 7);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Şekerleme serpintileri
      const spColors = ['#ef4444', '#38bdf8', '#facc15', '#22c55e'];
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = spColors[i % spColors.length];
        ctx.fillRect(x + 8 + i * 15, y + 1 + (i % 2) * 3, 5, 2.5);
      }
    } else if (special === 'temple') {
      // Antik mermer Yunan sütunları (4 dikey sütun)
      const colXs = [x + 4, x + 42, x + w - 49, x + w - 11];
      for (const cx of colXs) {
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(cx, y + 6, 7, h - 12);
        ctx.strokeRect(cx, y + 6, 7, h - 12);
        // Sütun başlığı
        ctx.fillStyle = '#fde047';
        ctx.fillRect(cx - 2, y + 5, 11, 4);
        ctx.strokeRect(cx - 2, y + 5, 11, 4);
      }
    } else if (special === 'space') {
      // Parlayan turkuaz uzay istasyonu neon şeridi ve metal perçinler
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x + 6, y + h - 9, w - 12, 3.5);
      ctx.fillStyle = '#0f172a';
      for (let rx = x + 10; rx <= x + w - 10; rx += 22) {
        ctx.beginPath();
        ctx.arc(rx, y + 1.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  _drawArchedWindow(ctx, cx, cy, w, h, occupant = null) {
    ctx.save();
    const x = cx - w / 2;
    const topY = cy - h / 2;
    const radius = w / 2;

    // Mavi cam gradyanı
    const glassGrad = ctx.createLinearGradient(x, topY, x + w, topY + h);
    glassGrad.addColorStop(0, '#bae6fd');
    glassGrad.addColorStop(0.5, '#38bdf8');
    glassGrad.addColorStop(1, '#0284c7');

    // Kemerli pencere şekli
    ctx.beginPath();
    ctx.moveTo(x, topY + h);
    ctx.lineTo(x, topY + radius);
    ctx.arc(cx, topY + radius, radius, Math.PI, 0, false);
    ctx.lineTo(x + w, topY + h);
    ctx.closePath();

    ctx.fillStyle = glassGrad;
    ctx.fill();

    // Cam içi detaylar (karakterler + cam parıltısı)
    ctx.save();
    ctx.clip();

    // El sallayan insan veya bakan kedi pencere içinden görünür
    if (occupant && (occupant.type === 'person' || occupant.type === 'cat')) {
      this._drawWindowInsideOccupant(ctx, cx, topY + h, occupant);
    }

    // Cam parıltısı (çapraz beyaz yansıma)
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.beginPath();
    ctx.moveTo(x - 4, topY + h * 0.65);
    ctx.lineTo(x + w, topY + 2);
    ctx.lineTo(x + w + 5, topY + 9);
    ctx.lineTo(x + 2, topY + h * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Beyaz pencere çerçevesi
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, topY + h);
    ctx.lineTo(x, topY + radius);
    ctx.arc(cx, topY + radius, radius, Math.PI, 0, false);
    ctx.lineTo(x + w, topY + h);
    ctx.closePath();
    ctx.stroke();

    // İç pencere çıtaları (karakter varsa alt kısım açık kalsın ki yüzü net görünsün!)
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (!occupant || occupant.type === 'empty' || occupant.type === 'bird' || occupant.type === 'flower') {
      ctx.moveTo(cx, topY + 2);
      ctx.lineTo(cx, topY + h);
    }
    ctx.moveTo(x + 1, topY + radius + 1);
    ctx.lineTo(x + w - 1, topY + radius + 1);
    ctx.stroke();

    // Dış koyu çizgi film kenarı
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, topY + h);
    ctx.lineTo(x, topY + radius);
    ctx.arc(cx, topY + radius, radius, Math.PI, 0, false);
    ctx.lineTo(x + w, topY + h);
    ctx.closePath();
    ctx.stroke();

    // Pencere denizliği (alt çıkıntı)
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x - 3, topY + h - 1, w + 6, 4.5, 2);
    ctx.fill();
    ctx.stroke();

    // Denizlik üstündeki sevimli detaylar (el sallayan el, kedi patileri, kuş veya çiçek)
    if (occupant) {
      this._drawWindowSillOccupant(ctx, cx, topY + h - 1, occupant);
    }

    ctx.restore();
  }

  _drawWindowInsideOccupant(ctx, cx, sillY, occ) {
    if (occ.type === 'person') {
      const bob = Math.sin(this.time * 3.5 + occ.phase) * 1.1;
      // Omuzlar / tişört
      ctx.fillStyle = occ.shirt;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(cx, sillY + 2, 9, Math.PI, 0);
      ctx.fill();
      ctx.stroke();

      // Baş
      const headY = sillY - 10 + bob;
      ctx.fillStyle = occ.skin;
      ctx.beginPath();
      ctx.arc(cx, headY, 5.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Saç
      ctx.fillStyle = occ.hair;
      ctx.beginPath();
      ctx.arc(cx, headY - 1.3, 5.7, Math.PI * 1.05, Math.PI * 1.95);
      ctx.fill();

      // Gözler ve gülümseme
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(cx - 2, headY + 0.3, 0.95, 0, Math.PI * 2);
      ctx.arc(cx + 2, headY + 0.3, 0.95, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, headY + 1.6, 2, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else if (occ.type === 'cat') {
      const headY = sillY - 7.5;
      ctx.fillStyle = occ.catColor;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.25;

      // Sivri kedi kulakları
      ctx.beginPath();
      ctx.moveTo(cx - 5.5, headY - 2);
      ctx.lineTo(cx - 5, headY - 8.5);
      ctx.lineTo(cx - 1, headY - 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx + 5.5, headY - 2);
      ctx.lineTo(cx + 5, headY - 8.5);
      ctx.lineTo(cx + 1, headY - 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Kedi kafası
      ctx.beginPath();
      ctx.ellipse(cx, headY + 0.5, 6.2, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Göz kırpan kedi gözleri
      const blinking = Math.sin(this.time * 1.6 + occ.phase) > 0.92;
      ctx.fillStyle = '#1e293b';
      if (blinking) {
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(cx - 3.4, headY);
        ctx.lineTo(cx - 1.2, headY);
        ctx.moveTo(cx + 1.2, headY);
        ctx.lineTo(cx + 3.4, headY);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(cx - 2.3, headY, 1.1, 0, Math.PI * 2);
        ctx.arc(cx + 2.3, headY, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Pembe minik burun
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(cx, headY + 1.9, 1.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawWindowSillOccupant(ctx, cx, sillY, occ) {
    if (occ.type === 'person') {
      // Pencereden dışarı uzanıp sallanan minik el!
      const wave = Math.sin(this.time * 7.5 + occ.phase) * 0.55;
      ctx.save();
      ctx.translate(cx + 8.5, sillY - 3);
      ctx.rotate(wave);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.2;
      ctx.fillStyle = occ.skin;
      ctx.beginPath();
      ctx.roundRect(-1.6, -7.5, 3.2, 7.5, 1.6);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -8, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (occ.type === 'cat') {
      // Denizliğe tutunmuş iki tatlı kedi patisi
      ctx.fillStyle = occ.catColor;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(cx - 4.5, sillY + 0.5, 2.6, 2, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 4.5, sillY + 0.5, 2.6, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (occ.type === 'bird') {
      // Denizliğe konmuş neşeli kuş (kafasını sallayıp kanat çırpar)
      const hop = Math.abs(Math.sin(this.time * 4.2 + occ.phase)) * 2.2;
      const bx = cx + 3;
      const by = sillY - 3.5 - hop;
      ctx.save();
      ctx.fillStyle = occ.birdColor;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.2;
      // Gövde
      ctx.beginPath();
      ctx.ellipse(bx, by, 4.6, 3.5, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Kuyruk
      ctx.beginPath();
      ctx.moveTo(bx + 3.5, by);
      ctx.lineTo(bx + 8, by - 2.5);
      ctx.lineTo(bx + 6.5, by + 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Gaga
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(bx - 4.4, by - 1);
      ctx.lineTo(bx - 7.5, by);
      ctx.lineTo(bx - 4.4, by + 1.2);
      ctx.closePath();
      ctx.fill();
      // Göz
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(bx - 1.8, by - 0.9, 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (occ.type === 'flower') {
      // Denizlikte minik saksı ve çiçek
      const fx = cx - 4;
      ctx.fillStyle = '#ea580c';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(fx - 3.2, sillY - 4.5);
      ctx.lineTo(fx + 3.2, sillY - 4.5);
      ctx.lineTo(fx + 2.3, sillY);
      ctx.lineTo(fx - 2.3, sillY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#16a34a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(fx, sillY - 4.5);
      ctx.lineTo(fx, sillY - 9.5);
      ctx.stroke();

      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.arc(fx, sillY - 10.5, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(fx, sillY - 10.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * Iskalanan apartman katını güvenle havaya kaldıran 3 renkli neşeli balon
   */
  _drawRescueBalloons(ctx, cx, cy, angle, scale) {
    if (scale <= 0.02) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle * 0.4);
    ctx.scale(scale, scale);

    const roofY = -BLOCK_H / 2 - 2;
    const balloons = [
      { bx: -28, by: roofY - 56, rx: 17, ry: 21, col: '#fb7185', knotX: -26, attachX: -28 },
      { bx: 28,  by: roofY - 54, rx: 17, ry: 21, col: '#38bdf8', knotX: 26,  attachX: 28 },
      { bx: 0,   by: roofY - 68, rx: 20, ry: 25, col: '#facc15', knotX: 0,   attachX: 0 },
    ];

    // İpler (balon düğümlerinden çatıya)
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.8;
    for (const b of balloons) {
      ctx.beginPath();
      ctx.moveTo(b.attachX, roofY);
      ctx.quadraticCurveTo(
        (b.attachX + b.knotX) / 2 + Math.sin(this.time * 5 + b.bx) * 3,
        (roofY + b.by + b.ry) / 2,
        b.knotX,
        b.by + b.ry + 3
      );
      ctx.stroke();
    }

    // Renkli parlak çizgi film balonları
    for (const b of balloons) {
      ctx.fillStyle = b.col;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.2;

      // Düğüm üçgeni
      ctx.beginPath();
      ctx.moveTo(b.bx, b.by + b.ry - 1);
      ctx.lineTo(b.bx - 3.5, b.by + b.ry + 4);
      ctx.lineTo(b.bx + 3.5, b.by + b.ry + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Balon gövdesi
      ctx.beginPath();
      ctx.ellipse(b.bx, b.by, b.rx, b.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Beyaz parlama yansıması
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.ellipse(b.bx - b.rx * 0.36, b.by - b.ry * 0.3, b.rx * 0.22, b.ry * 0.3, -0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawEntranceDoor(ctx, cx, cy, w, h, awningColor) {
    ctx.save();
    const x = cx - w / 2;
    const topY = cy - h / 2;
    const r = w / 2;

    // Kemerli ahşap giriş kapısı
    ctx.beginPath();
    ctx.moveTo(x, topY + h);
    ctx.lineTo(x, topY + r);
    ctx.arc(cx, topY + r, r, Math.PI, 0, false);
    ctx.lineTo(x + w, topY + h);
    ctx.closePath();
    ctx.fillStyle = '#78350f';
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Çift kapı ortası & kapı camları
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, topY + 2);
    ctx.lineTo(cx, topY + h);
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.fillRect(x + 4, topY + 12, 7, 10);
    ctx.fillRect(cx + 3, topY + 12, 7, 10);

    // Kapı kolları
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(cx - 3, topY + 26, 1.8, 0, Math.PI * 2);
    ctx.arc(cx + 3, topY + 26, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Üst küçük tente
    ctx.fillStyle = awningColor;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(x - 4, topY - 2, w + 8, 7, 3);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Sarı-siyah çapraz çizgili vinç makarası (kasnak), siyah halat ve çelik kanca
   */
  _drawPendulumCrane(ctx) {
    const pm = this._getPendulumMetrics();

    ctx.save();
    // Ana siyah halat (ekranın üst ortasından makaraya)
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(pm.pivotX, pm.pivotY);
    ctx.lineTo(pm.pulleyX, pm.pulleyY);
    ctx.stroke();

    // Halat orta parlaması
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pm.pivotX - 1, pm.pivotY);
    ctx.lineTo(pm.pulleyX - 1, pm.pulleyY);
    ctx.stroke();

    // Vinç makarası (kasnak) ve çelik kanca
    ctx.save();
    ctx.translate(pm.pulleyX, pm.pulleyY);
    ctx.rotate(-this.pendulumAngle);

    // Makara gövdesi (sarı zemin + siyah çapraz şeritler)
    const pw = 36;
    const ph = 30;
    ctx.beginPath();
    ctx.roundRect(-pw / 2, -ph / 2, pw, ph, 7);
    ctx.fillStyle = '#facc15';
    ctx.fill();

    // Siyah çapraz uyarı şeritleri (clip içinde)
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#1e293b';
    for (let sx = -36; sx <= 36; sx += 12) {
      ctx.beginPath();
      ctx.moveTo(sx, -ph);
      ctx.lineTo(sx + 6, -ph);
      ctx.lineTo(sx - 8, ph);
      ctx.lineTo(sx - 14, ph);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Makara dış konturu + perçinler
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-pw / 2, -ph / 2, pw, ph, 7);
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Çelik Kanca (makaranın altında)
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, ph / 2);
    ctx.lineTo(0, ph / 2 + 8);
    ctx.arc(-2, ph / 2 + 15, 7.5, -Math.PI / 2, Math.PI * 0.85, false);
    ctx.stroke();

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-1, ph / 2 + 1);
    ctx.lineTo(-1, ph / 2 + 8);
    ctx.stroke();

    // Blok kancada asılıysa iki ince halat + blok çiz!
    if (this.state === 'swinging' && this.activeBlock) {
      const hookTipY = ph / 2 + 21;
      const blockTopY = 58 - BLOCK_H / 2;

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, hookTipY);
      ctx.lineTo(-BLOCK_W * 0.36, blockTopY);
      ctx.moveTo(0, hookTipY);
      ctx.lineTo(BLOCK_W * 0.36, blockTopY);
      ctx.stroke();

      this._drawApartmentBlock(ctx, 0, 58, 0, this.activeBlock.theme, {
        isGround: this.activeBlock.isGround,
        occupants: this.activeBlock.occupants,
        special: this.activeBlock.special,
      });
    }

    ctx.restore();
    ctx.restore();
  }

  _drawStar(ctx, x, y, r, rot, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a1 = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      const a2 = a1 + Math.PI / 5;
      ctx.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
      ctx.lineTo(Math.cos(a2) * (r * 0.45), Math.sin(a2) * (r * 0.45));
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _draw() {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    if (this.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }

    // 1. Gündüz gökyüzü, bulutlar ve pastel şehir silüeti
    this._drawBackground(ctx);

    // 2. Zemin bina temeli (kaldırım platformu)
    const padPos = this._worldToScreen(0, 0);
    if (padPos.sy < this.height + 60) {
      ctx.save();
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(padPos.sx - BLOCK_W * 0.72, padPos.sy - 2, BLOCK_W * 1.44, 18, 5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 3. Yerleştirilmiş apartman katları (gerçekçi denge sallanmasıyla!)
    for (let i = 0; i < this.blocks.length; i++) {
      const b = this.blocks[i];
      const liveX = this._getBlockWorldCenterX(i);
      const bounceY = i === this.blocks.length - 1 ? -this.impactBounce * 0.45 : 0;
      const centerAlt = i * BLOCK_H + BLOCK_H / 2 + bounceY;
      const pos = this._worldToScreen(liveX, centerAlt);
      if (pos.sy > this.height + 80 || pos.sy < -80) continue;

      const tilt = this._getTowerSwayX(i) * 0.0018;
      this._drawApartmentBlock(ctx, pos.sx, pos.sy, tilt, b.theme, {
        isGround: b.isGround,
        occupants: b.occupants,
        special: b.special,
        glowTimer: b.glowTimer,
      });
    }

    // 4. Düşmekte olan blok
    if (this.state === 'dropping' && this.activeBlock) {
      const ab = this.activeBlock;
      const pos = this._worldToScreen(ab.x, ab.y);
      this._drawApartmentBlock(ctx, pos.sx, pos.sy, ab.angle, ab.theme, {
        isGround: ab.isGround,
        occupants: ab.occupants,
        special: ab.special,
      });
    }

    // 5. Iskalanıp tam yere düşecekken renkli balonlarla gökyüzüne yükselen katlar
    for (const m of this.fallingMisses) {
      const pos = this._worldToScreen(m.x, m.y);
      ctx.save();
      ctx.globalAlpha = Math.max(0, m.alpha);
      if (m.phase === 'balloon') {
        this._drawRescueBalloons(ctx, pos.sx, pos.sy, m.angle, m.balloonScale);
      }
      this._drawApartmentBlock(ctx, pos.sx, pos.sy, m.angle, m.theme, {
        isGround: m.isGround,
        occupants: m.occupants,
        special: m.special,
      });
      ctx.restore();
    }

    // 6. Sarkaç vinç, sarı-siyah makara ve çelik kanca
    this._drawPendulumCrane(ctx);

    // 7. Şok dalgaları (Tam İsabet halkası)
    for (const s of this.shockwaves) {
      const pos = this._worldToScreen(s.x, s.y);
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.alpha);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(pos.sx, pos.sy, s.r, s.r * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 8. Partiküller (Yıldızlar & toz bulutları)
    for (const p of this.particles) {
      const pos = this._worldToScreen(p.x, p.y);
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      if (p.star) {
        this._drawStar(ctx, pos.sx, pos.sy, p.size, p.rot, p.color);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(pos.sx, pos.sy, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 9. Uçuşan çizgi film yazıları ("⭐ TAM İSABET! +50", vb.)
    for (const ft of this.floatingTexts) {
      const pos = this._worldToScreen(ft.x, ft.y);
      const alpha = Math.min(1, ft.life / 0.45);
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = `900 ${ft.size}px "Fredoka", "Inter", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeText(ft.text, pos.sx, pos.sy);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, pos.sx, pos.sy);
      ctx.restore();
    }

    ctx.restore();
  }

  _loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this._update(dt);
    this._draw();
    this.rafId = requestAnimationFrame(this._loop);
  }
}
