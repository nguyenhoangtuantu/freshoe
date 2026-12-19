import CatalogProvider from "@/components/layout/CatalogProvider";
// web/src/app/layout.tsx
// Port từ client/index.html + client/src/App.vue
import type { Metadata } from "next";
import { Be_Vietnam_Pro, JetBrains_Mono, Playfair_Display } from "next/font/google";
import "./globals.css";

import GlobalBanner from "@/components/layout/GlobalBanner";
import AppHeader from "@/components/layout/AppHeader";
import AppFooter from "@/components/layout/AppFooter";
import ToastContainer from "@/components/ui/ToastContainer";
import AuthProvider from "@/components/layout/AuthProvider";

// Thay cho <link> Google Fonts trong index.html — next/font tự self-host,
// không còn render-blocking request sang fonts.googleapis.com.
const sans = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["300", "400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-sans",
  display: "swap",
});

const serif = Playfair_Display({
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "FreshShoe: Comfortable, Sustainable Shoes",
  description: "Comfortable, sustainable shoes made from natural materials.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${serif.variable} ${mono.variable}`}
    >
      <body>
        <AuthProvider>
          <div className="flex min-h-screen flex-col">
            <GlobalBanner />
            <AppHeader />
            <main className="flex-1">
              <CatalogProvider>{children}</CatalogProvider>
            </main>
            <AppFooter />
            <ToastContainer />
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
