# Fabrika360 Integration Setup

## 1. Local application

Requirements:

- Node.js 20.9 or later
- A running n8n 2.x
- Local SQLite access for Prisma
- A UTF-8 text file outside the repo containing the Gemini API key

Setup:

```powershell
Copy-Item -LiteralPath .env.example -Destination .env
npm install
npm run db:generate
npx prisma migrate deploy
npm run db:seed
npm run dev
```

Important variables:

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

`ALLOW_LOCAL_TEST_CALLBACKS=true` must only be used for local demo testing. In an internet-facing environment it must be `false`.

## 2. Importing the n8n workflows

Before changing existing n8n data, back up `/home/node/.n8n`, `database.sqlite` and the workflow exports. Then import the three JSON files into n8n.

Workflows:

1. `Fabrika360 — 01 Mal Kabul Vision`
2. `Fabrika360 — 02 WhatsApp Onay ve Düzeltme`
3. `Fabrika360 — 03 Demo Fatura E-posta`

Credentials to create in the n8n credential store:

- `Fabrika360 Internal API`: Header Auth; header name `x-fabrika360-service-secret`, value identical to `N8N_SERVICE_SECRET`.
- `Fabrika360 Callback HMAC`: Crypto credential; HMAC secret value identical to `CALLBACK_HMAC_SECRET`.
- `Fabrika360 Meta WhatsApp`: WhatsApp Business Cloud sending credential.
- `Fabrika360 Meta WhatsApp Trigger`: trigger credential containing the Meta app ID/secret.
- A Gmail OAuth or SMTP credential. The demo setup uses the existing Gmail OAuth credential.

Secret values are not written into the workflow JSON. Next.js internal addresses are called from inside the n8n container only via `http://host.docker.internal:3000`.

## 3. Vision

Publish the `01-mal-kabul-vision.json` workflow. The webhook uses Header Auth. The application sends the image as base64 to n8n, and n8n sends it to the credential-protected internal endpoint. The Gemini key is read only on the Next.js server, from a file outside the repo.

Accepted files:

- JPEG, PNG, WEBP
- At most 8 MB
- The MIME type must match the file's magic-byte signature

The Vision result is validated with Zod and does not create stock directly.

## 4. Meta WhatsApp Cloud

In the n8n UI, replace the two placeholder credential IDs in `02-whatsapp-onay-duzeltme.json` with real Meta credentials, and update the `META_PHONE_NUMBER_ID` field with the ID of the test number.

Then:

1. Set `WHATSAPP_ALLOWED_PHONE` to the approver's number only, including the country code.
2. Do not set `WHATSAPP_LIVE_ENABLED` to `true` until the Meta credential, the sender Phone Number ID and webhook verification are complete.
3. Prepare a public HTTPS webhook.
4. Complete the Meta app webhook verification.
5. Publish the workflow.
6. Send the first message to the test number only.

Cloudflare Quick Tunnel is for demos only. The reverse proxy must expose only the required webhook paths; `/rest`, `/signin`, `/home` and the n8n editor must not be exposed to the internet.

If the WhatsApp Web fallback is used, a separate test account and a session folder outside the repo are mandatory. The fallback is not set up in this delivery.

## 5. Demo invoice e-mail

Safe order:

1. Run a dry run while `DEMO_RECIPIENT_EMAIL` is empty and `LIVE_EMAIL_ENABLED=false`.
2. Open the generated PDF and check the watermark and Turkish characters.
3. Set `DEMO_RECIPIENT_EMAIL` only to the user's own address that they have verified.
4. Set `LIVE_EMAIL_ENABLED=true`.
5. Send a single invoice.
6. Verify the n8n execution ID and the Gmail message ID in the database.
7. Have the user separately verify the attachment in their inbox.

The client cannot send a recipient address; the address is taken only from the server environment variable. An invoice that is `SENT` is not automatically resent.

## 6. HMAC callback format

Signature input:

```text
<unix_timestamp_seconds>.<raw_json_body>
```

The algorithm is `HMAC-SHA256` and the output is hex. Headers:

```text
x-fabrika360-timestamp
x-fabrika360-signature
```

Timestamps older than five minutes are rejected. If the same provider message ID arrives again, the request returns success but has no effect.
