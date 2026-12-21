"use client";

// web/src/components/layout/AppHeader.tsx
// Port từ client/src/components/layout/AppHeader.vue
//
// allbirds' header là một pill trắng nổi, thụt vào từ mép viewport
// (top-5 / inset-x-5, rounded-xl, shadow) và đè lên nội dung trang — ảnh hero
// chạy bên dưới nó. Wrapper cao 0 để pill không chiếm chỗ trong document flow,
// sticky giữ nó ghim khi scroll.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/useAuthStore";
import { useCartStore } from "@/stores/useCartStore";

const NAV_LINKS = [
  { label: "New Arrivals", href: "/collection?sort=newest", key: "new-arrivals" },
  { label: "Shop All", href: "/collection", key: "shop-all" },
  { label: "Men", href: "/collection/mens", key: "men" },
  { label: "Women", href: "/collection/womens", key: "women" },
];

export default function AppHeader() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const loadCart = useCartStore((s) => s.loadCart);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [hoveredNav, setHoveredNav] = useState("");
  const [mounted, setMounted] = useState(false);

  // itemCount đọc từ localStorage -> phải tránh hydration mismatch
  const [itemCount, setItemCount] = useState(0);
  useEffect(() => {
    setMounted(true);
    const sync = () => setItemCount(useCartStore.getState().itemCount());
    sync();
    return useCartStore.subscribe(sync);
  }, []);

  const isLoggedIn = !!user;
  const isAdmin = user?.role === "admin";

  useEffect(() => {
    function closeMenus(e: MouseEvent) {
      const target = e.target as HTMLElement;
      if (!target.closest("[data-user-menu]")) setUserMenuOpen(false);
    }
    document.addEventListener("click", closeMenus);
    return () => document.removeEventListener("click", closeMenus);
  }, []);

  async function handleLogout() {
    await logout();
    await loadCart();
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
    router.push("/");
  }

  const badgeClass = `absolute -right-0.5 top-2.5 flex size-3.5 items-center justify-center rounded-full bg-black text-[9px] font-medium leading-none text-white transition-opacity duration-100 ${
    mounted && itemCount > 0 ? "opacity-100" : "pointer-events-none opacity-0"
  }`;
  const badgeText = itemCount > 9 ? "9+" : itemCount;

  const cartIcon = (
    <svg
      className="size-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.25"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16 10V7a4 4 0 00-8 0v3M5 9h14l1 12H4L5 9z"
      />
    </svg>
  );

  const searchIcon = (
    <svg
      className="size-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.25"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M21 21l-4.5-4.5m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
      />
    </svg>
  );

  return (
    <header
      className="sticky top-2.5 z-[var(--z-header)] mx-2.5 h-0 lg:top-5 lg:mx-5"
      data-header
    >
      <div className="mx-auto max-w-[2560px] rounded-xl bg-white px-2.5 shadow-[0_1px_3px_0_rgb(0_0_0/0.1),0_1px_2px_-1px_rgb(0_0_0/0.1)] lg:px-5">
        {/* ===== MOBILE BAR (h-10) ===== */}
        <div className="relative flex h-10 items-center justify-between lg:hidden">
          <button
            type="button"
            className="relative inline-flex cursor-pointer items-center justify-center rounded-md p-1"
            aria-expanded={mobileMenuOpen}
            aria-label="Open main menu"
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            <svg
              className="size-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="1.25"
            >
              {mobileMenuOpen ? (
                <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
              ) : (
                <path strokeLinecap="round" d="M3 7h18M3 12h18M3 17h18" />
              )}
            </svg>
          </button>

          <div className="absolute inset-0 mx-auto flex items-center justify-center">
            <Link href="/" title="FreshShoe" className="flex items-center justify-center">
              <span className="text-[17px] font-medium lowercase leading-none tracking-[-0.01em]">
                freshshoe
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/search" aria-label="Search" className="p-1">
              {searchIcon}
            </Link>
            <Link href="/cart" aria-label="View Cart" className="relative p-1">
              {cartIcon}
              <span className={badgeClass}>{badgeText}</span>
            </Link>
          </div>
        </div>

        {/* ===== DESKTOP BAR (h-12) ===== */}
        <div className="relative hidden h-12 items-center justify-between lg:flex">
          <div className="flex flex-1 shrink-0 items-center">
            <Link href="/" title="FreshShoe" className="flex items-center justify-center">
              <span className="text-[21px] font-medium lowercase leading-none tracking-[-0.01em]">
                freshshoe
              </span>
            </Link>
          </div>

          <nav className="flex flex-1 justify-center gap-8">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.key}
                href={link.href}
                className={`cursor-pointer items-center text-xs font-medium uppercase tracking-wider text-black [transition:opacity_0.2s_var(--ease-sine-in-out)] ${
                  hoveredNav && hoveredNav !== link.key ? "opacity-40" : "opacity-100"
                }`}
                onMouseEnter={() => setHoveredNav(link.key)}
                onMouseLeave={() => setHoveredNav("")}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex flex-1 items-center justify-end gap-4">
            <Link
              href="/search"
              aria-label="Search"
              className="[transition:opacity_0.2s_var(--ease-sine-in-out)] hover:opacity-60"
            >
              {searchIcon}
            </Link>

            {isLoggedIn ? (
              <div className="relative" data-user-menu>
                <button
                  type="button"
                  aria-label="Account"
                  aria-expanded={userMenuOpen}
                  className="flex cursor-pointer items-center [transition:opacity_0.2s_var(--ease-sine-in-out)] hover:opacity-60"
                  onClick={() => setUserMenuOpen((v) => !v)}
                >
                  <svg
                    className="size-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="1.25"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                    />
                  </svg>
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 top-full mt-3 w-56 overflow-hidden rounded-xl bg-white py-2 shadow-lg">
                    <p className="truncate border-b border-stroke px-4 pb-2 pt-1 text-xs text-light-charcoal">
                      {user?.email}
                    </p>
                    <Link
                      href="/profile"
                      className="block px-4 py-2.5 text-xs font-medium uppercase tracking-wider transition-colors hover:bg-natural-white-25"
                      onClick={() => setUserMenuOpen(false)}
                    >
                      Account
                    </Link>
                    <Link
                      href="/orders"
                      className="block px-4 py-2.5 text-xs font-medium uppercase tracking-wider transition-colors hover:bg-natural-white-25"
                      onClick={() => setUserMenuOpen(false)}
                    >
                      My Orders
                    </Link>
                    {isAdmin && (
                      <Link
                        href="/admin"
                        className="block px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-red transition-colors hover:bg-natural-white-25"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        Admin
                      </Link>
                    )}
                    <button
                      type="button"
                      className="block w-full cursor-pointer px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider transition-colors hover:bg-natural-white-25"
                      onClick={handleLogout}
                    >
                      Sign Out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href="/login"
                className="text-xs font-medium uppercase tracking-wider text-black [transition:opacity_0.2s_var(--ease-sine-in-out)] hover:opacity-60"
              >
                Sign In
              </Link>
            )}

            <Link href="/cart" aria-label="View Cart" className="relative flex items-center">
              {cartIcon}
              <span className={badgeClass}>{badgeText}</span>
            </Link>
          </div>
        </div>

        {/* ===== MOBILE MENU ===== */}
        {mobileMenuOpen && (
          <div className="border-t border-stroke py-3 lg:hidden">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.key}
                href={link.href}
                className="block py-2.5 text-xs font-medium uppercase tracking-wider"
                onClick={() => setMobileMenuOpen(false)}
              >
                {link.label}
              </Link>
            ))}

            <div className="mt-2 border-t border-stroke pt-3">
              {isLoggedIn ? (
                <>
                  <p className="truncate pb-2 text-xs text-light-charcoal">{user?.email}</p>
                  <Link
                    href="/profile"
                    className="block py-2 text-xs font-medium uppercase tracking-wider"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Account
                  </Link>
                  <Link
                    href="/orders"
                    className="block py-2 text-xs font-medium uppercase tracking-wider"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    My Orders
                  </Link>
                  {isAdmin && (
                    <Link
                      href="/admin"
                      className="block py-2 text-xs font-medium uppercase tracking-wider text-red"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      Admin
                    </Link>
                  )}
                  <button
                    type="button"
                    className="block w-full cursor-pointer py-2 text-left text-xs font-medium uppercase tracking-wider"
                    onClick={handleLogout}
                  >
                    Sign Out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    className="block py-2 text-xs font-medium uppercase tracking-wider"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/order-lookup"
                    className="block py-2 text-xs uppercase tracking-wider text-light-charcoal"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Order Lookup
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
