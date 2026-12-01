import { cn } from '@repo/design-system/lib/utils';
import type { ComponentProps } from 'react';

type LabelProps = ComponentProps<'label'> & {
    required?: boolean;
    invalid?: boolean;
};

export function Label({
    children,
    className,
    invalid,
    required,
    ...props
}: LabelProps) {
    return (
        <label
            className={cn(
                'mb-1.5 block text-sm font-medium',
                invalid
                    ? 'text-destructive'
                    : 'text-foreground',
                className
            )}
            {...props}
        >
            {children} {required && <span className="text-destructive">*</span>}
        </label>
    );
}
