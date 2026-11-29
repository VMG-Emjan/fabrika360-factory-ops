/**
 * Sunum öncesi duman testi. Hiçbir şeyi değiştirmez, yalnız okur ve raporlar.
 *
 * Kullanım (fabrika360 klasöründe):  node scripts/dogrula.mjs
 *
 * Gizli değerleri asla ekrana basmaz; yalnız "var / yok" ve maskeli hâlini gösterir.
 */
import { readFileSync, existsSync } from "node:fs";

const APP = process.env.APP_URL || "http://127.0.0.1:3000";
const N8N = process.env.N8N_URL || "http://127.0.0.1:5678";

let pass = 0;
let fail = 0;
const ok = (label, detail = "") => { pass++; console.log(`  ✅ ${label}${detail ? "  — " + detail : ""}`); };
const no = (label, detail = "") => { fail++; console.log(`  ❌ ${label}${detail ? "  — " + detail : ""}`); };

function baslik(text) {
  console.log(`\n${text}\n${"-".repeat(text.length)}`);
}

function mask(value) {
  if (!value) return "yok";
  if (value.includes("@")) {
    const [local, domain] = value.split("@");
    return `${local.slice(0, 2)}***@${domain}`;
  }
  return `${value.slice(0, 3)}***(${value.length} karakter)`;
}

// ---------------------------------------------------------------- 1. Ortam
baslik("1. Ortam");

const major = Number(process.versions.node.split(".")[0]);
if (major >= 20) ok("Node sürümü", `v${process.versions.node}`);
else no("Node sürümü çok eski", `v${process.versions.node} — 20 veya üstü gerekli`);

if (existsSync("node_modules")) ok("Bağımlılıklar kurulu", "node_modules var");
else no("Bağımlılıklar kurulu değil", "önce: npm ci");

if (existsSync(".next")) ok("Production build var", ".next klasörü");
else no("Build yok", "önce: npm run build");

// ---------------------------------------------------------------- 2. Yapılandırma
baslik("2. Yapılandırma (.env)");

if (!existsSync(".env")) {
  no(".env dosyası yok", "paket eksik kopyalanmış");
} else {
  const env = Object.fromEntries(
    readFileSync(".env", "utf8")
      .split(/\r?\n/)
      .filter((line) => line.includes("=") && !line.trim().startsWith("#"))
      .map((line) => {
        const i = line.indexOf("=");
        return [line.slice(0, i).trim(), line.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
      }),
  );

  const zorunlu = [
    "DATABASE_URL", "APP_BASE_URL", "N8N_BASE_URL", "N8N_INVOICE_WEBHOOK_URL",
    "N8N_SERVICE_SECRET", "CALLBACK_HMAC_SECRET", "GEMINI_API_KEY_FILE",
    "TELEGRAM_BOT_TOKEN", "TELEGRAM_ALLOWED_USER_ID", "TELEGRAM_ALLOWED_CHAT_ID",
    "DEMO_RECIPIENT_EMAIL",
  ];
  const eksik = zorunlu.filter((key) => !env[key]);
  if (eksik.length === 0) ok("Zorunlu anahtarların hepsi dolu", `${zorunlu.length} anahtar`);
  else no("Eksik anahtar var", eksik.join(", "));

  if (env.APP_BASE_URL?.includes("host.docker.internal")) {
    no("APP_BASE_URL Docker adresini gösteriyor", "native kurulumda 127.0.0.1 olmalı");
  } else ok("APP_BASE_URL", env.APP_BASE_URL);

  ok("Demo alıcı e-postası", mask(env.DEMO_RECIPIENT_EMAIL));
  ok("Canlı e-posta bayrağı", env.LIVE_EMAIL_ENABLED === "true" ? "AÇIK — Gönder gerçek mail atar" : "kapalı");
  ok("Telegram bayrağı", env.TELEGRAM_LIVE_ENABLED === "true" ? "AÇIK — bota atılan belge işlenir" : "kapalı");

  const keyFile = env.GEMINI_API_KEY_FILE;
  if (keyFile && existsSync(keyFile)) {
    const uzunluk = readFileSync(keyFile, "utf8").trim().length;
    if (uzunluk > 20) ok("Gemini anahtar dosyası okunuyor", `${uzunluk} karakter`);
    else no("Gemini anahtar dosyası şüpheli kısa", `${uzunluk} karakter`);
  } else no("Gemini anahtar dosyası bulunamadı", keyFile || "yol tanımsız");
}

// ---------------------------------------------------------------- 3. Veritabanı
baslik("3. Veritabanı");

try {
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();
  const [receipts, invoices, shipments, runs, orders, movements, customers] = await Promise.all([
    prisma.goodsReceipt.count(), prisma.invoice.count(), prisma.shipment.count(),
    prisma.packagingRun.count(), prisma.productionOrder.count(),
    prisma.stockMovement.count(), prisma.customer.findMany(),
  ]);
  ok("Veritabanı açıldı", `${receipts} mal kabul, ${orders} üretim emri, ${runs} paket, ${shipments} sevkiyat, ${invoices} fatura, ${movements} stok hareketi`);
  if (receipts > 0 && invoices > 0) ok("Demo verisi dolu", "sunumda gösterilecek geçmiş mevcut");
  else no("Demo verisi boş görünüyor", "yanlış dev.db kopyalanmış olabilir");
  customers.forEach((c) => ok(`Müşteri: ${c.name}`, mask(c.email)));
  await prisma.$disconnect();
} catch (error) {
  no("Veritabanına ulaşılamadı", String(error).slice(0, 160));
}

// ---------------------------------------------------------------- 4. Servisler
baslik("4. Servisler");

async function dene(url, etiket, beklenen = 200) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (response.status === beklenen) { ok(etiket, `${url} → ${response.status}`); return response; }
    no(etiket, `${url} → ${response.status}`);
  } catch (error) {
    no(etiket, `${url} → ulaşılamadı (${String(error.cause?.code || error.name)})`);
  }
  return null;
}

await dene(`${APP}/mal-kabul`, "Uygulama ayakta");
const n8nUp = await dene(`${N8N}/healthz`, "n8n ayakta");

const dashboard = await dene(`${APP}/api/dashboard`, "Dashboard API");
if (dashboard) {
  const data = await dashboard.json();
  const cfg = data.integrationConfig;
  ok("Vision yapılandırması", cfg.visionConfigured ? "Gemini anahtarı bağlı" : "EKSİK");
  ok("n8n yapılandırması", cfg.n8nConfigured ? "adres tanımlı" : "EKSİK");
  ok("Canlı e-posta", cfg.liveEmailEnabled ? "AÇIK" : "kapalı");

  const izinli = data.invoices.filter((i) => i.recipient.allowed).length;
  if (izinli === data.invoices.length && izinli > 0) ok("Fatura alıcıları izinli", `${izinli}/${data.invoices.length}`);
  else no("Bazı faturaların alıcısı izin listesinde değil", `${izinli}/${data.invoices.length} izinli`);

  ok("Sevk edilebilir mamul", `${data.summary.availableStock} adet`);
  ok("Paket bekleyen emir", `${data.summary.packagableOrders} adet`);
  ok("Un stoğu", `${data.summary.flourTotal} kg`);
}

// ------------------------------------------------- 5. n8n workflow ve credential
baslik("5. n8n workflow'ları ve credential'ları");

const envMap = existsSync(".env")
  ? Object.fromEntries(
      readFileSync(".env", "utf8")
        .split(/\r?\n/)
        .filter((line) => line.includes("=") && !line.trim().startsWith("#"))
        .map((line) => {
          const i = line.indexOf("=");
          return [line.slice(0, i).trim(), line.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
        }),
    )
  : {};

if (!n8nUp) {
  no("n8n kapalı olduğu için workflow kontrolleri yapılamadı");
} else {
  /**
   * Fatura webhook'unu KİMLİKSİZ çağırıyoruz. Amaç mail göndermek değil, kapıyı sınamak:
   *   404 -> workflow pasif (n8n bu adresi tanımıyor)
   *   403 -> workflow aktif VE Header Auth credential'ı bağlı  (istediğimiz sonuç)
   *   200 -> auth kapısı yok, credential bağlanmamış (tehlikeli)
   * Kimlik göndermediğimiz için hiçbir e-posta gitmez.
   */
  const webhookUrl = envMap.N8N_INVOICE_WEBHOOK_URL || `${N8N}/webhook/fabrika360-invoice-email`;
  try {
    const probe = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dogrulama: true }),
      signal: AbortSignal.timeout(10_000),
    });
    if (probe.status === 403 || probe.status === 401) ok("Fatura workflow'u AKTİF + Header Auth bağlı", `kimliksiz istek ${probe.status} ile reddedildi`);
    else if (probe.status === 404) no("Fatura workflow'u PASİF", "n8n'de 03 workflow'unu Active yap");
    else no("Fatura webhook'u beklenmedik yanıt verdi", `HTTP ${probe.status} — Header Auth credential'ı bağlı olmayabilir`);
  } catch (error) {
    no("Fatura webhook'una ulaşılamadı", String(error.cause?.code || error.name));
  }

  // API anahtarı varsa workflow durumları ve HMAC credential'ı doğrudan okunur.
  const apiKey = process.env.N8N_API_KEY || envMap.N8N_API_KEY;
  if (!apiKey) {
    console.log("  ℹ  n8n API anahtarı tanımlı değil — workflow listesi ve HMAC credential'ı elle kontrol edilmeli:");
    console.log("     n8n arayüzünde 03 ve 04 workflow'ları Active olmalı; 'Callback HMAC İmzala' düğümünde credential seçili olmalı.");
  } else {
    try {
      const list = await (await fetch(`${N8N}/api/v1/workflows?limit=100`, { headers: { "X-N8N-API-KEY": apiKey } })).json();
      const fatura = list.data.find((w) => /Fatura E-posta/i.test(w.name));
      const telegram = list.data.find((w) => /Telegram/i.test(w.name));
      fatura ? (fatura.active ? ok("Fatura workflow'u aktif", fatura.name) : no("Fatura workflow'u pasif", fatura.name)) : no("Fatura workflow'u bulunamadı", "içeri aktarılmamış");
      telegram ? (telegram.active ? ok("Telegram workflow'u aktif", telegram.name) : no("Telegram workflow'u pasif", telegram.name)) : no("Telegram workflow'u bulunamadı", "içeri aktarılmamış");

      const hmacNode = fatura && (await (await fetch(`${N8N}/api/v1/workflows/${fatura.id}`, { headers: { "X-N8N-API-KEY": apiKey } })).json())
        .nodes.find((n) => n.type.endsWith("crypto"));
      if (hmacNode?.credentials?.crypto) ok("HMAC credential'ı bağlı", hmacNode.credentials.crypto.name);
      else if (hmacNode) no("HMAC credential'ı BAĞLI DEĞİL", "Crypto tipinde credential oluştur, hmacSecret = CALLBACK_HMAC_SECRET");
    } catch (error) {
      no("n8n API sorgusu başarısız", String(error).slice(0, 120));
    }
  }
}

// ------------------------------------------------------- 6. Dış servisler (canlı)
baslik("6. Dış servisler (gerçek bağlantı)");

// Telegram: getMe yan etkisizdir, hiçbir mesaj tüketmez. Token geçerli mi, internet var mı?
if (envMap.TELEGRAM_BOT_TOKEN) {
  try {
    const response = await fetch(`https://api.telegram.org/bot${envMap.TELEGRAM_BOT_TOKEN}/getMe`, { signal: AbortSignal.timeout(12_000) });
    const payload = await response.json();
    if (payload.ok) ok("Telegram bot token'ı geçerli", `@${payload.result.username}`);
    else no("Telegram token'ı reddedildi", `${payload.error_code} ${payload.description}`);
  } catch (error) {
    no("Telegram'a ulaşılamadı", `internet yok olabilir (${String(error.cause?.code || error.name)})`);
  }
} else no("Telegram token'ı .env içinde yok");

// Gemini: en küçük gerçek istek. Anahtar ve internet birlikte sınanır.
try {
  const keyFile = envMap.GEMINI_API_KEY_FILE;
  const apiKey = envMap.GEMINI_API_KEY || (keyFile && existsSync(keyFile) ? readFileSync(keyFile, "utf8").replace(/^﻿/, "").trim() : "");
  if (!apiKey) throw new Error("anahtar okunamadı");
  const model = envMap.GEMINI_MODEL || "gemini-3.5-flash";
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Yalnızca OK yaz." }] }], generationConfig: { temperature: 0 } }),
    signal: AbortSignal.timeout(20_000),
  });
  if (response.ok) ok("Gemini API yanıt veriyor", model);
  else no("Gemini API reddetti", `HTTP ${response.status} — anahtar veya kota sorunu`);
} catch (error) {
  no("Gemini'ye ulaşılamadı", String(error.message || error).slice(0, 120));
}

// ---------------------------------------------------------------- Sonuç
baslik("Sonuç");
console.log(`  ${pass} geçti, ${fail} kaldı`);
if (fail === 0) {
  console.log("\n  Sistem sunuma hazır.\n");
} else {
  console.log("\n  Yukarıdaki ❌ satırlarını KURULUM.md'deki ilgili adımdan düzelt.\n");
  process.exitCode = 1;
}
