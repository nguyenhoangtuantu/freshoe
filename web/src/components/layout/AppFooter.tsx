"use client";

// web/src/components/layout/AppFooter.tsx
// Port từ client/src/components/layout/AppFooter.vue
//
// allbirds' footer: nền #212121 đặc, heading cột dạng mono uppercase,
// link 12px trên grid gap 12px, và input newsletter dạng pill với nút submit
// nằm gọn trong mép phải. Các cột thu thành accordion +/- dưới md.
import { useState } from "react";
import Link from "next/link";
import { toast } from "@/stores/useToastStore";

const MENUS = [
  {
    key: "help",
    title: "Help",
    links: [
      { label: "help@freshshoe.com", href: "/order-lookup" },
      { label: "FAQ/Contact Us", href: "/order-lookup" },
      { label: "Returns/Exchanges", href: "/order-lookup" },
      { label: "Order Lookup", href: "/order-lookup" },
    ],
  },
  {
    key: "shop",
    title: "Shop",
    links: [
      { label: "Men's Shoes", href: "/collection/mens" },
      { label: "Women's Shoes", href: "/collection/womens" },
      { label: "New Arrivals", href: "/collection" },
      { label: "Shop All", href: "/collection" },
    ],
  },
  {
    key: "about",
    title: "About",
    links: [
      { label: "Our Story", href: "/" },
      { label: "Sustainability", href: "/" },
      { label: "Materials", href: "/" },
      { label: "Carbon Footprint", href: "/" },
    ],
  },
  {
    key: "account",
    title: "Account",
    links: [
      { label: "Sign In", href: "/login" },
      { label: "Create Account", href: "/register" },
      { label: "My Orders", href: "/orders" },
      { label: "Profile", href: "/profile" },
    ],
  },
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
  const [email, setEmail] = useState("");
  const [openMenu, setOpenMenu] = useState("");

  function subscribe(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    toast.success("Thanks for subscribing.");
    setEmail("");
  }

  return (
    <footer className="bg-black px-5 py-[3.125rem] text-white md:px-10 md:pb-5 md:pt-20">
      <div className="mb-10 grid grid-cols-1 gap-8 lg:grid-cols-2">
        {/* Newsletter */}
        <div className="col-span-1">
          <p className="mb-8 font-mono text-xs uppercase tracking-widest max-md:text-center">
            Subscribe to our emails
          </p>
          <form className="flex flex-col gap-2" onSubmit={subscribe}>
            <div className="relative flex w-full md:max-w-[24rem]">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email Address"
                aria-label="Email Address"
                className="h-full w-full rounded-full border border-white bg-white px-3 py-2.5 pr-20 font-sans text-base font-normal text-black transition-all placeholder:text-light-charcoal focus:outline-none"
              />
              <button
                type="submit"
                className="btn btn-outline-black absolute right-1 top-1/2 z-[var(--z-content)] -translate-y-1/2 select-none border-transparent font-bold uppercase text-black active:opacity-85"
              >
                Sign Up
              </button>
            </div>
          </form>
        </div>

        {/* Menu columns */}
        <div className="col-span-1 md:grid md:grid-cols-4">
          {MENUS.map((menu) => (
            <div key={menu.key} className="col-span-1 border-neutral-600 max-md:border-b">
              <button
                type="button"
                className="flex w-full cursor-pointer items-center justify-between py-4 text-left text-lg md:hidden"
                aria-expanded={openMenu === menu.key}
                onClick={() => setOpenMenu(openMenu === menu.key ? "" : menu.key)}
              >
                <span className="block w-full font-mono text-xs uppercase tracking-wider">
                  {menu.title}
                </span>
                <span className="leading-none">{openMenu === menu.key ? "−" : "+"}</span>
              </button>

              <p className="mb-8 hidden font-mono text-xs uppercase tracking-wider md:block">
                {menu.title}
              </p>

              <div
                className={`pb-8 md:block md:py-0 ${
                  openMenu === menu.key ? "block" : "hidden"
                }`}
              >
                <ul className="grid gap-3">
                  {menu.links.map((link) => (
                    <li key={link.label}>
                      <Link href={link.href} className="text-xs hover:underline">
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Social + legal */}
      <div className="flex flex-col gap-6 border-t border-neutral-600 pt-6 md:flex-row md:items-center md:justify-between">
        <div className="flex justify-center gap-3 md:justify-start">
          {SOCIALS.map((s) => (
            <a
              key={s.label}
              href="#"
              aria-label={s.label}
              className="btn btn-icon-white size-9"
              onClick={(e) => e.preventDefault()}
            >
              <svg className="size-4" viewBox="0 0 24 24" fill="currentColor">
                <path d={s.path} />
              </svg>
            </a>
          ))}
        </div>

        <p className="text-center text-xs text-neutral-400 md:text-right">
          © 2026 FreshShoe. Academic project for educational purposes only.
        </p>
      </div>
    </footer>
  );
}
