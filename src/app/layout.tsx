import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JunkAi",
  description: "Shared AI answer bank for student coding help",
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
