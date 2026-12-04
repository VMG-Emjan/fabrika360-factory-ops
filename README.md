# Fabrika360 Integrated Demo

> 🇹🇷 **Türkçe sürüm:** Bu projenin Türkçe belgeli hâli [Releases → Türkçe sürüm](https://github.com/VMG-Emjan/erp-fabrika360/releases/tag/turkce) altında. *(A Turkish-language edition is available under Releases.)*

Fabrika360 is a Turkish-language prototype that combines goods receipt (mal kabul), production, packaging, shipment, demo invoicing, financial overview, personnel and productivity screens in a single Next.js application.

## Current status

- Eight screens and clickable demo flows are ready.
- Persistent demo data is stored with Prisma + SQLite.
- Document photos are sent to Gemini Vision through a real n8n workflow.
- Exact and natural-language Turkish corrections, version checking, replay protection and idempotent stock movements are implemented.
- In post-approval corrections the original movement is preserved; the reversing movement and the corrected movement are recorded separately.
- A Turkish, watermarked demo PDF is generated from a shipment with PDFKit.
- The n8n Gmail workflow is ready; real sending is disabled by default for safety reasons.
- Because there are no Meta WhatsApp credentials, the WhatsApp workflow is set up as a template but is inactive.

No real external integration results are claimed. For the current evidence matrix, see [docs/INTEGRATION_EVIDENCE.md](docs/INTEGRATION_EVIDENCE.md).

## Quick start

```powershell
npm install
npm run db:generate
npx prisma migrate deploy
npm run db:seed
npm run dev
```

Application: `http://127.0.0.1:3000/mal-kabul`

Copy `.env.example` to `.env`. Do not commit real secrets to the repo. `LIVE_EMAIL_ENABLED=false` and `ALLOW_LOCAL_TEST_CALLBACKS=false` are the safe defaults.

## Tests

```powershell
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
```

## Integration files

- `n8n/workflows/01-mal-kabul-vision.json`
- `n8n/workflows/02-whatsapp-onay-duzeltme.json`
- `n8n/workflows/03-demo-fatura-email.json`
- `docs/INTEGRATION_SETUP.md`
- `docs/INTEGRATION_EVIDENCE.md`

Every PDF carries the **DEMO FATURA — MALİ BELGE DEĞİLDİR** (DEMO INVOICE — NOT A FISCAL DOCUMENT) watermark. This application does not produce legally valid e-Fatura/e-Arşiv (Turkish e-invoice/e-archive) documents.
