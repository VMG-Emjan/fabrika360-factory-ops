import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fabrika360 | Üretim Operasyon Platformu",
  description: "Mal kabulden faturaya uçtan uca fabrika yönetim demosu",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
