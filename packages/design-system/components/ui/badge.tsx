import { cn } from "@repo/design-system/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";


const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden whitespace-nowrap rounded-xs border px-1.5 py-px font-medium text-xs leading-[18px] transition-colors focus-visible:ring-2 focus-visible:ring-ring [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-muted text-muted-foreground",
        neutral: "border-transparent bg-muted text-muted-foreground",
        info: "border-signal/20 bg-signal/10 text-signal",
        success: "border-success/25 bg-success/10 text-success",
        warning: "border-warning/25 bg-warning/10 text-warning",
        destructive: "border-destructive/25 bg-destructive/10 text-destructive",
        outline: "border-border bg-transparent text-foreground",
        ghost: "border-transparent [a&]:hover:bg-accent",
        link: "border-transparent text-signal underline-offset-4 [a&]:hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

const DOT_TONE = {
  default: "bg-primary-foreground",
  secondary: "bg-muted-foreground",
  neutral: "bg-muted-foreground",
  info: "bg-signal",
  success: "bg-success",
  warning: "bg-warning",
  destructive: "bg-destructive",
  outline: "bg-muted-foreground",
  ghost: "bg-muted-foreground",
  link: "bg-signal",
} as const;

function Badge({
  className,
  variant = "default",
  asChild = false,
  dot = false,
  pulse = false,
  children,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & {
    asChild?: boolean;
    /** A leading status dot in the badge's tone. */
    dot?: boolean;
    /** The dot breathes, for something that is running right now. */
    pulse?: boolean;
  }) {
  const badgeProps = {
    className: cn(badgeVariants({ variant }), className),
    "data-slot": "badge",
    "data-variant": variant,
    ...props,
  };

  // Slot only accepts a single child element, so the dot cannot be added next to it.
  if (asChild) {
    return <Slot.Root {...badgeProps}>{children}</Slot.Root>;
  }

  return (
    <span {...badgeProps}>
      {dot ? (
        <span
          aria-hidden
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            DOT_TONE[variant ?? "default"],
            pulse && "motion-safe:animate-pulse"
          )}
        />
      ) : null}
      {children}
    </span>
  );
}

export { Badge, badgeVariants };
