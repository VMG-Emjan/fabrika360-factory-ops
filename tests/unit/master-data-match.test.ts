import { describe, expect, it } from "vitest";
import { findMasterDataMatch } from "@/lib/vision-run";

const malzemeler = ["Maya", "Tuz", "Un"];
const depolar = ["Depo 1", "Depo 2"];

describe("ana veri eşleştirme", () => {
  it("birebir adı eşleştirir", () => {
    expect(findMasterDataMatch(malzemeler, "Un")).toBe("Un");
    expect(findMasterDataMatch(depolar, "Depo 1")).toBe("Depo 1");
  });

  it("irsaliyedeki uzun adın içinden ana veri adını bulur", () => {
    // Gerçek olay: irsaliyede "Ekmeklik Buğday Unu" yazıyordu, ana veride yalnız "Un" vardı.
    expect(findMasterDataMatch(malzemeler, "Ekmeklik Buğday Unu")).toBe("Un");
  });

  it("büyük/küçük harf farkını Türkçe kurallarıyla yutar", () => {
    expect(findMasterDataMatch(malzemeler, "TUZ")).toBe("Tuz");
    expect(findMasterDataMatch(malzemeler, "  maya  ")).toBe("Maya");
  });

  it("kısa ana veri adını rastgele alt dizeye eşleştirmez", () => {
    // "Un" iki karakter; ters yön uygulanmaz, yoksa "Bulunmayan Ürün" de eşleşirdi.
    expect(findMasterDataMatch(["Un"], "Bulunmayan Ürün")).toBeNull();
  });

  it("eşleşme yoksa null döner, tahmin yürütmez", () => {
    expect(findMasterDataMatch(malzemeler, "Zeytinyağı")).toBeNull();
    expect(findMasterDataMatch(depolar, "Soğuk Hava Deposu")).toBeNull();
  });

  it("okunamayan alanda null döner", () => {
    expect(findMasterDataMatch(malzemeler, null)).toBeNull();
    expect(findMasterDataMatch(malzemeler, undefined)).toBeNull();
  });
});
