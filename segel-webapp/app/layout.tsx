import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { LangProvider } from "@/lib/i18n/LangProvider";
import { AuthGuard } from "@/lib/auth/AuthGuard";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Segel — سجل | Unified Health Record",
  description: "سجلك الطبي في مكان واحد — Your medical record in one place",
  manifest: "/manifest.json",
  icons: {
    icon: "/segel-logo.jpg",
    apple: "/segel-logo.jpg",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Segel",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0d6e6e",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${geistSans.variable} h-full antialiased`}>
      <body suppressHydrationWarning className="min-h-full bg-background">
        <LangProvider>
          <AuthGuard>{children}</AuthGuard>
        </LangProvider>
      </body>
    </html>
  );
}

