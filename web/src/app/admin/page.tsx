// web/src/app/admin/page.tsx
// Port từ client/src/views/AdminView.vue (guard requiresAuth + requiresAdmin)
import RequireAuth from "@/components/layout/RequireAuth";

export default function AdminPage() {
  return (
    <RequireAuth requireAdmin>
      <div className="page mx-auto max-w-7xl pb-12">
        <h1 className="mb-4 font-serif text-3xl">Admin Dashboard</h1>
        <p className="text-charcoal">Admin panel — coming soon</p>
      </div>
    </RequireAuth>
  );
}
