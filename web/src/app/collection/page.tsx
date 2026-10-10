// web/src/app/collection/page.tsx — /collection (All Shoes)
import { Suspense } from "react";
import CollectionBrowser from "./CollectionBrowser";
import LoadingSpinner from "@/components/ui/LoadingSpinner";

export default function CollectionPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <CollectionBrowser />
    </Suspense>
  );
}
