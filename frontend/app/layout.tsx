import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TriageAI — Triagem Inteligente de E-mails",
  description:
    "Classifique e-mails de suporte automaticamente com IA. Priorize urgências, sugira respostas e responda mais rápido.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body suppressHydrationWarning className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
