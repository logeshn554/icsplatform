import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NexaAssist — Enterprise Customer Success Platform",
  description:
    "AI-native omnichannel customer success platform powered by Gemini, fast classification, RAG, voice, and secure human escalation.",
  keywords: ["customer success", "AI support", "omnichannel", "Gemini", "voice AI"],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="min-h-full flex flex-col" style={{ position: "relative", zIndex: 1 }}>
        {children}
      </body>
    </html>
  );
}
