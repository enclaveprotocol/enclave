import { Skeleton } from "@/components/ui/skeleton";

export default function PostCardSkeleton() {
  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden">
      <div className="flex">
        <div className="flex flex-col items-center gap-2 py-4 px-3 bg-secondary/30">
          <Skeleton className="h-6 w-6 rounded-full" />
          <Skeleton className="h-3 w-8" />
          <Skeleton className="h-6 w-6 rounded-full" />
        </div>
        <div className="flex-1 p-4 space-y-3">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-5/6" />
          <div className="flex gap-3">
            <Skeleton className="h-3 w-12" />
            <Skeleton className="h-3 w-12" />
            <Skeleton className="h-3 w-12" />
          </div>
        </div>
      </div>
    </div>
  );
}
