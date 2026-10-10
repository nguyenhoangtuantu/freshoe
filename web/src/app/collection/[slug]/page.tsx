// web/src/app/collection/[slug]/page.tsx — /collection/mens, /collection/womens
import { Suspense } from "react";
import CollectionBrowser from "../CollectionBrowser";
import LoadingSpinner from "@/components/ui/LoadingSpinner";

export default function CollectionSlugPage({ params }: { params: { slug: string } }) {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <CollectionBrowser slug={params.slug} />
    </Suspense>
  );
}
