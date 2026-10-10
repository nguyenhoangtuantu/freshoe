"use client";

// web/src/app/orders/[id]/page.tsx — Chi tiết đơn hàng
// Port từ client/src/views/OrderDetailView.vue
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import RequireAuth from "@/components/layout/RequireAuth";
import api, { getApiErrorMessage } from "@/lib/api";
import { formatPrice, formatDate, formatAddress, paymentMethodLabel } from "@/lib/format";
import { toast } from "@/stores/useToastStore";
import LoadingSpinner from "@/components/ui/LoadingSpinner";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";
import type { Order } from "@/lib/types";

function OrderDetail({ id }: { id: string }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const fetchOrder = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get(`/orders/${id}`);
      setOrder(data.order);
    } catch (e) {
      setError(getApiErrorMessage(e, "Order not found"));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  // Server chỉ cho huỷ khi đơn còn pending
  const canCancel = order?.status === "pending";

  async function cancelOrder() {
    if (!order) return;
    if (!window.confirm(`Cancel order ${order.orderNumber}? This cannot be undone.`)) return;

    setCancelling(true);
    try {
      const { data } = await api.put(`/orders/${order.id}/cancel`);
      setOrder(data.order);
      toast.success("Order cancelled. Stock has been restored.");
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Could not cancel this order"));
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <div className="page mx-auto max-w-4xl pb-12">
        <LoadingSpinner />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="page mx-auto max-w-4xl pb-12">
        <div className="rounded-[var(--radius)] bg-white px-6 py-20 text-center">
          <h2 className="mb-3 font-serif text-2xl">Order not found</h2>
          <p className="mb-6 text-sm text-light-charcoal">{error}</p>
          <Link href="/orders" className="btn btn-secondary btn-large mx-auto w-fit">
            Back to Orders
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page mx-auto max-w-4xl pb-12">
      <Link
        href="/orders"
        className="mb-4 inline-block text-xs tracking-wide text-light-charcoal underline hover:text-black"
      >
        ← Order history
      </Link>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="mb-2 font-mono text-xs uppercase tracking-widest text-light-charcoal">
            {formatDate(order.createdAt)}
          </p>
          <h1 className="font-serif text-2xl md:text-3xl">{order.orderNumber}</h1>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      <div className="grid gap-2.5 lg:grid-cols-3">
        {/* ITEMS */}
        <div className="grid content-start gap-2.5 lg:col-span-2">
          <section className="rounded-[var(--radius)] bg-white p-6">
            <h2 className="mb-5 font-mono text-xs uppercase tracking-widest">
              Items ({order.items?.length || 0})
            </h2>

            <div className="grid gap-4">
              {(order.items || []).map((item) => (
                <div key={item.id} className="flex gap-4">
                  <div className="size-16 flex-shrink-0 overflow-hidden rounded-xl bg-natural-white-25">
                    {item.productImage && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={item.productImage}
                        alt={item.productTitle}
                        className="size-full object-cover"
                        loading="lazy"
                      />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    {/* handle = null khi sản phẩm đã bị xoá khỏi catalog */}
                    {item.handle ? (
                      <Link
                        href={`/product/${item.handle}`}
                        className="block truncate text-xs font-medium uppercase tracking-wider hover:underline md:text-sm"
                      >
                        {item.productTitle}
                      </Link>
                    ) : (
                      <p className="truncate text-xs font-medium uppercase tracking-wider md:text-sm">
                        {item.productTitle}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-light-charcoal">
                      Size {item.size} × {item.quantity}
                    </p>
                    <p className="mt-1 text-xs text-light-charcoal">
                      {formatPrice(item.price)} each
                    </p>
                  </div>

                  <span className="text-sm font-medium uppercase tracking-wider">
                    {formatPrice(item.lineTotal)}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-[var(--radius)] bg-white p-6">
            <h2 className="mb-4 font-mono text-xs uppercase tracking-widest">Shipping address</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-light-charcoal">
              {formatAddress(order.shippingAddress)}
            </p>
          </section>

          {order.note && (
            <section className="rounded-[var(--radius)] bg-white p-6">
              <h2 className="mb-3 font-mono text-xs uppercase tracking-widest">Order note</h2>
              <p className="whitespace-pre-line text-sm leading-relaxed text-light-charcoal">
                {order.note}
              </p>
            </section>
          )}
        </div>

        {/* SUMMARY */}
        <div className="lg:col-span-1">
          <div className="rounded-[var(--radius)] bg-white p-6 lg:sticky lg:top-[calc(var(--header-height)+var(--header-inset)+0.75rem)]">
            <h2 className="mb-4 font-mono text-xs uppercase tracking-widest">Summary</h2>

            <div className="grid gap-2 text-sm">
              <div className="flex justify-between">
                <span className="text-light-charcoal">Subtotal</span>
                <span>{formatPrice(order.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-light-charcoal">Shipping</span>
                <span>
                  {Number(order.shippingFee) === 0 ? "Free" : formatPrice(order.shippingFee)}
                </span>
              </div>
              {Number(order.discount) > 0 && (
                <div className="flex justify-between text-green">
                  <span>Discount{order.couponCode ? ` (${order.couponCode})` : ""}</span>
                  <span>−{formatPrice(order.discount)}</span>
                </div>
              )}
              <div className="mt-3 flex justify-between border-t border-stroke pt-3 text-sm font-medium uppercase tracking-wider">
                <span>Total</span>
                <span>{formatPrice(order.total)}</span>
              </div>
            </div>

            <div className="mt-5 border-t border-stroke pt-4 text-sm">
              <div className="flex justify-between">
                <span className="text-light-charcoal">Payment</span>
                <span>{paymentMethodLabel(order.paymentMethod)}</span>
              </div>
            </div>

            {canCancel && (
              <button
                type="button"
                disabled={cancelling}
                className="btn btn-outline-black btn-large mt-5 w-full"
                onClick={cancelOrder}
              >
                {cancelling ? "Cancelling…" : "Cancel Order"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function OrderDetailPage({ params }: { params: { id: string } }) {
  return (
    <RequireAuth>
      <OrderDetail id={params.id} />
    </RequireAuth>
  );
}
