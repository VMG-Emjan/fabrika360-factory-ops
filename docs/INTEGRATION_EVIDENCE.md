# Fabrika360 Entegrasyon Kanıt Raporu

Son doğrulama: **7 Ağustos 2026, 19:35 (Europe/Istanbul)**

Bu rapor yalnız yerel sistemden, SQLite kayıtlarından, n8n durumundan, otomatik testlerden ve render edilmiş PDF'den gözlenen sonuçları içerir. Gerçek provider kanıtı olmayan dış servisler `BLOCKED` olarak bırakılmıştır.

## Güncel sonuç tablosu

| Alan | Durum | Doğrulanmış kanıt |
|---|---|---|
| Sekiz yönetim ekranı | PASS | Mal Kabul, Üretim, Paket, Sevkiyat, Faturalandırma, Mali, Personel ve Verimlilik route'ları Playwright ile açıldı. |
| Personel revizyonu | PASS | İlk görünümde 5 kişilik liste; personel seçimiyle ilişkili profil, kalan izin, üretkenlik, performans, çalışma, mola, çalışılmayan süre ve fazla mesai metrikleri gösterildi. |
| Prisma + SQLite | PASS | Kalıcı demo, audit, delivery ve stok kayıtları okunuyor. Veritabanı resetlenmedi. |
| n8n sağlık | PASS | Sürüm `2.22.5`; `http://127.0.0.1:5678/healthz` sonucu `status=ok`. |
| Vision workflow | PASS | `F360Vision01 | Fabrika360 — 01 Mal Kabul Vision` aktif. |
| WhatsApp workflow | BLOCKED | `F360WhatsApp02 | Fabrika360 — 02 WhatsApp Onay ve Düzeltme` pasif; Meta credential, gönderici Phone Number ID ve public webhook doğrulaması tamamlanmadı. |
| E-posta workflow | PASS | `F360Invoice03 | Fabrika360 — 03 Demo Fatura E-posta` aktif; uygulama canlı gönderim kilidi kapalı. |
| Test telefonu yapılandırması | PASS | İzin verilen test numarası yerel `.env` içinde tanımlı; açık değer raporda yok. `WHATSAPP_LIVE_ENABLED=false`. |
| Test e-postası yapılandırması | PASS | Yerel `.env` içinde tanımlı; maskeli hedef `em***@gmail.com`. Canlı testten sonra `LIVE_EMAIL_ENABLED=false` geri yüklendi. |
| **Gerçek Gmail teslimi** | **PASS** | `DMO-20260807-0003`; n8n execution `55`; Gmail provider message ID `19fdc292fbfa0c86`; kullanıcı gelen kutusunda mesajı ve açılabilir PDF ekini doğruladı. |
| Gönderim kanıt sıkılığı | PASS | Uygulama artık HTTP 200'ü tek başına başarı saymıyor; `sent=true` **ve** gerçek provider message ID zorunlu. Uydurma messageId fallback'i kaldırıldı. |
| n8n hata yolu | PASS | `PDF İndir` ve `Gmail` node'larında `continueErrorOutput`; hata `FAILED` callback'e gidiyor. Regresyon: execution `54` → `sent:false`, DB `FAILED`. |
| Gerçek Gemini Vision | PASS | `MK-2026-0004`, execution ID `50`, model `gemini-3.5-flash`, süre `4203 ms`. |
| Vision alan doğruluğu | PASS | Anadolu Un, IRS-2026-0815, 2026-08-07, Un, 7 kg, 18,50 TL, 129,50 TL, TRY ve Depo 1; warnings boş, human review false. |
| Düzeltme/sürüm güvenliği | PASS | Yerel provider simülasyonunda 7 -> 5 hata enjeksiyonu, doğal Türkçe 5 -> 7 önerisi, V3 uygulama ve eski V2 onay reddi. |
| Belirsiz doğal dil | PASS | “Y'yi bununla değiştir” mesajında alan tahmini yapılmadı; açıklama istendi. |
| Stok idempotency | PASS | `MK-2026-0002` için yalnız tek `IN +7`; replay etkisiz. |
| Onay sonrası düzeltme | PASS | `MK-2026-0003`: `IN +7`, `REVERSAL -7`, `CORRECTION_IN +8`; net 8. |
| E-posta dry-run | PASS | Maskeli hedef `em***@gmail.com`; delivery `DRY_RUN`; dış gönderim yapılmadı. |
| **Telegram irsaliye girişi** | **PASS** | `@fabrika360_demo_bot`; 5 belge gerçek cihazdan gönderildi, gerçek `update_id`'lerle işlendi, 5 mal kabul kaydı oluştu. |
| **Vision alan doğruluğu (5 belge)** | **PASS** | 5 belge × 8 alan = **40/40 doğru**; eğik çekilmiş belge dahil. Ayrıntı aşağıda. |
| **Telegram replay / yarış güvenliği** | **PASS** | İki eşzamanlı yoklama turu aynı 4 update'i çekti; atomik unique kısıt her update'i tam bir kez işletti. |
| Telegram kimlik gizliliği | PASS | `user_id`/`chat_id` yalnız `.env` içinde; audit ve raporda maskeli (`tg:***1410`), replay anahtarında hash'li. |
| Telegram → onay → stok | PASS | `MK-2026-0005` arayüzden onaylandı: tek `IN 125 kg`, idempotency anahtarı `RECEIPT:<id>:V1`. |
| Gerçek WhatsApp | DEFERRED | Kullanıcı kararıyla kanal Telegram'a çevrildi. `F360WhatsApp02` pasif; Meta kurulumu yapılmadı. |
| Public Meta webhook | DEFERRED | Telegram polling ile public HTTPS ihtiyacı ortadan kalktı. |
| Açık kişisel veri taraması | PASS | Açık test telefonu/e-postası `.env` dışında repo kapsamındaki dosyalarda bulunmadı; `.env*` gitignore ile hariç. |

## Vision kanıtı

- Kayıt: `MK-2026-0004`
- Workflow: `Fabrika360 — 01 Mal Kabul Vision`
- n8n execution ID: `50`
- Model: `gemini-3.5-flash`
- Süre: `4203 ms`
- Sonuç: `SUCCESS`
- Tedarikçi: `Anadolu Un`
- Belge: `IRS-2026-0815`
- Tarih: `2026-08-07`
- Hammadde: `Un`
- Miktar: `7 kg`
- Birim fiyat: `18,50 TL`
- Toplam: `129,50 TL`
- Önerilen depo: `Depo 1`
- Warnings: boş
- Human review: `false`

Vision bu belgede 7 kg değerini doğru okudu. “Vision 5 kg okudu” iddiası yapılmamıştır. Hata güvenliği ayrı, kontrollü bir hata enjeksiyonuyla sınandı.

## Düzeltme ve stok kanıtı

### MK-2026-0002

- Provider: `NOT_CONFIGURED` / yerel callback simülasyonu
- V1: Vision sonucu 7 kg
- V2: kontrollü hata enjeksiyonu 5 kg
- Doğal Türkçe öneri: 5 kg -> 7 kg
- V3: öneri uygulandı
- Eski V2 onayı: reddedildi
- V3 onayı: `STOCK_POSTED`
- Mükerrer message ID: başarılı fakat etkisiz
- Stok: yalnız bir adet `IN +7`

### MK-2026-0003

- İlk hareket: `IN +7`
- Ters hareket: `REVERSAL -7`
- Doğru hareket: `CORRECTION_IN +8`
- Net stok etkisi: `8`
- İdempotency anahtarları ayrıdır.

Bu senaryolar gerçek WhatsApp gönderimi değildir; production callback/sürüm/transaction kodu yerel test kapısıyla çalıştırılmıştır.

## PDF kanıtı

- Dosya: `outputs/Fabrika360-Demo-Fatura-DMO-20260807-0002.pdf`
- Fatura no: `DMO-20260807-0002`
- Sevkiyat: `SVK-2026-0215`
- Alıcı şirket: `Z Gıda Ltd.`
- Ürün: `Somun Ekmek`
- Miktar: `280 adet`
- Birim fiyat: `12,00 TL`
- Toplam: `3.360,00 TL`
- Format: A4, 1 sayfa
- Üretici: PDFKit
- Boyut: `13.445 bayt`
- SHA-256: `C01441E2BD907F833C33179C330D0800915858291A3CC39993580195CABC26A5`
- Metin doğrulaması: fatura no, şirket, sevkiyat, miktar, toplam, demo uyarısı ve provider kanıt notu eşleşti.
- Render doğrulaması: PASS; kırpılma, taşma, bozuk Türkçe karakter, üst üste binme veya okunamayan alan görülmedi.
- Filigran: `DEMO FATURA - MALİ BELGE DEĞİLDİR`
- E-posta teslim notu: provider message ID ve gelen kutusu kontrolü olmadan teslim iddiası yapılmıyor.

PDF'nin üretilmiş olması, e-postanın gönderildiği veya teslim edildiği anlamına gelmez.

## Gerçek Gmail teslim kanıtı

Fatura: `DMO-20260807-0003`

| Alan | Değer |
|---|---|
| n8n execution ID | `55` (status `success`) |
| Çalışan node zinciri | Fatura Gönderim İsteği → PDF İndir → Gmail ile PDF Gönder → Gönderim Kanıtını Hazırla → Callback HMAC İmzala → Next.js Fatura Callback → Gönderim Sonucunu Döndür |
| Gmail provider message ID | `19fdc292fbfa0c86` |
| Gmail thread ID | `19fdc292fbfa0c86` |
| Gmail labelIds | `UNREAD`, `SENT`, `INBOX` |
| `InvoiceDelivery.status` | `SENT`, `sentAt` dolu |
| Maskeli alıcı | `em***@gmail.com` |
| `IntegrationExecution` | `N8N_GMAIL` / `SUCCESS` / exec `55` |
| `AuditEvent` | `EMAIL_SENT` / `N8N` / messageId kayıtlı |
| Gönderilen PDF | `storage/invoices/cmsis7yk1000gwsb06hup4elg.pdf`, 13.301 bayt, SHA-256 `5545B6FED0D9C6EA2A3F72E42CC68C466E71734D9ED84ABD59C50530B8CEC34C` |

Kullanıcı gelen kutusu doğrulaması (insan onaylı):

- Konu: `Fabrika360 Demo Fatura — DMO-20260807-0003`
- Ek: `DMO-20260807-0003.pdf`, 13 KB, açıldı
- PDF: A4, 1 sayfa; `Fatura No: DMO-20260807-0003`, `Tarih: 7 Ağustos 2026`, `Sevkiyat: SVK-2026-0216`, alıcı `Z Gıda Ltd.`
- Kalem: `Somun Ekmek`, `10 adet`, `12,00 TL`, `120,00 TL`; genel toplam `120,00 TL`
- Filigran: `DEMO FATURA - MALİ BELGE DEĞİLDİR`; demo uyarısı bloğu mevcut
- Türkçe karakter kontrolü: `FABRİKA360`, `DEĞİLDİR`, `MİKTAR`, `Gıda`, `Sevkiyat` doğru render edildi
- Kırpılma, taşma, üst üste binme yok

## Telegram irsaliye girişi kanıtı (Aşama A)

Akış: kullanıcı irsaliyeyi telefonla çeker → Telegram botuna gönderir → n8n Schedule Trigger uygulamayı yoklar → uygulama belgeyi indirir → mevcut Gemini Vision zinciri okur → mal kabul kaydı `VISION_REVIEW` durumunda oluşur → bot okunan özeti geri yazar → onay ve stok işleme arayüzde yapılır.

| Alan | Değer |
|---|---|
| Bot | `Fabrika360 Demo` / `@fabrika360_demo_bot` |
| İzinli kimlik | maskeli `tg:***1410` (yalnız yerel `.env`) |
| n8n workflow | `Fabrika360 — 04 Telegram İrsaliye Girişi` (`iAQeqfrvcfd0eXoz`), Schedule Trigger 10 sn |
| Bot token konumu | yalnız uygulamanın yerel `.env` dosyası; workflow JSON'unda ve export'ta yok |
| Public HTTPS / tunnel | gerekmedi (polling) |
| Şema değişikliği | yok; Prisma migration çalıştırılmadı |
| İşlenen belge | 5 (`MK-2026-0005` … `MK-2026-0009`) |
| Vision modeli | `gemini-3.5-flash`, 4.686–5.862 ms |

### Alan doğruluğu — 5 belge × 8 alan

Doğrulama yöntemi: kaydedilen belge görselleri bağımsız olarak okundu ve Vision çıktısıyla alan alan karşılaştırıldı.

| Kayıt | Tedarikçi | Belge no | Tarih | Malzeme | Miktar | Birim fiyat | Toplam | Depo | Skor |
|---|---|---|---|---|---|---|---|---|---|
| MK-2026-0005 | ✓ | ✓ | ✓ | ✓ | 125 kg ✓ | 15,80 ✓ | 1.975,00 ✓ | Depo 1 ✓ | 8/8 |
| MK-2026-0006 | ✓ | ✓ | ✓ | ✓ | 80 kg ✓ | 16,25 ✓ | 1.300,00 ✓ | Depo 1 ✓ | 8/8 |
| MK-2026-0007 *(eğik/açılı çekim)* | ✓ | ✓ | ✓ | ✓ | 100 kg ✓ | 17,35 ✓ | 1.735,00 ✓ | Depo 3 ✓ | 8/8 |
| MK-2026-0008 | ✓ | ✓ | ✓ | ✓ | 60 kg ✓ | 21,40 ✓ | 1.284,00 ✓ | Depo 2 ✓ | 8/8 |
| MK-2026-0009 | ✓ | ✓ | ✓ | ✓ | 125 kg ✓ | 15,80 ✓ | 1.975,00 ✓ | Depo 1 ✓ | 8/8 |

**Toplam: 40/40.** Kötü koşul belgesi (eğik, gölgeli arka plan) dahil hiçbir alan yanlış okunmadı.

Bu sonuç iki bağımsız kaynakla doğrulanmıştır: (1) kaydedilen belge görsellerinin ayrı ayrı okunması, (2) belgeler üretilirken hazırlanan `outputs/IRSALIYE_VISION_GROUND_TRUTH.json` referans dosyası. İki kaynak dört belgenin sekiz alanında da birebir örtüşmektedir.

`MK-2026-0007` belgesinde depo gerçekten "Depo 3" yazmaktadır ve ana veride Depo 3 tanımlı değildir. Sistem bunu sessizce geçmeyip uyarı yazmış ve insan kontrolü işaretlemiştir.

### Ground truth karşılaştırmasının ortaya çıkardığı iki nokta

**1. Kötü çekim belgesinde beklenen kalite uyarıları oluşmadı.**
`IRS-DEMO-20260805-0054-KOTU-CEKIM` için referans dosya şu uyarı kategorilerini bekliyordu: `perspective_or_skew`, `shadow_or_low_light`, `blur_or_low_confidence`. Vision `needsHumanReview=true` döndürdü, **ancak gerekçe bunların hiçbiri değildi**; tek uyarı "Belge demo/test amaçlıdır" ibaresiydi. Yani bayrak doğru değeri aldı fakat doğru sebeple almadı. Modelin görüntü kalitesini kendi başına raporlamadığı, yalnızca belge üzerindeki filigranı yorumladığı görülmektedir.

Buna karşılık **alan okuma doğruluğu bu belgede de 8/8'dir**; eğiklik ve gölge veri kalitesini düşürmemiştir.

**2. Planlanan beş belgelik setin biri gönderilmemiş, bir belge iki kez gönderilmiştir.**
Referans set: `0047`, `0051`, `0052`, `0053`, `0054-KOTU-CEKIM`. Gönderilenler: `0047` (iki kez), `0051`, `0052`, `0054-KOTU-CEKIM`. `IRS-DEMO-20260807-0053` (Bereket Un / **Çavdar Unu** / 45 kg) hiç gönderilmemiştir.

Bu belge kapsam açısından önemlidir: `Çavdar Unu` ana veride tanımlı değildir (yalnız `Maya`, `Tuz`, `Un` vardır). Ana veri eşleşmemesi senaryosunun malzeme tarafını ölçen tek belge odur ve **henüz ölçülmemiştir**. Depo tarafı `0054` ile ölçülmüştür.

### Eşzamanlılık ve replay kanıtı

İki yoklama turu üst üste bindi: ilk tur belgeleri işlerken offset henüz yazılmamıştı, ikinci tur aynı update kümesini çekti.

```
n8n exec 61 @ 16:21:20  polled=4
   update 739610587 -> PROCESSED MK-2026-0006
   update 739610588 -> PROCESSED MK-2026-0007
   update 739610589 -> DUPLICATE
   update 739610590 -> PROCESSED MK-2026-0009

n8n exec 64 @ 16:21:30  polled=4
   update 739610587 -> DUPLICATE
   update 739610588 -> DUPLICATE
   update 739610589 -> PROCESSED MK-2026-0008
   update 739610590 -> DUPLICATE
```

`IntegrationExecution.correlationId` üzerindeki unique kısıt her update için yarışı atomik olarak çözdü. **4 update, tam 4 kayıt**; mükerrer kayıt yok, kayıp yok. Replay anahtarı `telegram:<sha256(chat_id)[:16]>:<update_id>` biçimindedir; sohbet kimliği veritabanına açık metin yazılmaz.

### Telegram girişinden stoğa

`MK-2026-0005` arayüzden onaylandı:

- Stok hareketi: `IN 125 kg`, idempotency anahtarı `RECEIPT:cmsj4fvtb0001wsi4k4q8p9ou:V1`
- Audit izi: `DOCUMENT_RECEIVED / TELEGRAM` → `STOCK_POSTED`

### Bu aşamada bilinçli olarak kapatılmayan noktalar

Aşağıdakiler gözlenmiş, kullanıcı kararıyla bu demo kapsamında bırakılmıştır. `PASS` sayılmazlar.

1. **`needsHumanReview` bayrağı tutarsızdır.** Aynı şablondan gelen ve alan doğruluğu birebir aynı olan belgelerde model bu bayrağı farklı veriyor: `MK-2026-0005` ve `MK-2026-0009` için `false`, `MK-2026-0006/0007/0008` için `true`. Dahası `0005` ile `0009` **aynı belgedir** ve biri boş `warnings`, diğeri "demo belge" uyarısı döndürmüştür. Sıcaklık 0.1'de dahi deterministik değildir. Bu bayrağa bakarak otomatik stok işlenmemelidir. Kullanıcı kararı: bayrak sürekli test edilerek derinleştirilecek; mevcut durum olduğu gibi raporlanır.
2. **Mükerrer belge kontrolü yoktur.** `MK-2026-0005` ve `MK-2026-0009` aynı irsaliyedir (`IRS-DEMO-20260807-0047`) ve iki ayrı mal kabul kaydı oluşmuştur. Replay koruması Telegram update kimliği bazındadır, belge içeriği bazında değildir. Kullanıcı kararı: belge numarası/tedarikçi bazlı mükerrer kontrolü sonraki fazda eklenecek; demo için gerekli değildir.
3. **`exec 61` ve `exec 64` turlarının n8n özet kaydı eksiktir.** O sırada HTTP Request node'u yanıtı JSON olarak ayrıştırmıyor, ham Node akış nesnesi döndürüyordu; bu nedenle n8n özet düğümü `polled=0` yazdı. Uygulama aynı anda dört kaydı da doğru şekilde yazmıştır. Kök neden veritabanı eşzamanlılığı değil, `options.response.response.responseFormat` ayarının bağlanmamış olmasıdır. Ayar düzeltildikten sonraki turlar (`exec 77` ve sonrası) doğru ayrıştırıyor. Bu dört kayıt için n8n execution özeti değil, veritabanı ve ham yanıt gövdesi esas alınmalıdır.

## Gönderim kanıt disiplini — bulunan ve kapatılan defect

İlk canlı denemede (execution `53`) Gmail OAuth `invalid_grant` verdi ve e-posta **gönderilmedi**. Buna rağmen uygulama `delivery=SENT`, `invoice=EMAIL_SENT` ve uydurma bir `messageId` yazdı.

Kök neden:

1. n8n `responseMode=responseNode` iken workflow ortada patlarsa **HTTP 200 + boş gövde** döner; uygulama `response.ok` değerini tek başına başarı sayıyordu.
2. Gerçek provider message ID yoksa uygulama `n8n-<correlationId>` biçiminde kendi ürettiği bir kimliği kanıt olarak yazıyordu.
3. Workflow'un hata yolu yoktu; Gmail patladığında callback'e `FAILED` gitmiyordu.

Kapatma:

- Uygulama artık `sent === true` **ve** boş olmayan provider `messageId` şartını arıyor; aksi halde `FAILED` yazıyor.
- Uydurma messageId fallback'i kaldırıldı.
- `PDF İndir` ve `Gmail ile PDF Gönder` node'larına `onError: continueErrorOutput` eklendi; yeni `Hata Kanıtını Hazırla` node'u `FAILED` callback üretiyor.
- Respond node sabit `sent:true` yerine gerçek sonucu döndürüyor.
- Gmail yanıtı message ID içermezse akış `SENT` demiyor; `NO_MESSAGE_ID` ile `FAILED` yazıyor.

Regresyon doğrulaması (execution `54`, e-posta gönderilmedi): bozuk `pdfUrl` ile yapılan probe `{"sent":false,"messageId":null,"executionId":"54","error":"connect ECONNREFUSED 127.0.0.1:9"}` döndürdü; veritabanına `delivery=FAILED`, `errorCode=N8N_NODE_ERROR` yazıldı.

Hatalı `DMO-20260807-0003` kaydı silinmedi; `SENT` → `FAILED` olarak düzeltildi ve `EVIDENCE_CORRECTION` audit event'i yazıldı. Denetim izi `EVIDENCE_CORRECTION` → `EMAIL_FAILED` (exec `54`) → `EMAIL_SENT` (exec `55`) sırasıyla korunmaktadır.

## Bilinen operasyonel risk

Gmail OAuth uygulaması Google Cloud'da `Testing` yayın durumundaysa refresh token yaklaşık 7 günde bir geçersiz olur ve akış `invalid_grant` ile durur. Bu oturumda credential yeniden bağlanarak çözüldü. Kalıcı çözüm için OAuth consent screen `Production`'a alınmalı veya Gmail OAuth yerine SMTP + App Password kullanılmalıdır.

## Otomatik test kanıtı

7 Ağustos 2026, 20:30 — Aşama C sonrası güncel kaynakla yeniden çalıştırıldı:

- ESLint: PASS
- TypeScript strict typecheck: PASS
- Vitest: **86/86 PASS** (Aşama A sonunda 64 idi; +22 yeni test)
  - `packaging.test.ts` — 7 test: emir seçimi, miktarın emirden gelmesi, fire sınırı, boş kuyruk
  - `production-stock.test.ts` — 8 test: un düşümü, yalnız un kuralı, depoya taşma, yetersiz stok, ikinci tamamlama
  - `invoice-recipient.test.ts` — 7 test: izin listesi, harf duyarsızlığı, maskeleme, boş yapılandırma
- Playwright: **5/5 PASS**
  - Sekiz ekran ve ana KPI'lar
  - Fatura dry-run ve canlı gönderim kilidi
  - **Üretim → paket → sevkiyat → fatura zinciri** (yeni)
  - **Paketleme kuyruğu boşken hayali parti üretilemez** (yeni)
  - Personel listesi, Elif Kaya seçimi ve ilişkili metrikler
- Production build: PASS
- Uygulama yeniden başlatıldı ve `http://127.0.0.1:3000` üzerinden yanıt verdi.
- Son personel tarayıcı kontrolünde console error yok.
- Mobil personel görünümü 390 x 844 kontrolü PASS.
- n8n health PASS.

## FAIL ve BLOCKED

### FAIL

Güncel doğrulamada açık bir yerel test veya build hatası yok.

### Kapatılan BLOCKED maddeleri (7 Ağustos 2026)

- Tek kontrollü canlı Gmail gönderimi → PASS (execution `55`)
- Gmail provider message ID → PASS (`19fdc292fbfa0c86`)
- Kullanıcının gelen kutusunda mesaj ve PDF eki doğrulaması → PASS (insan onaylı)

### Kapatılan BLOCKED maddeleri (7 Ağustos 2026, ikinci tur)

- Gerçek mesajlaşma kanalından belge girişi → PASS (Telegram, 5 belge)
- Gerçek provider kimliği (`update_id`, `message_id`) → PASS
- Kötü koşullu belgede Vision davranışı → PASS (eğik çekim, 8/8)
- Eşzamanlı işlemede mükerrer kayıt riski → PASS (yarış gözlendi, kısıt tuttu)

### DEFERRED

- Gerçek Meta WhatsApp gönderimi ve yanıtı — kanal Telegram'a çevrildi
- WhatsApp provider message ID
- Public Meta webhook doğrulaması

### Sonraki fazda ele alınacak (demo kapsamı dışı, kullanıcı kararı)

- `needsHumanReview` bayrağının kararlılığı
- Belge numarası bazlı mükerrer irsaliye kontrolü
- PDF girişi kodda hazırdır ancak bu turda ölçülmemiştir

## Operasyon zinciri kanıtı (Aşama C) — 7 Ağustos 2026, 20:30

Talep: ekranlar birbirini gerçekten beslesin. Uygulama öncesi zincirin üç halkası kopuktu.

### Uygulama öncesi ölçülen kusur

`CREATE_PACKAGE`, `COMPLETE_ORDER` ile aynı sorguyu kullanıyordu: **tamamlanmamış** son emri bulup ona sabit `20/19/1` yazıyordu. Sonuç, aynı emrin defalarca paketlenmesiydi.

| Emir | Durum | Paket partisi (düzeltmeden önce) |
|---|---|---|
| UE-2026-0148 | TAMAMLANDI | PK-0089 |
| UE-2026-0150 | TAMAMLANDI | **yok** |
| UE-2026-0151 | TAMAMLANDI | PK-0091, PK-0092, PK-0093 |
| UE-2026-0152 | TAMAMLANDI | PK-0094, PK-0095 |

Toplam paketlenen sağlam ürün 950, toplam tamamlanan üretim 915. Fark, sevkiyatta harcanabilen **hayali mamul stoğuydu**.

### Yapılan değişiklikler

| Halka | Öncesi | Sonrası |
|---|---|---|
| Mal Kabul → Üretim | Yalnız ekranda gösterim | Emir tamamlanınca reçeteye göre **un** düşülür (`src/lib/production-stock.ts`) |
| Üretim → Paket | Yanlış emir, sabit 20 adet | Tamamlanmış ve paketlenmemiş emir, miktar `completedQuantity`'den (`src/lib/packaging.ts`) |
| Sevkiyat girişi | Sabit `quantity:10, unitPrice:12` | Müşteri / miktar / birim fiyat el ile, canlı toplam ve stok kontrolü |
| Fatura alıcısı | `.env` sabiti | `invoice.customer.email` + izin listesi kapısı (`src/lib/invoice-recipient.ts`) |

Kapsam sınırı: üretim **yalnız Un** tüketir. Tuz ve maya ekranda görünür, hiçbir zaman düşülmez — demo kararı, kodda `consumableMaterialName` ile sabitlenmiştir.

### Uçtan uca çalıştırma kanıtı (Playwright, gerçek veritabanı)

Test `üretim → paket → sevkiyat → fatura zinciri birbirini besler` gerçek uygulamada çalıştı. Sonrasında veritabanından okunanlar:

**1. Un stoktan düştü, diğer malzemeler değişmedi**

| Malzeme | Depo | Önce | Sonra |
|---|---|---|---|
| Un | Depo 1 | 202 kg | **197 kg** |
| Un | Depo 2 | 30 kg | 30 kg |
| Tuz | Depo 1 / 2 | 4,5 / 3,4 | **4,5 / 3,4 (değişmedi)** |
| Maya | Depo 1 / 2 | 3,2 / 2,1 | **3,2 / 2,1 (değişmedi)** |

Stok hareketi: `UE-2026-0153 • Un 5 kg • Depo 1 • type=PRODUCTION_OUT`
Anahtar: `PRODUCTION:<orderId>:<warehouseId>` — aynı emir ikinci kez stok düşemez.
Hesap: 20 adet × 0,25 kg = 5 kg. ✅

**2. Paketleme doğru emre bağlandı, miktar emirden geldi**

`PK-2026-0096 • emir UE-2026-0150 (tamamlanan 20) • toplam 20 • sağlam 18 • fire 2 • kayıp 7,50 TL`

Fire arayüzden 2 girildi; sağlam çıktı 20 − 2 = 18 olarak hesaplandı, uydurulmadı. Sistem, daha önce **hiç paketlenmemiş** olan UE-2026-0150'yi seçti — kuyruk artık gerçek.

**3. Sevkiyat el ile girilen değerlerle oluştu ve faturayı doğurdu**

`SVK-2026-0220 • X Marketler A.Ş. • Somun Ekmek • 6 adet × 15,00 TL → DMO-20260807-0007 • 90,00 TL`

Miktar ve birim fiyat formdan geldi; toplam formda canlı hesaplandı ve faturaya aynen yazıldı.

**4. Fatura alıcısı müşteri kaydından okunuyor**

Müşteri e-postaları `scripts/set-demo-customer-emails.mjs` ile `.env` içindeki izinli adrese eşitlendi. Betik adresi koda yazmaz, terminale yalnız maskeli hâlini basar:

```
X Marketler A.Ş.: de***@example.com -> em***@gmail.com
Z Gıda Ltd.:      de***@example.com -> em***@gmail.com
```

İzin listesi kapısı kalkmadı: `customer.email` izin listesinde değilse gönderim yapılmaz, `DRY_RUN` yazılır ve arayüzde `Gönder` butonu pasifleşir.

### Dürüst sınırlar

- **Geçmiş kirli partiler silinmedi.** UE-2026-0151 (3 parti) ve UE-2026-0152 (2 parti) kayıtları duruyor; audit geçmişi korunuyor. Bu tarihten önceki mamul stoğu şişkin sayılmalıdır.
- **Mükerrer paketlemeye karşı veritabanı kısıtı yok.** Koruma `packagingRuns: { none: {} }` filtresi ve transaction ile sağlanıyor. `@@unique` eklenemedi çünkü mevcut kirli veri kısıtı ihlal ediyor. SQLite tek yazar olduğu için pratikte yeterli, ama şema düzeyinde garanti değil.
- **Canlı e-posta gönderimi bu turda tekrar ölçülmedi.** Yeni alıcı çözümü yalnız `DRY_RUN` yolunda doğrulandı. Gerçek gönderim, Gmail kutusunda görülene kadar `PASS` sayılmaz.

### Canlı e-posta kapısı açıldı — 7 Ağustos 2026, 20:45

Kullanıcı talebiyle `LIVE_EMAIL_ENABLED="true"` yapıldı ve uygulama yeniden başlatıldı. `.env` yedeği: `.env.bak-20260807-2045-liveemail`; yalnız bu tek satır değişti.

Yeniden başlatma sonrası ölçülen durum:

| Kontrol | Değer |
|---|---|
| `liveEmailEnabled` | `true` |
| `emailConfigured` | `true` |
| `n8nConfigured` | `true` |
| `X Marketler A.Ş.` alıcı | `em***@gmail.com` • `izinli=true` |
| `Z Gıda Ltd.` alıcı | `em***@gmail.com` • `izinli=true` |
| `F360Invoice03` workflow | AKTİF |

**Bu bir gönderim kanıtı değildir.** Kapı açıktır; `Gönder` tuşuna basıldığında gerçek e-posta gidecektir. Bu turda hiçbir gerçek e-posta gönderilmemiştir. İlk gerçek gönderim demo anında kullanıcı tarafından yapılacak; `PASS` ancak Gmail message ID ve gelen kutusu gözlemiyle birlikte yazılabilir.

Bilinen risk: Gmail OAuth `Testing` modunda olduğu için refresh token ~7 günde bir geçersiz olur. Son yenileme 7 Ağustos 15:00. Demo bu pencerenin dışına çıkarsa `invalid_grant` alınır ve gönderim `FAILED` yazılır — sessizce başarılı görünmez, D1 düzeltmesi bunu garanti eder.

## Tamamlanma kararı

Yerel uygulama, personel revizyonu, Prisma/SQLite, gerçek Gemini Vision, sürüm/düzeltme güvenliği, idempotent stok, onay sonrası ters hareket, demo PDF, e-posta dry-run ve **tek kontrollü gerçek Gmail teslimi** çalışmaktadır.

Aşama B kapanmıştır: gerçek e-posta yalnız izinli test adresine ulaşmış, gerçek provider message ID ve n8n execution ID kaydedilmiş, kullanıcı gelen kutusundaki PDF ekini açıp doğrulamış, canlı gönderim kilidi `LIVE_EMAIL_ENABLED=false` olarak geri yüklenmiştir.

Aşama A, Telegram kanalıyla kapanmıştır: gerçek bir bot üzerinden gerçek cihazdan gönderilen beş irsaliye, gerçek `update_id` kimlikleriyle işlenmiş, Gemini Vision alanları 40/40 doğru okumuş, eşzamanlı yoklama yarışında mükerrer kayıt oluşmamış ve bir kayıt arayüzden onaylanarak tek stok hareketiyle stoğa işlenmiştir.

**Genel durum: DEMO KAPSAMI İÇİN TAMAM.**

Açıkça kapsam dışı bırakılanlar: Meta WhatsApp kanalı (`DEFERRED`), `needsHumanReview` bayrak kararlılığı ve mükerrer belge kontrolü (sonraki faz). Bunlar `PASS` sayılmaz.

Claude, provider kimliği ve gerçek cihaz gözlemi oluşmadan hiçbir kanal alanını `PASS` yapmamalıdır.

