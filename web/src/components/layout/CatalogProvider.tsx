"use client";

import { useState } from "react";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider, type PersistedClient } from "@tanstack/react-query-persist-client";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";

const maxAge = 15 * 60 * 1000;

function getStorage() {
  try {
    return typeof window === "undefined" ? undefined : window.sessionStorage;
  } catch {
    // Storage can be blocked in private browsing.
    return undefined;
  }
}

function createPersister() {
  return createAsyncStoragePersister({
    storage: getStorage(),
    key: "freshshoe:catalog:v1",
    throttleTime: 100,
    serialize(snapshot) {
      const queries = snapshot.clientState.queries
        .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)
        .slice(0, 20);
      return JSON.stringify({ ...snapshot, clientState: { queries, mutations: [] } });
    },
    deserialize(raw) {
      const snapshot: PersistedClient = JSON.parse(raw);
      // Saving another page must not extend an older entry's lifetime.
      snapshot.clientState.queries = snapshot.clientState.queries.filter(
        (q) => q.queryKey[0] === "catalog" && Date.now() - q.state.dataUpdatedAt < maxAge,
      );
      return snapshot;
    },
  });
}

export default function CatalogProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { gcTime: maxAge, retry: false } },
  }));
  const [persister] = useState(createPersister);

  return (
    <PersistQueryClientProvider
      client={client}
      persistOptions={{
        persister,
        maxAge,
        dehydrateOptions: {
          shouldDehydrateQuery: (q) => q.queryKey[0] === "catalog" && q.state.status === "success",
          shouldDehydrateMutation: () => false,
        },
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
