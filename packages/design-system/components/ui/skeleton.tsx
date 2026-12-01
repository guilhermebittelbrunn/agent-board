import { cn } from "@repo/design-system/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("bg-muted motion-safe:animate-pulse rounded-sm", className)}
      {...props}
    />
  )
}

export { Skeleton }
