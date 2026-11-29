import { expect, test } from "@playwright/test";

test("sekiz ekran açılır ve ana KPI verileri görünür", async ({ page }) => {
  await page.goto("/mal-kabul");
  await expect(page.getByRole("heading", { name: "Mal Kabul" })).toBeVisible();
  await expect(page.getByText(/MK-2026-\d{4}/).first()).toBeVisible();

  const sections = [
    ["Üretim", "/uretim"],
    ["Paket", "/paket"],
    ["Sevkiyat", "/sevkiyat"],
    ["Faturalandırma", "/faturalandirma"],
    ["Mali Ekran", "/mali"],
    ["Personel", "/personel"],
    ["Verimlilik", "/verimlilik"],
  ] as const;

  for (const [label, path] of sections) {
    await page.getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.locator("main h1")).toBeVisible();
  }
});

test("fatura dry-run PDF üretir ve canlı gönderim kilidini korur", async ({ page }) => {
  await page.goto("/faturalandirma");
  const send = page.getByRole("button", { name: "Gönder" }).first();
  await send.click();
  await expect(page.getByText(/dry-run|PDF üretildi|canlı e-posta/i).first()).toBeVisible({ timeout: 20_000 });
});

test("üretim → paket → sevkiyat → fatura zinciri birbirini besler", async ({ page }) => {
  const toast = page.locator(".toast");

  await page.goto("/uretim");
  await page.getByRole("button", { name: "20 adet planla" }).click();
  await expect(toast).toContainText(/planlandı/);

  await page.getByRole("button", { name: "Son emri tamamla" }).click();
  // Tamamlanan emir reçeteye göre un düşer; mesaj bunun kanıtını taşır.
  await expect(toast).toContainText(/tamamlandı .* kg Un düşüldü/, { timeout: 15_000 });

  await page.getByRole("link", { name: "Paket" }).click();
  const packButton = page.getByRole("button", { name: "Tamamlanan emri paketle" });
  await expect(packButton).toBeEnabled();
  await page.getByLabel("Fire adedi").fill("2");
  await packButton.click();
  // Paket miktarı sabit değil, tamamlanan emirden gelir: 20 - 2 fire = 18 sağlam.
  await expect(toast).toContainText(/paketlendi .* 18 sağlam ürün/, { timeout: 15_000 });

  await page.getByRole("link", { name: "Sevkiyat" }).click();
  await page.getByLabel("Sevkiyat miktarı").fill("6");
  await page.getByLabel("Birim fiyat").fill("15");
  // 6 adet × 15 TL toplamı formda canlı hesaplanır.
  await expect(page.locator(".form-total strong")).toContainText("90");
  await page.getByRole("button", { name: "Sevkiyat oluştur ve fatura kes" }).click();
  await expect(toast).toContainText(/SVK-\d{4}-\d{4} oluşturuldu .* DMO-\d{8}-\d{4} kesildi/, { timeout: 15_000 });

  await page.getByRole("link", { name: "Faturalandırma" }).click();
  await expect(page.locator("tbody tr").first()).toContainText("6 ×");
});

test("paketleme kuyruğu boşken hayali parti üretilemez", async ({ page }) => {
  await page.goto("/paket");
  const packButton = page.getByRole("button", { name: /Tamamlanan emri paketle|Paketlenecek emir yok/ });
  const label = await packButton.textContent();
  if (label?.includes("Paketlenecek emir yok")) {
    await expect(packButton).toBeDisabled();
    await expect(page.getByText("Üretim ekranından bir emri tamamlayın")).toBeVisible();
  } else {
    await expect(page.getByText(/Sıradaki: UE-\d{4}-\d{4}/)).toBeVisible();
  }
});

test("personel listesi seçili personele bağlı detay ve metrikleri gösterir", async ({ page }) => {
  await page.goto("/personel");

  const personnelList = page.getByRole("tablist", { name: "Personel listesi" });
  await expect(personnelList).toBeVisible();
  await expect(personnelList.getByRole("tab")).toHaveCount(5);

  await personnelList.getByRole("tab", { name: /Elif Kaya/ }).click();
  await expect(personnelList.getByRole("tab", { name: /Elif Kaya/ })).toHaveAttribute("aria-selected", "true");

  const detailPanel = page.getByRole("tabpanel");
  await expect(detailPanel.getByRole("heading", { name: "Elif Kaya" })).toBeVisible();
  await expect(detailPanel.getByText("Kalan izin", { exact: true })).toBeVisible();
  await expect(detailPanel.getByText("Üretkenlik", { exact: true }).first()).toBeVisible();
  await expect(detailPanel.getByText("Performans", { exact: true }).first()).toBeVisible();
  await expect(detailPanel.getByText("Mola", { exact: true })).toBeVisible();
  await expect(detailPanel.getByText("Çalışılmayan süre", { exact: true })).toBeVisible();
});
