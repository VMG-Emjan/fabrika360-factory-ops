import { notFound } from "next/navigation";
import { DashboardApp } from "@/components/dashboard-app";
import { getDashboardData } from "@/lib/dashboard";

export const dynamic = "force-dynamic";

const sections = ["mal-kabul", "uretim", "paket", "sevkiyat", "faturalandirma", "mali", "personel", "verimlilik"] as const;
export type Section = (typeof sections)[number];

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!sections.includes(section as Section)) notFound();
  const data = await getDashboardData();
  return <DashboardApp initialData={data} section={section as Section} />;
}
