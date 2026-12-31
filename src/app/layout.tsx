import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import Link from "next/link";
import { Providers } from "@/components/providers";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Search, MessageCircle, Phone } from "lucide-react";
import { MobileCategoryMenu } from "@/components/mobile-category-menu";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import Image from "next/image";
import UserNav from "@/components/user-nav";
import { CartButton } from "@/components/cart-button";
import { WishlistLink } from "@/components/wishlist-link";
import { PET_CATEGORIES } from "@/lib/pet-categories";
import { PetIcon } from "@/components/pet-icon";
import { SmoothAnchorLink } from "@/components/smooth-anchor-link";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "cyrillic"],
});

function resolveMetadataBase(): URL {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (raw) {
    try {
      return new URL(raw);
    } catch {
      // Fallback below
    }
  }
  return new URL("https://zooprofi.ua");
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: {
    default: "Zooprofi — товари для тварин в Україні",
    template: "%s | Zooprofi",
  },
  description:
    "Корми, іграшки, аксесуари для котів, собак та інших улюбленців. Доставка по Україні.",
  openGraph: {
    siteName: "Zooprofi",
    locale: "uk_UA",
    type: "website",
  },
  robots: {
    index: true,
    follow: true,
  },
  appleWebApp: {
    capable: true,
    title: "Zooprofi",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F7A823",
};

const categories = PET_CATEGORIES;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="uk"
      className={`${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
          <Providers>
          <header>
            <div className="bg-brand text-text-on-brand">
              <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2.5 md:py-3">
                <MobileCategoryMenu />

                <Link
                  href="/"
                  className="flex min-h-11 min-w-0 flex-1 items-center justify-start pr-2 md:flex-none md:pr-0"
                >
                  <Image
                    src="/zooprofi-blue.svg"
                    alt="Zooprofi"
                    width={1623}
                    height={452}
                    className="h-14 w-auto max-w-full object-contain max-sm:h-10 max-[359px]:h-8"
                  />
                </Link>

                <form
                  action="/search"
                  method="get"
                  role="search"
                  className="hidden md:flex flex-1 max-w-md mx-6 lg:mx-12"
                >
                  <div className="relative w-full">
                    <input
                      type="search"
                      name="q"
                      aria-label="Пошук товару"
                      placeholder="Пошук товару, бренду або артикулу..."
                      className="h-10 w-full rounded-xl bg-white/95 px-4 pr-11 text-sm text-foreground shadow-[0_1px_2px_rgba(47,54,64,0.08)] ring-1 ring-black/5 outline-none placeholder:text-muted-foreground transition-all focus:bg-white focus:ring-2 focus:ring-text-on-brand/25"
                    />
                    <button
                      type="submit"
                      aria-label="Шукати"
                      className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-brand-light/40 hover:text-text-on-brand"
                    >
                      <Search size={16} />
                    </button>
                  </div>
                </form>

                <div className="flex shrink-0 items-center gap-1 md:gap-4">
                  <a
                    href="tel:+380507202232"
                    className="hidden md:flex items-center gap-1.5 text-sm font-medium hover:text-text-on-brand/70 transition-colors"
                  >
                    <Phone size={15} />
                    +38 (050) 720 22 32
                  </a>

                  <Link
                    href="/search"
                    className="flex h-11 w-11 items-center justify-center rounded-md hover:text-text-on-brand/70 transition-colors md:hidden"
                    aria-label="Пошук"
                  >
                    <Search size={20} />
                  </Link>

                  <Link
                    href="/account/communications"
                    prefetch={false}
                    className="hidden h-11 w-11 items-center justify-center rounded-md hover:text-text-on-brand/70 transition-colors md:flex"
                    aria-label="Повідомлення"
                    title="Повідомлення"
                  >
                    <MessageCircle size={20} />
                  </Link>

                  <WishlistLink />

                  <div className="hidden md:flex">
                    <UserNav />
                  </div>

                  <div className="hidden md:flex">
                    <CartButton />
                  </div>
                </div>
              </div>
            </div>

            <nav
              aria-label="Товари за типом тварини"
              className="hidden border-b border-border/80 bg-background/95 md:flex"
            >
              <div className="mx-auto flex w-full max-w-7xl items-center gap-2 overflow-x-auto whitespace-nowrap px-4 py-2 md:justify-center md:gap-3 [scrollbar-width:none]">
                {categories.map((cat) => (
                  <Link
                    key={cat.slug}
                    href={`/categories/${cat.slug}`}
                    className="flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium text-foreground/80 transition-colors hover:bg-brand-light/45 hover:text-text-on-brand"
                  >
                    <PetIcon type={cat.petType} />
                    {cat.label}
                  </Link>
                ))}
              </div>
            </nav>
          </header>
          <main className="flex-1">{children}</main>
          <footer className="bg-brand text-text-on-brand">
            <div className="mx-auto max-w-7xl px-4 pt-12 pb-[calc(7rem+env(safe-area-inset-bottom))] md:pb-12">
              <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <Image
                    src="/zooprofi-blue.svg"
                    alt="Zooprofi"
                    width={1623}
                    height={452}
                    className="h-14 w-auto"
                  />
                  <p className="mt-2 text-base text-text-on-brand/85">
                    Товари для тварин з доставкою по Україні
                  </p>
                  <p className="mt-4 text-base font-medium text-text-on-brand">
                    Наші соцмережі
                  </p>
                  <div className="mt-2 flex gap-3">
                    <a
                      href="https://www.facebook.com/zooprofiua/?locale=uk_UA"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Zooprofi у Facebook"
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-text-on-brand/15 text-text-on-brand/80 hover:bg-text-on-brand hover:text-brand transition-colors"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" /></svg>
                    </a>
                    <a
                      href="https://www.instagram.com/zooprofiua/"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Zooprofi в Instagram"
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-text-on-brand/15 text-text-on-brand/80 hover:bg-text-on-brand hover:text-brand transition-colors"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.315 2c2.43 0 2.784.013 3.808.06 1.064.049 1.791.218 2.427.465a4.902 4.902 0 011.772 1.153 4.902 4.902 0 011.153 1.772c.247.636.416 1.363.465 2.427.048 1.067.06 1.407.06 4.123v.08c0 2.643-.012 2.987-.06 4.043-.049 1.064-.218 1.791-.465 2.427a4.902 4.902 0 01-1.153 1.772 4.902 4.902 0 01-1.772 1.153c-.636.247-1.363.416-2.427.465-1.067.048-1.407.06-4.123.06h-.08c-2.643 0-2.987-.012-4.043-.06-1.064-.049-1.791-.218-2.427-.465a4.902 4.902 0 01-1.772-1.153 4.902 4.902 0 01-1.153-1.772c-.247-.636-.416-1.363-.465-2.427-.047-1.024-.06-1.379-.06-3.808v-.63c0-2.43.013-2.784.06-3.808.049-1.064.218-1.791.465-2.427a4.902 4.902 0 011.153-1.772A4.902 4.902 0 016.11 2.525c.636-.247 1.363-.416 2.427-.465C8.83 2.013 9.175 2 12.315 2zm0 1.802c-2.41 0-2.696.001-3.687.054-.927.05-1.423.198-1.756.334-.352.144-.604.316-.868.58-.264.264-.436.516-.58.868-.136.333-.284.83-.334 1.756-.053.99-.054 1.278-.054 3.687 0 2.41.001 2.697.054 3.687.05.927.198 1.423.334 1.756.144.352.316.604.58.868.264.264.436.516.868.58.333.136.83.284 1.756.334.99.053 1.278.054 3.687.054 2.41 0 2.697-.001 3.687-.054.927-.05 1.423-.198 1.756-.334.352-.144.604-.316.868-.58.264-.264.436-.516.58-.868.136-.333.284-.83.334-1.756.053-.99.054-1.278.054-3.687 0-2.41-.001-2.697-.054-3.687-.05-.927-.198-1.423-.334-1.756-.144-.352-.316-.604-.58-.868-.264-.264-.516-.436-.868-.58-.333-.136-.83-.284-1.756-.334-.99-.053-1.277-.054-3.687-.054zm0 3.068a4.128 4.128 0 100 8.256 4.128 4.128 0 000-8.256zm0 6.453a2.325 2.325 0 110-4.65 2.325 2.325 0 010 4.65zm4.535-2.39a.965.965 0 110-1.93.965.965 0 010 1.93z" /></svg>
                    </a>
                    <a
                      href="https://www.tiktok.com/@zooprofi6"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Zooprofi у TikTok"
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-text-on-brand/15 text-text-on-brand/80 hover:bg-text-on-brand hover:text-brand transition-colors"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1Z" /></svg>
                    </a>
                  </div>
                </div>
                <div>
                  <h3 className="text-base font-semibold uppercase tracking-wider text-text-on-brand">
                    Каталог
                  </h3>
                  <ul className="mt-4 space-y-2 text-base">
                    {categories.map((cat) => (
                      <li key={cat.slug}>
                        <Link
                          href={`/categories/${cat.slug}`}
                          className="inline-flex items-center gap-2 text-text-on-brand/85 underline-offset-4 hover:text-text-on-brand hover:underline transition-colors"
                        >
                          <PetIcon type={cat.petType} className="size-4" /> {cat.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-base font-semibold uppercase tracking-wider text-text-on-brand">
                    Інформація клієнтам
                  </h3>
                  <ul className="mt-4 space-y-2 text-base">
                    <li>
                      <Link
                        href="/promotions"
                        className="text-text-on-brand/85 underline-offset-4 hover:text-text-on-brand hover:underline transition-colors"
                      >
                        Акції
                      </Link>
                    </li>
                    <li>
                      <SmoothAnchorLink
                        sectionId="brands"
                        className="text-text-on-brand/85 underline-offset-4 hover:text-text-on-brand hover:underline transition-colors"
                      >
                        Бренди
                      </SmoothAnchorLink>
                    </li>
                    <li>
                      <SmoothAnchorLink
                        sectionId="benefits"
                        className="text-text-on-brand/85 underline-offset-4 hover:text-text-on-brand hover:underline transition-colors"
                      >
                        Оплата та доставка
                      </SmoothAnchorLink>
                    </li>
                    <li>
                      <SmoothAnchorLink
                        sectionId="stores"
                        className="text-text-on-brand/85 underline-offset-4 hover:text-text-on-brand hover:underline transition-colors"
                      >
                        Наші магазини
                      </SmoothAnchorLink>
                    </li>
                    <li>
                      <Link
                        href="/search"
                        className="text-text-on-brand/85 underline-offset-4 hover:text-text-on-brand hover:underline transition-colors"
                      >
                        Пошук по каталогу
                      </Link>
                    </li>
                  </ul>
                </div>
                <div>
                  <h3 className="text-base font-semibold uppercase tracking-wider text-text-on-brand">
                    Контактна інформація
                  </h3>
                  <div className="mt-4 space-y-3">
                    <a
                      href="tel:+380507202232"
                      className="flex items-center gap-2 font-semibold text-xl text-text-on-brand"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                      </svg>
                      +38 (050) 720 22 32
                    </a>
                    <p className="text-sm text-text-on-brand/80">Відповідаємо з 9:00 до 20:00</p>
                    <div className="pt-2">
                      <h4 className="text-base font-semibold text-text-on-brand">
                        Графік роботи магазинів
                      </h4>
                      <p className="mt-1 text-base text-text-on-brand/85">
                        Пн-сб 09:00-20:00
                        <br />
                        Нд 09:00-18:00
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-8 border-t border-text-on-brand/20 pt-6 text-center text-sm text-text-on-brand/80">
                &copy; {new Date().getFullYear()} Zooprofi. Усі права захищені.
              </div>
            </div>
          </footer>
          <MobileBottomNav />
          </Providers>
          <SpeedInsights />
      </body>
    </html>
  );
}
