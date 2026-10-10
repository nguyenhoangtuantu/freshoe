// web/src/components/order/OrderStatusBadge.tsx
// Port từ client/src/components/order/OrderStatusBadge.vue
import { orderStatusMeta } from "@/lib/format";

export default function OrderStatusBadge({ status }: { status: string }) {
  const meta = orderStatusMeta(status);

  return (
    <span
      className={`inline-block rounded-full px-2 py-1 text-xs font-medium uppercase leading-4 tracking-wider whitespace-nowrap ${meta.classes}`}
    >
      {meta.label}
    </span>
  );
}
