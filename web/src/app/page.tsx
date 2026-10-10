"use client";

// web/src/app/page.tsx — Trang chủ
// Port từ client/src/views/HomeView.vue
//
// Layout theo nhịp 3 module của allbirds:
//   1. full-bleed hero  — m-2.5, rounded, mono eyebrow / 24px h1 / pill CTA
//      ghim ở góc dưới-phải khung
//   2. category row     — tile aspect-[0.77] radius 20px, gutter 10px,
//      title là pill outline trắng, CTA hiện khi hover
//   3. product carousel — thanh tab mono uppercase, nút nav tròn,
//      slide 300px với gutter 10px
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import api from "@/lib/api";
import ProductCard from "@/components/product/ProductCard";
import LoadingSpinner from "@/components/ui/LoadingSpinner";
import type { Category, Product } from "@/lib/types";

import heroDesktop from "@/assets/banners/26Q1_DasherNZ_Site_Homepage_Hero_Desktop_16x9-3.webp";
import heroMobile from "@/assets/banners/26Q1_DasherNZ_Site_Homepage_Hero_Mobile_9x16_2.webp";
import promoTravel from "@/assets/banners/promo-summer-travel.webp";
import promoArrivals from "@/assets/banners/promo-new-arrivals.webp";
import promoColors from "@/assets/banners/promo-fresh-colors.webp";

const COLOR_PALETTE = [
  "var(--color-slate-blue)",
  "var(--color-charcoal-tile)",
  "var(--color-taupe)",
  "var(--color-sage-green)",
];

const PROMO_CARDS = [
  { image: promoTravel.src, title: "Summer Travel Essentials", alt: "Summer Travel Essentials" },
  { image: promoArrivals.src, title: "New Arrivals", alt: "New Arrivals" },
  { image: promoColors.src, title: "Fresh Colors For Summer", alt: "Fresh Colors For Summer" },
];

export default function HomePage() {
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (async () => {
      try {
        const [productsRes, categoriesRes] = await Promise.all([
          api.get("/products", { params: { featured: true, limit: 12 } }),
          api.get("/categories"),
        ]);
        setFeaturedProducts(productsRes.data.products || []);
        setCategories(categoriesRes.data.categories || []);
      } catch (err) {
        console.error("Failed to load homepage data:", err);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const tiles = categories.slice(0, 4).map((cat, i) => ({
    ...cat,
    image: cat.imageUrl || featuredProducts[i + 1]?.images?.[0]?.url || "",
    color: COLOR_PALETTE[i] || "var(--color-khaki)",
  }));

  function scrollTrack(dir: number) {
    trackRef.current?.scrollBy({ left: dir * 310, behavior: "smooth" });
  }

  return (
    <div>
      {/* ===== 1. FULL-BLEED HERO ===== */}
      <section
        className="relative m-2.5 flex min-h-[520px] overflow-hidden rounded bg-khaki text-white md:min-h-[640px]"
        style={{ height: "calc(100svh - 5.5rem)" }}
      >
        {/* Banner chiến dịch Dasher NZ. Hero lấp đầy chiều cao viewport nên
            ảnh bám theo hình dạng viewport: 16:9 cho landscape, 9:16 cho portrait */}
        <picture className="pointer-events-none absolute inset-0">
          <source media="(orientation: landscape)" srcSet={heroDesktop.src} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={heroMobile.src}
            alt="Dasher NZ sneakers on a city sidewalk"
            fetchPriority="high"
            className="size-full object-cover"
          />
        </picture>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent md:bg-gradient-to-tl md:from-black/45 md:via-transparent md:to-transparent" />

        <div className="pointer-events-none absolute inset-0 flex size-full flex-col items-start justify-end p-5 pt-16 text-left md:flex-row md:items-end md:justify-end md:p-14 md:text-right">
          <p className="relative z-[var(--z-content)] mb-2 font-mono text-xs/5 font-medium uppercase tracking-widest">
            The New Arrivals Collection
          </p>
          <h1 className="relative z-[var(--z-content)] mb-6 font-serif text-3xl/8 tracking-wide md:text-4xl/8">
            Wildly Comfortable. Super Natural.
          </h1>
          <div className="pointer-events-auto relative z-[var(--z-content)] grid grid-cols-2 gap-2">
            <Link href="/collection/mens" className="btn btn-primary">
              Shop Men
            </Link>
            <Link href="/collection/womens" className="btn btn-primary">
              Shop Women
            </Link>
          </div>
        </div>
      </section>

      {/* ===== 2. CATEGORY ROW ===== */}
      {tiles.length > 0 && (
        <section className="relative overflow-hidden p-2.5 text-white">
          <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
            {tiles.map((tile) => (
              <li
                key={tile.id}
                className="group/tile relative aspect-[0.77] overflow-hidden rounded-[var(--radius)] transition-[border-radius] duration-700 ease-[var(--ease-sine-in-out)] hover:rounded-[999px]"
                style={{ backgroundColor: tile.color }}
              >
                {tile.image && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={tile.image}
                    alt={tile.name}
                    loading="lazy"
                    className="size-full object-cover transition-transform duration-700 ease-[var(--ease-sine-in-out)] group-hover/tile:scale-105"
                  />
                )}
                <div className="pointer-events-none absolute inset-0 z-10 bg-black/15 group-hover/tile:bg-earth-overlay" />

                <span className="absolute inset-0 z-20 m-auto flex h-fit w-fit flex-col items-center justify-center gap-2">
                  <span className="btn btn-outline-white pointer-events-none transition-transform duration-500 ease-[var(--ease-sine-in-out)] group-hover/tile:-translate-y-2">
                    {tile.name}
                  </span>
                  <span className="m-auto flex flex-col items-center justify-center gap-2 opacity-0 transition-opacity duration-500 ease-[var(--ease-sine-in-out)] group-hover/tile:opacity-100">
                    <Link
                      href={`/collection?category=${tile.slug}&gender=mens`}
                      className="btn btn-outline-white w-full"
                    >
                      Shop Men
                    </Link>
                    <Link
                      href={`/collection?category=${tile.slug}&gender=womens`}
                      className="btn btn-outline-white w-full"
                    >
                      Shop Women
                    </Link>
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ===== 3. PRODUCT CAROUSEL ===== */}
      <section className="relative my-10">
        <div className="mb-6 flex items-center justify-between">
          <div className="scrollbar-hidden relative flex items-center justify-start gap-5 overflow-x-auto scroll-smooth px-5 md:gap-10">
            <span className="border-b-2 border-black font-mono text-sm font-medium uppercase tracking-wider whitespace-nowrap md:text-base">
              Best Sellers
            </span>
            <Link
              href="/collection"
              className="border-b-2 border-transparent font-mono text-sm uppercase tracking-wider whitespace-nowrap transition-colors duration-300 hover:border-black md:text-base"
            >
              Shop All
            </Link>
          </div>

          <div className="mr-10 hidden items-center justify-end gap-2.5 md:flex">
            <button
              type="button"
              className="btn btn-icon-black size-10"
              title="Previous Product"
              onClick={() => scrollTrack(-1)}
            >
              <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              type="button"
              className="btn btn-icon-black size-10"
              title="Next Product"
              onClick={() => scrollTrack(1)}
            >
              <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        </div>

        {loading ? (
          <LoadingSpinner />
        ) : (
          <div
            ref={trackRef}
            className="scrollbar-hidden flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-smooth px-2.5"
          >
            {featuredProducts.map((product) => (
              <div
                key={product.id}
                className="w-[calc(50%-0.3125rem)] shrink-0 snap-start md:w-[300px]"
              >
                <ProductCard product={product} />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ===== 4. PROMOTIONAL BANNERS (allbirds-style 3-up) ===== */}
      <section className="grid grid-cols-1 gap-2.5 px-2.5 md:grid-cols-3">
        {PROMO_CARDS.map((card) => (
          <div
            key={card.title}
            className="group/promo relative aspect-[0.77] overflow-hidden rounded-[var(--radius)] bg-khaki text-white md:aspect-auto md:min-h-[560px]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={card.image}
              alt={card.alt}
              loading="lazy"
              className="absolute inset-0 size-full object-cover transition-transform duration-700 ease-[var(--ease-sine-in-out)] group-hover/promo:scale-105"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent" />
            <div className="absolute inset-0 flex flex-col justify-between p-6">
              <div />
              <div>
                <h2 className="mb-6 font-serif text-2xl leading-tight tracking-wide md:text-3xl">
                  {card.title}
                </h2>
                <div className="grid grid-cols-2 gap-2">
                  <Link href="/collection?gender=mens" className="btn btn-outline-white">
                    Shop Men
                  </Link>
                  <Link href="/collection?gender=womens" className="btn btn-outline-white">
                    Shop Women
                  </Link>
                </div>
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* ===== 5. BRAND MESSAGE STRIP ===== */}
      <section className="px-2.5 pb-2.5 pt-2.5">
        <div className="grid gap-2.5 rounded-[var(--radius)] bg-natural-white px-6 py-14 text-center md:grid-cols-3 md:px-10">
          <div className="flex flex-col items-center gap-3 px-4">
            <p className="font-mono text-xs uppercase tracking-widest">Natural Materials</p>
            <p className="max-w-xs text-sm text-light-charcoal">
              Merino wool, eucalyptus fibre and sugarcane — softer on your feet, softer on the
              planet.
            </p>
          </div>
          <div className="flex flex-col items-center gap-3 px-4">
            <p className="font-mono text-xs uppercase tracking-widest">Free Shipping</p>
            <p className="max-w-xs text-sm text-light-charcoal">
              On every order over $100, with free returns and exchanges inside 30 days.
            </p>
          </div>
          <div className="flex flex-col items-center gap-3 px-4">
            <p className="font-mono text-xs uppercase tracking-widest">Carbon Footprint</p>
            <p className="max-w-xs text-sm text-light-charcoal">
              Every product carries its carbon number, the way food carries calories.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
