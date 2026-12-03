"use client";

import {
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@repo/design-system/components/ui/form";
import {
    ToggleGroup,
    ToggleGroupItem,
} from "@repo/design-system/components/ui/toggle-group";
import { type ReactNode, useId } from "react";
import type { FieldValues, Path } from "react-hook-form";

export type ToggleOption = {
    value: string;
    label: string;
    disabled?: boolean;
};

type DiscoveryToggleFieldProps<T extends FieldValues> = {
    name: Path<T>;
    label: ReactNode;
    options: ToggleOption[];
    mode: "single" | "multiple";
    /** Turns the picked option into the form value; the default keeps the text. */
    parse?: (raw: string) => unknown;
    hint?: string;
    disabled?: boolean;
    error?: string;
};

const GROUP_CLASS =
    "w-fit max-w-full flex-wrap justify-start gap-1 rounded-lg bg-muted p-1";
const ITEM_CLASS =
    "rounded-md px-3 text-[13px] data-[state=on]:bg-background data-[state=on]:shadow-xs";

/** A segmented group bound to the form: one choice, or several. The design system has no such HookForm field. */
export function DiscoveryToggleField<T extends FieldValues>({
    name,
    label,
    options,
    mode,
    parse,
    hint,
    disabled = false,
    error,
}: DiscoveryToggleFieldProps<T>) {
    const read = parse ?? ((raw: string) => raw);
    const labelId = useId();

    return (
        <FormField
            name={name}
            render={({ field, fieldState }) => (
                <FormItem>
                    <FormLabel id={labelId}>{label}</FormLabel>
                    <FormControl>
                        {mode === "multiple" ? (
                            <ToggleGroup
                                aria-labelledby={labelId}
                                className={GROUP_CLASS}
                                disabled={disabled}
                                onValueChange={(next) =>
                                    field.onChange(next.map(read))
                                }
                                type="multiple"
                                value={(field.value as unknown[]).map(String)}
                            >
                                {options.map((option) => (
                                    <ToggleGroupItem
                                        className={ITEM_CLASS}
                                        disabled={option.disabled}
                                        key={option.value}
                                        value={option.value}
                                    >
                                        {option.label}
                                    </ToggleGroupItem>
                                ))}
                            </ToggleGroup>
                        ) : (
                            <ToggleGroup
                                aria-labelledby={labelId}
                                className={GROUP_CLASS}
                                disabled={disabled}
                                onValueChange={(next) => {
                                    if (next) {
                                        field.onChange(read(next));
                                    }
                                }}
                                type="single"
                                value={String(field.value)}
                            >
                                {options.map((option) => (
                                    <ToggleGroupItem
                                        className={ITEM_CLASS}
                                        disabled={option.disabled}
                                        key={option.value}
                                        value={option.value}
                                    >
                                        {option.label}
                                    </ToggleGroupItem>
                                ))}
                            </ToggleGroup>
                        )}
                    </FormControl>
                    {hint ? (
                        <p className="text-muted-foreground text-xs">{hint}</p>
                    ) : null}
                    <FormMessage message={error ?? fieldState.error?.message} />
                </FormItem>
            )}
        />
    );
}
