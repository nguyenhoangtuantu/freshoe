"use client";

// web/src/app/cart/page.tsx — Giỏ hàng
// Port từ client/src/views/CartView.vue
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCartStore } from "@/stores/useCartStore";
import { useAuthStore } from "@/stores/useAuthStore";
import { toast } from "@/stores/useToastStore";
import { getApiErrorMessage } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import LoadingSpinner from "@/components/ui/LoadingSpinner";
import { isDbCartItem, type CartItem } from "@/lib/types";

interface Line {
  key: string;
  cartItemId?: number;
  productId: number;
  size: string;
  quantity: number;
  title: string;
  handle: string | null;
  image: string;
  price: number | string;
  lineTotal: number;
  stock: number | null;
  available: boolean;
  /** vì sao dòng này chặn checkout (nếu có) */
  issue: string;
}

/** Giỏ guest và giỏ DB có shape khác nhau — chuẩn hoá về 1 để template không phải phân nhánh */
function toLine(i: CartItem, isGuest = false): Line {
  const db = isDbCartItem(i);

  const stock = i.stock ?? null;
  const quantity = i.quantity;

  const issue = (() => {
    if (stock === 0) return "Sold out";
    const inactive = db ? !i.product.isActive : i.unavailable;
    if (inactive) return "No longer available";
    if (stock !== null && stock < quantity)
      return `Only ${stock} left in size ${i.size}`;
    if ((isGuest || !db) && quantity > 5)
      return "Guest carts are limited to 5 pairs per item";
    return "";
  })();

  const available = db
    ? i.available
    : !i.unavailable && (stock === null || stock >= quantity) && quantity <= 5;

  return {
    key: db ? `db-${i.cartItemId}` : `local-${i.productId}-${i.size}`,
    cartItemId: db ? i.cartItemId : undefined,
    productId: i.productId,
    size: i.size,
    quantity,
    title: db ? i.product.title : i.title,
    handle: db ? i.product.handle : i.handle,
    image: db ? i.product.images?.[0]?.url || "" : i.image,
    price: db ? i.product.price : (i.price ?? 0),
    lineTotal: db ? i.lineTotal : Number(i.price || 0) * quantity,
    stock,
    available,
    issue,
  };
}

export default function CartPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const isGuest = !user;

  const [mounted, setMounted] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [couponError, setCouponError] = useState("");
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [updatingKey, setUpdatingKey] = useState("");

  // Snapshot state của store — cart chứa hàm getter nên phải tự subscribe
  const [snap, setSnap] = useState(() => readSnapshot(isGuest));

  function readSnapshot(guestMode: boolean) {
    const s = useCartStore.getState();
    return {
      isGuest: guestMode,
      lines: s.items().map((i) => toLine(i, guestMode)),
      itemCount: s.itemCount(),
      subtotal: s.subtotal(),
      shippingFee: s.shippingFee(),
      discount: s.discount(),
      total: s.total(),
      hasUnavailableItems: s.hasUnavailableItems(),
      isEmpty: s.isEmpty(),
      loading: s.loading,
      refreshing: s.refreshing,
      appliedCoupon: s.appliedCoupon,
    };
  }

  useEffect(() => {
    setMounted(true);
    const sync = () => setSnap(readSnapshot(!useAuthStore.getState().user));
    sync();
    const unsubCart = useCartStore.subscribe(sync);
    const unsubAuth = useAuthStore.subscribe(sync);
    useCartStore.getState().loadCart();
    return () => {
      unsubCart();
      unsubAuth();
    };
  }, []);

  const freeShippingGap = Math.max(0, 100 - snap.subtotal);
  const atStockLimit = (line: Line) =>
    line.stock !== null && line.quantity >= line.stock;
  const atGuestLimit = (line: Line) => snap.isGuest && line.quantity >= 5;
  const isAtQuantityCap = (line: Line) => atStockLimit(line) || atGuestLimit(line);

  async function updateQuantity(line: Line, quantity: number) {
    setUpdatingKey(line.key);
    try {
      await useCartStore.getState().setQuantity(line, quantity);
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Could not update the quantity"));
    } finally {
      setUpdatingKey("");
    }
  }

  function changeQuantity(line: Line, delta: number) {
    const next = line.quantity + delta;
    if (next < 1) return;
    // Chỉ chặn khi TĂNG — dòng đang vượt tồn kho hoặc vượt hạn mức vẫn phải giảm được
    if (delta > 0) {
      if (line.stock !== null && next > line.stock) {
        toast.warning(`Only ${line.stock} left in size ${line.size}`);
        return;
      }
      if (snap.isGuest && next > 5) {
        toast.warning("Guest carts are limited to 5 pairs per item");
        return;
      }
    }
    updateQuantity(line, next);
  }

  async function removeLine(line: Line) {
    setUpdatingKey(line.key);
    try {
      await useCartStore.getState().removeLine(line);
      toast.success("Removed from cart");
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Could not remove that item"));
    } finally {
      setUpdatingKey("");
    }
  }

  async function applyCoupon(e: React.FormEvent) {
    e.preventDefault();
    const code = couponCode.trim();
    if (!code) return;

    setCouponError("");
    setApplyingCoupon(true);
    try {
      const data = await useCartStore.getState().validateCoupon(code);
      if (data.valid) {
        toast.success(`Applied ${data.coupon.code}`);
        setCouponCode("");
      }
    } catch (e) {
      setCouponError(getApiErrorMessage(e, "That promo code is not valid"));
    } finally {
      setApplyingCoupon(false);
    }
  }

  function removeCoupon() {
    useCartStore.getState().clearCoupon();
    setCouponError("");
  }

  function goToCheckout() {
    if (snap.hasUnavailableItems) {
      if (snap.isGuest && snap.lines.some((l) => l.quantity > 5)) {
        toast.error("Guest carts are limited to 5 pairs per item");
      } else if (snap.isGuest && snap.itemCount > 10) {
        toast.error("Guest carts are limited to 10 pairs in total");
      } else {
        toast.error("Some items are sold out or over the available stock");
      }
      return;
    }
    router.push(snap.isGuest ? "/login?redirect=/checkout" : "/checkout");
  }

  return (
    <div className="page pb-12">
      <div className="mb-6">
        <p className="mb-2 font-mono text-xs uppercase tracking-widest text-light-charcoal">
          Your order
        </p>
        <h1 className="font-serif text-2xl md:text-3xl">Cart</h1>
      </div>

      {!mounted || snap.loading || snap.refreshing ? (
        <LoadingSpinner />
      ) : snap.isEmpty ? (
        <div className="rounded-[var(--radius)] bg-white py-20 text-center">
          <p className="mb-6 font-serif text-2xl">Your cart is empty</p>
          <Link
            href="/collection"
            className="btn btn-secondary btn-large mx-auto w-fit"
          >
            Continue Shopping
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-3">
          {/* LINE ITEMS */}
          <div className="grid content-start gap-2.5 lg:col-span-2">
            {snap.isGuest && snap.itemCount > 10 && (
              <div className="rounded-xl border border-red/20 bg-red/5 p-3 text-xs text-red">
                Guest carts are limited to 10 pairs in total (currently {snap.itemCount}). Please reduce items or{" "}
                <Link
                  href="/login?redirect=/cart"
                  className="font-medium underline hover:text-black"
                >
                  sign in
                </Link>{" "}
                to continue.
              </div>
            )}
            {snap.lines.map((line) => (
              <div
                key={line.key}
                className={`flex gap-4 rounded-[var(--radius)] bg-white p-4 transition-colors ${
                  updatingKey === line.key ? "opacity-60" : ""
                } ${line.issue ? "ring-1 ring-red/40" : ""}`}
              >
                <Link
                  href={line.handle ? `/product/${line.handle}` : "/collection"}
                  className="size-24 flex-shrink-0 overflow-hidden rounded-xl bg-natural-white-25"
                >
                  {line.image && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={line.image}
                      alt={line.title}
                      className="size-full object-cover"
                      loading="lazy"
                    />
                  )}
                </Link>

                <div className="min-w-0 flex-1">
                  <div className="flex justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={
                          line.handle
                            ? `/product/${line.handle}`
                            : "/collection"
                        }
                        className="block truncate text-xs font-medium uppercase tracking-wider hover:underline md:text-sm"
                      >
                        {line.title || "Product"}
                      </Link>
                      <p className="mt-1 text-xs tracking-wide text-light-charcoal">
                        Size {line.size}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={updatingKey === line.key}
                      className="flex-shrink-0 cursor-pointer text-xs tracking-wide text-light-charcoal underline transition-colors hover:text-black"
                      onClick={() => removeLine(line)}
                    >
                      Remove
                    </button>
                  </div>

                  {line.issue ? (
                    <p className="mt-2 text-xs tracking-wide text-red">
                      {line.issue}
                      {line.stock !== null &&
                        line.stock > 0 &&
                        line.stock < line.quantity && (
                          <button
                            type="button"
                            disabled={updatingKey === line.key}
                            className="ml-1 cursor-pointer underline transition-colors hover:text-black"
                            onClick={() =>
                              updateQuantity(line, line.stock as number)
                            }
                          >
                            Change to {line.stock}
                          </button>
                        )}
                      {snap.isGuest &&
                        line.quantity > 5 &&
                        (line.stock === null || line.stock >= 5) && (
                          <button
                            type="button"
                            disabled={updatingKey === line.key}
                            className="ml-1 cursor-pointer underline transition-colors hover:text-black"
                            onClick={() => updateQuantity(line, 5)}
                          >
                            Change to 5
                          </button>
                        )}
                    </p>
                  ) : atStockLimit(line) ? (
                    <p className="mt-2 text-xs tracking-wide text-light-charcoal">
                      Max quantity · {line.stock} in stock
                    </p>
                  ) : atGuestLimit(line) ? (
                    <p className="mt-2 text-xs tracking-wide text-light-charcoal">
                      Max quantity · 5 pairs limit for guests
                    </p>
                  ) : line.stock !== null && line.stock <= 5 ? (
                    <p className="mt-2 text-xs tracking-wide text-red">
                      Only {line.stock} left
                    </p>
                  ) : null}

                  <div className="mt-3 flex items-center justify-between">
                    <div
                      className={`flex items-center rounded-full border transition-colors ${
                        line.issue ? "border-red text-red" : "border-stroke"
                      }`}
                    >
                      <button
                        type="button"
                        disabled={
                          line.quantity <= 1 || updatingKey === line.key
                        }
                        aria-label="Decrease quantity"
                        className="flex size-8 cursor-pointer items-center justify-center text-light-charcoal transition-colors hover:text-black disabled:opacity-30"
                        onClick={() => changeQuantity(line, -1)}
                      >
                        −
                      </button>
                      <span
                        className={`w-8 text-center text-sm ${
                          line.issue ? "font-semibold text-red" : ""
                        }`}
                      >
                        {line.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={
                          updatingKey === line.key ||
                          !line.available ||
                          isAtQuantityCap(line)
                        }
                        aria-label="Increase quantity"
                        className="flex size-8 cursor-pointer items-center justify-center text-light-charcoal transition-colors hover:text-black disabled:opacity-30"
                        onClick={() => changeQuantity(line, 1)}
                      >
                        +
                      </button>
                    </div>

                    <div className="text-right">
                      <p className="text-sm font-medium uppercase tracking-wider">
                        {formatPrice(line.lineTotal)}
                      </p>
                      {line.quantity > 1 && (
                        <p className="text-xs text-light-charcoal">
                          {formatPrice(line.price)} each
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}

            <Link
              href="/collection"
              className="px-1 text-xs tracking-wide text-light-charcoal underline transition-colors hover:text-black"
            >
              ← Continue shopping
            </Link>
          </div>

          {/* SUMMARY */}
          <div className="lg:col-span-1">
            <div className="rounded-[var(--radius)] bg-white p-6 lg:sticky lg:top-[calc(var(--header-height)+var(--header-inset)+0.75rem)]">
              <h2 className="mb-5 font-mono text-xs uppercase tracking-widest">
                Order summary
              </h2>

              {/* Promo code */}
              <div className="mb-5">
                {snap.appliedCoupon ? (
                  <div className="flex items-center justify-between rounded-xl bg-green/10 p-3">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-green">
                        {snap.appliedCoupon.code}
                      </p>
                      <p className="text-xs text-light-charcoal">
                        Saves{" "}
                        {snap.appliedCoupon.type === "percent"
                          ? `${snap.appliedCoupon.value}%`
                          : formatPrice(snap.appliedCoupon.value)}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="cursor-pointer text-xs text-light-charcoal underline hover:text-black"
                      onClick={removeCoupon}
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <form className="flex gap-2" onSubmit={applyCoupon}>
                    <input
                      type="text"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value)}
                      placeholder="Promo code"
                      className="field min-w-0 flex-1 uppercase"
                    />
                    <button
                      type="submit"
                      disabled={applyingCoupon || !couponCode.trim()}
                      className="btn btn-outline-black"
                    >
                      {applyingCoupon ? "…" : "Apply"}
                    </button>
                  </form>
                )}
                {couponError && (
                  <p className="mt-2 text-xs text-red">{couponError}</p>
                )}
              </div>

              {/* Totals */}
              <div className="grid gap-2 border-t border-stroke pt-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-light-charcoal">Subtotal</span>
                  <span>{formatPrice(snap.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-light-charcoal">Shipping</span>
                  <span>
                    {snap.shippingFee === 0
                      ? "Free"
                      : formatPrice(snap.shippingFee)}
                  </span>
                </div>
                {snap.discount > 0 && (
                  <div className="flex justify-between text-green">
                    <span>Discount</span>
                    <span>−{formatPrice(snap.discount)}</span>
                  </div>
                )}
                <div className="mt-3 flex justify-between border-t border-stroke pt-3 text-sm font-medium uppercase tracking-wider">
                  <span>Total</span>
                  <span>{formatPrice(snap.total)}</span>
                </div>
              </div>

              {freeShippingGap > 0 && (
                <p className="mt-4 rounded-xl bg-natural-white-25 p-3 text-xs text-light-charcoal">
                  Add{" "}
                  <span className="font-medium text-black">
                    {formatPrice(freeShippingGap)}
                  </span>{" "}
                  more for free ground shipping.
                </p>
              )}

              <button
                type="button"
                disabled={snap.hasUnavailableItems}
                className="btn btn-secondary btn-large mt-5 w-full"
                onClick={goToCheckout}
              >
                {snap.isGuest ? "Sign in to checkout" : "Checkout"}
              </button>

              {snap.hasUnavailableItems && (
                <p className="mt-3 text-center text-xs text-red">
                  {snap.isGuest && snap.lines.some((l) => l.quantity > 5)
                    ? "Guest carts are limited to 5 pairs per item. Please adjust quantities to continue."
                    : snap.isGuest && snap.itemCount > 10
                    ? "Guest carts are limited to 10 total pairs. Please reduce total items to continue."
                    : "Fix the sold-out or over-stock items to continue."}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
