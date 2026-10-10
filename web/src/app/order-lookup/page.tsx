"use client";

// web/src/app/order-lookup/page.tsx — Tra cứu đơn hàng cho khách vãng lai
// Port từ client/src/views/OrderLookupView.vue
import { useState } from "react";
import Link from "next/link";
import api, { getApiErrorMessage } from "@/lib/api";
import { formatPrice, formatDate, formatAddress, paymentMethodLabel } from "@/lib/format";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";
import type { Order } from "@/lib/types";

export default function OrderLookupPage() {
  const [form, setForm] = useState({ orderNumber: "", email: "" });
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function lookup(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setOrder(null);
    setLoading(true);
    try {
      // Endpoint public: cặp orderNumber + email đóng vai trò "mật khẩu" của đơn
      const { data } = await api.get("/orders/lookup", {
        params: {
          orderNumber: form.orderNumber.trim(),
          email: form.email.trim(),
        },
      });
      setOrder(data.order);
    } catch (e) {
      setError(
        getApiErrorMessage(e, "No order matches that order number and email. Check both and try again."),
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page mx-auto max-w-2xl pb-12">
      <div className="mb-6">
        <p className="mb-2 font-mono text-xs uppercase tracking-widest text-light-charcoal">
          Guest order
        </p>
        <h1 className="font-serif text-2xl md:text-3xl">Track Your Order</h1>
      </div>

      <form className="rounded-[var(--radius)] bg-white p-6" onSubmit={lookup}>
        <p className="mb-5 text-sm text-light-charcoal">
          Enter the order number from your confirmation together with the email you used at
          checkout.
        </p>

        <div className="grid gap-4">
          {error && <p className="rounded-xl bg-red/10 p-3 text-sm text-red">{error}</p>}

          <div>
            <label className="mb-1.5 block text-xs tracking-wide text-light-charcoal">
              Order number
            </label>
            <input
              type="text"
              required
              className="field uppercase"
              placeholder="AB-123456-7890"
              value={form.orderNumber}
              onChange={(e) => setForm({ ...form, orderNumber: e.target.value })}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs tracking-wide text-light-charcoal">Email</label>
            <input
              type="email"
              required
              className="field"
              placeholder="you@example.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn btn-secondary btn-large mt-1 w-full"
          >
            {loading ? "Looking up…" : "Find Order"}
          </button>
        </div>
      </form>

      {/* ===== RESULT ===== */}
      {order && (
        <div className="mt-2.5 grid gap-2.5">
          <section className="rounded-[var(--radius)] bg-white p-6">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-stroke pb-4">
              <div>
                <p className="mb-1 font-mono text-xs uppercase tracking-widest text-light-charcoal">
                  {formatDate(order.createdAt)}
                </p>
                <p className="text-sm font-medium uppercase tracking-wider">{order.orderNumber}</p>
              </div>
              <OrderStatusBadge status={order.status} />
            </div>

            <div className="grid gap-4">
              {(order.items || []).map((item) => (
                <div key={item.id} className="flex gap-4">
                  <div className="size-14 flex-shrink-0 overflow-hidden rounded-xl bg-natural-white-25">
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
                    <p className="truncate text-xs font-medium uppercase tracking-wider">
                      {item.productTitle}
                    </p>
                    <p className="mt-1 text-xs text-light-charcoal">
                      Size {item.size} × {item.quantity}
                    </p>
                  </div>
                  <span className="text-sm font-medium uppercase tracking-wider">
                    {formatPrice(item.lineTotal)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-5 grid gap-2 border-t border-stroke pt-4 text-sm">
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
              <div className="mt-2 flex justify-between border-t border-stroke pt-3 font-medium uppercase tracking-wider">
                <span>Total</span>
                <span>{formatPrice(order.total)}</span>
              </div>
              <div className="mt-2 flex justify-between border-t border-stroke pt-3">
                <span className="text-light-charcoal">Payment</span>
                <span>{paymentMethodLabel(order.paymentMethod)}</span>
              </div>
            </div>
          </section>

          <section className="rounded-[var(--radius)] bg-white p-6">
            <h2 className="mb-3 font-mono text-xs uppercase tracking-widest">Shipping address</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-light-charcoal">
              {formatAddress(order.shippingAddress)}
            </p>
          </section>
        </div>
      )}

      <p className="mt-6 text-center text-xs tracking-wide text-light-charcoal">
        Have an account?
        <Link href="/login" className="ml-1 font-medium text-black underline hover:no-underline">
          Sign in
        </Link>{" "}
        to see every order in one place.
      </p>
    </div>
  );
}
