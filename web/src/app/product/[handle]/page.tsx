"use client";

// web/src/app/product/[handle]/page.tsx — Trang chi tiết sản phẩm (PDP)
// Port từ client/src/views/ProductView.vue
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import api, { getApiErrorMessage } from "@/lib/api";
import { useCartStore } from "@/stores/useCartStore";
import { useAuthStore } from "@/stores/useAuthStore";
import { toast } from "@/stores/useToastStore";
import ProductCard from "@/components/product/ProductCard";
import LoadingSpinner from "@/components/ui/LoadingSpinner";
import type { Product } from "@/lib/types";

interface Review {
  id: number;
  rating: number;
  comment?: string | null;
  createdAt: string;
  user?: { name?: string } | null;
}

export default function ProductPage({ params }: { params: { handle: string } }) {
  const handle = params.handle;

  const user = useAuthStore((s) => s.user);
  const addItem = useCartStore((s) => s.addItem);
  const addItemLocal = useCartStore((s) => s.addItemLocal);

  const [product, setProduct] = useState<Product | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewStats, setReviewStats] = useState({ averageRating: 0, totalReviews: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedSize, setSelectedSize] = useState("");
  const [selectedQuantity] = useState(1);
  const [addingToCart, setAddingToCart] = useState(false);
  const [openPanel, setOpenPanel] = useState("description");

  const images = product?.images || [];
  const variants = product?.variants || [];

  const isOnSale = (() => {
    if (!product) return false;
    const compare = Number(product.compareAtPrice);
    const price = Number(product.price);
    return Boolean(compare && compare > price);
  })();

  const discountPercent = (() => {
    if (!isOnSale || !product) return 0;
    const compare = Number(product.compareAtPrice);
    const price = Number(product.price);
    return Math.round((1 - price / compare) * 100);
  })();

  const selectedVariant = variants.find((v) => v.size === selectedSize);
  const isOutOfStock = selectedVariant ? selectedVariant.stock <= 0 : false;

  const averageRating =
    reviewStats.totalReviews > 0
      ? reviewStats.averageRating
      : Number(product?.rating || 0);
  const totalReviews =
    reviewStats.totalReviews > 0
      ? reviewStats.totalReviews
      : Number(product?.reviewCount || 0);

  const fetchProduct = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get(`/products/${handle}`);
      if (!data?.product) {
        setError("Product not found");
        return;
      }

      setProduct(data.product);
      setRelatedProducts(data.relatedProducts || []);

      // Tự chọn size còn hàng đầu tiên
      const firstInStock = data.product.variants?.find((v: { stock: number }) => v.stock > 0);
      if (firstInStock) setSelectedSize(firstInStock.size);
      else if (data.product.variants?.length) setSelectedSize(data.product.variants[0].size);
      else setSelectedSize("");

      // Reviews là optional
      if (data.product.id) {
        try {
          const reviewRes = await api.get(`/reviews/${data.product.id}`);
          setReviews(reviewRes.data.reviews || []);
          setReviewStats({
            averageRating: reviewRes.data.averageRating || 0,
            totalReviews: reviewRes.data.totalReviews || 0,
          });
        } catch {
          /* reviews optional */
        }
      }
    } catch (e) {
      setError(getApiErrorMessage(e, "Product not found"));
    } finally {
      setLoading(false);
    }
  }, [handle]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    fetchProduct();
  }, [fetchProduct]);

  async function addToCart() {
    if (!product) return;
    if (!selectedSize) {
      toast.warning("Please select a size");
      return;
    }
    if (isOutOfStock) {
      toast.error("This size is sold out");
      return;
    }

    // Số đôi cùng size đã có trong giỏ. Tồn kho kiểm theo TỔNG (giỏ + lần thêm),
    // đúng quy tắc server áp dụng ở /cart/add.
    const cartState = useCartStore.getState();
    const inCartQty = cartState.quantityOf(product.id, selectedSize);
    const stock = selectedVariant?.stock ?? 0;
    if (inCartQty + selectedQuantity > stock) {
      toast.warning(
        inCartQty >= stock
          ? `All ${stock} pairs in size ${selectedSize} are already in your cart`
          : `Only ${stock - inCartQty} more available in size ${selectedSize}`,
      );
      return;
    }

    // Khách vãng lai: giới hạn 5 đôi / mẫu và tối đa 10 đôi / đơn hàng
    if (!user) {
      if (inCartQty + selectedQuantity > 5) {
        toast.warning(
          inCartQty >= 5
            ? "Guest orders are limited to 5 pairs per item (already reached in cart)"
            : `Guest orders are limited to 5 pairs per item (you already have ${inCartQty} in cart)`,
        );
        return;
      }
      if (cartState.itemCount() + selectedQuantity > 10) {
        toast.warning(
          "Guest orders are limited to 10 pairs in total. Please sign in to place larger orders.",
        );
        return;
      }
    }

    setAddingToCart(true);
    try {
      if (user) {
        await addItem(product.id, selectedSize, selectedQuantity);
      } else {
        addItemLocal(product.id, selectedSize, selectedQuantity, {
          title: product.title,
          price: product.price,
          handle: product.handle,
          image: images[0]?.url,
        });
      }
      toast.success("Added to cart!");
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Failed to add item to cart"));
    } finally {
      setAddingToCart(false);
    }
  }

  // PDP accordions — allbirds xếp các panel này dưới buy box
  const panels = product
    ? [
        {
          key: "description",
          title: "Description",
          body: product.description || "No description available for this product.",
        },
        {
          key: "materials",
          title: "Materials",
          body: `Made with ${product.material || "natural materials"}, sourced from responsibly managed suppliers. Machine washable on a gentle cycle.`,
        },
        {
          key: "shipping",
          title: "Shipping & Returns",
          body: "Free ground shipping on orders over $100. Free returns and exchanges within 30 days of delivery.",
        },
      ]
    : [];

  if (loading) {
    return (
      <div className="page pb-10">
        <div className="flex min-h-[50vh] items-center justify-center py-24">
          <LoadingSpinner />
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="page pb-10">
        <div className="mx-auto my-12 max-w-lg rounded-[var(--radius)] bg-white px-6 py-20 text-center">
          <h2 className="mb-3 font-serif text-2xl md:text-3xl">Product Not Found</h2>
          <p className="mb-6 text-sm text-light-charcoal">
            {error || "The requested product could not be found."}
          </p>
          <Link href="/collection" className="btn btn-secondary btn-large mx-auto w-fit">
            Back to Shop
          </Link>
        </div>
      </div>
    );
  }

  const categoryName =
    product.category && typeof product.category === "object" ? product.category.name : "";

  return (
    <div className="page pb-10">
      {/* Breadcrumb */}
      <nav className="mb-2.5 text-xs/4 text-light-charcoal" aria-label="breadcrumbs">
        <ol className="flex min-w-0 items-center overflow-x-hidden [&>li]:tracking-wide">
          <li className="min-w-0">
            <Link href="/" className="hover:underline">
              Home
            </Link>
          </li>
          <li className="min-w-0">
            <span className="mx-1.5">/</span>
            <Link href="/collection" className="hover:underline">
              Shoes
            </Link>
          </li>
          <li className="min-w-0">
            <span className="mx-1.5">/</span>
            <span className="truncate whitespace-nowrap text-black" aria-current="page">
              {product.title}
            </span>
          </li>
        </ol>
      </nav>

      <div className="grid items-start gap-2.5 lg:grid-cols-[1fr_400px] xl:grid-cols-[1fr_460px] xl:gap-8">
        {/* ===== GALLERY ===== */}
        <div className="grid gap-2.5 sm:grid-cols-2">
          {images.length > 0 ? (
            images.map((img, idx) => (
              <div
                key={img.id || idx}
                className={`aspect-square overflow-hidden rounded-[var(--radius)] bg-white ${
                  idx === 0 ? "sm:col-span-2" : ""
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.url}
                  alt={`${product.title} — view ${idx + 1}`}
                  loading={idx === 0 ? "eager" : "lazy"}
                  className="size-full object-cover"
                />
              </div>
            ))
          ) : (
            <div className="col-span-full flex aspect-square items-center justify-center rounded-[var(--radius)] bg-white text-xs uppercase tracking-wider text-light-charcoal">
              No Image
            </div>
          )}
        </div>

        {/* ===== INFO PANEL ===== */}
        <div className="flex flex-col gap-6 py-2 lg:sticky lg:top-[calc(var(--header-height)+var(--header-inset)+0.75rem)]">
          <div className="flex flex-col gap-3">
            <h1 className="font-serif text-2xl md:text-3xl">{product.title}</h1>

            {categoryName && (
              <p className="font-mono text-xs uppercase tracking-wider text-light-charcoal md:text-sm">
                {categoryName}
                {product.material ? ` · ${product.material}` : ""}
              </p>
            )}

            <div className="flex flex-row items-baseline gap-2">
              <div className="flex items-center gap-1.5 text-lg font-medium uppercase tracking-wider">
                <span className={isOnSale ? "text-red" : "text-black"}>
                  ${Number(product.price).toFixed(2)}
                </span>
                {isOnSale && (
                  <span className="text-sm font-normal text-light-charcoal line-through">
                    ${Number(product.compareAtPrice).toFixed(2)}
                  </span>
                )}
              </div>
              <div className="ml-1 flex items-center self-stretch md:ml-0">
                <span className="block rounded-full bg-natural-white px-2 py-1 text-xs font-medium uppercase italic leading-4 tracking-wider">
                  {isOnSale ? `${discountPercent}% off` : "+ Free shipping"}
                </span>
              </div>
            </div>

            {/* Rating */}
            <div className="flex items-center gap-2 text-xs tracking-wide">
              <span className="text-black" aria-hidden="true">
                {"★".repeat(Math.round(averageRating))}
                {"☆".repeat(5 - Math.round(averageRating))}
              </span>
              <span className="text-light-charcoal">
                {totalReviews > 0
                  ? `${averageRating.toFixed(1)} (${totalReviews} ${totalReviews === 1 ? "review" : "reviews"})`
                  : "No reviews yet"}
              </span>
            </div>
          </div>

          {/* ===== SIZE SELECTOR ===== */}
          <div className="flex w-full flex-col gap-4">
            <div className="flex gap-4 text-sm uppercase">
              <span className="border-b border-black font-mono tracking-wider">
                {product.gender === "womens" ? "Women's Sizes" : "Men's Sizes"}
              </span>
              {selectedSize && (
                <span className="font-mono tracking-wider text-light-charcoal">
                  Selected: {selectedSize}
                </span>
              )}
            </div>

            <ul className="grid grid-cols-4 gap-2 sm:grid-cols-5 xl:grid-cols-6">
              {variants.map((variant) => (
                <li key={variant.id} className="relative overflow-hidden">
                  <button
                    type="button"
                    disabled={variant.stock <= 0}
                    aria-label={`Select size ${variant.size}`}
                    className={`btn-size ${selectedSize === variant.size ? "btn-size--selected" : ""}`}
                    onClick={() => variant.stock > 0 && setSelectedSize(variant.size)}
                  >
                    {variant.size}
                    {variant.stock <= 0 && (
                      <span
                        className="crossed-bg pointer-events-none absolute inset-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </li>
              ))}
            </ul>

            {variants.length === 0 ? (
              <p className="text-xs tracking-wide text-light-charcoal">
                No sizes available for this product.
              </p>
            ) : selectedVariant && selectedVariant.stock > 0 && selectedVariant.stock <= 5 ? (
              <p className="text-xs tracking-wide text-red">
                Only {selectedVariant.stock} left in size {selectedSize}
              </p>
            ) : null}
          </div>

          {/* ===== ADD TO CART ===== */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={addingToCart || isOutOfStock || variants.length === 0}
              className="btn btn-secondary btn-large btn-add-to-cart"
              onClick={addToCart}
            >
              {addingToCart
                ? "Adding…"
                : isOutOfStock
                  ? "Sold Out"
                  : `Add to Cart — $${Number(product.price).toFixed(2)}`}
            </button>
          </div>

          {/* ===== ACCORDIONS ===== */}
          <div className="border-t border-stroke">
            {panels.map((panel) => (
              <div key={panel.key} className="border-b border-stroke">
                <button
                  type="button"
                  className="flex w-full cursor-pointer items-center justify-between py-4 text-left"
                  aria-expanded={openPanel === panel.key}
                  onClick={() => setOpenPanel(openPanel === panel.key ? "" : panel.key)}
                >
                  <span className="font-mono text-xs uppercase tracking-widest">{panel.title}</span>
                  <span className="leading-none">{openPanel === panel.key ? "−" : "+"}</span>
                </button>
                {openPanel === panel.key && (
                  <div className="whitespace-pre-line pb-5 text-sm leading-relaxed text-light-charcoal">
                    {panel.body}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ===== REVIEWS ===== */}
      <section className="mt-16">
        <h2 className="mb-6 font-mono text-sm font-medium uppercase tracking-wider md:text-base">
          Reviews ({totalReviews})
        </h2>

        {reviews.length > 0 ? (
          <div className="grid gap-2.5 md:grid-cols-2">
            {reviews.map((review) => (
              <article key={review.id} className="rounded-[var(--radius)] bg-white p-5">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm" aria-hidden="true">
                      {"★".repeat(review.rating)}
                      {"☆".repeat(5 - review.rating)}
                    </span>
                    <span className="text-xs font-medium uppercase tracking-wider">
                      {review.user?.name || "Anonymous"}
                    </span>
                  </div>
                  <span className="text-xs text-light-charcoal">
                    {new Date(review.createdAt).toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                </div>
                {review.comment && (
                  <p className="text-sm leading-relaxed text-light-charcoal">{review.comment}</p>
                )}
              </article>
            ))}
          </div>
        ) : (
          <p className="text-sm text-light-charcoal">
            No customer reviews yet. Be the first to review.
          </p>
        )}
      </section>

      {/* ===== RELATED ===== */}
      {relatedProducts.length > 0 && (
        <section className="mt-16">
          <h2 className="mb-6 font-mono text-sm font-medium uppercase tracking-wider md:text-base">
            You May Also Like
          </h2>
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
            {relatedProducts.map((rp) => (
              <ProductCard key={rp.id} product={rp} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
