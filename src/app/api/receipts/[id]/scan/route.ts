import { runVisionForReceipt, VisionRunError } from "@/lib/vision-run";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  try {
    const { receipt, extraction, source, correlationId, executionId, model } = await runVisionForReceipt(id);
    return Response.json({ receipt, extraction, source, correlationId, executionId, model });
  } catch (error) {
    if (error instanceof VisionRunError) {
      return Response.json({ error: error.message, correlationId: error.correlationId }, { status: error.status });
    }
    throw error;
  }
}
