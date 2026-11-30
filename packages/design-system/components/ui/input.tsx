import { cn } from "@repo/design-system/lib/utils";
import { forwardRef } from "react";

import { Label } from "./label";

export interface InputProps extends React.ComponentProps<"input"> {
  label?: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, label, error, ...props }, ref) => {
    return (
      <>
        {label && (
          <Label htmlFor={props.id} invalid={Boolean(error)}>
            {label}
          </Label>
        )}
        <input
          aria-invalid={Boolean(error) || undefined}
          className={cn(
            "h-8 w-full min-w-0 rounded-md border border-input bg-card px-3 py-1 text-base shadow-xs outline-none transition-[color,box-shadow] selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:font-medium file:text-foreground file:text-sm placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/20",
            "focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25",
            "aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
            className
          )}
          data-slot="input"
          ref={ref}
          type={type}
          {...props}
        />
      </>
    );
  }
);

Input.displayName = "Input";
