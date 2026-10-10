"use client";

// web/src/app/orders/page.tsx — Lịch sử đơn hàng
// Port từ client/src/views/OrdersView.vue
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import RequireAuth from "@/components/layout/RequireAuth";
import api from "@/lib/api";
import { formatPrice, formatDate } from "@/lib/format";
import LoadingSpinner from "@/components/ui/LoadingSpinner";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";
import Pagination from "@/components/ui/Pagination";
import type { Order, Pagination as PaginationMeta } from "@/lib/types";

const EMPTY_PAGINATION: PaginationMeta = { page: 1, limit: 10, total: 0, totalPages: 1 };

function OrdersList() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>(EMPTY_PAGINATION);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/orders", { params: { page: currentPage, limit: 10 } });
      setOrders(data.orders || []);
      setPagination(data.pagination || EMPTY_PAGINATION);
    } catch (err) {
      setError("Could not load your orders. Please try again.");
      console.error("Failed to load orders:", err);
    } finally {
      setLoading(false);
    }
  }, [currentPage]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  function handlePageChange(page: number) {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="page mx-auto max-w-4xl pb-12">
      <div className="mb-6">
        <p className="mb-2 font-mono text-xs uppercase tracking-widest text-light-charcoal">
          Account
        </p>
        <h1 className="font-serif text-2xl md:text-3xl">Order History</h1>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <div className="rounded-[var(--radius)] bg-white px-4 py-16 text-center">
          <p className="text-sm text-red">{error}</p>
          <button type="button" className="btn btn-outline-black mx-auto mt-4" onClick={fetchOrders}>
            Try Again
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-[var(--radius)] bg-white py-20 text-center">
          <p className="mb-6 font-serif text-2xl">No orders yet</p>
          <Link href="/collection" className="btn btn-secondary btn-large mx-auto w-fit">
            Start Shopping
          </Link>
        </div>
      ) : (
        <>
          <div className="grid gap-2.5">
            {orders.map((order) => (
              <Link
                key={order.id}
                href={`/orders/${order.id}`}
                className="block rounded-[var(--radius)] bg-white p-5 transition-colors hover:bg-natural-white-25"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider">
                      {order.orderNumber}
                    </p>
                    <p className="mt-1 text-xs text-light-charcoal">
                      {formatDate(order.createdAt)}
                    </p>
                  </div>
                  <OrderStatusBadge status={order.status} />
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-stroke pt-3">
                  <div className="flex -space-x-2">
                    {(order.items || []).slice(0, 4).map((item, i) => (
                      <div
                        key={item.id ?? i}
                        className="size-10 overflow-hidden rounded-lg border-2 border-white bg-natural-white-25"
                      >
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
                    ))}
                    {(order.items?.length || 0) > 4 && (
                      <div className="flex size-10 items-center justify-center rounded-lg border-2 border-white bg-natural-white text-xs">
                        +{(order.items?.length || 0) - 4}
                      </div>
                    )}
                  </div>

                  <div className="text-right">
                    <p className="text-sm font-medium uppercase tracking-wider">
                      {formatPrice(order.total)}
                    </p>
                    <p className="text-xs text-light-charcoal">
                      {order.items?.length || 0} {order.items?.length === 1 ? "item" : "items"}
                    </p>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          <Pagination
            currentPage={pagination.page}
            totalPages={pagination.totalPages}
            onPageChange={handlePageChange}
          />
        </>
      )}
    </div>
  );
}

export default function OrdersPage() {
  return (
    <RequireAuth>
      <OrdersList />
    </RequireAuth>
  );
}
