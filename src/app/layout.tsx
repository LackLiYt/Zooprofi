import type { Metadata } from "next";
import { Inter, Poppins } from "next/font/google";
import Link from "next/link";
import { Providers } from "@/components/providers";
import { Menu, Search, ShoppingCart, User, Heart, Phone } from "lucide-react";
import Image from "next/image";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "cyrillic"],
});

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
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
};

const categories = [
  { name: "Собакам", slug: "sobakam", icon: "🐶" },
  { name: "Котам", slug: "kotam", icon: "🐱" },
  { name: "Рибам", slug: "ribam", icon: "🐟" },
  { name: "Птахам", slug: "ptakham", icon: "🐦" },
  { name: "Гризунам", slug: "gryzunam", icon: "🐭" },
  { name: "Рептиліям", slug: "reptiliyam", icon: "🦎" },
];

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="uk"
      className={`${inter.variable} ${poppins.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Providers>
          <header>
            <div className="bg-brand text-text-on-brand">
              <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2.5 md:py-3">
                <button className="md:hidden p-1" aria-label="Меню">
                  <Menu size={22} />
                </button>

                <Link href="/">
                  <Image src="/Logo.svg" alt="Zooprofi" width={320} height={100} className="h-16 w-auto max-sm:h-14" priority />
                </Link>

                <div className="hidden md:flex flex-1 max-w-md mx-6 lg:mx-12">
                  <div className="relative w-full">
                  <input
                    type="text"
                    placeholder="Пошук товару..."
                    className="w-full rounded-lg bg-white/40 px-4 py-2 text-base text-text-on-brand outline-none placeholder:text-text-on-brand/50 focus:bg-white/60 transition-colors"
                    />
                    <button className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-on-brand/60 hover:text-text-on-brand transition-colors">
                      <Search size={16} />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 md:gap-4">
                  <a
                    href="tel:+380507202232"
                    className="hidden md:flex items-center gap-1.5 text-sm font-medium hover:text-text-on-brand/70 transition-colors"
                  >
                    <Phone size={15} />
                    +38 (050) 720 22 32
                  </a>

                  <Link
                    href="/search"
                    className="md:hidden p-1.5 hover:text-text-on-brand/70 transition-colors"
                    aria-label="Пошук"
                  >
                    <Search size={20} />
                  </Link>

                  <Link
                    href="/wishlist"
                    className="hidden md:flex p-1.5 hover:text-text-on-brand/70 transition-colors"
                    aria-label="Обране"
                  >
                    <Heart size={20} />
                  </Link>

                  <Link
                    href="/login"
                    className="p-1.5 hover:text-text-on-brand/70 transition-colors"
                    aria-label="Профіль"
                  >
                    <User size={20} />
                  </Link>

                  <Link
                    href="/cart"
                    className="p-1.5 hover:text-text-on-brand/70 transition-colors relative"
                    aria-label="Кошик"
                  >
                    <ShoppingCart size={20} />
                  </Link>
                </div>
              </div>
            </div>

            <nav className="hidden md:flex border-b border-gray-200 bg-white">
              <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-2.5">
                {categories.map((cat) => (
                  <Link
                    key={cat.slug}
                    href={`/categories/${cat.slug}`}
                    className="flex items-center gap-1.5 text-sm font-medium text-gray-700 hover:text-brand transition-colors"
                  >
                    <span className="text-lg">{cat.icon}</span>
                    {cat.name}
                  </Link>
                ))}
              </div>
            </nav>
          </header>
          <main className="flex-1">{children}</main>
          <footer className="bg-brand text-text-on-brand">
            <div className="mx-auto max-w-7xl px-4 py-12">
              <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <Image src="/Logo.svg" alt="Zooprofi" width={320} height={100} className="h-16 w-auto" />
                  <p className="mt-2 text-base text-text-on-brand/70">
                    Товари для тварин з доставкою по Україні
                  </p>
                  <p className="mt-4 text-base font-medium text-text-on-brand">Наші соцмережі</p>
                  <div className="mt-2 flex gap-3">
                    <a href="#" className="flex h-10 w-10 items-center justify-center rounded-full bg-text-on-brand/15 text-text-on-brand/70 hover:bg-text-on-brand transition-colors">
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z"/></svg>
                    </a>
                    <a href="#" className="flex h-10 w-10 items-center justify-center rounded-full bg-text-on-brand/15 text-text-on-brand/70 hover:bg-text-on-brand transition-colors">
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12.315 2c2.43 0 2.784.013 3.808.06 1.064.049 1.791.218 2.427.465a4.902 4.902 0 011.772 1.153 4.902 4.902 0 011.153 1.772c.247.636.416 1.363.465 2.427.048 1.067.06 1.407.06 4.123v.08c0 2.643-.012 2.987-.06 4.043-.049 1.064-.218 1.791-.465 2.427a4.902 4.902 0 01-1.153 1.772 4.902 4.902 0 01-1.772 1.153c-.636.247-1.363.416-2.427.465-1.067.048-1.407.06-4.123.06h-.08c-2.643 0-2.987-.012-4.043-.06-1.064-.049-1.791-.218-2.427-.465a4.902 4.902 0 01-1.772-1.153 4.902 4.902 0 01-1.153-1.772c-.247-.636-.416-1.363-.465-2.427-.047-1.024-.06-1.379-.06-3.808v-.63c0-2.43.013-2.784.06-3.808.049-1.064.218-1.791.465-2.427a4.902 4.902 0 011.153-1.772A4.902 4.902 0 016.11 2.525c.636-.247 1.363-.416 2.427-.465C8.83 2.013 9.175 2 12.315 2zm0 1.802c-2.41 0-2.696.001-3.687.054-.927.05-1.423.198-1.756.334-.352.144-.604.316-.868.58-.264.264-.436.516-.58.868-.136.333-.284.83-.334 1.756-.053.99-.054 1.278-.054 3.687 0 2.41.001 2.697.054 3.687.05.927.198 1.423.334 1.756.144.352.316.604.58.868.264.264.436.516.868.58.333.136.83.284 1.756.334.99.053 1.278.054 3.687.054 2.41 0 2.697-.001 3.687-.054.927-.05 1.423-.198 1.756-.334.352-.144.604-.316.868-.58.264-.264.436-.516.58-.868.136-.333.284-.83.334-1.756.053-.99.054-1.278.054-3.687 0-2.41-.001-2.697-.054-3.687-.05-.927-.198-1.423-.334-1.756-.144-.352-.316-.604-.58-.868-.264-.264-.516-.436-.868-.58-.333-.136-.83-.284-1.756-.334-.99-.053-1.277-.054-3.687-.054zm0 3.068a4.128 4.128 0 100 8.256 4.128 4.128 0 000-8.256zm0 6.453a2.325 2.325 0 110-4.65 2.325 2.325 0 010 4.65zm4.535-2.39a.965.965 0 110-1.93.965.965 0 010 1.93z"/></svg>
                    </a>
                    <a href="#" className="flex h-10 w-10 items-center justify-center rounded-full bg-text-on-brand/15 text-text-on-brand/70 hover:bg-text-on-brand transition-colors">
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8.75 3h6.5a5.75 5.75 0 015.75 5.75v6.5a5.75 5.75 0 01-5.75 5.75h-6.5A5.75 5.75 0 013 15.25v-6.5A5.75 5.75 0 018.75 3zM12 7.5a4.5 4.5 0 100 9 4.5 4.5 0 000-9zM8.5 12a3.5 3.5 0 117 0 3.5 3.5 0 01-7 0zm5.5-3.5a1 1 0 100-2 1 1 0 000 2z"/></svg>
                    </a>
                  </div>
                </div>
                <div>
                  <h3 className="text-base font-semibold uppercase tracking-wider text-text-on-brand">Каталог</h3>
                  <ul className="mt-4 space-y-2 text-base">
                    {categories.map((cat) => (
                      <li key={cat.slug}>
                        <Link
                          href={`/categories/${cat.slug}`}
                          className="text-text-on-brand/60 hover:text-text-on-brand transition-colors"
                        >
                          {cat.icon} {cat.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-base font-semibold uppercase tracking-wider text-text-on-brand">Інформація клієнтам</h3>
                  <ul className="mt-4 space-y-2 text-base">
                    <li><Link href="/search" className="text-text-on-brand/60 hover:text-text-on-brand transition-colors">Акції</Link></li>
                    <li><Link href="/search" className="text-text-on-brand/60 hover:text-text-on-brand transition-colors">Бренди</Link></li>
                    <li><Link href="/search" className="text-text-on-brand/60 hover:text-text-on-brand transition-colors">Про нас</Link></li>
                    <li><Link href="/search" className="text-text-on-brand/60 hover:text-text-on-brand transition-colors">Наші магазини</Link></li>
                    <li><Link href="/search" className="text-text-on-brand/60 hover:text-text-on-brand transition-colors">Оплата та доставка</Link></li>
                  </ul>
                </div>
                <div>
                  <h3 className="text-base font-semibold uppercase tracking-wider text-text-on-brand">Контактна інформація</h3>
                  <div className="mt-4 space-y-3">
                    <a
                      href="tel:+380507202232"
                      className="flex items-center gap-2 font-semibold text-xl text-text-on-brand"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                      +38 (050) 720 22 32
                    </a>
                    <p className="text-sm text-text-on-brand/50">Відповідаємо з 9:00 до 20:00</p>
                    <div className="pt-2">
                      <h4 className="text-base font-semibold text-text-on-brand">Графік роботи магазинів</h4>
                      <p className="mt-1 text-base text-text-on-brand/60">
                        Пн-сб 09:00-20:00<br />
                        Нд 09:00-18:00
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-8 border-t border-text-on-brand/20 pt-6 text-center text-sm text-text-on-brand/50">
                &copy; {new Date().getFullYear()} Zooprofi. Усі права захищені.
              </div>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
