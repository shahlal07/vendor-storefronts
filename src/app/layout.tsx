import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import { Suspense } from "react";
import "./globals.css";
import { CartProvider } from "@/lib/cart-context";
import { CompareProvider } from "@/lib/compare-context";
import { ToastProvider } from "@/lib/toast-context";
import { getSiteChrome } from "@/lib/queries/site";
import { getSiteContent, DEFAULT_SITE_CONTENT } from "@/lib/queries/site-content";
import type { SiteContent } from "@/lib/queries/site-content";
import { SITE_URL } from "@/lib/site-url";
import { Navbar } from "@/components/navbar";
import { ConditionalFooter } from "@/components/conditional-footer";
import { CartSidebar } from "@/components/cart-sidebar";
import { MobileTabBar } from "@/components/mobile-tab-bar";
import { MainContent } from "@/components/main-content";
import { WhatsAppButton } from "@/components/whatsapp-button";
import { CompareBar } from "@/components/compare-bar";
import { BackToTopButton } from "@/components/back-to-top-button";
import { AIChatWidget } from "@/components/ai-chat-widget";
import { FloatingCartFab } from "@/components/floating-cart-fab";
import { NavigationLoadingOverlay } from "@/components/navigation-loading-overlay";
import { ReferralCapture } from "@/components/referral-capture";
import { VisitorIntelligence } from "@/components/visitor-intelligence";

const inter = localFont({
  src: "../fonts/inter-normal-260c81a4.woff2",
  variable: "--font-inter",
  weight: "300 700",
  display: "swap",
});

const cormorantGaramond = localFont({
  src: [
    { path: "../fonts/cormorant-garamond-normal-c47ff128.woff2", weight: "400 700", style: "normal" },
    { path: "../fonts/cormorant-garamond-italic-aa6bdaf5.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-cormorant",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export async function generateMetadata(): Promise<Metadata> {
  const { siteMeta, brand } = await getSiteContent();
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: siteMeta.defaultTitle, template: siteMeta.titleTemplate },
    description: siteMeta.defaultDescription,
    applicationName: brand.logoText,
    openGraph: {
      type: "website",
      siteName: brand.logoText,
      title: siteMeta.defaultTitle,
      description: siteMeta.defaultDescription,
      locale: "en_PK",
      images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: siteMeta.defaultTitle }],
    },
    twitter: { card: "summary_large_image", title: siteMeta.defaultTitle, description: siteMeta.defaultDescription },
  };
}

function contrastTextFor(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return luminance > 0.5 ? "#1a1a1a" : "#ffffff";
}

function brandColorsStyle(colors: SiteContent["brandColors"]): string {
  const HEX = /^#[0-9a-f]{6}$/i;
  const d = DEFAULT_SITE_CONTENT.brandColors;
  const safe = (value: string, fallback: string) => (HEX.test(value) ? value : fallback);
  const accent = safe(colors.accent, d.accent);
  return `:root{--color-mango-orange:${safe(colors.primary, d.primary)};--color-mango-deep:${safe(colors.primaryDeep, d.primaryDeep)};--color-orchard-green:${safe(colors.secondary, d.secondary)};--color-orchard-light:${safe(colors.secondaryLight, d.secondaryLight)};--color-golden:${accent};--color-golden-contrast:${contrastTextFor(accent)};}`;
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [{ vendor, settings }, content] = await Promise.all([getSiteChrome(), getSiteContent()]);
  return (
    <html lang="en" className={`${inter.variable} ${cormorantGaramond.variable}`} suppressHydrationWarning>
      <body className="min-h-full flex flex-col font-sans bg-cream text-ink antialiased">
        <style>{brandColorsStyle(content.brandColors)}</style>
        <Script id="theme-init" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: `(function(){try{var t=localStorage.getItem('od_theme');if(t)document.documentElement.setAttribute('data-theme',t);}catch(e){}})();` }} />
        <a href="#main" className="skip-link">Skip to content</a>
        <Suspense fallback={null}><ReferralCapture /></Suspense>
        <ToastProvider>
          <CartProvider>
            <CompareProvider>
              <Navbar brand={content.brand} />
              <MainContent>{children}</MainContent>
              <ConditionalFooter settings={settings} content={content} />
              <CartSidebar content={content.emptyStates} />
              <MobileTabBar />
              <WhatsAppButton whatsappNumber={settings?.support_whatsapp ?? vendor?.whatsapp_number ?? null} />
              <AIChatWidget whatsappNumber={settings?.support_whatsapp ?? vendor?.whatsapp_number ?? null} />
              <FloatingCartFab accentEmoji={content.brand.accentEmoji} />
              <CompareBar />
              <BackToTopButton />
              <NavigationLoadingOverlay vendorSlug={vendor.slug} />
            </CompareProvider>
          </CartProvider>
        </ToastProvider>
        <VisitorIntelligence />
      </body>
    </html>
  );
}
