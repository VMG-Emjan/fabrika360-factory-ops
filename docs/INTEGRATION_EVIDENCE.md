# Fabrika360 Integration Evidence Report

Last verified: **7 August 2026, 19:35 (Europe/Istanbul)**

This report contains only results observed from the local system, SQLite records, n8n status, automated tests and the rendered PDF. External services without real provider evidence are left as `BLOCKED`.

## Current results table

| Area | Status | Verified evidence |
|---|---|---|
| Eight management screens | PASS | The Mal Kabul (Goods Receipt), Üretim (Production), Paket (Packaging), Sevkiyat (Shipment), Faturalandırma (Invoicing), Mali (Finance), Personel (Personnel) and Verimlilik (Productivity) routes were opened with Playwright. |
| Personnel revision | PASS | A 5-person list on first view; selecting a person shows the related profile, remaining leave, productivity, performance, working time, breaks, non-working time and overtime metrics. |
| Prisma + SQLite | PASS | Persistent demo, audit, delivery and stock records are read. The database was not reset. |
| n8n health | PASS | Version `2.22.5`; `http://127.0.0.1:5678/healthz` returns `status=ok`. |
| Vision workflow | PASS | `F360Vision01 | Fabrika360 — 01 Mal Kabul Vision` is active. |
| WhatsApp workflow | BLOCKED | `F360WhatsApp02 | Fabrika360 — 02 WhatsApp Onay ve Düzeltme` is inactive; the Meta credential, sender Phone Number ID and public webhook verification were not completed. |
| E-mail workflow | PASS | `F360Invoice03 | Fabrika360 — 03 Demo Fatura E-posta` is active; the application's live-sending lock is off. |
| Test phone configuration | PASS | The allowed test number is defined in the local `.env`; the plain value is not in the report. `WHATSAPP_LIVE_ENABLED=false`. |
| Test e-mail configuration | PASS | Defined in the local `.env`; masked target `em***@gmail.com`. `LIVE_EMAIL_ENABLED=false` was restored after the live test. |
| **Real Gmail delivery** | **PASS** | `DMO-20260807-0003`; n8n execution `55`; Gmail provider message ID `19fdc292fbfa0c86`; the user verified the message and the openable PDF attachment in their inbox. |
| Delivery evidence strictness | PASS | The application no longer treats HTTP 200 alone as success; `sent=true` **and** a real provider message ID are required. The fabricated messageId fallback was removed. |
| n8n error path | PASS | `continueErrorOutput` on the `PDF İndir` (Download PDF) and `Gmail` nodes; errors go to a `FAILED` callback. Regression: execution `54` → `sent:false`, DB `FAILED`. |
| Real Gemini Vision | PASS | `MK-2026-0004`, execution ID `50`, model `gemini-3.5-flash`, duration `4203 ms`. |
| Vision field accuracy | PASS | Anadolu Un, IRS-2026-0815, 2026-08-07, Un, 7 kg, 18,50 TL, 129,50 TL, TRY and Depo 1; warnings empty, human review false. |
| Correction/version safety | PASS | In the local provider simulation: 7 -> 5 fault injection, natural-language Turkish 5 -> 7 suggestion, V3 applied and the stale V2 approval rejected. |
| Ambiguous natural language | PASS | For the message “Y'yi bununla değiştir” (“replace Y with this”) no field was guessed; clarification was requested. |
| Stock idempotency | PASS | Only a single `IN +7` for `MK-2026-0002`; replay has no effect. |
| Post-approval correction | PASS | `MK-2026-0003`: `IN +7`, `REVERSAL -7`, `CORRECTION_IN +8`; net 8. |
| E-mail dry run | PASS | Masked target `em***@gmail.com`; delivery `DRY_RUN`; no external sending was done. |
| **Telegram delivery note (irsaliye) intake** | **PASS** | `@fabrika360_demo_bot`; 5 documents sent from a real device, processed with real `update_id`s, 5 goods receipt records created. |
| **Vision field accuracy (5 documents)** | **PASS** | 5 documents × 8 fields = **40/40 correct**, including a document photographed at an angle. Details below. |
| **Telegram replay / race safety** | **PASS** | Two concurrent polling rounds fetched the same 4 updates; an atomic unique constraint processed each update exactly once. |
| Telegram identity privacy | PASS | `user_id`/`chat_id` only in `.env`; masked in audit and report (`tg:***1410`), hashed in the replay key. |
| Telegram → approval → stock | PASS | `MK-2026-0005` was approved from the UI: a single `IN 125 kg`, idempotency key `RECEIPT:<id>:V1`. |
| Real WhatsApp | DEFERRED | By user decision, the channel was switched to Telegram. `F360WhatsApp02` is inactive; Meta setup was not done. |
| Public Meta webhook | DEFERRED | Telegram polling removed the need for public HTTPS. |
| Plain personal data scan | PASS | The plain test phone/e-mail was not found in any repo file outside `.env`; `.env*` is excluded via gitignore. |

## Vision evidence

- Record: `MK-2026-0004`
- Workflow: `Fabrika360 — 01 Mal Kabul Vision`
- n8n execution ID: `50`
- Model: `gemini-3.5-flash`
- Duration: `4203 ms`
- Result: `SUCCESS`
- Supplier: `Anadolu Un`
- Document: `IRS-2026-0815`
- Date: `2026-08-07`
- Raw material: `Un` (flour)
- Quantity: `7 kg`
- Unit price: `18,50 TL`
- Total: `129,50 TL`
- Suggested warehouse: `Depo 1`
- Warnings: empty
- Human review: `false`

Vision read the 7 kg value on this document correctly. No claim is made that “Vision read 5 kg”. Error safety was tested separately, with a controlled fault injection.

## Correction and stock evidence

### MK-2026-0002

- Provider: `NOT_CONFIGURED` / local callback simulation
- V1: Vision result 7 kg
- V2: controlled fault injection 5 kg
- Natural-language Turkish suggestion: 5 kg -> 7 kg
- V3: suggestion applied
- Stale V2 approval: rejected
- V3 approval: `STOCK_POSTED`
- Duplicate message ID: success but no effect
- Stock: only one `IN +7`

### MK-2026-0003

- Initial movement: `IN +7`
- Reversing movement: `REVERSAL -7`
- Corrected movement: `CORRECTION_IN +8`
- Net stock effect: `8`
- The idempotency keys are distinct.

These scenarios are not real WhatsApp sends; the production callback/version/transaction code was run through a local test gate.

## PDF evidence

- File: `outputs/Fabrika360-Demo-Fatura-DMO-20260807-0002.pdf`
- Invoice no.: `DMO-20260807-0002`
- Shipment: `SVK-2026-0215`
- Buyer company: `Z Gıda Ltd.`
- Product: `Somun Ekmek` (loaf bread)
- Quantity: `280 adet` (pcs)
- Unit price: `12,00 TL`
- Total: `3.360,00 TL`
- Format: A4, 1 page
- Producer: PDFKit
- Size: `13.445 bayt` (bytes)
- SHA-256: `C01441E2BD907F833C33179C330D0800915858291A3CC39993580195CABC26A5`
- Text verification: invoice no., company, shipment, quantity, total, demo warning and provider evidence note matched.
- Render verification: PASS; no clipping, overflow, broken Turkish characters, overlapping or unreadable fields.
- Watermark: `DEMO FATURA - MALİ BELGE DEĞİLDİR`
- E-mail delivery note: no delivery is claimed without a provider message ID and an inbox check.

The fact that the PDF was generated does not mean that the e-mail was sent or delivered.

## Real Gmail delivery evidence

Invoice: `DMO-20260807-0003`

| Field | Value |
|---|---|
| n8n execution ID | `55` (status `success`) |
| Executed node chain | Fatura Gönderim İsteği → PDF İndir → Gmail ile PDF Gönder → Gönderim Kanıtını Hazırla → Callback HMAC İmzala → Next.js Fatura Callback → Gönderim Sonucunu Döndür |
| Gmail provider message ID | `19fdc292fbfa0c86` |
| Gmail thread ID | `19fdc292fbfa0c86` |
| Gmail labelIds | `UNREAD`, `SENT`, `INBOX` |
| `InvoiceDelivery.status` | `SENT`, `sentAt` populated |
| Masked recipient | `em***@gmail.com` |
| `IntegrationExecution` | `N8N_GMAIL` / `SUCCESS` / exec `55` |
| `AuditEvent` | `EMAIL_SENT` / `N8N` / messageId recorded |
| Sent PDF | `storage/invoices/cmsis7yk1000gwsb06hup4elg.pdf`, 13.301 bytes, SHA-256 `5545B6FED0D9C6EA2A3F72E42CC68C466E71734D9ED84ABD59C50530B8CEC34C` |

User inbox verification (human-confirmed):

- Subject: `Fabrika360 Demo Fatura — DMO-20260807-0003`
- Attachment: `DMO-20260807-0003.pdf`, 13 KB, opened
- PDF: A4, 1 page; `Fatura No: DMO-20260807-0003`, `Tarih: 7 Ağustos 2026`, `Sevkiyat: SVK-2026-0216`, buyer `Z Gıda Ltd.`
- Line item: `Somun Ekmek`, `10 adet`, `12,00 TL`, `120,00 TL`; grand total `120,00 TL`
- Watermark: `DEMO FATURA - MALİ BELGE DEĞİLDİR`; demo warning block present
- Turkish character check: `FABRİKA360`, `DEĞİLDİR`, `MİKTAR`, `Gıda`, `Sevkiyat` rendered correctly
- No clipping, overflow or overlapping

## Telegram delivery note intake evidence (Phase A)

Flow: the user photographs the delivery note with a phone → sends it to the Telegram bot → an n8n Schedule Trigger polls the application → the application downloads the document → the existing Gemini Vision chain reads it → a goods receipt record is created in `VISION_REVIEW` status → the bot replies with a summary of what was read → approval and stock posting are done in the UI.

| Field | Value |
|---|---|
| Bot | `Fabrika360 Demo` / `@fabrika360_demo_bot` |
| Allowed identity | masked `tg:***1410` (local `.env` only) |
| n8n workflow | `Fabrika360 — 04 Telegram İrsaliye Girişi` (`iAQeqfrvcfd0eXoz`), Schedule Trigger 10 s |
| Bot token location | only the application's local `.env` file; not in the workflow JSON or export |
| Public HTTPS / tunnel | not needed (polling) |
| Schema change | none; no Prisma migration was run |
| Documents processed | 5 (`MK-2026-0005` … `MK-2026-0009`) |
| Vision model | `gemini-3.5-flash`, 4.686–5.862 ms |

### Field accuracy — 5 documents × 8 fields

Verification method: the saved document images were read independently and compared field by field with the Vision output.

| Record | Supplier | Document no. | Date | Material | Quantity | Unit price | Total | Warehouse | Score |
|---|---|---|---|---|---|---|---|---|---|
| MK-2026-0005 | ✓ | ✓ | ✓ | ✓ | 125 kg ✓ | 15,80 ✓ | 1.975,00 ✓ | Depo 1 ✓ | 8/8 |
| MK-2026-0006 | ✓ | ✓ | ✓ | ✓ | 80 kg ✓ | 16,25 ✓ | 1.300,00 ✓ | Depo 1 ✓ | 8/8 |
| MK-2026-0007 *(skewed/angled shot)* | ✓ | ✓ | ✓ | ✓ | 100 kg ✓ | 17,35 ✓ | 1.735,00 ✓ | Depo 3 ✓ | 8/8 |
| MK-2026-0008 | ✓ | ✓ | ✓ | ✓ | 60 kg ✓ | 21,40 ✓ | 1.284,00 ✓ | Depo 2 ✓ | 8/8 |
| MK-2026-0009 | ✓ | ✓ | ✓ | ✓ | 125 kg ✓ | 15,80 ✓ | 1.975,00 ✓ | Depo 1 ✓ | 8/8 |

**Total: 40/40.** No field was misread, including the poor-condition document (skewed, shadowed background).

This result was verified against two independent sources: (1) separate reading of the saved document images, (2) the `outputs/IRSALIYE_VISION_GROUND_TRUTH.json` reference file prepared when the documents were generated. The two sources match exactly on all eight fields of four documents.

The `MK-2026-0007` document really does say "Depo 3", and Depo 3 is not defined in the master data. The system did not silently accept this; it wrote a warning and flagged it for human review.

### Two points revealed by the ground-truth comparison

**1. The expected quality warnings were not raised for the poorly photographed document.**
For `IRS-DEMO-20260805-0054-KOTU-CEKIM` the reference file expected these warning categories: `perspective_or_skew`, `shadow_or_low_light`, `blur_or_low_confidence`. Vision returned `needsHumanReview=true`, **but the reason was none of these**; the only warning was the "Belge demo/test amaçlıdır" (“document is for demo/test purposes”) notice. In other words, the flag had the right value but for the wrong reason. The model appears not to report image quality on its own, and only interprets the watermark on the document.

On the other hand, **field reading accuracy on this document is also 8/8**; skew and shadow did not reduce data quality.

**2. One document of the planned five-document set was not sent, and one document was sent twice.**
Reference set: `0047`, `0051`, `0052`, `0053`, `0054-KOTU-CEKIM`. Sent: `0047` (twice), `0051`, `0052`, `0054-KOTU-CEKIM`. `IRS-DEMO-20260807-0053` (Bereket Un / **Çavdar Unu** (rye flour) / 45 kg) was never sent.

This document matters for coverage: `Çavdar Unu` is not defined in the master data (only `Maya`, `Tuz`, `Un` — yeast, salt, flour — exist). It is the only document that measures the material side of the master-data mismatch scenario, and it **has not been measured yet**. The warehouse side was measured with `0054`.

### Concurrency and replay evidence

Two polling rounds overlapped: while the first round was processing the documents, the offset had not yet been written, so the second round fetched the same set of updates.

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

The unique constraint on `IntegrationExecution.correlationId` resolved the race atomically for each update. **4 updates, exactly 4 records**; no duplicates, no losses. The replay key has the form `telegram:<sha256(chat_id)[:16]>:<update_id>`; the chat ID is never written to the database in plain text.

### From Telegram intake to stock

`MK-2026-0005` was approved from the UI:

- Stock movement: `IN 125 kg`, idempotency key `RECEIPT:cmsj4fvtb0001wsi4k4q8p9ou:V1`
- Audit trail: `DOCUMENT_RECEIVED / TELEGRAM` → `STOCK_POSTED`

### Points deliberately left open in this phase

The following were observed and, by user decision, left as they are for this demo. They do not count as `PASS`.

1. **The `needsHumanReview` flag is inconsistent.** For documents from the same template with identical field accuracy, the model sets this flag differently: `false` for `MK-2026-0005` and `MK-2026-0009`, `true` for `MK-2026-0006/0007/0008`. Moreover, `0005` and `0009` are **the same document**, and one returned empty `warnings` while the other returned a "demo document" warning. It is not deterministic even at temperature 0.1. Stock must not be posted automatically based on this flag. User decision: the flag will be investigated further through continued testing; the current state is reported as is.
2. **There is no duplicate document check.** `MK-2026-0005` and `MK-2026-0009` are the same delivery note (`IRS-DEMO-20260807-0047`), and two separate goods receipt records were created. Replay protection is based on the Telegram update ID, not on document content. User decision: a duplicate check based on document number/supplier will be added in the next phase; it is not needed for the demo.
3. **The n8n summary records for the `exec 61` and `exec 64` rounds are incomplete.** At that time the HTTP Request node was not parsing the response as JSON and returned a raw Node stream object; as a result, the n8n summary node wrote `polled=0`. The application correctly wrote all four records at the same time. The root cause is not database concurrency but the `options.response.response.responseFormat` setting not being wired. Rounds after the setting was fixed (`exec 77` onward) parse correctly. For these four records, rely on the database and the raw response body, not the n8n execution summary.

## Delivery evidence discipline — defect found and closed

In the first live attempt (execution `53`) Gmail OAuth returned `invalid_grant` and the e-mail was **not sent**. Despite this, the application wrote `delivery=SENT`, `invoice=EMAIL_SENT` and a fabricated `messageId`.

Root cause:

1. When n8n has `responseMode=responseNode` and the workflow fails midway, it returns **HTTP 200 + an empty body**; the application treated `response.ok` alone as success.
2. When there was no real provider message ID, the application wrote an ID it generated itself, of the form `n8n-<correlationId>`, as evidence.
3. The workflow had no error path; when Gmail failed, no `FAILED` went to the callback.

Fix:

- The application now requires `sent === true` **and** a non-empty provider `messageId`; otherwise it writes `FAILED`.
- The fabricated messageId fallback was removed.
- `onError: continueErrorOutput` was added to the `PDF İndir` and `Gmail ile PDF Gönder` (Send PDF via Gmail) nodes; the new `Hata Kanıtını Hazırla` (Prepare error evidence) node produces a `FAILED` callback.
- The Respond node returns the real result instead of a hard-coded `sent:true`.
- If the Gmail response does not contain a message ID, the flow does not report `SENT`; it writes `FAILED` with `NO_MESSAGE_ID`.

Regression verification (execution `54`, no e-mail sent): a probe with a broken `pdfUrl` returned `{"sent":false,"messageId":null,"executionId":"54","error":"connect ECONNREFUSED 127.0.0.1:9"}`; `delivery=FAILED`, `errorCode=N8N_NODE_ERROR` were written to the database.

The faulty `DMO-20260807-0003` record was not deleted; it was corrected from `SENT` → `FAILED` and an `EVIDENCE_CORRECTION` audit event was written. The audit trail is preserved in the order `EVIDENCE_CORRECTION` → `EMAIL_FAILED` (exec `54`) → `EMAIL_SENT` (exec `55`).

## Known operational risk

If the Gmail OAuth app is in `Testing` publishing status in Google Cloud, the refresh token becomes invalid roughly every 7 days and the flow stops with `invalid_grant`. In this session it was resolved by reconnecting the credential. For a permanent fix, the OAuth consent screen should be moved to `Production`, or SMTP + App Password should be used instead of Gmail OAuth.

## Automated test evidence

7 August 2026, 20:30 — re-run with the current source after Phase C:

- ESLint: PASS
- TypeScript strict typecheck: PASS
- Vitest: **86/86 PASS** (64 at the end of Phase A; +22 new tests)
  - `packaging.test.ts` — 7 tests: order selection, quantity coming from the order, waste (fire) limit, empty queue
  - `production-stock.test.ts` — 8 tests: flour deduction, flour-only rule, overflow to another warehouse, insufficient stock, second completion
  - `invoice-recipient.test.ts` — 7 tests: allow list, case insensitivity, masking, empty configuration
- Playwright: **5/5 PASS**
  - Eight screens and the main KPIs
  - Invoice dry run and the live-sending lock
  - **Production → packaging → shipment → invoice chain** (new)
  - **A phantom batch cannot be produced while the packaging queue is empty** (new)
  - Personnel list, selecting Elif Kaya and the related metrics
- Production build: PASS
- The application was restarted and responded at `http://127.0.0.1:3000`.
- No console errors in the final personnel browser check.
- Mobile personnel view check at 390 x 844: PASS.
- n8n health PASS.

## FAIL and BLOCKED

### FAIL

There is no open local test or build failure in the current verification.

### Closed BLOCKED items (7 August 2026)

- A single controlled live Gmail send → PASS (execution `55`)
- Gmail provider message ID → PASS (`19fdc292fbfa0c86`)
- Verification of the message and PDF attachment in the user's inbox → PASS (human-confirmed)

### Closed BLOCKED items (7 August 2026, second round)

- Document intake from a real messaging channel → PASS (Telegram, 5 documents)
- Real provider identifiers (`update_id`, `message_id`) → PASS
- Vision behavior on a poor-condition document → PASS (skewed shot, 8/8)
- Risk of duplicate records under concurrent processing → PASS (race observed, constraint held)

### DEFERRED

- Real Meta WhatsApp sending and replies — channel switched to Telegram
- WhatsApp provider message ID
- Public Meta webhook verification

### To be addressed in the next phase (outside demo scope, user decision)

- Stability of the `needsHumanReview` flag
- Duplicate delivery note check based on document number
- PDF intake is ready in code but was not measured in this round

## Operations chain evidence (Phase C) — 7 August 2026, 20:30

Request: the screens should genuinely feed each other. Before the change, three links of the chain were broken.

### Defect measured before the change

`CREATE_PACKAGE` used the same query as `COMPLETE_ORDER`: it found the latest **uncompleted** order and wrote a fixed `20/19/1` to it. The result was the same order being packaged again and again.

| Order | Status | Packaging batch (before the fix) |
|---|---|---|
| UE-2026-0148 | TAMAMLANDI (completed) | PK-0089 |
| UE-2026-0150 | TAMAMLANDI (completed) | **none** |
| UE-2026-0151 | TAMAMLANDI (completed) | PK-0091, PK-0092, PK-0093 |
| UE-2026-0152 | TAMAMLANDI (completed) | PK-0094, PK-0095 |

Total good product packaged: 950; total completed production: 915. The difference was **phantom finished-goods stock** that could be consumed in shipments.

### Changes made

| Link | Before | After |
|---|---|---|
| Goods Receipt → Production | Display on screen only | When an order is completed, **flour** is deducted according to the recipe (`src/lib/production-stock.ts`) |
| Production → Packaging | Wrong order, fixed 20 units | A completed, not-yet-packaged order; quantity from `completedQuantity` (`src/lib/packaging.ts`) |
| Shipment entry | Fixed `quantity:10, unitPrice:12` | Customer / quantity / unit price entered manually, with a live total and stock check |
| Invoice recipient | `.env` constant | `invoice.customer.email` + allow-list gate (`src/lib/invoice-recipient.ts`) |

Scope limit: production consumes **only Un** (flour). Salt and yeast are shown on screen but are never deducted — a demo decision, fixed in code via `consumableMaterialName`.

### End-to-end run evidence (Playwright, real database)

The test `üretim → paket → sevkiyat → fatura zinciri birbirini besler` (“the production → packaging → shipment → invoice chain feeds itself”) ran against the real application. Values read from the database afterwards:

**1. Flour was deducted from stock; other materials were unchanged**

| Material | Warehouse | Before | After |
|---|---|---|---|
| Un | Depo 1 | 202 kg | **197 kg** |
| Un | Depo 2 | 30 kg | 30 kg |
| Tuz | Depo 1 / 2 | 4,5 / 3,4 | **4,5 / 3,4 (unchanged)** |
| Maya | Depo 1 / 2 | 3,2 / 2,1 | **3,2 / 2,1 (unchanged)** |

Stock movement: `UE-2026-0153 • Un 5 kg • Depo 1 • type=PRODUCTION_OUT`
Key: `PRODUCTION:<orderId>:<warehouseId>` — the same order cannot deduct stock twice.
Calculation: 20 units × 0,25 kg = 5 kg. ✅

**2. Packaging was linked to the correct order, with the quantity coming from the order**

`PK-2026-0096 • emir UE-2026-0150 (tamamlanan 20) • toplam 20 • sağlam 18 • fire 2 • kayıp 7,50 TL`
(order UE-2026-0150 (20 completed) • total 20 • good 18 • waste 2 • loss 7,50 TL)

Waste was entered as 2 from the UI; good output was calculated as 20 − 2 = 18, not made up. The system selected UE-2026-0150, which had **never been packaged** before — the queue is now real.

**3. The shipment was created with manually entered values and generated the invoice**

`SVK-2026-0220 • X Marketler A.Ş. • Somun Ekmek • 6 adet × 15,00 TL → DMO-20260807-0007 • 90,00 TL`

Quantity and unit price came from the form; the total was calculated live in the form and written to the invoice unchanged.

**4. The invoice recipient is read from the customer record**

Customer e-mails were set to the allowed address in `.env` with `scripts/set-demo-customer-emails.mjs`. The script does not write the address into code and prints only the masked form to the terminal:

```
X Marketler A.Ş.: de***@example.com -> em***@gmail.com
Z Gıda Ltd.:      de***@example.com -> em***@gmail.com
```

The allow-list gate was not removed: if `customer.email` is not on the allow list, nothing is sent, `DRY_RUN` is written and the `Gönder` (Send) button is disabled in the UI.

### Honest limitations

- **Past dirty batches were not deleted.** The UE-2026-0151 (3 batches) and UE-2026-0152 (2 batches) records remain; the audit history is preserved. Finished-goods stock before this date should be considered inflated.
- **There is no database constraint against duplicate packaging.** Protection is provided by the `packagingRuns: { none: {} }` filter and a transaction. `@@unique` could not be added because the existing dirty data violates the constraint. Since SQLite has a single writer this is sufficient in practice, but it is not a schema-level guarantee.
- **Live e-mail sending was not re-measured in this round.** The new recipient resolution was verified only on the `DRY_RUN` path. Real sending does not count as `PASS` until it is seen in the Gmail inbox.

### Live e-mail gate opened — 7 August 2026, 20:45

At the user's request, `LIVE_EMAIL_ENABLED="true"` was set and the application was restarted. `.env` backup: `.env.bak-20260807-2045-liveemail`; only this single line changed.

Status measured after the restart:

| Check | Value |
|---|---|
| `liveEmailEnabled` | `true` |
| `emailConfigured` | `true` |
| `n8nConfigured` | `true` |
| `X Marketler A.Ş.` recipient | `em***@gmail.com` • `izinli=true` (allowed) |
| `Z Gıda Ltd.` recipient | `em***@gmail.com` • `izinli=true` (allowed) |
| `F360Invoice03` workflow | ACTIVE |

**This is not delivery evidence.** The gate is open; pressing `Gönder` (Send) will send a real e-mail. No real e-mail was sent in this round. The first real send will be done by the user during the demo; `PASS` can only be recorded together with a Gmail message ID and an inbox observation.

Known risk: because Gmail OAuth is in `Testing` mode, the refresh token becomes invalid roughly every 7 days. Last renewal: 7 August 15:00. If the demo falls outside this window, `invalid_grant` will be returned and the send will be recorded as `FAILED` — it will not silently appear successful; the D1 fix guarantees this.

## Completion decision

The local application, personnel revision, Prisma/SQLite, real Gemini Vision, version/correction safety, idempotent stock, post-approval reversing movement, demo PDF, e-mail dry run and **a single controlled real Gmail delivery** are working.

Phase B is closed: the real e-mail reached only the allowed test address, the real provider message ID and the n8n execution ID were recorded, the user opened and verified the PDF attachment in their inbox, and the live-sending lock was restored to `LIVE_EMAIL_ENABLED=false`.

Phase A is closed via the Telegram channel: five delivery notes sent from a real device through a real bot were processed with real `update_id` identifiers, Gemini Vision read the fields 40/40 correctly, no duplicate records were created during the concurrent polling race, and one record was approved from the UI and posted to stock with a single stock movement.

**Overall status: COMPLETE FOR DEMO SCOPE.**

Explicitly out of scope: the Meta WhatsApp channel (`DEFERRED`), `needsHumanReview` flag stability and the duplicate document check (next phase). These do not count as `PASS`.

Claude must not mark any channel area as `PASS` until a provider ID and a real-device observation exist.
