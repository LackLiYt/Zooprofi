import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { Providers } from "@/components/providers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "cyrillic"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "cyrillic"],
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
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Providers>
          <header className="border-b bg-white">
            <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
              <Link href="/" className="flex items-center gap-2">
                <span className="text-2xl font-bold text-brand">Zooprofi</span>
              </Link>
              <div className="hidden md:flex items-center gap-6">
                {categories.slice(0, 6).map((cat) => (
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
              <div className="flex items-center gap-3">
                <Link
                  href="/search"
                  className="text-gray-600 hover:text-brand transition-colors"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                </Link>
                <Link
                  href="/cart"
                  className="text-gray-600 hover:text-brand transition-colors"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="8" cy="21" r="1"/><circle cx="21" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 2-1.6L23 6H6"/></svg>
                </Link>
              </div>
            </div>
          </header>
          <main className="flex-1">{children}</main>
          <footer className="bg-gray-900 text-gray-300">
            <div className="mx-auto max-w-7xl px-4 py-12">
              <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <span className="text-2xl font-bold text-white">Zooprofi</span>
                  <p className="mt-2 text-sm text-gray-400">
                    Товари для тварин з доставкою по Україні
                  </p>
                  <p className="mt-4 text-sm font-medium text-white">Наші соцмережі</p>
                  <div className="mt-2 flex gap-3">
                    <a href="#" className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-800 text-gray-300 hover:bg-brand hover:text-white transition-colors">
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z"/></svg>
                    </a>
                    <a href="#" className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-800 text-gray-300 hover:bg-brand hover:text-white transition-colors">
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12.315 2c2.43 0 2.784.013 3.808.06 1.064.049 1.791.218 2.427.465a4.902 4.902 0 011.772 1.153 4.902 4.902 0 011.153 1.772c.247.636.416 1.363.465 2.427.048 1.067.06 1.407.06 4.123v.08c0 2.643-.012 2.987-.06 4.043-.049 1.064-.218 1.791-.465 2.427a4.902 4.902 0 01-1.153 1.772 4.902 4.902 0 01-1.772 1.153c-.636.247-1.363.416-2.427.465-1.067.048-1.407.06-4.123.06h-.08c-2.643 0-2.987-.012-4.043-.06-1.064-.049-1.791-.218-2.427-.465a4.902 4.902 0 01-1.772-1.153 4.902 4.902 0 01-1.153-1.772c-.247-.636-.416-1.363-.465-2.427-.047-1.024-.06-1.379-.06-3.808v-.63c0-2.43.013-2.784.06-3.808.049-1.064.218-1.791.465-2.427a4.902 4.902 0 011.153-1.772A4.902 4.902 0 016.11 2.525c.636-.247 1.363-.416 2.427-.465C8.83 2.013 9.175 2 12.315 2zm0 1.802c-2.41 0-2.696.001-3.687.054-.927.05-1.423.198-1.756.334-.352.144-.604.316-.868.58-.264.264-.436.516-.58.868-.136.333-.284.83-.334 1.756-.053.99-.054 1.278-.054 3.687 0 2.41.001 2.697.054 3.687.05.927.198 1.423.334 1.756.144.352.316.604.58.868.264.264.516.436.868.58.333.136.83.284 1.756.334.99.053 1.278.054 3.687.054 2.41 0 2.697-.001 3.687-.054.927-.05 1.423-.198 1.756-.334.352-.144.604-.316.868-.58.264-.264.436-.516.58-.868.136-.333.284-.83.334-1.756.053-.99.054-1.278.054-3.687 0-2.41-.001-2.697-.054-3.687-.05-.927-.198-1.423-.334-1.756-.144-.352-.316-.604-.58-.868-.264-.264-.516-.436-.868-.58-.333-.136-.83-.284-1.756-.334-.99-.053-1.277-.054-3.687-.054zm0 3.068a4.128 4.128 0 100 8.256 4.128 4.128 0 000-8.256zm0 6.453a2.325 2.325 0 110-4.65 2.325 2.325 0 010 4.65zm4.535-2.39a.965.965 0 110-1.93.965.965 0 010 1.93z"/></svg>
                    </a>
                    <a href="#" className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-800 text-gray-300 hover:bg-brand hover:text-white transition-colors">
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8.75 3h6.5a5.75 5.75 0 015.75 5.75v6.5a5.75 5.75 0 01-5.75 5.75h-6.5A5.75 5.75 0 013 15.25v-6.5A5.75 5.75 0 018.75 3zM12 7.5a4.5 4.5 0 100 9 4.5 4.5 0 000-9zM8.5 12a3.5 3.5 0 117 0 3.5 3.5 0 01-7 0zm5.5-3.5a1 1 0 100-2 1 1 0 000 2z"/></svg>
                    </a>
                  </div>
                </div>
                <div>
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Каталог</h3>
                  <ul className="mt-4 space-y-2 text-sm">
                    {categories.map((cat) => (
                      <li key={cat.slug}>
                        <Link
                          href={`/categories/${cat.slug}`}
                          className="text-gray-400 hover:text-white transition-colors"
                        >
                          {cat.icon} {cat.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Інформація клієнтам</h3>
                  <ul className="mt-4 space-y-2 text-sm">
                    <li><Link href="/search" className="text-gray-400 hover:text-white transition-colors">Акції</Link></li>
                    <li><Link href="/search" className="text-gray-400 hover:text-white transition-colors">Бренди</Link></li>
                    <li><Link href="/search" className="text-gray-400 hover:text-white transition-colors">Про нас</Link></li>
                    <li><Link href="/search" className="text-gray-400 hover:text-white transition-colors">Наші магазини</Link></li>
                    <li><Link href="/search" className="text-gray-400 hover:text-white transition-colors">Оплата та доставка</Link></li>
                  </ul>
                </div>
                <div>
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Контактна інформація</h3>
                  <div className="mt-4 space-y-3">
                    <a
                      href="tel:+380507202232"
                      className="flex items-center gap-2 text-brand font-semibold text-lg"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                      +38 (050) 720 22 32
                    </a>
                    <p className="text-xs text-gray-400">Відповідаємо з 9:00 до 20:00</p>
                    <div className="pt-2">
                      <h4 className="text-sm font-semibold text-white">Графік роботи магазинів</h4>
                      <p className="mt-1 text-sm text-gray-400">
                        Пн-сб 09:00-20:00<br />
                        Нд 09:00-18:00
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-8 border-t border-gray-800 pt-6 text-center text-xs text-gray-500">
                &copy; {new Date().getFullYear()} Zooprofi. Усі права захищені.
              </div>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
