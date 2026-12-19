import { Skeleton } from "@/components/ui/skeleton";

/** Keeps the Finance header and tabs in place while a section loads. */
export default function Loading() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
      <Skeleton className="h-9 w-full max-w-md" />
      <Skeleton className="h-72" />
    </div>
  );
}
