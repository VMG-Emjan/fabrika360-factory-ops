import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const directory = () => path.join(process.cwd(), "storage", "telegram");
const offsetFile = () => path.join(directory(), "offset.json");

/**
 * Son işlenen `update_id`. Kalıcı tutulur; uygulama yeniden başladığında eski
 * update'ler ikinci kez çekilmez. İkinci savunma hattı, intake içindeki replay
 * kısıtıdır — offset kaybolsa bile veri ikinci kez yazılmaz.
 */
export async function readOffset(): Promise<number> {
  try {
    const raw = await readFile(offsetFile(), "utf8");
    const parsed = JSON.parse(raw) as { offset?: unknown };
    return typeof parsed.offset === "number" && Number.isFinite(parsed.offset) ? parsed.offset : 0;
  } catch {
    return 0;
  }
}

export async function writeOffset(offset: number) {
  await mkdir(directory(), { recursive: true });
  await writeFile(offsetFile(), JSON.stringify({ offset, updatedAt: new Date().toISOString() }, null, 2), "utf8");
}
