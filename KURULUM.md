# 🏗️ Kule Tango — 9. Sınıf Operatörler ve Algoritma Arenası

9. Sınıf **Programlamaya Giriş ve Algoritma** dersi kapsamında **Matematiksel, İlişkisel, Mantıksal Operatörler** ile **İşlem Önceliği, İfade ve Eşitlikler** konularını öğreten, gerçek zamanlı çok oyunculu sınıf yarışması web oyunu.

- **Öğretmen Kontrol Paneli Şifresi:** `gg1234`
- **Hazır Soru Bankası:** 60 başlangıç düzeyi soru (4 konu × 15 soru, her öğrencide rastgele karıştırılır).

---

## 🚀 Hızlı Çalıştırma Seçenekleri

### Yöntem 1: Okul Bilgisayar Laboratuvarı (En Hızlı — API Anahtarı & İnternet Gerekmez!)
Dahili Python 3 sunucusu (`server.py`) harici hiçbir paket gerektirmeden **SQLite kalıcı veritabanı** ve **anlık SSE senkronizasyonu** ile tüm sınıf bilgisayarlarını bağlar.

1. Klasördeki **`BASLAT.command`** dosyasına çift tıklayın *(veya terminalde `python3 server.py` komutunu çalıştırın)*.
2. Ekranda görünen **Sınıf Ağı (LAN)** adresini (örneğin `http://192.168.1.42:8080`) akıllı tahtaya yansıtın veya öğrencilere açtırın.
3. Sağ üstteki **👩‍🏫 Öğretmen Paneli** butonuna tıklayıp `gg1234` şifresiyle giriş yapın.
4. **📺 Tahtaya Yansıt** butonuna basarak Oda Kodunu sınıfa gösterin ve **▶️ Başlat** ile yarışmayı başlatın!

---

### Yöntem 2: İnternet Üzerinden Çok Oyunculu (Firebase Realtime Database — Önerilen Bulut)
Farklı okullardan, evden veya cep telefonlarından bağlanmak için ücretsiz **Firebase Realtime Database** kullanabilirsiniz:

1. [Firebase Console](https://console.firebase.google.com/) adresine girip yeni bir proje oluşturun.
2. Sol menüden **Build → Realtime Database → Create Database** adımlarını izleyin (Test modunda başlatın veya kurallarda `rooms` düğümüne okuma/yazma izni verin).
3. Veritabanı URL'sini kopyalayın (Örn: `https://kule-tango-default-rtdb.europe-west1.firebasedatabase.app`).
4. Bu URL'yi:
   - Doğrudan **Öğretmen Paneli → ☁️ Veritabanı & Ağ Ayarları → Firebase Realtime Database URL** alanına yapıştırıp **Kaydet ve Bağlan**'a basın *(veya `js/config.js` içindeki `FIREBASE_DATABASE_URL` alanına yazın)*.
5. **🔗 Katılım Linkini Kopyala** butonuna bastığınızda oluşturulan link, oda kodunu ve bulut bağlantısını otomatik taşır — öğrenciler tek tıkla katılır!
6. Dosyaları ücretsiz yayınlamak için klasörü **Netlify Drop** (`app.netlify.com/drop`) veya **GitHub Pages** üzerine sürükleyip bırakabilirsiniz.

---

### Yöntem 3: Supabase ile Bulut Kurulumu
Supabase kullanmak isterseniz Supabase **SQL Editor** ekranında şu 3 tabloyu oluşturup Öğretmen Panelinden Project URL ve Anon Key'i girmeniz yeterlidir:

```sql
CREATE TABLE IF NOT EXISTS tt_rooms (
  code TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'lobby',
  duration_sec INTEGER NOT NULL DEFAULT 600,
  started_at BIGINT,
  remaining_sec DOUBLE PRECISION NOT NULL DEFAULT 600,
  topics JSONB NOT NULL DEFAULT '["math","relational","logical","precedence"]',
  reset_version INTEGER NOT NULL DEFAULT 1,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS tt_players (
  room_code TEXT NOT NULL,
  player_id TEXT NOT NULL,
  data JSONB NOT NULL,
  updated_at BIGINT NOT NULL,
  PRIMARY KEY (room_code, player_id)
);

CREATE TABLE IF NOT EXISTS tt_events (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL,
  data JSONB NOT NULL,
  ts BIGINT NOT NULL
);
```

---

## 🎮 Oynanış ve Sınıf Kuralları

1. **3 Saniyede Giriş:** E-posta/şifre yok! Öğrenci Ad-Soyad, Şube (`9-A`, `9-B`...) ve 6 karakterli avatardan birini seçer.
2. **Ortak Laboratuvar Desteği:** Ders bitiminde bir sonraki sınıf için öğrenci ekranındaki **🔄 Yeni Öğrenci** veya Öğretmen Panelindeki **🧹 Tüm Oturumları Temizle** butonu tüm tarayıcı oturumlarını anında sıfırlar.
3. **Tower Tango Mekaniği:**
   - Soruyu doğru bil → Vinçte salınan bloğu `BOŞLUK (Space)` veya tıklamayla tam merkeze bırak.
   - **MÜKEMMEL! (3x Kombo):** Kule genişler + **🛡️ Koruma Kalkanı** kazanılır.
   - **Kaydırma:** Taşan kısım fizik animasyonuyla kesilip düşer, sonraki blok daralır.
   - **Yanlış / Iskalama:** Kalkan yoksa en üstteki 1 kat yıkılır.
   - **Her 4 Doğru Cevap:** Güç barı dolar → **🏗️ +2 Kat Hızlı İnşa**, lidere **🌪️ Rüzgar Fırtınası (5 sn)** veya **❄️ Buz Katmanı (6 sn)** gönder!
