import { useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import api from "@/lib/api";
import type { Pagination, Product } from "@/lib/types";

type ProductParams = Record<string, string | number | boolean | undefined>;

export function useProducts(params: ProductParams) {
  return useQuery({
    queryKey: ["catalog", "products", params],
    queryFn: async () => {
      const { data } = await api.get<{ products: Product[]; pagination: Pagination }>(
        "/products", { params },
      );
      return data;
    },
  });
}

// A Suspense boundary can hydrate after the provider has already restored storage.
// Match the server's empty snapshot until this boundary is ready.
const subscribe = () => () => {};
export function useHydratedData<T>(data: T | undefined) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  return hydrated ? data : undefined;
}
