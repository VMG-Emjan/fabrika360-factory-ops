import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { completeProductionOrder } from "@/lib/production-stock";
import { PackagingError, packageCompletedOrder } from "@/lib/packaging";

const schema = z.object({
  action: z.enum(["CREATE_ORDER", "COMPLETE_ORDER", "CREATE_PACKAGE"]),
  wasteOutput: z.number().int().min(0).max(100000).default(0),
});

export async function POST(request: Request) {
  try {
    const input = schema.parse(await request.json());

    if (input.action === "CREATE_ORDER") {
      const machine = await prisma.machine.findUniqueOrThrow({ where: { name: "Makine X" } });
      const code = `UE-${new Date().getFullYear()}-${String((await prisma.productionOrder.count()) + 149).padStart(4, "0")}`;
      const order = await prisma.productionOrder.create({ data: { code, productName: "Somun Ekmek", targetQuantity: 20, status: "PLANLANDI", machineId: machine.id, employeeName: "Ahmet Yılmaz" } });
      return Response.json({ order, replyText: `${order.code} planlandı • ${order.targetQuantity} adet` }, { status: 201 });
    }

    if (input.action === "COMPLETE_ORDER") {
      const pending = await prisma.productionOrder.findFirst({ where: { status: { not: "TAMAMLANDI" } }, orderBy: { createdAt: "desc" } });
      if (!pending) return Response.json({ error: "Aktif üretim emri bulunamadı." }, { status: 404 });
      const { order, consumption } = await completeProductionOrder(pending.id);
      const consumedText = consumption ? ` • ${consumption.requiredQuantity} ${consumption.unit} ${consumption.materialName} düşüldü` : "";
      return Response.json({ order, consumption, replyText: `${order.code} tamamlandı${consumedText}` });
    }

    const { run, orderCode } = await packageCompletedOrder({ wasteOutput: input.wasteOutput });
    return Response.json({ run, orderCode, replyText: `${run.code} paketlendi • ${orderCode} kaynaklı ${run.goodOutput} sağlam ürün` }, { status: 201 });
  } catch (error) {
    if (error instanceof PackagingError) return Response.json({ error: error.message }, { status: error.status });
    return Response.json({ error: error instanceof Error ? error.message : "Demo işlemi başarısız." }, { status: 422 });
  }
}
