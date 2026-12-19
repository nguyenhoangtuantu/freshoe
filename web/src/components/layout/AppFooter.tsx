"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthStore } from "@/stores/useAuthStore";

const shopLinks = [
  { label: "Shop all", href: "/collection" },
  { label: "Men", href: "/collection/mens" },
  { label: "Women", href: "/collection/womens" },
];

const linkStyle = "inline-flex min-h-11 items-center hover:underline underline-offset-4";

export default function AppFooter() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const section = pathname.split("/")[1];
  const browsing = ["", "collection", "product", "search"].includes(section);
  const showOrders = user && pathname !== "/orders" && section !== "checkout";

  return (
    <footer className={browsing ? "bg-[#18181b] text-white" : "text-neutral-700"}>
      <div className={browsing ? "mx-auto max-w-7xl px-5 md:px-10" : "mx-auto max-w-4xl px-5"}>
        {browsing && (
          <div className="flex flex-wrap items-center justify-between gap-x-6 pt-4 pb-2 sm:py-5">
            <Link href="/" className="inline-flex min-h-11 items-center text-xl font-semibold">
              freshshoe
            </Link>
            <nav aria-label="Shop" className="flex gap-5 text-sm sm:gap-8">
              {shopLinks.map(({ label, href }) => (
                <Link key={href} href={href} className={linkStyle}>
                  {label}
                </Link>
              ))}
            </nav>
          </div>
        )}
        <div
          className={`flex flex-col-reverse items-center justify-between border-t pb-4 pt-1 text-xs sm:flex-row sm:py-3 ${
            browsing ? "border-white/15 text-neutral-300" : "border-black/15"
          }`}
        >
          <p className={browsing ? "text-neutral-400" : "text-neutral-600"}>
            © {new Date().getFullYear()} FreshShoe · Academic project
          </p>
          <nav aria-label="Order support" className="flex flex-wrap justify-center gap-x-5 sm:gap-x-7">
            {showOrders && (
              <Link href="/orders" className={linkStyle}>My orders</Link>
            )}
            {section !== "order-lookup" && (
              <Link href="/order-lookup" className={linkStyle}>Track order</Link>
            )}
            <a href="mailto:help@freshshoe.com" className={`${linkStyle} gap-1.5`}>
              <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <rect x="2.5" y="5" width="19" height="14" rx="3" />
                <path d="m3 7 9 6 9-6" strokeLinejoin="round" />
              </svg>
              Contact us
            </a>
          </nav>
        </div>
      </div>
    </footer>
  );
}
