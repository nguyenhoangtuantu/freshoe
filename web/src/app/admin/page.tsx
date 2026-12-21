"use client";

// web/src/app/admin/page.tsx — Admin Control Center
// Bao gồm:
// 1. Overview (Tổng quan KPI: Doanh thu, Đơn hàng, SP, Cảnh báo tồn kho + Đơn gần đây)
// 2. Products (Thêm, Sửa tồn kho, Xoá/Ngừng bán sản phẩm)
// 3. Categories (Thêm, Sửa, Xoá an toàn danh mục)
// 4. Orders (Duyệt và cập nhật trạng thái đơn hàng)
import { useCallback, useEffect, useRef, useState } from "react";
import ReviewManager from "./ReviewManager";
import ProductImport from "./ProductImport";
import ReportExport, { InvoiceButton } from "./ReportExport";
import RequireAuth from "@/components/layout/RequireAuth";
import api, { getApiErrorMessage } from "@/lib/api";
import { formatPrice, formatDate } from "@/lib/format";
import { toast } from "@/stores/useToastStore";
import LoadingSpinner from "@/components/ui/LoadingSpinner";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";

type AdminTab = "overview" | "products" | "categories" | "orders" | "reviews";

interface DashboardData {
  totalRevenue: number;
  totalOrders: number;
  totalProducts: number;
  totalUsers: number;
  lowStockVariants: number;
  ordersByStatus: Record<string, number>;
  recentOrders: Array<{
    id: number;
    orderNumber: string;
    status: string;
    total: number;
    createdAt: string;
    itemCount: number;
    user?: { id: string; name?: string; email: string };
  }>;
}

interface CategoryItem {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  sortOrder: number;
  _count?: { products: number };
}

const EMPTY_PRODUCT = {
  title: "",
  price: "",
  originalPrice: "",
  discount: "",
  gender: "mens",
  categoryId: "",
  imageUrls: [""],
  description: "",
  sizes: "7,8,9,10,11",
  stockPerSize: "10",
};

function salePrice(original: string, discount: string) {
  if (!original || !discount) return original;
  const cents = Math.round(Number(original) * 100);
  const basisPoints = Math.round(Number(discount) * 100);
  return (Math.round(cents * (10000 - basisPoints) / 10000) / 100).toFixed(2);
}

function discountFromPrices(original: number, price: number) {
  return original > price ? String(Math.round((original - price) / original * 10000) / 100) : "";
}

interface ProductItem {
  id: number;
  title: string;
  handle: string;
  description?: string | null;
  price: number | string;
  compareAtPrice?: number | string | null;
  gender: string;
  isActive: boolean;
  category?: { id: number; name: string } | null;
  images?: Array<{ url: string }>;
  variants?: Array<{ id: number; size: string; stock: number }>;
}

interface OrderItemAdmin {
  id: number;
  orderNumber: string;
  status: string;
  total: number;
  subtotal: number;
  shippingFee: number;
  discount: number;
  createdAt: string;
  itemCount: number;
  paymentMethod: string;
  shippingAddress: string | { name?: string; phone?: string; street?: string; city?: string };
  user?: { id: string; name?: string; email: string };
  items?: Array<{
    id: number;
    productTitle: string;
    productImage?: string;
    size: string;
    quantity: number;
    price: number | string;
  }>;
}

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [loading, setLoading] = useState(true);

  // Data states
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [orders, setOrders] = useState<OrderItemAdmin[]>([]);

  // Filter & Search states
  const [changingProduct, setChangingProduct] = useState<number | null>(null);
  const [productCount, setProductCount] = useState<number>();
  const [productSearch, setProductSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");

  // Form Modals / Expand states
  const productDialog = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<ProductItem | null>(null);
  const [draft, setDraft] = useState(EMPTY_PRODUCT);
  const [savingProduct, setSavingProduct] = useState(false);

  const [showAddCategory, setShowAddCategory] = useState(false);
  const [categoryForm, setCategoryForm] = useState({ id: 0, name: "", description: "", sortOrder: 0 });
  const [savingCategory, setSavingCategory] = useState(false);

  // Quick stock edit
  const [stockEditProduct, setStockEditProduct] = useState<ProductItem | null>(null);
  const [stockInputs, setStockInputs] = useState<Record<string, number>>({});
  const [savingStock, setSavingStock] = useState(false);

  // Load Overview Data
  const loadDashboard = useCallback(async () => {
    try {
      const { data } = await api.get("/admin/dashboard");
      setDashboard(data);
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Could not load dashboard data"));
    }
  }, []);

  // Load Products
  const loadProducts = useCallback(async () => {
    try {
      const { data } = await api.get("/admin/products", { params: { limit: 100 } });
      setProducts(data.products || []);
      setProductCount(data.pagination?.total ?? data.products.length);
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Could not load products"));
    }
  }, []);

  // Load Categories
  const loadCategories = useCallback(async () => {
    try {
      const { data } = await api.get("/admin/categories");
      setCategories(data.categories || []);
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Could not load categories"));
    }
  }, []);

  // Load Orders
  const loadOrders = useCallback(async () => {
    try {
      const { data } = await api.get("/admin/orders", { params: { limit: 100 } });
      setOrders(data.orders || []);
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Could not load orders"));
    }
  }, []);

  // Initial load
  useEffect(() => {
    async function init() {
      setLoading(true);
      await Promise.all([loadDashboard(), loadCategories()]);
      setLoading(false);
    }
    init();
  }, [loadDashboard, loadCategories]);

  // Tab change load
  useEffect(() => {
    if (activeTab === "products" && products.length === 0) loadProducts();
    if (activeTab === "categories") loadCategories();
    if (activeTab === "orders" && orders.length === 0) loadOrders();
    if (activeTab === "overview") loadDashboard();
  }, [activeTab, loadProducts, loadCategories, loadOrders, loadDashboard, products.length, orders.length]);

  // ================= ACTION HANDLERS =================

  // 1. Update Order Status
  async function handleUpdateOrderStatus(orderId: number, nextStatus: string) {
    try {
      const { data } = await api.put(`/admin/orders/${orderId}/status`, { status: nextStatus });
      toast.success(`Order status updated to ${nextStatus}.`);

      // Refresh local state
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: data.order?.status || nextStatus } : o)));
      if (dashboard) {
        setDashboard((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            recentOrders: prev.recentOrders.map((o) =>
              o.id === orderId ? { ...o, status: nextStatus } : o,
            ),
          };
        });
      }
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Cannot update order status"));
    }
  }

  function openProduct(product: ProductItem | null) {
    setEditing(product);
    setDraft(product ? {
      ...EMPTY_PRODUCT,
      title: product.title,
      price: String(product.price),
      originalPrice: String(product.compareAtPrice ?? product.price),
      discount: discountFromPrices(Number(product.compareAtPrice), Number(product.price)),
      categoryId: String(product.category?.id ?? ""),
      gender: product.gender,
      description: product.description ?? "",
      imageUrls: product.images?.length ? product.images.map((img) => img.url) : [""],
    } : EMPTY_PRODUCT);
    productDialog.current?.showModal();
    productDialog.current?.scrollTo(0, 0);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (savingProduct) return;
    if (!draft.title.trim() || !draft.price) {
      toast.error("Enter a product title and price.");
      return;
    }
    setSavingProduct(true);
    try {
      const payload = {
        title: draft.title.trim(),
        price: parseFloat(draft.price),
        compareAtPrice: Number(draft.originalPrice) > Number(draft.price) ? Number(draft.originalPrice) : null,
        gender: draft.gender,
        categoryId: draft.categoryId ? parseInt(draft.categoryId, 10) : null,
        description: draft.description.trim() || null,
      };
      const imageUrls = draft.imageUrls.map((url) => url.trim()).filter(Boolean);
      if (editing) {
        const images = editing.images ?? [];
        const changed = images.length !== imageUrls.length ||
          images.some((img, i) => img.url !== imageUrls[i]);
        await api.put(`/admin/products/${editing.id}`, {
          ...payload,
          ...(changed && { imageUrls }),
        });
      } else {
        const variants = draft.sizes.split(",").map((s) => s.trim()).filter(Boolean)
          .map((size) => ({ size, stock: Number(draft.stockPerSize) || 0 }));
        await api.post("/admin/products", { ...payload, imageUrls, variants });
      }
      toast.success(editing ? "Product updated successfully!" : "Product created successfully!");
      productDialog.current?.close();
      await loadProducts();
      await loadDashboard();
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Could not save product"));
    } finally {
      setSavingProduct(false);
    }
  }

  async function changeProductStatus(p: ProductItem, action: "pause" | "resume" | "delete") {
    if (changingProduct !== null) return;
    const path = `/admin/products/${p.id}`;
    if (action === "delete" && !window.confirm(
      `Permanently delete "${p.title}"? This removes its images, sizes, stock, reviews and cart entries. Past orders are kept. This cannot be undone.`,
    )) return;
    if (action === "pause" && !window.confirm(
      `Pause sales of "${p.title}"? It will be hidden from the store and removed from carts. You can resume sales later.`,
    )) return;

    setChangingProduct(p.id);
    try {
      if (action === "delete") {
        await api.delete(`${path}/permanent`);
        setProducts((prev) => prev.filter((item) => item.id !== p.id));
        if (stockEditProduct?.id === p.id) setStockEditProduct(null);
        toast.success("Product permanently deleted.");
        await loadProducts();
      } else {
        const isActive = action === "resume";
        if (isActive) await api.put(path, { isActive: true });
        else await api.delete(path);
        setProducts((prev) => prev.map((item) => item.id === p.id ? { ...item, isActive } : item));
        toast.success(isActive ? "Sales resumed." : "Sales paused.");
      }
      await loadDashboard();
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Could not " + action + " product."));
    } finally {
      setChangingProduct(null);
    }
  }

  // 4. Quick Stock Save
  async function handleSaveStock() {
    if (!stockEditProduct) return;
    setSavingStock(true);
    try {
      const variants = Object.entries(stockInputs).map(([size, stock]) => ({
        size,
        stock: Number(stock) || 0,
      }));
      await api.put(`/admin/products/${stockEditProduct.id}/stock`, { variants });
      toast.success("Inventory stock updated.");
      setStockEditProduct(null);
      await loadProducts();
      await loadDashboard();
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Failed to update stock"));
    } finally {
      setSavingStock(false);
    }
  }

  // 5. Create or Update Category
  async function handleSaveCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!categoryForm.name.trim()) {
      toast.error("Category name is required");
      return;
    }

    setSavingCategory(true);
    try {
      if (categoryForm.id > 0) {
        await api.put(`/admin/categories/${categoryForm.id}`, {
          name: categoryForm.name.trim(),
          description: categoryForm.description.trim() || null,
          sortOrder: Number(categoryForm.sortOrder) || 0,
        });
        toast.success("Category updated.");
      } else {
        await api.post("/admin/categories", {
          name: categoryForm.name.trim(),
          description: categoryForm.description.trim() || null,
          sortOrder: Number(categoryForm.sortOrder) || 0,
        });
        toast.success("Category created.");
      }
      setShowAddCategory(false);
      setCategoryForm({ id: 0, name: "", description: "", sortOrder: 0 });
      await loadCategories();
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Failed to save category"));
    } finally {
      setSavingCategory(false);
    }
  }

  // 6. Delete Category
  async function handleDeleteCategory(c: CategoryItem) {
    if (!window.confirm(`Delete category "${c.name}"? Products in this category will become unassigned safely.`)) return;
    try {
      await api.delete(`/admin/categories/${c.id}`);
      toast.success(`Category "${c.name}" deleted.`);
      setCategories((prev) => prev.filter((item) => item.id !== c.id));
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Failed to delete category"));
    }
  }

  return (
    <RequireAuth requireAdmin>
      <div className="page mx-auto max-w-7xl pb-16">
        {/* Header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-light-charcoal">
              Administration
            </p>
            <h1 className="font-serif text-2xl md:text-3xl text-black">Control Center</h1>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-green/10 px-3 py-1 text-xs font-medium text-green">
              ● Admin Online
            </span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mb-8 flex flex-wrap gap-2 border-b border-stroke pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className={`rounded-lg px-4 py-2 text-xs font-mono uppercase tracking-wider transition-colors ${
              activeTab === "overview"
                ? "bg-black text-white"
                : "bg-white text-light-charcoal border border-stroke hover:text-black"
            }`}
          >
            📊 Overview
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("products")}
            className={`rounded-lg px-4 py-2 text-xs font-mono uppercase tracking-wider transition-colors ${
              activeTab === "products"
                ? "bg-black text-white"
                : "bg-white text-light-charcoal border border-stroke hover:text-black"
            }`}
          >
            👟 Products ({productCount ?? dashboard?.totalProducts ?? products.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("categories")}
            className={`rounded-lg px-4 py-2 text-xs font-mono uppercase tracking-wider transition-colors ${
              activeTab === "categories"
                ? "bg-black text-white"
                : "bg-white text-light-charcoal border border-stroke hover:text-black"
            }`}
          >
            📁 Categories ({categories.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("orders")}
            className={`rounded-lg px-4 py-2 text-xs font-mono uppercase tracking-wider transition-colors ${
              activeTab === "orders"
                ? "bg-black text-white"
                : "bg-white text-light-charcoal border border-stroke hover:text-black"
            }`}
          >
            📦 Orders ({dashboard?.totalOrders ?? orders.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("reviews")}
            className={`rounded-lg px-4 py-2 text-xs font-mono uppercase tracking-wider transition-colors ${
              activeTab === "reviews"
                ? "bg-black text-white"
                : "bg-white text-light-charcoal border border-stroke hover:text-black"
            }`}
          >
            ★ Reviews
          </button>
        </div>

        {loading ? (
          <div className="py-20 text-center">
            <LoadingSpinner />
          </div>
        ) : (
          <>
            {activeTab === "reviews" && <ReviewManager />}
            {/* ================= TAB 1: OVERVIEW ================= */}
            {activeTab === "overview" && dashboard && (
              <div className="grid gap-6">
                <div className="flex justify-end"><ReportExport report="revenue" /></div>
                {/* 4 Metric KPI Cards */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-[var(--radius)] bg-white p-5 border border-stroke shadow-sm">
                    <p className="font-mono text-xs uppercase tracking-wider text-light-charcoal mb-1">
                      Total Revenue
                    </p>
                    <p className="font-serif text-2xl font-bold text-black">
                      {formatPrice(dashboard.totalRevenue)}
                    </p>
                    <p className="mt-1 text-[11px] text-light-charcoal">
                      Excludes cancelled orders
                    </p>
                  </div>

                  <div className="rounded-[var(--radius)] bg-white p-5 border border-stroke shadow-sm">
                    <p className="font-mono text-xs uppercase tracking-wider text-light-charcoal mb-1">
                      Total Orders
                    </p>
                    <p className="font-serif text-2xl font-bold text-black">
                      {dashboard.totalOrders}
                    </p>
                    <p className="mt-1 text-[11px] text-light-charcoal">
                      All time store orders
                    </p>
                  </div>

                  <div className="rounded-[var(--radius)] bg-white p-5 border border-stroke shadow-sm">
                    <p className="font-mono text-xs uppercase tracking-wider text-light-charcoal mb-1">
                      Active Products
                    </p>
                    <p className="font-serif text-2xl font-bold text-black">
                      {dashboard.totalProducts}
                    </p>
                    <p className="mt-1 text-[11px] text-light-charcoal">
                      Currently available in store
                    </p>
                  </div>

                  <div
                    className={`rounded-[var(--radius)] p-5 border shadow-sm ${
                      dashboard.lowStockVariants > 0
                        ? "bg-red/5 border-red/30 text-red"
                        : "bg-white border-stroke text-black"
                    }`}
                  >
                    <p className="font-mono text-xs uppercase tracking-wider mb-1 opacity-80">
                      Low Stock Alerts
                    </p>
                    <p className="font-serif text-2xl font-bold">
                      {dashboard.lowStockVariants} variants
                    </p>
                    <p className="mt-1 text-[11px] opacity-80">
                      Remaining stock ≤ 5 pairs
                    </p>
                  </div>
                </div>

                {/* Status Funnel */}
                <div className="rounded-[var(--radius)] bg-white p-6 border border-stroke shadow-sm">
                  <h2 className="mb-4 font-mono text-xs uppercase tracking-widest text-light-charcoal">
                    Order Status Breakdown
                  </h2>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-center">
                    <div className="rounded-xl bg-yellow-50 p-3 border border-yellow-200">
                      <p className="text-xs text-yellow-700 font-medium">Pending</p>
                      <p className="text-lg font-bold text-yellow-800">
                        {dashboard.ordersByStatus.pending || 0}
                      </p>
                    </div>
                    <div className="rounded-xl bg-blue-50 p-3 border border-blue-200">
                      <p className="text-xs text-blue-700 font-medium">Confirmed</p>
                      <p className="text-lg font-bold text-blue-800">
                        {dashboard.ordersByStatus.confirmed || 0}
                      </p>
                    </div>
                    <div className="rounded-xl bg-purple-50 p-3 border border-purple-200">
                      <p className="text-xs text-purple-700 font-medium">Shipping</p>
                      <p className="text-lg font-bold text-purple-800">
                        {dashboard.ordersByStatus.shipping || 0}
                      </p>
                    </div>
                    <div className="rounded-xl bg-green-50 p-3 border border-green-200">
                      <p className="text-xs text-green-700 font-medium">Delivered</p>
                      <p className="text-lg font-bold text-green-800">
                        {dashboard.ordersByStatus.delivered || 0}
                      </p>
                    </div>
                    <div className="rounded-xl bg-gray-50 p-3 border border-gray-200">
                      <p className="text-xs text-gray-600 font-medium">Cancelled</p>
                      <p className="text-lg font-bold text-gray-800">
                        {dashboard.ordersByStatus.cancelled || 0}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Recent Orders with 1-click status change */}
                <div className="rounded-[var(--radius)] bg-white p-6 border border-stroke shadow-sm">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="font-mono text-xs uppercase tracking-widest text-light-charcoal">
                      Recent Orders
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab("orders")}
                      className="text-xs text-light-charcoal underline hover:text-black"
                    >
                      View all orders →
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-stroke text-light-charcoal font-mono uppercase">
                        <tr>
                          <th className="pb-3">Order #</th>
                          <th className="pb-3">Customer</th>
                          <th className="pb-3">Date</th>
                          <th className="pb-3">Total</th>
                          <th className="pb-3">Current Status</th>
                          <th className="pb-3 text-right">Quick Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stroke">
                        {dashboard.recentOrders.map((ord) => (
                          <tr key={ord.id} className="hover:bg-natural-white-25">
                            <td className="py-3 font-semibold uppercase">{ord.orderNumber}</td>
                            <td className="py-3">
                              {ord.user?.name || ord.user?.email || "Guest Customer"}
                            </td>
                            <td className="py-3 text-light-charcoal">{formatDate(ord.createdAt)}</td>
                            <td className="py-3 font-medium">{formatPrice(ord.total)}</td>
                            <td className="py-3">
                              <OrderStatusBadge status={ord.status} />
                            </td>
                            <td className="py-3 text-right">
                              {ord.status === "pending" && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateOrderStatus(ord.id, "confirmed")}
                                  className="rounded bg-black px-2.5 py-1 text-[11px] font-medium text-white hover:bg-neutral-800"
                                >
                                  Confirm
                                </button>
                              )}
                              {ord.status === "confirmed" && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateOrderStatus(ord.id, "shipping")}
                                  className="rounded bg-black px-2.5 py-1 text-[11px] font-medium text-white hover:bg-neutral-800"
                                >
                                  Ship Order
                                </button>
                              )}
                              {ord.status === "shipping" && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateOrderStatus(ord.id, "delivered")}
                                  className="rounded bg-green px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90"
                                >
                                  Mark Delivered
                                </button>
                              )}
                              {(ord.status === "delivered" || ord.status === "cancelled") && (
                                <span className="text-[11px] text-light-charcoal">Complete</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ================= TAB 2: PRODUCTS ================= */}
            {activeTab === "products" && (
              <div className="grid gap-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="relative w-full max-w-sm">
                    <input
                      type="text"
                      placeholder="Search shoes by title..."
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      className="field text-xs py-2"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <ProductImport onImported={async () => {
                      setProductSearch("");
                      await Promise.all([loadProducts(), loadDashboard(), loadCategories()]);
                    }} />
                    <ReportExport report="products" search={productSearch} />
                    <button
                      type="button"
                      onClick={() => openProduct(null)}
                      className="btn btn-secondary btn-sm"
                    >
                      + Add New Product
                    </button>
                  </div>
                </div>

                <dialog
                  ref={productDialog}
                  aria-labelledby="product-dialog-title"
                  onCancel={(event) => { if (savingProduct) event.preventDefault(); }}
                  className="m-auto w-[94vw] max-w-2xl max-h-[90dvh] overflow-y-auto rounded-[var(--radius)] backdrop:bg-black/45"
                >
                  <form
                    onSubmit={handleSaveProduct}
                    className="rounded-[var(--radius)] bg-white p-6 border-2 border-black shadow-md grid gap-4"
                  >
                    <div className="flex items-center justify-between border-b border-stroke pb-3">
                      <h2 id="product-dialog-title" className="font-serif text-xl">
                        {editing ? "Edit Product" : "Add New Shoe Product"}
                      </h2>
                      <button
                        type="button"
                        disabled={savingProduct}
                        onClick={() => productDialog.current?.close()}
                        className="text-xs text-light-charcoal hover:text-black font-bold"
                      >
                        ✕ Close
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold mb-1">Product Title *</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Men's Tree Dasher 2 - Pure White"
                          value={draft.title}
                          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                          className="field"
                        />
                      </div>

                      <div className="grid gap-3 sm:col-span-2 sm:grid-cols-3">
                        <label className="text-xs font-semibold">
                          Original Price ($) *
                          <input
                            type="number" min="0" step="0.01" required placeholder="105.00"
                            value={draft.originalPrice}
                            onChange={(e) => {
                              const originalPrice = e.target.value;
                              setDraft({ ...draft, originalPrice, price: salePrice(originalPrice, draft.discount) });
                            }}
                            className="field mt-1 font-normal"
                          />
                        </label>
                        <label className="text-xs font-semibold">
                          Discount (%)
                          <input
                            type="number" min="0" max="100" step="0.01" placeholder="0"
                            value={draft.discount}
                            onChange={(e) => {
                              const discount = e.target.value;
                              setDraft({ ...draft, discount, price: salePrice(draft.originalPrice, discount) });
                            }}
                            className="field mt-1 font-normal"
                          />
                        </label>
                        <label className="text-xs font-semibold">
                          Selling Price ($) *
                          <input
                            type="number" min="0" max={draft.originalPrice || undefined} step="0.01"
                            required placeholder="105.00" value={draft.price}
                            onChange={(e) => {
                              const price = e.target.value;
                              const discount = price ? discountFromPrices(Number(draft.originalPrice), Number(price)) : "";
                              setDraft({ ...draft, price, discount });
                            }}
                            className="field mt-1 font-normal"
                          />
                        </label>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold mb-1">Gender</label>
                        <select
                          value={draft.gender}
                          onChange={(e) => setDraft({ ...draft, gender: e.target.value })}
                          className="field"
                        >
                          <option value="mens">Men&apos;s</option>
                          <option value="womens">Women&apos;s</option>
                          <option value="unisex">Unisex</option>
                          <option value="kids">Kids</option>
                          <option value="toddler">Toddler</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold mb-1">Category</label>
                        <select
                          value={draft.categoryId}
                          onChange={(e) => setDraft({ ...draft, categoryId: e.target.value })}
                          className="field"
                        >
                          <option value="">-- No Category --</option>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <fieldset className="sm:col-span-2 min-w-0">
                        <legend className="text-xs font-semibold">Product Images</legend>
                        <p className="mt-1 text-xs text-light-charcoal">
                          The first image is the cover. Other photos appear below it. Add up to 20 images.
                        </p>
                        <div className="my-3 grid gap-3">
                          {draft.imageUrls.map((url, i) => (
                            <div key={i} className="flex items-center gap-3">
                              <div className="size-16 shrink-0 rounded-lg border border-stroke bg-natural-white-25 overflow-hidden">
                                {/^https?:\/\//i.test(url.trim()) && (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={url.trim()} alt={`Image ${i + 1}`} referrerPolicy="no-referrer"
                                    className="size-full object-contain" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="mb-1 flex flex-wrap items-center gap-3 text-xs">
                                  <label htmlFor={`photo-${i}`} className="mr-auto font-semibold">
                                    {i === 0 ? "Cover URL" : `Image ${i + 1} URL`}
                                  </label>
                                  {i > 0 && (
                                    <button type="button" className="underline" onClick={() => {
                                      const imageUrls = [...draft.imageUrls];
                                      imageUrls.splice(i, 1);
                                      setDraft({ ...draft, imageUrls: [url, ...imageUrls] });
                                    }}>Set as cover</button>
                                  )}
                                  <button type="button" className="text-red underline" onClick={() => {
                                    const remaining = draft.imageUrls.filter((_, index) => index !== i);
                                    setDraft({ ...draft, imageUrls: remaining.length ? remaining : [""] });
                                  }}>Remove</button>
                                </div>
                                <input id={`photo-${i}`} type="url" pattern="https?://.+" placeholder="https://..."
                                  required={draft.imageUrls.length > 1} value={url} className="field"
                                  onChange={(e) => {
                                    const imageUrls = [...draft.imageUrls];
                                    imageUrls[i] = e.target.value;
                                    setDraft({ ...draft, imageUrls });
                                  }} />
                              </div>
                            </div>
                          ))}
                        </div>
                        <button type="button" className="btn btn-outline-black btn-sm"
                          disabled={draft.imageUrls.length >= 20 || draft.imageUrls.some((url) => !url.trim())}
                          onClick={() => setDraft({ ...draft, imageUrls: [...draft.imageUrls, ""] })}>
                          + Add Image
                        </button>
                      </fieldset>
                      <label className="sm:col-span-2 text-xs font-semibold">
                        Description
                        <textarea rows={3} className="field mt-1 min-h-24 font-normal"
                          placeholder="Describe the fit, materials and features…"
                          value={draft.description}
                          onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
                      </label>
                      {!editing && (
                        <>
                          <div>
                            <label className="block text-xs font-semibold mb-1">Available Sizes (comma separated)</label>
                            <input
                              type="text"
                              value={draft.sizes}
                              onChange={(e) => setDraft({ ...draft, sizes: e.target.value })}
                              className="field"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold mb-1">Initial Stock per Size</label>
                            <input
                              type="number"
                              value={draft.stockPerSize}
                              onChange={(e) => setDraft({ ...draft, stockPerSize: e.target.value })}
                              className="field"
                            />
                          </div>
                        </>
                      )}
                    </div>

                    <div className="flex justify-end gap-3 pt-3 border-t border-stroke">
                      <button
                        type="button"
                        disabled={savingProduct}
                        onClick={() => productDialog.current?.close()}
                        className="btn btn-outline-black btn-sm"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingProduct}
                        className="btn btn-secondary btn-sm"
                      >
                        {savingProduct ? "Saving…" : editing ? "Save Changes" : "Save Product"}
                      </button>
                    </div>
                  </form>
                </dialog>

                {/* Quick Stock Edit Modal */}
                {stockEditProduct && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="w-full max-w-md rounded-[var(--radius)] bg-white p-6 shadow-xl">
                      <h2 className="mb-2 font-serif text-lg font-bold">
                        Update Stock: {stockEditProduct.title}
                      </h2>
                      <p className="mb-4 text-xs text-light-charcoal">
                        Adjust remaining inventory for each size variant:
                      </p>
                      <div className="grid grid-cols-2 gap-3 max-h-60 overflow-y-auto mb-4">
                        {Object.entries(stockInputs).map(([size, stock]) => (
                          <div key={size} className="flex items-center justify-between border rounded-lg p-2">
                            <span className="text-xs font-semibold">Size {size}</span>
                            <input
                              type="number"
                              min={0}
                              value={stock}
                              onChange={(e) =>
                                setStockInputs({
                                  ...stockInputs,
                                  [size]: parseInt(e.target.value, 10) || 0,
                                })
                              }
                              className="w-16 rounded border px-2 py-1 text-xs text-right"
                            />
                          </div>
                        ))}
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setStockEditProduct(null)}
                          className="btn btn-outline-black btn-sm"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingStock}
                          onClick={handleSaveStock}
                          className="btn btn-secondary btn-sm"
                        >
                          {savingStock ? "Saving…" : "Save Inventory"}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Products Table */}
                <div className="rounded-[var(--radius)] bg-white p-6 border border-stroke shadow-sm overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-stroke text-light-charcoal font-mono uppercase">
                      <tr>
                        <th className="pb-3">Image</th>
                        <th className="pb-3">Title</th>
                        <th className="pb-3">Category</th>
                        <th className="pb-3">Gender</th>
                        <th className="pb-3">Price</th>
                        <th className="pb-3">Inventory</th>
                        <th className="pb-3">Status</th>
                        <th className="pb-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stroke">
                      {products
                        .filter((p) => p.title.toLowerCase().includes(productSearch.toLowerCase()))
                        .map((p) => {
                          const totalStock = (p.variants || []).reduce((acc, v) => acc + v.stock, 0);
                          return (
                            <tr key={p.id} className="cursor-pointer select-none hover:bg-natural-white-25"
                              onDoubleClick={() => openProduct(p)}>
                              <td className="py-3">
                                <div className="size-10 overflow-hidden rounded-lg bg-natural-white-25 border border-stroke">
                                  {p.images?.[0]?.url ? (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img
                                      src={p.images[0].url}
                                      alt={p.title}
                                      className="size-full object-cover"
                                    />
                                  ) : (
                                    <div className="size-full flex items-center justify-center text-[10px] text-light-charcoal">
                                      N/A
                                    </div>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 font-semibold max-w-xs truncate">{p.title}</td>
                              <td className="py-3 text-light-charcoal">{p.category?.name || "None"}</td>
                              <td className="py-3 capitalize text-light-charcoal">{p.gender}</td>
                              <td className="py-3 font-medium">{formatPrice(p.price)}</td>
                              <td className="py-3">
                                <span
                                  className={`font-semibold ${
                                    totalStock <= 5 ? "text-red" : "text-black"
                                  }`}
                                >
                                  {totalStock} in stock
                                </span>
                              </td>
                              <td className="py-3">
                                {p.isActive ? (
                                  <span className="text-[11px] font-medium text-green">● Active</span>
                                ) : (
                                  <span className="text-[11px] font-medium text-light-charcoal">
                                    Paused
                                  </span>
                                )}
                              </td>
                              <td className="py-3 text-right space-x-2 whitespace-nowrap"
                                onDoubleClick={(event) => event.stopPropagation()}>
                                <button type="button" onClick={() => openProduct(p)}
                                  aria-label={`Edit ${p.title}`} className="underline font-medium">
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setStockEditProduct(p);
                                    const initialMap: Record<string, number> = {};
                                    (p.variants || []).forEach((v) => {
                                      initialMap[v.size] = v.stock;
                                    });
                                    setStockInputs(initialMap);
                                  }}
                                  className="underline text-light-charcoal hover:text-black font-medium"
                                >
                                  Stock
                                </button>
                                <button
                                  type="button"
                                  disabled={changingProduct !== null}
                                  onClick={() => changeProductStatus(p, p.isActive ? "pause" : "resume")}
                                  className="underline font-medium disabled:opacity-50"
                                >
                                  {p.isActive ? "Pause" : "Resume"}
                                </button>
                                <button
                                  type="button"
                                  disabled={changingProduct !== null}
                                  onClick={() => changeProductStatus(p, "delete")}
                                  className="underline text-red hover:text-red/80 font-medium disabled:opacity-50"
                                >
                                  Delete
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ================= TAB 3: CATEGORIES ================= */}
            {activeTab === "categories" && (
              <div className="grid gap-6">
                <div className="flex flex-wrap gap-3 items-center justify-between">
                  <div>
                    <h2 className="font-serif text-xl font-bold">Categories Management</h2>
                    <p className="text-xs text-light-charcoal">
                      Organize your shoes into searchable collections
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <ReportExport report="categories" />
                    <button
                      type="button"
                      onClick={() => {
                        setCategoryForm({ id: 0, name: "", description: "", sortOrder: 0 });
                        setShowAddCategory(true);
                      }}
                      className="btn btn-secondary btn-sm"
                    >
                      + Add New Category
                    </button>
                  </div>
                </div>

                {/* Add / Edit Category Modal Form */}
                {showAddCategory && (
                  <form
                    onSubmit={handleSaveCategory}
                    className="rounded-[var(--radius)] bg-white p-6 border-2 border-black shadow-md grid gap-4 max-w-lg"
                  >
                    <div className="flex items-center justify-between border-b border-stroke pb-3">
                      <h2 className="font-serif text-lg font-bold">
                        {categoryForm.id > 0 ? "Edit Category" : "New Category"}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setShowAddCategory(false)}
                        className="text-xs text-light-charcoal hover:text-black font-bold"
                      >
                        ✕
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">Category Name *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Running Shoes"
                        value={categoryForm.name}
                        onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                        className="field"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">Description (optional)</label>
                      <input
                        type="text"
                        placeholder="Short description"
                        value={categoryForm.description}
                        onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
                        className="field"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">Sort Order (number)</label>
                      <input
                        type="number"
                        value={categoryForm.sortOrder}
                        onChange={(e) => setCategoryForm({ ...categoryForm, sortOrder: parseInt(e.target.value, 10) || 0 })}
                        className="field"
                      />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowAddCategory(false)}
                        className="btn btn-outline-black btn-sm"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingCategory}
                        className="btn btn-secondary btn-sm"
                      >
                        {savingCategory ? "Saving…" : "Save Category"}
                      </button>
                    </div>
                  </form>
                )}

                {/* Categories Table */}
                <div className="rounded-[var(--radius)] bg-white p-6 border border-stroke shadow-sm overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-stroke text-light-charcoal font-mono uppercase">
                      <tr>
                        <th className="pb-3">Name</th>
                        <th className="pb-3">SEO Slug</th>
                        <th className="pb-3">Description</th>
                        <th className="pb-3">Products Count</th>
                        <th className="pb-3">Sort Order</th>
                        <th className="pb-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stroke">
                      {categories.map((c) => (
                        <tr key={c.id} className="hover:bg-natural-white-25">
                          <td className="py-3 font-semibold">{c.name}</td>
                          <td className="py-3 font-mono text-[11px] text-light-charcoal">{c.slug}</td>
                          <td className="py-3 text-light-charcoal truncate max-w-xs">{c.description || "—"}</td>
                          <td className="py-3 font-semibold">{c._count?.products || 0} shoes</td>
                          <td className="py-3 font-mono">{c.sortOrder}</td>
                          <td className="py-3 text-right space-x-3">
                            <button
                              type="button"
                              onClick={() => {
                                setCategoryForm({
                                  id: c.id,
                                  name: c.name,
                                  description: c.description || "",
                                  sortOrder: c.sortOrder || 0,
                                });
                                setShowAddCategory(true);
                              }}
                              className="underline text-light-charcoal hover:text-black font-medium"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(c)}
                              className="underline text-red hover:text-red/80 font-medium"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ================= TAB 4: ORDERS ================= */}
            {activeTab === "orders" && (
              <div className="grid gap-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-light-charcoal uppercase">Filter:</span>
                    <select
                      value={orderStatusFilter}
                      onChange={(e) => setOrderStatusFilter(e.target.value)}
                      className="field py-1.5 text-xs w-40"
                    >
                      <option value="all">All Statuses</option>
                      <option value="pending">Pending</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="shipping">Shipping</option>
                      <option value="delivered">Delivered</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                  <ReportExport key={orderStatusFilter} report="orders" status={orderStatusFilter} />
                </div>

                <div className="rounded-[var(--radius)] bg-white p-6 border border-stroke shadow-sm overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-stroke text-light-charcoal font-mono uppercase">
                      <tr>
                        <th className="pb-3">Order Number</th>
                        <th className="pb-3">Customer</th>
                        <th className="pb-3">Date</th>
                        <th className="pb-3">Total Amount</th>
                        <th className="pb-3">Payment</th>
                        <th className="pb-3">Status</th>
                        <th className="pb-3 text-right">Update Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stroke">
                      {orders
                        .filter((o) => orderStatusFilter === "all" || o.status === orderStatusFilter)
                        .map((o) => (
                          <tr key={o.id} className="hover:bg-natural-white-25">
                            <td className="py-3 font-semibold">
                              {o.orderNumber}
                              <InvoiceButton id={o.id} number={o.orderNumber} />
                            </td>
                            <td className="py-3">
                              {o.user?.name || o.user?.email || "Guest"}
                            </td>
                            <td className="py-3 text-light-charcoal">{formatDate(o.createdAt)}</td>
                            <td className="py-3 font-medium">{formatPrice(o.total)}</td>
                            <td className="py-3 uppercase text-[11px] text-light-charcoal">
                              {o.paymentMethod}
                            </td>
                            <td className="py-3">
                              <OrderStatusBadge status={o.status} />
                            </td>
                            <td className="py-3 text-right">
                              <select
                                value={o.status}
                                onChange={(e) => handleUpdateOrderStatus(o.id, e.target.value)}
                                className="rounded border border-stroke px-2 py-1 text-xs font-medium cursor-pointer"
                              >
                                <option value="pending">pending</option>
                                <option value="confirmed">confirmed</option>
                                <option value="shipping">shipping</option>
                                <option value="delivered">delivered</option>
                                <option value="cancelled">cancelled</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </RequireAuth>
  );
}
