import { cn } from "@repo/design-system/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { Spinner } from "./spinner";

export const buttonVariants = cva(
  "relative inline-flex shrink-0 select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium text-sm outline-none transition-[background-color,color,border-color,box-shadow,transform,opacity] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0 after:absolute after:content-[''] pointer-coarse:after:-inset-1.5",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[inset_0_1px_0_oklch(1_0_0/0.12)] hover:bg-primary/88",
        signal:
          "bg-signal text-signal-foreground shadow-[inset_0_1px_0_oklch(1_0_0/0.15)] hover:bg-signal/90",
        destructive:
          "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive dark:text-background",
        outline:
          "border border-input bg-card text-foreground shadow-xs hover:border-foreground/20 hover:bg-accent",
        secondary:
          "border border-input bg-card text-foreground shadow-xs hover:border-foreground/20 hover:bg-accent",
        ghost:
          "text-foreground hover:bg-accent",
        link: "h-auto px-0 text-signal underline-offset-4 hover:underline active:scale-100",
      },
      size: {
        default: "h-8 px-3 has-[>svg]:px-2.5",
        xs: "h-6 gap-1 rounded-sm px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-sm px-2.5 text-[13px] has-[>svg]:px-2 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-10 px-4 has-[>svg]:px-3.5",
        icon: "size-8",
        "icon-xs":
          "size-6 rounded-sm [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7 rounded-sm [&_svg:not([class*='size-'])]:size-3.5",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ComponentProps<"button">,
  VariantProps<typeof buttonVariants> {
  loading?: boolean;
  icon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      className,
      variant = "default",
      size = "default",
      loading = false,
      icon,
      children,
      disabled,
      ...props
    },
    ref
  ) {
    return (
      <button
        aria-busy={loading || undefined}
        className={cn(buttonVariants({ variant, size, className }))}
        data-size={size}
        data-slot="button"
        data-variant={variant}
        ref={ref}
        {...props}
        disabled={loading || disabled}
      >
        {loading ? (
          <div className="grid place-items-center">
            {/* opacity-0 rather than invisible: the hidden content keeps the button's width and its text stays the accessible name. */}
            <div className="col-start-1 row-start-1 flex items-center gap-1.5 opacity-0">
              {icon}
              {children}
            </div>
            <Spinner aria-hidden="true" className="col-start-1 row-start-1" />
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            {icon && icon}
            {children}
          </div>
        )}
      </button>
    );
  }
);

Button.displayName = "Button";
