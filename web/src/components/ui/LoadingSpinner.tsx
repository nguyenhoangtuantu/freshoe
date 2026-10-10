// web/src/components/ui/LoadingSpinner.tsx
export default function LoadingSpinner({ className = "" }: { className?: string }) {
  return (
    <div className="flex items-center justify-center py-8">
      <div
        className={`animate-spin rounded-full border-2 border-black border-t-transparent ${
          className || "h-8 w-8"
        }`}
      />
    </div>
  );
}
