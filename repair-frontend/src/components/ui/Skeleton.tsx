function Bone({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-steel-100 ${className}`} />;
}

/** Placeholder for a grid of ticket cards (bookings, jobs, products). */
export function TicketGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="ticket p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2 flex-1">
              <Bone className="h-3 w-20" />
              <Bone className="h-5 w-32" />
            </div>
            <Bone className="h-6 w-20 rounded-full" />
          </div>
          <Bone className="h-4 w-full mt-4" />
          <div className="mt-4 pt-3 border-t border-dashed border-steel-100 flex items-center justify-between">
            <Bone className="h-3 w-16" />
            <Bone className="h-4 w-12" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Placeholder for a row of stat cards (dashboard overviews). */
export function StatGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="ticket p-5">
          <Bone className="h-5 w-5 rounded-full mb-3" />
          <Bone className="h-7 w-16 mb-2" />
          <Bone className="h-3 w-20" />
        </div>
      ))}
    </div>
  );
}

/** Placeholder for a text-heavy detail page (booking/order detail). */
export function DetailPageSkeleton() {
  return (
    <div className="ticket p-6 max-w-2xl">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <Bone className="h-3 w-24" />
          <Bone className="h-7 w-40" />
        </div>
        <Bone className="h-6 w-24 rounded-full" />
      </div>
      <div className="mt-6 space-y-3">
        <Bone className="h-4 w-full" />
        <Bone className="h-4 w-3/4" />
        <Bone className="h-4 w-1/2" />
      </div>
    </div>
  );
}

/** Placeholder for a simple list of rows (table-like content). */
export function RowListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="ticket p-4 flex items-center justify-between">
          <div className="space-y-2">
            <Bone className="h-4 w-32" />
            <Bone className="h-3 w-24" />
          </div>
          <Bone className="h-6 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}
