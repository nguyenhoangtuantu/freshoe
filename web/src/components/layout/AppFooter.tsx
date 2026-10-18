"use client";

// web/src/components/layout/AppFooter.tsx
// Smart Context-Aware Footer cho FreshShoe
// Tích hợp:
// 1. Tầng giá trị cam kết & niềm tin (Free Shipping, 30-Day Returns, Eco Materials)
// 2. Newsletter kích cầu tặng mã giảm giá 10%
// 3. Cột ACCOUNT tự động đồng bộ theo trạng thái Đăng nhập (Auth-Aware)
// 4. Chuẩn hoá liên kết mailto, routing, payment trust badges
import { useState } from "react";
import Link from "next/link";
import { useAuthStore } from "@/stores/useAuthStore";
import { toast } from "@/stores/useToastStore";

const SHOP_LINKS = [
  { label: "Men's Shoes", href: "/collection/mens" },
  { label: "Women's Shoes", href: "/collection/womens" },
  { label: "New Arrivals", href: "/collection" },
  { label: "All Collections", href: "/collection" },
];

const ABOUT_LINKS = [
  { label: "Our Story", href: "/" },
  { label: "Sustainability", href: "/" },
  { label: "Materials & Craft", href: "/" },
  { label: "Carbon Footprint Label", href: "/" },
];

const SOCIALS = [
  {
    label: "Instagram",
    path: "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0 5.838a4.162 4.162 0 100 8.324 4.162 4.162 0 000-8.324zm0 6.862a2.7 2.7 0 110-5.4 2.7 2.7 0 010 5.4zm5.338-7.045a.972.972 0 11-1.944 0 .972.972 0 011.944 0z",
  },
  {
    label: "Facebook",
    path: "M9 8h-3v4h3v12h5v-12h3.642l.358-4h-4v-1.667c0-.955.192-1.333 1.115-1.333h2.885v-5h-3.808c-3.596 0-5.192 1.583-5.192 4.615v3.385z",
  },
  {
    label: "YouTube",
    path: "M19.615 3.184c-3.604-.246-11.631-.245-15.23 0-3.897.266-4.356 2.62-4.385 8.816.029 6.185.484 8.549 4.385 8.816 3.6.245 11.626.246 15.23 0 3.897-.266 4.356-2.62 4.385-8.816-.029-6.185-.484-8.549-4.385-8.816zm-10.615 12.816v-8l8 3.993-8 4.007z",
  },
];

export default function AppFooter() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const [email, setEmail] = useState("");
  const [openMenu, setOpenMenu] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  function handleSubscribe(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    toast.success("Welcome to FreshShoe! Check your inbox for your 10% welcome gift.");
    setEmail("");
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      toast.success("You have been signed out.");
    } catch {
      toast.error("Could not sign out. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <footer className="bg-[#18181b] text-white">
      {/* ================= TẦNG 1: BRAND TRUST & PROMISES RIBBON ================= */}
      <div className="border-b border-neutral-800">
        <div className="mx-auto max-w-7xl px-5 py-8 md:px-10">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-3 text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-3.5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-neutral-800 text-neutral-300">
                <svg className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
                </svg>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-white">
                  Free Shipping
                </p>
                <p className="text-xs text-neutral-400">On all domestic orders over $100</p>
              </div>
            </div>

            <div className="flex items-center justify-center sm:justify-start gap-3.5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-neutral-800 text-neutral-300">
                <svg className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-white">
                  30-Day Easy Returns
                </p>
                <p className="text-xs text-neutral-400">Hassle-free exchanges & returns</p>
              </div>
            </div>

            <div className="flex items-center justify-center sm:justify-start gap-3.5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-neutral-800 text-neutral-300">
                <svg className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064" />
                </svg>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-white">
                  Sustainable Footprint
                </p>
                <p className="text-xs text-neutral-400">Printed carbon impact on every shoe</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ================= TẦNG 2: MAIN DYNAMIC FOOTER ================= */}
      <div className="mx-auto max-w-7xl px-5 py-14 md:px-10 md:py-16">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          {/* Newsletter (chiếm 5 cột trên lg) */}
          <div className="lg:col-span-5">
            <p className="font-mono text-xs uppercase tracking-widest text-neutral-400 mb-2">
              Stay in the loop
            </p>
            <h2 className="font-serif text-2xl text-white mb-3">
              Get 10% off your first order
            </h2>
            <p className="text-xs text-neutral-400 leading-relaxed mb-6 max-w-md">
              Sign up for our newsletter to receive an exclusive welcome discount, early access to new sustainable drops, and environmental transparency reports.
            </p>

            <form className="flex flex-col gap-2 max-w-md" onSubmit={handleSubscribe}>
              <div className="relative flex w-full">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email address"
                  aria-label="Email Address for newsletter"
                  className="h-12 w-full rounded-full border border-neutral-700 bg-neutral-900/90 px-4 pr-24 font-sans text-xs text-white placeholder:text-neutral-500 focus:border-white focus:outline-none focus:ring-1 focus:ring-white transition-all"
                />
                <button
                  type="submit"
                  className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full bg-white px-5 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-black transition-all hover:bg-neutral-200 active:scale-95 cursor-pointer"
                >
                  Join
                </button>
              </div>
              <p className="text-[11px] text-neutral-500 mt-1">
                🔒 We respect your privacy. No spam, unsubscribe at any time.
              </p>
            </form>
          </div>

          {/* Menus (chiếm 7 cột trên lg) */}
          <div className="lg:col-span-7 grid grid-cols-1 gap-4 md:grid-cols-4">
            {/* SHOP */}
            <div className="border-neutral-800 max-md:border-b">
              <button
                type="button"
                className="flex w-full items-center justify-between py-3 text-left font-mono text-xs uppercase tracking-wider text-neutral-300 md:hidden"
                onClick={() => setOpenMenu(openMenu === "shop" ? "" : "shop")}
              >
                <span>Shop</span>
                <span>{openMenu === "shop" ? "−" : "+"}</span>
              </button>
              <p className="hidden font-mono text-xs uppercase tracking-wider text-neutral-300 mb-6 md:block">
                Shop
              </p>
              <div className={`pb-6 md:block md:py-0 ${openMenu === "shop" ? "block" : "hidden"}`}>
                <ul className="grid gap-3">
                  {SHOP_LINKS.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="text-xs text-neutral-400 transition-colors hover:text-white hover:underline"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* ABOUT */}
            <div className="border-neutral-800 max-md:border-b">
              <button
                type="button"
                className="flex w-full items-center justify-between py-3 text-left font-mono text-xs uppercase tracking-wider text-neutral-300 md:hidden"
                onClick={() => setOpenMenu(openMenu === "about" ? "" : "about")}
              >
                <span>About</span>
                <span>{openMenu === "about" ? "−" : "+"}</span>
              </button>
              <p className="hidden font-mono text-xs uppercase tracking-wider text-neutral-300 mb-6 md:block">
                About
              </p>
              <div className={`pb-6 md:block md:py-0 ${openMenu === "about" ? "block" : "hidden"}`}>
                <ul className="grid gap-3">
                  {ABOUT_LINKS.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="text-xs text-neutral-400 transition-colors hover:text-white hover:underline"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* HELP */}
            <div className="border-neutral-800 max-md:border-b">
              <button
                type="button"
                className="flex w-full items-center justify-between py-3 text-left font-mono text-xs uppercase tracking-wider text-neutral-300 md:hidden"
                onClick={() => setOpenMenu(openMenu === "help" ? "" : "help")}
              >
                <span>Help</span>
                <span>{openMenu === "help" ? "−" : "+"}</span>
              </button>
              <p className="hidden font-mono text-xs uppercase tracking-wider text-neutral-300 mb-6 md:block">
                Help
              </p>
              <div className={`pb-6 md:block md:py-0 ${openMenu === "help" ? "block" : "hidden"}`}>
                <ul className="grid gap-3">
                  <li>
                    <a
                      href="mailto:help@freshshoe.com?subject=Support%20Request%20-%20FreshShoe"
                      className="text-xs text-neutral-400 transition-colors hover:text-white hover:underline flex items-center gap-1.5"
                    >
                      <span className="truncate">help@freshshoe.com</span>
                    </a>
                  </li>
                  <li>
                    <Link
                      href="/order-lookup"
                      className="text-xs text-neutral-400 transition-colors hover:text-white hover:underline"
                    >
                      Track Your Order
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/order-lookup"
                      className="text-xs text-neutral-400 transition-colors hover:text-white hover:underline"
                    >
                      Returns & Exchanges
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/collection"
                      className="text-xs text-neutral-400 transition-colors hover:text-white hover:underline"
                    >
                      Size & Fit Guide
                    </Link>
                  </li>
                </ul>
              </div>
            </div>

            {/* ================= ACCOUNT (DYNAMIC CONTEXT-AWARE) ================= */}
            <div className="border-neutral-800 max-md:border-b">
              <button
                type="button"
                className="flex w-full items-center justify-between py-3 text-left font-mono text-xs uppercase tracking-wider text-neutral-300 md:hidden"
                onClick={() => setOpenMenu(openMenu === "account" ? "" : "account")}
              >
                <span>Account</span>
                <span>{openMenu === "account" ? "−" : "+"}</span>
              </button>
              <p className="hidden font-mono text-xs uppercase tracking-wider text-neutral-300 mb-6 md:block">
                Account
              </p>
              <div className={`pb-6 md:block md:py-0 ${openMenu === "account" ? "block" : "hidden"}`}>
                {user ? (
                  // ĐÃ ĐĂNG NHẬP: Hiển thị Profile, Lịch sử đơn, Nút Đăng xuất
                  <ul className="grid gap-3">
                    <li className="border-b border-neutral-800 pb-2">
                      <p className="text-[11px] text-neutral-500 font-mono uppercase tracking-wider">
                        Signed in as
                      </p>
                      <p className="text-xs font-medium text-white truncate" title={user.email}>
                        {user.name || user.email}
                      </p>
                    </li>
                    <li>
                      <Link
                        href="/orders"
                        className="text-xs text-neutral-400 transition-colors hover:text-white hover:underline flex items-center justify-between"
                      >
                        <span>My Orders</span>
                        <span className="text-[10px] text-neutral-500">History</span>
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/profile"
                        className="text-xs text-neutral-400 transition-colors hover:text-white hover:underline"
                      >
                        Profile Settings
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/order-lookup"
                        className="text-xs text-neutral-400 transition-colors hover:text-white hover:underline"
                      >
                        Order Lookup
                      </Link>
                    </li>
                    <li className="pt-1">
                      <button
                        type="button"
                        disabled={loggingOut}
                        onClick={handleLogout}
                        className="text-xs text-red hover:underline cursor-pointer transition-colors"
                      >
                        {loggingOut ? "Signing out…" : "Sign Out"}
                      </button>
                    </li>
                  </ul>
                ) : (
                  // CHƯA ĐĂNG NHẬP (Guest): Hiển thị Sign In, Create Account, Guest Tracking
                  <ul className="grid gap-3">
                    <li>
                      <Link
                        href="/login"
                        className="text-xs text-neutral-400 transition-colors hover:text-white hover:underline font-medium"
                      >
                        Sign In
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/register"
                        className="text-xs text-neutral-400 transition-colors hover:text-white hover:underline"
                      >
                        Create Account
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/order-lookup"
                        className="text-xs text-neutral-400 transition-colors hover:text-white hover:underline"
                      >
                        Track Guest Order
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/login"
                        className="text-xs text-neutral-400 transition-colors hover:text-white hover:underline"
                      >
                        Forgot Password?
                      </Link>
                    </li>
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ================= TẦNG 3: BOTTOM BAR (PAYMENT, SOCIALS & LEGAL) ================= */}
      <div className="border-t border-neutral-800 bg-[#121214]">
        <div className="mx-auto max-w-7xl px-5 py-6 md:px-10">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            {/* Social Icons */}
            <div className="flex items-center justify-center md:justify-start gap-3">
              <span className="text-xs font-mono text-neutral-500 uppercase tracking-wider mr-2 hidden sm:inline">
                Follow us:
              </span>
              {SOCIALS.map((s) => (
                <a
                  key={s.label}
                  href="#"
                  aria-label={s.label}
                  className="flex size-8 items-center justify-center rounded-full border border-neutral-700 bg-neutral-800/80 text-neutral-400 transition-all hover:border-white hover:text-white hover:scale-105"
                  onClick={(e) => e.preventDefault()}
                >
                  <svg className="size-3.5" viewBox="0 0 24 24" fill="currentColor">
                    <path d={s.path} />
                  </svg>
                </a>
              ))}
            </div>

            {/* Payment Trust Badges */}
            <div className="flex items-center justify-center gap-2 flex-wrap text-[11px] font-mono uppercase text-neutral-400">
              <span className="rounded border border-neutral-700 px-2 py-0.5 bg-neutral-900">
                COD Available
              </span>
              <span className="rounded border border-neutral-700 px-2 py-0.5 bg-neutral-900">
                Bank Transfer
              </span>
              <span className="rounded border border-neutral-700 px-2 py-0.5 bg-neutral-900">
                Visa / Master
              </span>
            </div>

            {/* Copyright & Academic Notice */}
            <p className="text-center text-xs text-neutral-500 md:text-right">
              © {new Date().getFullYear()} FreshShoe. Academic project for educational purposes only.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
