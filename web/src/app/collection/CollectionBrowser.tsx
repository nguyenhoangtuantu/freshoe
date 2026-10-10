"use client";

// web/src/app/collection/CollectionBrowser.tsx
// Port từ client/src/views/CollectionView.vue
// Dùng chung cho /collection và /collection/[slug] (mens, womens).
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import api from "@/lib/api";
import ProductCard from "@/components/product/ProductCard";
import LoadingSpinner from "@/components/ui/LoadingSpinner";
import Pagination from "@/components/ui/Pagination";
import type { FilterOptions, Pagination as PaginationMeta, Product } from "@/lib/types";

const SORT_OPTIONS = [
  { value: "featured", label: "Featured" },
  { value: "rating", label: "Top rated" },
  { value: "price_asc", label: "Price, low to high" },
  { value: "price_desc", label: "Price, high to low" },
  { value: "newest", label: "Date, new to old" },
];

const EMPTY_PAGINATION: PaginationMeta = { page: 1, limit: 12, total: 0, totalPages: 1 };

function formatGender(val: string) {
  if (val === "mens") return "Men";
  if (val === "womens") return "Women";
  return val;
}

export default function CollectionBrowser({ slug }: { slug?: string }) {
  const searchParams = useSearchParams();
  const categoryParam = searchParams.get("category");
  const qParam = searchParams.get("q");

  const [products, setProducts] = useState<Product[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>(EMPTY_PAGINATION);
  const [filterOptions, setFilterOptions] = useState<FilterOptions>({
    genders: [],
    materials: [],
    hues: [],
    priceRange: { min: 0, max: 0 },
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState(qParam || "");
  const [selectedSort, setSelectedSort] = useState("featured");
  const [selectedGenders, setSelectedGenders] = useState<string[]>([]);
  const [selectedMaterials, setSelectedMaterials] = useState<string[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const pageTitle =
    slug === "mens" ? "Men's Shoes" : slug === "womens" ? "Women's Shoes" : "All Shoes";

  const pageBlurb =
    slug === "mens"
      ? "Sustainable, supportive, and wildly comfortable, our sneakers are always ready when you are."
      : slug === "womens"
        ? "Made from natural materials and built for all-day wear, wherever the day takes you."
        : "Every shoe we make, from runners to loungers, in one place.";

  const activeFilterCount = selectedGenders.length + selectedMaterials.length;
  const heroImage = products[0]?.images?.[0]?.url || "";

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params: Record<string, string | number> = {
        page: currentPage,
        limit: 12,
        sort: selectedSort,
      };

      if (slug === "mens" || slug === "womens") {
        params.gender = slug;
      } else if (selectedGenders.length > 0) {
        params.gender = selectedGenders.join(",");
      }

      if (selectedMaterials.length > 0) params.material = selectedMaterials.join(",");
      if (searchQuery.trim()) params.q = searchQuery.trim();
      if (categoryParam) params.category = categoryParam;

      const { data } = await api.get("/products", { params });
      setProducts(data.products || []);
      setPagination(data.pagination || EMPTY_PAGINATION);
    } catch (err) {
      setError("Failed to load products. Please try again later.");
      console.error("Error fetching products:", err);
    } finally {
      setLoading(false);
    }
  }, [currentPage, selectedSort, slug, selectedGenders, selectedMaterials, searchQuery, categoryParam]);

  // Filter options chỉ cần load 1 lần
  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/products/filters/options");
        setFilterOptions({
          genders: data.genders || [],
          materials: data.materials || [],
          hues: data.hues || [],
          priceRange: data.priceRange || { min: 0, max: 0 },
        });
      } catch (err) {
        console.error("Failed to load filter options:", err);
      }
    })();
  }, []);

  // Đổi collection (mens/womens/all) -> reset toàn bộ filter
  const isFirstRun = useRef(true);
  useEffect(() => {
    if (isFirstRun.current) {
      isFirstRun.current = false;
      return;
    }
    setCurrentPage(1);
    setSelectedGenders([]);
    setSelectedMaterials([]);
    setSearchQuery("");
    setSelectedSort("featured");
  }, [slug]);

  // Debounce search 400ms, các filter khác fetch ngay
  useEffect(() => {
    const t = setTimeout(fetchProducts, searchQuery ? 400 : 0);
    return () => clearTimeout(t);
  }, [fetchProducts, searchQuery]);

  function toggleGender(value: string) {
    setSelectedGenders((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value],
    );
    setCurrentPage(1);
  }

  function toggleMaterial(value: string) {
    setSelectedMaterials((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value],
    );
    setCurrentPage(1);
  }

  function clearFilters() {
    setSelectedGenders([]);
    setSelectedMaterials([]);
    setCurrentPage(1);
  }

  function handlePageChange(page: number) {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="px-2.5 pb-10">
      {/* ===== COLLECTION HERO =====
           allbirds đặt breadcrumb + title thẳng trên ảnh full-bleed:
           breadcrumb pt-15/lg:pt-16 để chừa header nổi,
           copy ghim ở góc dưới-trái khung. */}
      <section className="relative mb-2.5 aspect-[16/9] overflow-hidden rounded bg-khaki text-white md:aspect-[1119/300]">
        {heroImage && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={heroImage}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute right-4 top-1/2 w-[55%] max-w-none -translate-y-1/2 object-contain drop-shadow-[0_30px_50px_rgb(0_0_0/0.45)] md:right-16 md:w-[32%]"
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/60 via-black/25 to-transparent" />

        <div className="absolute inset-0 flex flex-col">
          <nav
            className="relative z-[var(--z-content)] px-2.5 pt-15 text-xs/4 text-white lg:pt-16"
            aria-label="breadcrumbs"
          >
            <ol className="flex w-full min-w-0 max-w-full items-center overflow-x-hidden [&>li]:tracking-wide">
              <li className="min-w-0">
                <Link href="/" title="Home" className="whitespace-nowrap hover:underline">
                  Home
                </Link>
              </li>
              <li className="min-w-0">
                <span className="mx-1.5">/</span>
                <span className="truncate whitespace-nowrap" aria-current="page">
                  {pageTitle}
                </span>
              </li>
            </ol>
          </nav>

          <div className="flex flex-1 flex-col items-start justify-end p-6 text-left md:-mt-6">
            <h1 className="relative z-[var(--z-content)] mb-2 text-xl/6 text-white md:text-2xl/8">
              {pageTitle}
            </h1>
            <div className="relative z-[var(--z-content)] text-sm/5 text-natural-white md:max-w-[50%]">
              <p>{pageBlurb}</p>
            </div>
          </div>
        </div>
      </section>

      {/* ===== FILTER + SORT BAR (desktop) ===== */}
      <div className="relative z-[var(--z-widget)] mb-4 hidden h-16 items-center justify-between rounded-full bg-natural-white px-4 py-3 lg:flex">
        <div className="flex min-w-0 flex-1 items-center gap-5 overflow-hidden">
          <button
            type="button"
            className="flex flex-shrink-0 cursor-pointer items-center gap-2"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((v) => !v)}
          >
            <span className="flex items-center justify-center rounded-full border border-black p-1">
              <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                {filtersOpen ? (
                  <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
                ) : (
                  <path strokeLinecap="round" d="M4 7h16M7 12h10M10 17h4" />
                )}
              </svg>
            </span>
            <span className="text-sm font-medium uppercase tracking-wide text-light-charcoal">
              {filtersOpen ? "Collapse filters" : "Filter"}
            </span>
            <span className="text-sm text-light-charcoal">({pagination.total} products)</span>
          </button>

          <div className="scrollbar-hidden flex min-w-0 flex-1 items-center gap-2.5 overflow-x-auto scroll-smooth pr-6">
            {selectedGenders.map((g) => (
              <button
                key={`g-${g}`}
                type="button"
                className="btn btn-outline-black btn-small"
                onClick={() => toggleGender(g)}
              >
                {formatGender(g)} ✕
              </button>
            ))}
            {selectedMaterials.map((m) => (
              <button
                key={`m-${m}`}
                type="button"
                className="btn btn-outline-black btn-small"
                onClick={() => toggleMaterial(m)}
              >
                {m} ✕
              </button>
            ))}
            {activeFilterCount > 0 && (
              <button
                type="button"
                className="flex-shrink-0 cursor-pointer text-xs tracking-wide text-light-charcoal underline"
                onClick={clearFilters}
              >
                Clear all
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-shrink-0 items-center gap-4">
          <div className="pill-group">
            <Link
              href="/collection/mens"
              className={`btn ${slug === "mens" ? "bg-black text-natural-white-60" : ""}`}
            >
              Men
            </Link>
            <Link
              href="/collection/womens"
              className={`btn ${slug === "womens" ? "bg-black text-natural-white-60" : ""}`}
            >
              Women
            </Link>
          </div>

          <div className="group relative h-full">
            <select
              value={selectedSort}
              aria-label="Sort by:"
              className="btn btn-outline-black h-[41px] min-w-fit cursor-pointer appearance-none pr-10 text-left"
              onChange={(e) => {
                setSelectedSort(e.target.value);
                setCurrentPage(1);
              }}
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
              <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
              </svg>
            </span>
          </div>
        </div>
      </div>

      {/* ===== MOBILE FILTER BAR ===== */}
      <div className="mb-2.5 flex items-center justify-between gap-2 rounded-full bg-natural-white px-3 py-2 lg:hidden">
        <button
          type="button"
          className="flex cursor-pointer items-center gap-2"
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen((v) => !v)}
        >
          <span className="flex items-center justify-center rounded-full border border-black p-1">
            <svg className="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path strokeLinecap="round" d="M4 7h16M7 12h10M10 17h4" />
            </svg>
          </span>
          <span className="text-xs font-medium uppercase tracking-wide text-light-charcoal">Filter</span>
          <span className="text-xs text-light-charcoal">({pagination.total})</span>
        </button>

        <select
          value={selectedSort}
          aria-label="Sort by:"
          className="btn btn-outline-black cursor-pointer appearance-none"
          onChange={(e) => {
            setSelectedSort(e.target.value);
            setCurrentPage(1);
          }}
        >
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* ===== FILTER PANEL ===== */}
      {filtersOpen && (
        <div className="mb-2.5 rounded-[var(--radius)] bg-natural-white p-6">
          <div className="grid gap-8 md:grid-cols-3">
            {!slug && filterOptions.genders.length > 0 && (
              <div>
                <p className="mb-4 font-mono text-xs uppercase tracking-widest">Gender</p>
                <div className="grid gap-3">
                  {filterOptions.genders.map((g) => (
                    <label
                      key={g.value}
                      className="flex cursor-pointer select-none items-center gap-2.5 text-xs tracking-wide"
                    >
                      <input
                        type="checkbox"
                        className="checkbox size-4"
                        checked={selectedGenders.includes(g.value)}
                        onChange={() => toggleGender(g.value)}
                      />
                      <span className="capitalize">{formatGender(g.value)}</span>
                      <span className="text-light-charcoal">({g.count})</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {filterOptions.materials.length > 0 && (
              <div>
                <p className="mb-4 font-mono text-xs uppercase tracking-widest">Material</p>
                <div className="grid gap-3">
                  {filterOptions.materials.map((m) => (
                    <label
                      key={m.value}
                      className="flex cursor-pointer select-none items-center gap-2.5 text-xs tracking-wide"
                    >
                      <input
                        type="checkbox"
                        className="checkbox size-4"
                        checked={selectedMaterials.includes(m.value)}
                        onChange={() => toggleMaterial(m.value)}
                      />
                      <span className="capitalize">{m.value}</span>
                      <span className="text-light-charcoal">({m.count})</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="mb-4 font-mono text-xs uppercase tracking-widest">Search</p>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search shoes"
                className="field"
              />
              {filterOptions.priceRange.max > 0 && (
                <p className="mt-4 text-xs tracking-wide text-light-charcoal">
                  Prices from ${filterOptions.priceRange.min} to ${filterOptions.priceRange.max}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===== GRID ===== */}
      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <div className="rounded-[var(--radius)] bg-white px-4 py-16 text-center">
          <p className="text-sm tracking-wide text-red">{error}</p>
          <button type="button" className="btn btn-outline-black mx-auto mt-4" onClick={fetchProducts}>
            Try Again
          </button>
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-[var(--radius)] bg-white px-4 py-16 text-center">
          <p className="mb-2 text-xl/6 tracking-wide">No products found</p>
          <p className="text-sm text-light-charcoal">Try changing your filters or search terms.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-flow-dense grid-cols-2 gap-2.5 md:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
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
