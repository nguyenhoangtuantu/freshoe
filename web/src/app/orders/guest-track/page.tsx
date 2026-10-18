"use client";

// web/src/app/orders/guest-track/page.tsx — Xem tất cả đơn hàng qua Magic Link (Guest & Registered)
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import api, { getApiErrorMessage } from "@/lib/api";
import { formatPrice, formatDate, formatAddress, paymentMethodLabel } from "@/lib/format";
import LoadingSpinner from "@/components/ui/LoadingSpinner";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";
import type { Order } from "@/lib/types";

function GuestTrackContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      setError("No tracking token provided. Please request a new lookup link.");
      return;
    }

    let isMounted = true;

    async function verify() {
      setLoading(true);
      setError("");
      try {
        const { data } = await api.post("/orders/lookup/verify", { token });
        if (isMounted) {
          setEmail(data.email || "");
          const orderList = data.orders || [];
          setOrders(orderList);
          if (orderList.length > 0) {
            setExpandedId(orderList[0].id); // Mở sẵn đơn hàng mới nhất
          }
        }
      } catch (err) {
        if (isMounted) {
          setError(
            getApiErrorMessage(
              err,
              "This tracking link is invalid or has expired (links expire after 15 minutes).",
            ),
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    verify();

    return () => {
      isMounted = false;
    };
  }, [token]);

  if (loading) {
    return (
      <div className="page mx-auto max-w-4xl py-16 text-center">
        <LoadingSpinner />
        <p className="mt-4 text-xs font-mono tracking-widest uppercase text-light-charcoal">
          Verifying secure link…
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page mx-auto max-w-2xl py-12">
        <div className="rounded-[var(--radius)] bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-red/10 text-2xl text-red">
            ✕
          </div>
          <h1 className="mb-2 font-serif text-2xl">Link Expired or Invalid</h1>
          <p className="mb-6 text-sm text-light-charcoal">{error}</p>
          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/order-lookup" className="btn btn-secondary btn-large">
              Request a New Link
            </Link>
            <Link href="/collection" className="btn btn-outline-black">
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page mx-auto max-w-4xl pb-16">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-2">
          <span className="inline-flex items-center rounded-full bg-green/10 px-2.5 py-0.5 text-xs font-medium text-green">
            Verified Guest Session
          </span>
          <p className="font-mono text-xs uppercase tracking-widest text-light-charcoal">
            {email}
          </p>
        </div>
        <h1 className="font-serif text-2xl md:text-3xl">All Your Orders</h1>
        <p className="mt-1 text-xs text-light-charcoal">
          Showing all orders placed with <strong>{email}</strong>. This secure link remains active for 15 minutes.
        </p>
      </div>

      {/* Orders List */}
      {orders.length === 0 ? (
        <div className="rounded-[var(--radius)] bg-white py-20 text-center shadow-sm">
          <p className="mb-3 font-serif text-2xl">No orders found</p>
          <p className="mb-6 text-sm text-light-charcoal">
            There are no placed orders associated with {email}.
          </p>
          <Link href="/collection" className="btn btn-secondary btn-large mx-auto w-fit">
            Start Shopping
          </Link>
        </div>
      ) : (
        <div className="grid gap-4">
          {orders.map((order) => {
            const isExpanded = expandedId === order.id;
            return (
              <div
                key={order.id}
                className="overflow-hidden rounded-[var(--radius)] bg-white border border-stroke transition-all"
              >
                {/* Summary bar / Click to toggle */}
                <div
                  role="button"
                  tabIndex={0}
                  className="flex flex-wrap items-center justify-between gap-4 p-5 cursor-pointer hover:bg-natural-white-25 transition-colors"
                  onClick={() => setExpandedId(isExpanded ? null : order.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      setExpandedId(isExpanded ? null : order.id);
                    }
                  }}
                >
                  <div className="flex items-center gap-4">
                    {/* First product thumbnail */}
                    <div className="size-14 flex-shrink-0 overflow-hidden rounded-xl bg-natural-white-25 border border-stroke">
                      {order.items?.[0]?.productImage ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={order.items[0].productImage}
                          alt={order.items[0].productTitle}
                          className="size-full object-cover"
                        />
                      ) : (
                        <div className="size-full flex items-center justify-center text-xs text-light-charcoal font-mono">
                          SHOE
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold uppercase tracking-wider">
                          {order.orderNumber}
                        </p>
                        <OrderStatusBadge status={order.status} />
                      </div>
                      <p className="mt-1 text-xs text-light-charcoal">
                        Placed on {formatDate(order.createdAt)} · {order.items?.length || 0} item
                        {(order.items?.length || 0) > 1 ? "s" : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-right">
                    <div>
                      <p className="text-sm font-medium uppercase tracking-wider">
                        {formatPrice(order.total)}
                      </p>
                      <p className="text-xs text-light-charcoal">
                        {paymentMethodLabel(order.paymentMethod)}
                      </p>
                    </div>
                    <span className="text-light-charcoal text-sm font-bold">
                      {isExpanded ? "▲" : "▼"}
                    </span>
                  </div>
                </div>

                {/* Expanded Details */}
                {isExpanded && (
                  <div className="border-t border-stroke bg-natural-white-25 p-5 sm:p-6 grid gap-6">
                    {/* Item list */}
                    <div>
                      <h3 className="mb-3 font-mono text-xs uppercase tracking-widest text-light-charcoal">
                        Ordered Items
                      </h3>
                      <div className="grid gap-3">
                        {(order.items || []).map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-4 rounded-xl bg-white p-3 border border-stroke"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="size-12 flex-shrink-0 overflow-hidden rounded-lg bg-natural-white-25">
                                {item.productImage && (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={item.productImage}
                                    alt={item.productTitle}
                                    className="size-full object-cover"
                                  />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-medium uppercase tracking-wider truncate">
                                  {item.productTitle}
                                </p>
                                <p className="text-xs text-light-charcoal">
                                  Size {item.size} × {item.quantity}
                                </p>
                              </div>
                            </div>
                            <div className="text-right flex-shrink-0">
                              <p className="text-xs font-medium">
                                {formatPrice(Number(item.price) * item.quantity)}
                              </p>
                              {item.quantity > 1 && (
                                <p className="text-[11px] text-light-charcoal">
                                  {formatPrice(item.price)} each
                                </p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Shipping & Payment summary */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="rounded-xl bg-white p-4 border border-stroke text-xs">
                        <p className="font-mono uppercase tracking-widest text-light-charcoal mb-2">
                          Delivery address
                        </p>
                        <p className="font-medium text-black">
                          {formatAddress(order.shippingAddress)}
                        </p>
                        {order.note && (
                          <p className="mt-2 text-light-charcoal italic">Note: {order.note}</p>
                        )}
                      </div>

                      <div className="rounded-xl bg-white p-4 border border-stroke text-xs space-y-1.5">
                        <p className="font-mono uppercase tracking-widest text-light-charcoal mb-2">
                          Order summary
                        </p>
                        <div className="flex justify-between">
                          <span className="text-light-charcoal">Subtotal</span>
                          <span>{formatPrice(order.subtotal)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-light-charcoal">Shipping</span>
                          <span>{Number(order.shippingFee) === 0 ? "Free" : formatPrice(order.shippingFee)}</span>
                        </div>
                        {Number(order.discount) > 0 && (
                          <div className="flex justify-between text-green">
                            <span>Discount</span>
                            <span>−{formatPrice(order.discount)}</span>
                          </div>
                        )}
                        <div className="flex justify-between font-semibold border-t border-stroke pt-1.5 text-sm">
                          <span>Total</span>
                          <span>{formatPrice(order.total)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Footer link */}
      <div className="mt-8 text-center">
        <Link
          href="/order-lookup"
          className="text-xs tracking-wide text-light-charcoal underline hover:text-black"
        >
          ← Look up another email
        </Link>
      </div>
    </div>
  );
}

export default function GuestTrackPage() {
  return (
    <Suspense
      fallback={
        <div className="page mx-auto max-w-4xl py-16 text-center">
          <LoadingSpinner />
        </div>
      }
    >
      <GuestTrackContent />
    </Suspense>
  );
}
