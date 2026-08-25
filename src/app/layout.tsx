import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kwellix — Instant AI Context Recycler",
  description: "Universal AI Context Recycling Network & Instant Memory Layer",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-paper font-sans text-ink">
        {children}
      </body>
    </html>
  );
}
