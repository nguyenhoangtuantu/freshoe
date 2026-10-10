"use client";

// web/src/components/product/ProductCard.tsx
// Port từ client/src/components/product/ProductCard.vue
//
// allbirds' product card: tile trắng bo rounded-2xl trên nền natural-white.
// Ảnh vuông tràn lên 2 góc trên, khối text nằm trong p-2.5 / sm:p-4 với gap 10px,
// mọi label là 12px medium uppercase tracking-wider (dòng colourway là ngoại lệ —
// weight thường, sentence case).
import Link from "next/link";
import type { Product } from "@/lib/types";

function formatPrice(val: number | string | null | undefined): string {
  const num = Number(val);
  if (Number.isNaN(num)) return "0";
  return num % 1 === 0 ? num.toFixed(0) : num.toFixed(2);
}

export default function ProductCard({ product }: { product: Product }) {
  const mainImage = product.images?.[0]?.url || "";
  const hoverImage = product.images?.[1]?.url || "";

  const isOnSale = (() => {
    if (typeof product.isOnSale === "boolean") return product.isOnSale;
    const compare = Number(product.compareAtPrice);
    const price = Number(product.price);
    return Boolean(compare && compare > price);
  })();

  const discountPercent = (() => {
    const given = Number(product.discountPercent);
    if (given > 0) return Math.round(given);
    if (!isOnSale) return 0;
    const compare = Number(product.compareAtPrice);
    const price = Number(product.price);
    if (!compare || compare <= price) return 0;
    return Math.round((1 - price / compare) * 100);
  })();

  const categoryName = (() => {
    const c = product.category;
    if (c && typeof c === "object" && c.name) return c.name;
    if (typeof c === "string") return c;
    return "";
  })();

  const badge = (() => {
    if (isOnSale) return discountPercent > 0 ? `${discountPercent}% off` : "Sale";
    if (product.isFeatured || product.isNew) return "New";
    return "";
  })();

  return (
    <Link
      href={`/product/${product.handle}`}
      className="group relative flex h-full flex-col rounded-2xl bg-white transition-all duration-300 ease-[var(--ease-sine-in-out)] hover:shadow-[0_4px_20px_-4px_rgb(0_0_0/0.12)]"
    >
      {/* Badge row */}
      {badge && (
        <div className="absolute left-2.5 right-2.5 top-2.5 z-20 flex items-center justify-between md:left-5 md:right-5 md:top-5">
          <span className="rounded-full bg-natural-white p-2 text-xs/none font-medium uppercase tracking-wider text-black">
            {badge}
          </span>
        </div>
      )}

      {/* Image */}
      <div className="relative z-10 aspect-square">
        <div className="absolute inset-0 overflow-hidden rounded-t-2xl">
          {mainImage ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={mainImage}
              alt={product.title}
              loading="lazy"
              className={`size-full object-cover transition-opacity duration-500 ease-[var(--ease-sine-in-out)] ${
                hoverImage ? "group-hover:opacity-0" : ""
              }`}
            />
          ) : (
            <div className="flex size-full items-center justify-center bg-natural-white-25 text-xs uppercase tracking-wider text-light-charcoal">
              No Image
            </div>
          )}
          {hoverImage && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={hoverImage}
              alt={product.title}
              loading="lazy"
              className="absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 ease-[var(--ease-sine-in-out)] group-hover:opacity-100"
            />
          )}
        </div>
      </div>

      {/* Info */}
      <div className="mt-auto flex flex-col gap-2.5 justify-self-end p-2.5 sm:p-4">
        <div className="flex h-full flex-col gap-1">
          <p className="font-sans text-xs font-medium uppercase tracking-wider md:truncate md:overflow-hidden md:text-ellipsis md:text-sm">
            {product.title}
          </p>
          <p className="min-h-[1.5em] truncate text-ellipsis text-xs tracking-wider md:text-sm">
            {categoryName}
          </p>
          <p className="flex items-center gap-1.5 font-sans text-xs font-medium uppercase tracking-wider md:text-sm">
            <span className={isOnSale ? "text-red" : ""}>
              ${formatPrice(product.price)}
            </span>
            {isOnSale && (
              <span className="font-normal text-light-charcoal line-through">
                ${formatPrice(product.compareAtPrice)}
              </span>
            )}
          </p>
        </div>
      </div>
    </Link>
  );
}
