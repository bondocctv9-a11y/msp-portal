import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MSP Portal CCTV-SPPG",
  description:
    "Managed Service Provider Portal Monitoring Armada & Telemetri CCTV-SPPG (Kepka BGN No. 63573/2026)",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        {children}
      </body>
    </html>
  );
}
