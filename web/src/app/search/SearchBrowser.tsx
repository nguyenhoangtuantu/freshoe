"use client";

// web/src/app/search/SearchBrowser.tsx
// Port từ client/src/views/SearchView.vue
//
// allbirds' /search: field "What are you looking for?" gạch chân, canh giữa
// trên grid sản phẩm. Kết quả cập nhật khi gõ; hộp trống thì grid hiện sản phẩm
// featured thay vì trang trắng. ?q= trong URL là source of truth, nên một lần
// tìm kiếm sống qua reload và share được.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import api from "@/lib/api";
import ProductCard from "@/components/product/ProductCard";
import LoadingSpinner from "@/components/ui/LoadingSpinner";
import Pagination from "@/components/ui/Pagination";
import type { Pagination as PaginationMeta, Product } from "@/lib/types";

const EMPTY_PAGINATION: PaginationMeta = { page: 1, limit: 12, total: 0, totalPages: 1 };

export default function SearchBrowser() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const term = (searchParams.get("q") || "").trim();

  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(term);
  const [products, setProducts] = useState<Product[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>(EMPTY_PAGINATION);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Mỗi lần ngừng gõ là 1 request; response chậm về sau request mới hơn
  // sẽ bị bỏ để grid không bao giờ hiện kết quả của term cũ.
  const latestRequest = useRef(0);

  const fetchProducts = useCallback(async () => {
    const id = ++latestRequest.current;
    setLoading(true);
    setError("");
    try {
      const params: Record<string, string | number> = {
        sort: "featured",
        page: currentPage,
        limit: 12,
      };
      if (term) params.q = term;
      const { data } = await api.get("/products", { params });
      if (id !== latestRequest.current) return;
      setProducts(data.products || []);
      setPagination(data.pagination || EMPTY_PAGINATION);
    } catch (err) {
      if (id !== latestRequest.current) return;
      setError("Search is unavailable right now. Please try again.");
      console.error("Search failed:", err);
    } finally {
      if (id === latestRequest.current) setLoading(false);
    }
  }, [currentPage, term]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Term đổi (do URL đổi) -> về trang 1 và fetch lại
  useEffect(() => {
    setDraft(term);
    setCurrentPage(1);
  }, [term]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  // Debounce 300ms rồi ghi q vào URL
  useEffect(() => {
    const q = draft.trim();
    if (q === term) return;
    const t = setTimeout(() => {
      router.replace(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
    }, 300);
    return () => clearTimeout(t);
  }, [draft, term, router]);

  function commit(e: React.FormEvent) {
    e.preventDefault();
    const q = draft.trim();
    router.replace(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  }

  function handlePageChange(page: number) {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="page pb-10">
      {/* ===== SEARCH FIELD ===== */}
      <form
        role="search"
        className="mx-auto mb-8 mt-6 max-w-[700px] lg:mb-12 lg:mt-14"
        onSubmit={commit}
      >
        <div className="flex items-center gap-2 border-b border-light-charcoal transition-colors duration-200 ease-[var(--ease-sine-in-out)] focus-within:border-black">
          <input
            ref={inputRef}
            type="search"
            name="q"
            aria-label="Search products"
            placeholder="What are you looking for?"
            autoComplete="off"
            enterKeyHint="search"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="min-w-0 flex-1 bg-transparent py-2.5 text-base tracking-wide outline-none placeholder:text-light-charcoal"
          />
          <button
            type="submit"
            aria-label="Search"
            className="cursor-pointer p-1 [transition:opacity_0.2s_var(--ease-sine-in-out)] hover:opacity-60"
          >
            <svg
              className="size-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="1.25"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-4.5-4.5m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </button>
        </div>
      </form>

      {/* ===== RESULTS ===== */}
      <div className="mx-auto max-w-[1360px]">
        <p className="mb-4 min-h-5 text-sm tracking-wide text-light-charcoal" aria-live="polite">
          {term && !loading && !error
            ? `${pagination.total} ${pagination.total === 1 ? "result" : "results"} for “${term}”`
            : ""}
        </p>

        {loading && products.length === 0 ? (
          <LoadingSpinner />
        ) : error ? (
          <div className="rounded-[var(--radius)] bg-white px-4 py-16 text-center">
            <p className="text-sm tracking-wide text-red">{error}</p>
            <button
              type="button"
              className="btn btn-outline-black mx-auto mt-4"
              onClick={fetchProducts}
            >
              Try Again
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-[var(--radius)] bg-white px-4 py-16 text-center">
            <p className="mb-2 text-xl/6 tracking-wide">No results for “{term}”</p>
            <p className="mb-6 text-sm text-light-charcoal">
              Check the spelling, or try a broader word like “runner” or “wool”.
            </p>
            <Link href="/collection" className="btn btn-outline-black mx-auto w-fit">
              Shop All
            </Link>
          </div>
        ) : (
          <>
            <div
              className={`grid grid-cols-2 gap-2.5 transition-opacity duration-200 md:grid-cols-4 ${
                loading ? "opacity-50" : ""
              }`}
            >
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>

            {term && (
              <Pagination
                currentPage={pagination.page}
                totalPages={pagination.totalPages}
                onPageChange={handlePageChange}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
