"use client";

// web/src/app/order-lookup/page.tsx — Tra cứu đơn hàng cho khách vãng lai
// Hỗ trợ 2 chế độ:
// 1. Tra cứu tất cả đơn hàng qua Magic Link Email (Khuyên dùng - Không cần nhớ mã đơn)
// 2. Tra cứu 1 đơn hàng cụ thể bằng Mã đơn + Email (Truyền thống)
import { useState } from "react";
import Link from "next/link";
import api, { getApiErrorMessage } from "@/lib/api";
import { formatPrice, formatDate, formatAddress, paymentMethodLabel } from "@/lib/format";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";
import type { Order } from "@/lib/types";

export default function OrderLookupPage() {
  const [mode, setMode] = useState<"all" | "single">("all");

  // Mode 1: Magic Link (All Orders)
  const [magicEmail, setMagicEmail] = useState("");
  const [magicLoading, setMagicLoading] = useState(false);
  const [magicError, setMagicError] = useState("");
  const [magicSent, setMagicSent] = useState<{
    email: string;
    message: string;
    debugToken?: string;
  } | null>(null);

  // Mode 2: Single Order Lookup
  const [singleForm, setSingleForm] = useState({ orderNumber: "", email: "" });
  const [singleOrder, setSingleOrder] = useState<Order | null>(null);
  const [singleLoading, setSingleLoading] = useState(false);
  const [singleError, setSingleError] = useState("");

  async function handleSendMagicLink(e: React.FormEvent) {
    e.preventDefault();
    setMagicError("");
    setMagicLoading(true);
    try {
      const { data } = await api.post("/orders/lookup/send-link", {
        email: magicEmail.trim(),
      });
      setMagicSent({
        email: magicEmail.trim(),
        message: data.message || "We sent a secure link to your email.",
        debugToken: data.details?.debugToken,
      });
    } catch (err) {
      setMagicError(
        getApiErrorMessage(
          err,
          "Could not send lookup link. Please verify your email and try again.",
        ),
      );
    } finally {
      setMagicLoading(false);
    }
  }

  async function handleSingleLookup(e: React.FormEvent) {
    e.preventDefault();
    setSingleError("");
    setSingleOrder(null);
    setSingleLoading(true);
    try {
      const { data } = await api.get("/orders/lookup", {
        params: {
          orderNumber: singleForm.orderNumber.trim(),
          email: singleForm.email.trim(),
        },
      });
      setSingleOrder(data.order);
    } catch (err) {
      setSingleError(
        getApiErrorMessage(
          err,
          "No order matches that order number and email. Check both and try again.",
        ),
      );
    } finally {
      setSingleLoading(false);
    }
  }

  return (
    <div className="page mx-auto max-w-2xl pb-16">
      <div className="mb-6">
        <p className="mb-2 font-mono text-xs uppercase tracking-widest text-light-charcoal">
          Guest services
        </p>
        <h1 className="font-serif text-2xl md:text-3xl">Track Your Orders</h1>
      </div>

      {/* Mode Selector Tabs */}
      <div className="mb-6 flex rounded-xl bg-natural-white-25 p-1 border border-stroke">
        <button
          type="button"
          onClick={() => {
            setMode("all");
            setSingleOrder(null);
          }}
          className={`flex-1 rounded-lg py-2.5 text-xs font-medium tracking-wide transition-colors ${
            mode === "all"
              ? "bg-white text-black shadow-sm"
              : "text-light-charcoal hover:text-black"
          }`}
        >
          All Orders via Email (Magic Link)
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("single");
            setMagicSent(null);
          }}
          className={`flex-1 rounded-lg py-2.5 text-xs font-medium tracking-wide transition-colors ${
            mode === "single"
              ? "bg-white text-black shadow-sm"
              : "text-light-charcoal hover:text-black"
          }`}
        >
          Single Order (Order #)
        </button>
      </div>

      {/* ================= MODE 1: ALL ORDERS VIA MAGIC LINK ================= */}
      {mode === "all" && (
        <>
          {magicSent ? (
            <div className="rounded-[var(--radius)] bg-white p-8 text-center border border-stroke shadow-sm">
              <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-green/10 text-2xl text-green">
                ✉
              </div>
              <h2 className="mb-2 font-serif text-2xl">Check your inbox</h2>
              <p className="mb-4 text-sm text-light-charcoal leading-relaxed">
                We sent a secure magic link to <strong>{magicSent.email}</strong>.<br />
                Click the link in the email to view all your order history.
              </p>
              <p className="mb-6 text-xs text-light-charcoal">
                The link is valid for <strong>15 minutes</strong> for your security. Check your spam folder if you do not see it in a few moments.
              </p>

              {/* Dev mode helper */}
              {magicSent.debugToken && (
                <div className="mb-6 rounded-xl bg-natural-white-25 p-4 border border-dashed border-stroke text-xs text-left">
                  <p className="font-semibold text-black mb-1">
                    [Local Dev Mode Detected]
                  </p>
                  <p className="text-light-charcoal mb-3">
                    SMTP server is optional in local development. You can click directly to open your orders:
                  </p>
                  <Link
                    href={`/orders/guest-track?token=${magicSent.debugToken}`}
                    className="btn btn-primary btn-sm inline-block"
                  >
                    View Orders Immediately →
                  </Link>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setMagicSent(null);
                  setMagicEmail("");
                }}
                className="text-xs text-light-charcoal underline hover:text-black"
              >
                ← Look up another email
              </button>
            </div>
          ) : (
            <form
              className="rounded-[var(--radius)] bg-white p-6 border border-stroke shadow-sm"
              onSubmit={handleSendMagicLink}
            >
              <h2 className="mb-2 font-serif text-xl">View all your orders</h2>
              <p className="mb-5 text-sm text-light-charcoal">
                Enter your email address. We will send you a secure link to view all past orders you have placed with us — no password required.
              </p>

              <div className="grid gap-4">
                {magicError && (
                  <p className="rounded-xl bg-red/10 p-3 text-sm text-red">{magicError}</p>
                )}

                <div>
                  <label className="mb-1.5 block text-xs tracking-wide text-light-charcoal">
                    Email address <span className="text-red">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    className="field"
                    placeholder="you@example.com"
                    value={magicEmail}
                    onChange={(e) => setMagicEmail(e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  disabled={magicLoading || !magicEmail.trim()}
                  className="btn btn-secondary btn-large mt-1 w-full"
                >
                  {magicLoading ? "Sending secure link…" : "Send Magic Link"}
                </button>
              </div>
            </form>
          )}
        </>
      )}

      {/* ================= MODE 2: SINGLE ORDER LOOKUP ================= */}
      {mode === "single" && (
        <>
          <form
            className="rounded-[var(--radius)] bg-white p-6 border border-stroke shadow-sm"
            onSubmit={handleSingleLookup}
          >
            <h2 className="mb-2 font-serif text-xl">Look up specific order</h2>
            <p className="mb-5 text-sm text-light-charcoal">
              Enter the exact order number from your confirmation receipt together with the email you used at checkout.
            </p>

            <div className="grid gap-4">
              {singleError && (
                <p className="rounded-xl bg-red/10 p-3 text-sm text-red">{singleError}</p>
              )}

              <div>
                <label className="mb-1.5 block text-xs tracking-wide text-light-charcoal">
                  Order number <span className="text-red">*</span>
                </label>
                <input
                  type="text"
                  required
                  className="field uppercase"
                  placeholder="e.g. ORD-20261018-ABC123"
                  value={singleForm.orderNumber}
                  onChange={(e) =>
                    setSingleForm({ ...singleForm, orderNumber: e.target.value })
                  }
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs tracking-wide text-light-charcoal">
                  Email address <span className="text-red">*</span>
                </label>
                <input
                  type="email"
                  required
                  className="field"
                  placeholder="you@example.com"
                  value={singleForm.email}
                  onChange={(e) =>
                    setSingleForm({ ...singleForm, email: e.target.value })
                  }
                />
              </div>

              <button
                type="submit"
                disabled={singleLoading || !singleForm.orderNumber.trim() || !singleForm.email.trim()}
                className="btn btn-secondary btn-large mt-1 w-full"
              >
                {singleLoading ? "Looking up…" : "Find Order"}
              </button>
            </div>
          </form>

          {/* Single Order Result */}
          {singleOrder && (
            <div className="mt-4 grid gap-4">
              <section className="rounded-[var(--radius)] bg-white p-6 border border-stroke shadow-sm">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-stroke pb-4">
                  <div>
                    <p className="mb-1 font-mono text-xs uppercase tracking-widest text-light-charcoal">
                      {formatDate(singleOrder.createdAt)}
                    </p>
                    <p className="text-sm font-semibold uppercase tracking-wider">
                      {singleOrder.orderNumber}
                    </p>
                  </div>
                  <OrderStatusBadge status={singleOrder.status} />
                </div>

                <div className="grid gap-4">
                  {(singleOrder.items || []).map((item) => (
                    <div key={item.id} className="flex gap-4">
                      <div className="size-14 flex-shrink-0 overflow-hidden rounded-xl bg-natural-white-25 border border-stroke">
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
                        <p className="text-xs font-medium uppercase tracking-wider truncate">
                          {item.productTitle}
                        </p>
                        <p className="text-xs text-light-charcoal">Size {item.size}</p>
                        <p className="text-xs text-light-charcoal">
                          Qty: {item.quantity} × {formatPrice(item.price)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-semibold">
                          {formatPrice(Number(item.price) * item.quantity)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-stroke pt-4 text-xs">
                  <div>
                    <p className="font-mono uppercase tracking-widest text-light-charcoal mb-1">
                      Delivery Address
                    </p>
                    <p className="font-medium">{formatAddress(singleOrder.shippingAddress)}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="font-mono uppercase tracking-widest text-light-charcoal mb-1">
                      Summary
                    </p>
                    <div className="flex justify-between">
                      <span className="text-light-charcoal">Subtotal</span>
                      <span>{formatPrice(singleOrder.subtotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-light-charcoal">Shipping</span>
                      <span>{Number(singleOrder.shippingFee) === 0 ? "Free" : formatPrice(singleOrder.shippingFee)}</span>
                    </div>
                    <div className="flex justify-between font-semibold border-t border-stroke pt-1 text-sm">
                      <span>Total</span>
                      <span>{formatPrice(singleOrder.total)}</span>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
