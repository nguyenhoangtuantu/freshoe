// web/src/app/search/page.tsx
import { Suspense } from "react";
import SearchBrowser from "./SearchBrowser";
import LoadingSpinner from "@/components/ui/LoadingSpinner";

export default function SearchPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <SearchBrowser />
    </Suspense>
  );
}
