# KamuRadar — Günlük KPSS & KPSS'siz Kamu İlan Otomasyonu

Kariyer Kapısı (e-Devlet kapısı), Cumhurbaşkanlığı Strateji ve Bütçe Başkanlığı (`kamuilan.sbb.gov.tr`), Memurlar.net, ÖSYM ve KPSS'siz kamu alımlarını tek merkezde toplayan, **Ortaöğretim (İmam Hatip Lisesi) • KPSS 68 • B Sınıfı Ehliyet** profilinize göre otomatik filtreleyen ve **Gemini AI** ile ilan metinlerini/PDF'lerini inceleyen Vercel uyumlu web uygulaması.

## Özellikler
- **Canlı 4 Kaynak Tarama:** Kariyer Kapısı Resmî RSS + Preview API, SBB Kamu İlan, Memurlar.net (`windows-1254` tam Türkçe desteği), ÖSYM & İşin Olsa.
- **Profil Eşleştirme Motoru:** Varsayılan olarak profilinizle (`Ortaöğretim / İmam Hatip Lisesi`, `KPSS P94: 68`, `B Sınıfı Ehliyet`, sertifikasız, `gassal` ve akademik kadrolar hariç) gelir; üstteki **Profil & Ayar** menüsünden her zaman güncellenebilir.
- **Gemini AI Derin Analiz:** Tek tıkla ilanın tam metnini veya SBB resmî PDF'ini Gemini'ye (`gemini-2.5-flash`) gönderip "Başvurabileceğiniz Alt Kadrolar / Eksik Şartlar / Başvuru Yöntemi" raporu çıkarır.
- **Günlük Otomasyon (Vercel Cron):** `vercel.json` ile her gün **09:00 TR (06:00 UTC)** saatinde `/api/cron/scan` otomatik çalışır. İsteğe bağlı `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` eklerseniz sabah uygun ilanları Telegram'dan gönderir.

---

## Vercel'de Yayına Alma (3 Adım)

1. **Ortam Değişkenlerini Hazırlayın:**
   - [Google AI Studio](https://aistudio.google.com/apikey) üzerinden ücretsiz bir `GEMINI_API_KEY` alın.
2. **Vercel'e Yükleyin:**
   - Bu klasörü GitHub'a yükleyip [vercel.com/new](https://vercel.com/new) üzerinden **Import** edin **veya** terminalde `npx vercel --prod` çalıştırın.
3. **Vercel Dashboard → Settings → Environment Variables:**
   - `GEMINI_API_KEY`: Gemini API anahtarınız
   - `CRON_SECRET`: Rastgele uzun bir şifre (Vercel Cron güvenliği için)
   - *(Opsiyonel)* `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN`: Günlük taramaları kalıcı önbellekte tutmak için
   - *(Opsiyonel)* `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID`: Günlük yeni uygun ilanlarda Telegram bildirimi almak için

## Yerelde Çalıştırma
```bash
npm install
npm run dev
```
Tarayıcıda `http://localhost:3000` adresini açın.
