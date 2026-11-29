# Fabrika360 Entegrasyonlu Demo

Fabrika360; mal kabul, üretim, paketleme, sevkiyat, demo faturalandırma, mali görünüm, personel ve verimlilik ekranlarını tek Next.js uygulamasında birleştiren Türkçe bir prototiptir.

## Mevcut durum

- Sekiz ekran ve tıklanabilir demo akışları hazırdır.
- Prisma + SQLite ile kalıcı demo verisi kullanılır.
- Belge fotoğrafı gerçek n8n workflow'u üzerinden Gemini Vision'a gönderilir.
- Kesin ve doğal Türkçe düzeltme, sürüm kontrolü, replay koruması ve idempotent stok hareketi uygulanmıştır.
- Onay sonrası düzeltmede orijinal hareket korunur; ters hareket ve doğru hareket ayrı kaydedilir.
- Sevkiyattan PDFKit ile Türkçe, filigranlı demo PDF üretilir.
- n8n Gmail workflow'u hazırdır; gerçek gönderim güvenlik nedeniyle varsayılan olarak kapalıdır.
- Meta WhatsApp credential'ları olmadığı için WhatsApp workflow'u şablon olarak kurulmuş fakat pasiftir.

Gerçek dış entegrasyon sonucu iddia edilmez. Güncel kanıt matrisi için [docs/INTEGRATION_EVIDENCE.md](docs/INTEGRATION_EVIDENCE.md) dosyasına bakın.

## Hızlı başlangıç

```powershell
npm install
npm run db:generate
npx prisma migrate deploy
npm run db:seed
npm run dev
```

Uygulama: `http://127.0.0.1:3000/mal-kabul`

`.env.example` dosyasını `.env` olarak kopyalayın. Gerçek secret'ları repoya yazmayın. `LIVE_EMAIL_ENABLED=false` ve `ALLOW_LOCAL_TEST_CALLBACKS=false` güvenli varsayılanlardır.

## Testler

```powershell
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
```

## Entegrasyon dosyaları

- `n8n/workflows/01-mal-kabul-vision.json`
- `n8n/workflows/02-whatsapp-onay-duzeltme.json`
- `n8n/workflows/03-demo-fatura-email.json`
- `docs/INTEGRATION_SETUP.md`
- `docs/INTEGRATION_EVIDENCE.md`

Tüm PDF'lerde **DEMO FATURA — MALİ BELGE DEĞİLDİR** filigranı bulunur. Bu uygulama hukuken geçerli e-Fatura/e-Arşiv üretmez.
