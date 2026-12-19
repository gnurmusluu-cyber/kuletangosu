/**
 * Kule Bloxx: Operatörler & Algoritma Sınıf Yarışması
 * Yapılandırma, Konu Grupları ve 12 İfadeli Çizgi Film Karakteri
 */

export const APP_CONFIG = {
  APP_TITLE: 'KULE BLOXX',
  APP_SUBTITLE: '9. Sınıf Operatörler, İşlem Önceliği ve İfadeler',
  DEFAULT_ROOM_CODE: 'SINIF',
  TEACHER_PASSWORD: 'gg1234',
  DEFAULT_DURATION_MIN: 10,
  MAX_HEARTS: 3,

  // Kalıcı Bulut Veritabanı Ayarları (Firebase Realtime Database)
  FIREBASE_DATABASE_URL: 'https://kuletango-default-rtdb.europe-west1.firebasedatabase.app',
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
};

export const CLASS_BRANCHES = [
  '9-A', '9-B', '9-C', '9-D', '9-E', '9-F', '9-G', '9-H', 'Diğer'
];

export const TOPICS = {
  math: {
    id: 'math',
    label: 'Grup A: Kavramlar & Matematiksel Operatörler',
    short: 'Matematiksel & MOD',
    icon: '➕',
    color: '#ef4444',
  },
  relational: {
    id: 'relational',
    label: 'Grup B: İlişkisel (Karşılaştırma) Operatörleri',
    short: 'İlişkisel',
    icon: '⚖️',
    color: '#f97316',
  },
  logical: {
    id: 'logical',
    label: 'Grup C: Mantıksal Operatörler (AND, OR, NOT)',
    short: 'Mantıksal',
    icon: '🧠',
    color: '#2563eb',
  },
  precedence: {
    id: 'precedence',
    label: 'Grup D: İşlem Önceliği, İfade ve Eşitlikler',
    short: 'Öncelik & İfade',
    icon: '⚡',
    color: '#16a34a',
  },
};

/**
 * Yüz ifadelerini (gözler, ağız, yanaklar, ter/parıltı) mood'a göre üretir
 * mood: 'idle' | 'happy' | 'celebrate' | 'sad'
 */
function faceSvg(mood = 'idle', opts = {}) {
  const lx = opts.lx ?? 26;
  const rx = opts.rx ?? 38;
  const ey = opts.ey ?? 36;
  const my = opts.my ?? 44;
  const ink = opts.ink ?? '#1e293b';
  const isRobot = Boolean(opts.isRobot);
  const isOwl = Boolean(opts.isOwl);
  const isAnimalMouth = Boolean(opts.isAnimalMouth);

  // Robot ekran yüzü
  if (isRobot) {
    if (mood === 'happy' || mood === 'celebrate') {
      const col = mood === 'celebrate' ? '#facc15' : '#4ade80';
      return `
        <path d="M22.5 31l3.5-4 3.5 4" stroke="${col}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <path d="M34.5 31l3.5-4 3.5 4" stroke="${col}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <path d="M25 39c3 4 11 4 14 0z" fill="${col}"/>
        <circle cx="14" cy="14" r="2.2" fill="#facc15"/>
        <circle cx="51" cy="15" r="2.2" fill="#facc15"/>
      `;
    }
    if (mood === 'sad') {
      return `
        <path d="M23 27l5 5M28 27l-5 5" stroke="#fb7185" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M36 27l5 5M41 27l-5 5" stroke="#fb7185" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M26 42c3-3 9-3 12 0" stroke="#fb7185" stroke-width="2.4" stroke-linecap="round" fill="none"/>
        <path d="M47 20c2 3 2 5 0 6s-3-1-2-4z" fill="#38bdf8"/>
      `;
    }
    return `
      <circle cx="26" cy="29.5" r="3" fill="#38bdf8"/>
      <circle cx="38" cy="29.5" r="3" fill="#38bdf8"/>
      <rect x="25" y="39" width="14" height="3.5" rx="1.75" fill="#34d399"/>
    `;
  }

  // Baykuş yüzü (gözler beyaz dairelerin içinde, ağız gaga)
  if (isOwl) {
    if (mood === 'happy' || mood === 'celebrate') {
      return `
        <path d="M20.5 32c2-3.5 5-3.5 7 0" stroke="${ink}" stroke-width="2.4" stroke-linecap="round" fill="none"/>
        <path d="M36.5 32c2-3.5 5-3.5 7 0" stroke="${ink}" stroke-width="2.4" stroke-linecap="round" fill="none"/>
        <ellipse cx="18" cy="39" rx="3" ry="1.8" fill="#fb7185" opacity="0.65"/>
        <ellipse cx="46" cy="39" rx="3" ry="1.8" fill="#fb7185" opacity="0.65"/>
        <polygon points="32,35 28,42 36,42" fill="#facc15" stroke="${ink}" stroke-width="1.6"/>
        <circle cx="13" cy="14" r="2.2" fill="#facc15"/>
        <circle cx="51" cy="14" r="2.2" fill="#facc15"/>
      `;
    }
    if (mood === 'sad') {
      return `
        <circle cx="24" cy="32" r="2.8" fill="${ink}"/>
        <circle cx="40" cy="32" r="2.8" fill="${ink}"/>
        <path d="M19 25l9 3M45 25l-9 3" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/>
        <polygon points="32,36 29.5,41 34.5,41" fill="#f59e0b" stroke="${ink}" stroke-width="1.5"/>
        <path d="M49 23c2 3 2 5 0 6s-3-1-2-4z" fill="#38bdf8"/>
      `;
    }
    return `
      <circle cx="24" cy="31" r="3.1" fill="${ink}"/>
      <circle cx="40" cy="31" r="3.1" fill="${ink}"/>
      <circle cx="25" cy="30" r="1" fill="#fff"/>
      <circle cx="41" cy="30" r="1" fill="#fff"/>
      <polygon points="32,35 28.5,41 35.5,41" fill="#facc15" stroke="${ink}" stroke-width="1.6"/>
    `;
  }

  // Standart ve hayvan karakter yüzleri
  if (mood === 'celebrate') {
    return `
      <polygon points="${lx},${ey - 4} ${lx + 1.3},${ey - 1} ${lx + 4.3},${ey - 1} ${lx + 1.9},${ey + 1} ${lx + 2.8},${ey + 4} ${lx},${ey + 2.2} ${lx - 2.8},${ey + 4} ${lx - 1.9},${ey + 1} ${lx - 4.3},${ey - 1} ${lx - 1.3},${ey - 1}" fill="#f59e0b" stroke="${ink}" stroke-width="1"/>
      <polygon points="${rx},${ey - 4} ${rx + 1.3},${ey - 1} ${rx + 4.3},${ey - 1} ${rx + 1.9},${ey + 1} ${rx + 2.8},${ey + 4} ${rx},${ey + 2.2} ${rx - 2.8},${ey + 4} ${rx - 1.9},${ey + 1} ${rx - 4.3},${ey - 1} ${rx - 1.3},${ey - 1}" fill="#f59e0b" stroke="${ink}" stroke-width="1"/>
      <ellipse cx="${lx - 4}" cy="${ey + 5}" rx="3.2" ry="1.8" fill="#fb7185" opacity="0.65"/>
      <ellipse cx="${rx + 4}" cy="${ey + 5}" rx="3.2" ry="1.8" fill="#fb7185" opacity="0.65"/>
      <path d="M${lx} ${my - 1}c2 7 10 7 12 0z" fill="#ef4444" stroke="${ink}" stroke-width="1.8"/>
      <circle cx="11" cy="13" r="2.5" fill="#facc15"/>
      <circle cx="53" cy="14" r="2.2" fill="#facc15"/>
    `;
  }

  if (mood === 'happy') {
    return `
      <path d="M${lx - 3.5} ${ey + 1}c1.5-4 5.5-4 7 0" stroke="${ink}" stroke-width="2.5" stroke-linecap="round" fill="none"/>
      <path d="M${rx - 3.5} ${ey + 1}c1.5-4 5.5-4 7 0" stroke="${ink}" stroke-width="2.5" stroke-linecap="round" fill="none"/>
      <ellipse cx="${lx - 4}" cy="${ey + 5}" rx="3" ry="1.8" fill="#fb7185" opacity="0.65"/>
      <ellipse cx="${rx + 4}" cy="${ey + 5}" rx="3" ry="1.8" fill="#fb7185" opacity="0.65"/>
      <path d="M${lx + 1} ${my - 1}c2 6.2 8 6.2 10 0z" fill="#ef4444" stroke="${ink}" stroke-width="1.7"/>
      <circle cx="12" cy="14" r="2" fill="#facc15"/>
      <circle cx="52" cy="15" r="2" fill="#facc15"/>
    `;
  }

  if (mood === 'sad') {
    return `
      <path d="M${lx - 3} ${ey - 2}l5 2.5-5 2.5" stroke="${ink}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <path d="M${rx + 3} ${ey - 2}l-5 2.5 5 2.5" stroke="${ink}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <path d="M${lx + 1} ${my + 3}c2.5-4 7.5-4 10 0" stroke="${ink}" stroke-width="2.3" stroke-linecap="round" fill="none"/>
      <path d="M50 22c2.5 3.5 2.5 6.5 0 7.5s-4-1.5-2.5-5z" fill="#38bdf8" stroke="#0284c7" stroke-width="1"/>
    `;
  }

  // Idle (Varsayılan gülümseme)
  const mouth = isAnimalMouth
    ? `<path d="M27 ${my}c2 2 4 2 5 0 1 2 3 2 5 0" stroke="${ink}" stroke-width="2" stroke-linecap="round" fill="none"/>`
    : `<path d="M${lx + 1} ${my}c2.5 2.8 7.5 2.8 10 0" stroke="${ink}" stroke-width="2.3" stroke-linecap="round" fill="none"/>`;

  return `
    <circle cx="${lx}" cy="${ey}" r="2.7" fill="${ink}"/>
    <circle cx="${rx}" cy="${ey}" r="2.7" fill="${ink}"/>
    <circle cx="${lx + 0.9}" cy="${ey - 0.9}" r="0.9" fill="#ffffff"/>
    <circle cx="${rx + 0.9}" cy="${ey - 0.9}" r="0.9" fill="#ffffff"/>
    ${mouth}
  `;
}

/**
 * 12 Farklı Çizgi Film Karakteri (Her biri 4 farklı yüz ifadesi destekler!)
 */
export const AVATARS = [
  {
    id: 'builder',
    name: 'Usta Mimar',
    bg: 'linear-gradient(135deg, #fde047, #f97316)',
    render(mood = 'idle') {
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <circle cx="32" cy="37" r="16" fill="#fed7aa" stroke="#1e293b" stroke-width="2.5"/>
        <path d="M14 29c0-11 8-18 18-18s18 7 18 18H14z" fill="#facc15" stroke="#1e293b" stroke-width="2.5"/>
        <rect x="11" y="27" width="42" height="5" rx="2.5" fill="#eab308" stroke="#1e293b" stroke-width="2"/>
        ${faceSvg(mood, { ey: 37, my: 45 })}
      </svg>`;
    },
  },
  {
    id: 'engineer',
    name: 'Vinç Kaptanı',
    bg: 'linear-gradient(135deg, #60a5fa, #2563eb)',
    render(mood = 'idle') {
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <circle cx="32" cy="37" r="16" fill="#fde68a" stroke="#1e293b" stroke-width="2.5"/>
        <path d="M16 28c2-10 8-15 16-15s14 5 16 15H16z" fill="#3b82f6" stroke="#1e293b" stroke-width="2.5"/>
        <rect x="13" y="25" width="38" height="5" rx="2.5" fill="#1d4ed8" stroke="#1e293b" stroke-width="2"/>
        <rect x="20" y="32" width="10" height="8" rx="3" fill="#bae6fd" opacity="0.55" stroke="#1e293b" stroke-width="1.6"/>
        <rect x="34" y="32" width="10" height="8" rx="3" fill="#bae6fd" opacity="0.55" stroke="#1e293b" stroke-width="1.6"/>
        <line x1="30" y1="36" x2="34" y2="36" stroke="#1e293b" stroke-width="1.8"/>
        ${faceSvg(mood, { lx: 25, rx: 39, ey: 36, my: 45 })}
      </svg>`;
    },
  },
  {
    id: 'robot',
    name: 'Algo Bot',
    bg: 'linear-gradient(135deg, #34d399, #059669)',
    render(mood = 'idle') {
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <line x1="32" y1="8" x2="32" y2="17" stroke="#1e293b" stroke-width="3"/>
        <circle cx="32" cy="8" r="4" fill="${mood === 'sad' ? '#fb7185' : '#facc15'}" stroke="#1e293b" stroke-width="2"/>
        <rect x="14" y="17" width="36" height="32" rx="9" fill="#e2e8f0" stroke="#1e293b" stroke-width="2.5"/>
        <rect x="19" y="23" width="26" height="22" rx="6" fill="#0f172a"/>
        ${faceSvg(mood, { isRobot: true })}
      </svg>`;
    },
  },
  {
    id: 'cat',
    name: 'Mimar Kedi',
    bg: 'linear-gradient(135deg, #fb923c, #ef4444)',
    render(mood = 'idle') {
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <polygon points="15,13 27,21 15,32" fill="#fb923c" stroke="#1e293b" stroke-width="2.3"/>
        <polygon points="49,13 37,21 49,32" fill="#fb923c" stroke="#1e293b" stroke-width="2.3"/>
        <polygon points="17.5,17 24,22 17.5,27" fill="#fda4af"/>
        <polygon points="46.5,17 40,22 46.5,27" fill="#fda4af"/>
        <ellipse cx="32" cy="36" rx="18" ry="16" fill="#fdba74" stroke="#1e293b" stroke-width="2.5"/>
        <polygon points="32,38 29.5,41 34.5,41" fill="#fb7185"/>
        ${faceSvg(mood, { lx: 25, rx: 39, ey: 34, my: 44, isAnimalMouth: true })}
      </svg>`;
    },
  },
  {
    id: 'owl',
    name: 'Bilge Baykuş',
    bg: 'linear-gradient(135deg, #a78bfa, #7c3aed)',
    render(mood = 'idle') {
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <polygon points="15,14 25,21 17,28" fill="#7c3aed" stroke="#1e293b" stroke-width="2"/>
        <polygon points="49,14 39,21 47,28" fill="#7c3aed" stroke="#1e293b" stroke-width="2"/>
        <ellipse cx="32" cy="36" rx="18" ry="19" fill="#8b5cf6" stroke="#1e293b" stroke-width="2.5"/>
        <ellipse cx="32" cy="45" rx="11" ry="8" fill="#ddd6fe"/>
        <circle cx="24" cy="31" r="7.5" fill="#fff" stroke="#1e293b" stroke-width="2"/>
        <circle cx="40" cy="31" r="7.5" fill="#fff" stroke="#1e293b" stroke-width="2"/>
        ${faceSvg(mood, { isOwl: true })}
      </svg>`;
    },
  },
  {
    id: 'star',
    name: 'Kod Yıldızı',
    bg: 'linear-gradient(135deg, #f472b6, #db2777)',
    render(mood = 'idle') {
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <polygon points="32,7 39.5,22.5 56,24.5 44,36 47,53 32,44.5 17,53 20,36 8,24.5 24.5,22.5" fill="#fde047" stroke="#1e293b" stroke-width="2.5" stroke-linejoin="round"/>
        ${faceSvg(mood, { lx: 26.5, rx: 37.5, ey: 31, my: 38 })}
      </svg>`;
    },
  },
  {
    id: 'astronaut',
    name: 'Uzay Kaşifi',
    bg: 'linear-gradient(135deg, #38bdf8, #0284c7)',
    render(mood = 'idle') {
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <circle cx="32" cy="33" r="20" fill="#f8fafc" stroke="#1e293b" stroke-width="2.5"/>
        <rect x="9" y="28" width="4" height="10" rx="2" fill="#ef4444" stroke="#1e293b" stroke-width="1.6"/>
        <rect x="51" y="28" width="4" height="10" rx="2" fill="#ef4444" stroke="#1e293b" stroke-width="1.6"/>
        <rect x="17" y="21" width="30" height="23" rx="10" fill="#e0f2fe" stroke="#1e293b" stroke-width="2.2"/>
        ${faceSvg(mood, { lx: 26, rx: 38, ey: 31, my: 39 })}
      </svg>`;
    },
  },
  {
    id: 'fox',
    name: 'Kurnaz Tilki',
    bg: 'linear-gradient(135deg, #f97316, #b91c1c)',
    render(mood = 'idle') {
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <polygon points="13,11 27,22 15,34" fill="#ea580c" stroke="#1e293b" stroke-width="2.4"/>
        <polygon points="51,11 37,22 49,34" fill="#ea580c" stroke="#1e293b" stroke-width="2.4"/>
        <ellipse cx="32" cy="36" rx="18" ry="15.5" fill="#f97316" stroke="#1e293b" stroke-width="2.5"/>
        <path d="M15 39c6 12 28 12 34 0-6-4-11-3-17 2-6-5-11-6-17-2z" fill="#fff7ed"/>
        <circle cx="32" cy="40.5" r="2.4" fill="#1e293b"/>
        ${faceSvg(mood, { lx: 25, rx: 39, ey: 34, my: 45.5, isAnimalMouth: true })}
      </svg>`;
    },
  },
  {
    id: 'panda',
    name: 'Kod Pandası',
    bg: 'linear-gradient(135deg, #4ade80, #16a34a)',
    render(mood = 'idle') {
      const pandaFace =
        mood === 'celebrate' || mood === 'happy'
          ? `
            <path d="M21 35c1.5-3.5 5.5-3.5 7 0" stroke="#facc15" stroke-width="2.5" stroke-linecap="round" fill="none"/>
            <path d="M36 35c1.5-3.5 5.5-3.5 7 0" stroke="#facc15" stroke-width="2.5" stroke-linecap="round" fill="none"/>
            <ellipse cx="19" cy="41" rx="3" ry="1.8" fill="#fb7185" opacity="0.65"/>
            <ellipse cx="45" cy="41" rx="3" ry="1.8" fill="#fb7185" opacity="0.65"/>
            <path d="M27 43.5c2 5.5 8 5.5 10 0z" fill="#ef4444" stroke="#1e293b" stroke-width="1.6"/>
            <circle cx="11" cy="14" r="2.2" fill="#facc15"/>
            <circle cx="53" cy="14" r="2.2" fill="#facc15"/>
          `
          : mood === 'sad'
          ? `
            <path d="M22 32l4.5 2.5-4.5 2.5" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
            <path d="M42 32l-4.5 2.5 4.5 2.5" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
            <path d="M27 46.5c2.5-3.5 7.5-3.5 10 0" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round" fill="none"/>
            <path d="M50 23c2.5 3.5 2.5 6.5 0 7.5s-4-1.5-2.5-5z" fill="#38bdf8" stroke="#0284c7" stroke-width="1"/>
          `
          : `
            <circle cx="24.5" cy="34" r="2.6" fill="#ffffff"/>
            <circle cx="39.5" cy="34" r="2.6" fill="#ffffff"/>
            <circle cx="24.5" cy="34" r="1.2" fill="#0f172a"/>
            <circle cx="39.5" cy="34" r="1.2" fill="#0f172a"/>
            <path d="M27 44.5c2 2 4 2 5 0 1 2 3 2 5 0" stroke="#1e293b" stroke-width="2" stroke-linecap="round" fill="none"/>
          `;
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <circle cx="17" cy="19" r="7" fill="#1e293b"/>
        <circle cx="47" cy="19" r="7" fill="#1e293b"/>
        <circle cx="32" cy="35" r="18" fill="#ffffff" stroke="#1e293b" stroke-width="2.5"/>
        <ellipse cx="24.5" cy="34" rx="5.5" ry="6.2" transform="rotate(-14 24.5 34)" fill="#334155"/>
        <ellipse cx="39.5" cy="34" rx="5.5" ry="6.2" transform="rotate(14 39.5 34)" fill="#334155"/>
        <ellipse cx="32" cy="39.5" rx="3" ry="2" fill="#1e293b"/>
        ${pandaFace}
      </svg>`;
    },
  },
  {
    id: 'ninja',
    name: 'Piksel Ninja',
    bg: 'linear-gradient(135deg, #f43f5e, #9f1239)',
    render(mood = 'idle') {
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <circle cx="32" cy="34" r="18.5" fill="#1e293b" stroke="#0f172a" stroke-width="2.2"/>
        <rect x="13.5" y="23" width="37" height="7" fill="#ef4444"/>
        <path d="M49 24l9-5-2 7 5 2-10 3z" fill="#ef4444"/>
        <rect x="18" y="28" width="28" height="15" rx="7" fill="#fed7aa" stroke="#1e293b" stroke-width="1.8"/>
        ${faceSvg(mood, { lx: 26, rx: 38, ey: 34, my: 40 })}
      </svg>`;
    },
  },
  {
    id: 'wizard',
    name: 'Kod Büyücüsü',
    bg: 'linear-gradient(135deg, #818cf8, #4f46e5)',
    render(mood = 'idle') {
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <path d="M32 4l15 21H17L32 4z" fill="#6366f1" stroke="#1e293b" stroke-width="2.2"/>
        <ellipse cx="32" cy="25" rx="22" ry="5" fill="#4f46e5" stroke="#1e293b" stroke-width="2.2"/>
        <polygon points="32,11 33.4,15 37.5,15 34.2,17.2 35.4,21 32,18.7 28.6,21 29.8,17.2 26.5,15 30.6,15" fill="#facc15"/>
        <circle cx="32" cy="40" r="14" fill="#fde68a" stroke="#1e293b" stroke-width="2.4"/>
        ${faceSvg(mood, { lx: 26.5, rx: 37.5, ey: 38, my: 46 })}
      </svg>`;
    },
  },
  {
    id: 'dino',
    name: 'Neşeli Dino',
    bg: 'linear-gradient(135deg, #a3e635, #16a34a)',
    render(mood = 'idle') {
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <polygon points="24,10 29,19 20,19" fill="#f97316" stroke="#1e293b" stroke-width="1.8"/>
        <polygon points="34,8 39,18 29,18" fill="#facc15" stroke="#1e293b" stroke-width="1.8"/>
        <polygon points="44,13 48,22 39,21" fill="#f97316" stroke="#1e293b" stroke-width="1.8"/>
        <ellipse cx="32" cy="36" rx="18" ry="17" fill="#4ade80" stroke="#1e293b" stroke-width="2.5"/>
        <ellipse cx="32" cy="45" rx="12" ry="7.5" fill="#dcfce7"/>
        ${faceSvg(mood, { lx: 25.5, rx: 38.5, ey: 33, my: 43 })}
      </svg>`;
    },
  },
];

export function getAvatarById(id) {
  const found = AVATARS.find((a) => a.id === id) || AVATARS[0];
  return {
    ...found,
    svg: found.render('idle'),
  };
}

export function renderAvatarSvg(id, mood = 'idle') {
  const found = AVATARS.find((a) => a.id === id) || AVATARS[0];
  return found.render(mood);
}

export const DEMO_BOT_NAMES = [
  { name: 'Elif Kaya', branch: '9-A', avatar: 'panda' },
  { name: 'Ahmet Demir', branch: '9-B', avatar: 'builder' },
  { name: 'Zeynep Arslan', branch: '9-A', avatar: 'fox' },
  { name: 'Mert Çelik', branch: '9-C', avatar: 'astronaut' },
  { name: 'Defne Yıldız', branch: '9-B', avatar: 'dino' },
];
