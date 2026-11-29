import { verifySignedPayload } from "@/lib/security";

export function isIntegrationAuthorized(request: Request, body: string) {
  const serviceSecret = process.env.N8N_SERVICE_SECRET || "";
  const directSecret = request.headers.get("x-fabrika360-service-secret");
  if (serviceSecret && directSecret === serviceSecret) return true;
  const hmacSecret = process.env.CALLBACK_HMAC_SECRET || "";
  return Boolean(hmacSecret && verifySignedPayload(body, request.headers.get("x-fabrika360-timestamp"), request.headers.get("x-fabrika360-signature"), hmacSecret));
}
