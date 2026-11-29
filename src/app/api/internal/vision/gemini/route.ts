import { analyzeDocumentWithGemini } from "@/lib/gemini";
import { isIntegrationAuthorized } from "@/lib/integration-auth";
import { z } from "zod";

const requestSchema = z.object({ dataBase64: z.string().min(1), mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]) });

export async function POST(request: Request) {
  const raw = await request.text();
  if (!isIntegrationAuthorized(request, raw)) return Response.json({ error: "Yetkisiz entegrasyon isteği." }, { status: 401 });
  try {
    const input = requestSchema.parse(JSON.parse(raw));
    const startedAt = Date.now();
    const result = await analyzeDocumentWithGemini(input.dataBase64, input.mimeType);
    return Response.json({ ...result, durationMs: Date.now() - startedAt });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Vision işlemi başarısız." }, { status: 422 });
  }
}
