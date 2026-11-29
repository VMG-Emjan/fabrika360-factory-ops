# Fabrika360 Entegrasyon Kurulumu

## 1. Yerel uygulama

Gereksinimler:

- Node.js 20.9 veya üstü
- Çalışan n8n 2.x
- Prisma için yerel SQLite erişimi
- Gemini API anahtarını içeren, repo dışındaki UTF-8 metin dosyası

Kurulum:

```powershell
Copy-Item -LiteralPath .env.example -Destination .env
npm install
npm run db:generate
npx prisma migrate deploy
npm run db:seed
npm run dev
```

Önemli değişkenler:

```dotenv
N8N_SERVICE_SECRET="uzun-rastgele-deger"
CALLBACK_HMAC_SECRET="farkli-uzun-rastgele-deger"
GEMINI_API_KEY_FILE="C:/repo-disinda/.secrets/gemini.key"
GEMINI_MODEL="gemini-3.5-flash"
WHATSAPP_ALLOWED_PHONE=""
WHATSAPP_LIVE_ENABLED="false"
DEMO_RECIPIENT_EMAIL=""
LIVE_EMAIL_ENABLED="false"
ALLOW_LOCAL_TEST_CALLBACKS="false"
```

`ALLOW_LOCAL_TEST_CALLBACKS=true` yalnız yerel demo testinde kullanılmalıdır. İnternete açık ortamda `false` olmalıdır.

## 2. n8n workflow importu

Mevcut n8n verilerini değiştirmeden önce `/home/node/.n8n`, `database.sqlite` ve workflow export'larını yedekleyin. Ardından üç JSON dosyasını n8n'e import edin.

Workflow'lar:

1. `Fabrika360 — 01 Mal Kabul Vision`
2. `Fabrika360 — 02 WhatsApp Onay ve Düzeltme`
3. `Fabrika360 — 03 Demo Fatura E-posta`

n8n credential kasasında oluşturulması gerekenler:

- `Fabrika360 Internal API`: Header Auth; header adı `x-fabrika360-service-secret`, değer `N8N_SERVICE_SECRET` ile aynı.
- `Fabrika360 Callback HMAC`: Crypto credential; HMAC secret değeri `CALLBACK_HMAC_SECRET` ile aynı.
- `Fabrika360 Meta WhatsApp`: WhatsApp Business Cloud gönderim credential'ı.
- `Fabrika360 Meta WhatsApp Trigger`: Meta app ID/secret içeren trigger credential'ı.
- Gmail OAuth veya SMTP credential'ı. Demo kurulumu mevcut Gmail OAuth credential'ını kullanır.

Secret değerleri workflow JSON'una yazılmaz. Next.js internal adresleri n8n container içinden yalnız `http://host.docker.internal:3000` ile çağrılır.

## 3. Vision

`01-mal-kabul-vision.json` workflow'unu publish edin. Webhook Header Auth kullanır. Uygulama görseli base64 olarak n8n'e, n8n de credential korumalı internal endpoint'e gönderir. Gemini anahtarı yalnız Next.js sunucusunda repo dışındaki dosyadan okunur.

Kabul edilen dosyalar:

- JPEG, PNG, WEBP
- En fazla 8 MB
- MIME ile dosya magic-byte imzası eşleşmeli

Vision sonucu Zod ile doğrulanır ve doğrudan stok oluşturmaz.

## 4. Meta WhatsApp Cloud

`02-whatsapp-onay-duzeltme.json` içindeki iki placeholder credential ID'sini n8n arayüzünde gerçek Meta credential'larıyla değiştirin ve `META_PHONE_NUMBER_ID` alanını test numarasının ID'siyle güncelleyin.

Sonra:

1. `WHATSAPP_ALLOWED_PHONE` değerine yalnız onaylayıcı numarayı ülke koduyla yazın.
2. Meta credential, gönderici Phone Number ID ve webhook doğrulaması tamamlanmadan `WHATSAPP_LIVE_ENABLED` değerini `true` yapmayın.
3. Public HTTPS webhook hazırlayın.
4. Meta app webhook doğrulamasını tamamlayın.
5. Workflow'u publish edin.
6. İlk mesajı yalnız test numarasına gönderin.

Cloudflare Quick Tunnel yalnız demo içindir. Reverse proxy sadece gerekli webhook yollarını açmalıdır; `/rest`, `/signin`, `/home` ve n8n editörü internete açılmamalıdır.

WhatsApp Web fallback kullanılacaksa ayrı test hesabı ve repo dışı session klasörü zorunludur. Bu teslimde fallback kurulmamıştır.

## 5. Demo fatura e-postası

Güvenli sıra:

1. `DEMO_RECIPIENT_EMAIL` boş ve `LIVE_EMAIL_ENABLED=false` iken dry-run çalıştırın.
2. Üretilen PDF'yi açıp filigranı ve Türkçe karakterleri kontrol edin.
3. `DEMO_RECIPIENT_EMAIL` değerine yalnız kullanıcının doğruladığı kendi adresini yazın.
4. `LIVE_EMAIL_ENABLED=true` yapın.
5. Tek fatura gönderin.
6. n8n execution ID ve Gmail message ID'yi veritabanında doğrulayın.
7. Kullanıcı gelen kutusundaki eki ayrıca doğrulasın.

Client alıcı adresi gönderemez; adres yalnız sunucu ortam değişkeninden alınır. `SENT` olan fatura otomatik yeniden gönderilmez.

## 6. HMAC callback biçimi

İmza girdisi:

```text
<unix_timestamp_seconds>.<raw_json_body>
```

Algoritma `HMAC-SHA256`, çıktı hex'tir. Header'lar:

```text
x-fabrika360-timestamp
x-fabrika360-signature
```

Beş dakikadan eski timestamp reddedilir. Aynı provider message ID tekrar gelirse işlem başarılı fakat etkisiz yanıt verir.
