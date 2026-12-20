"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { Button } from "@repo/design-system/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuTrigger,
} from "@repo/design-system/components/ui/dropdown-menu";
import {
    CARD_FILTER_STATUSES,
    CARD_FILTER_TURNS,
    type CardFilter,
    type CardFilterStatus,
    type CardFilterTurn,
    EMPTY_CARD_FILTER,
    isCardFilterActive,
    normalizeCardFilter,
} from "@repo/kanban-contract";
import { ChevronDownIcon } from "lucide-react";
import { useRef } from "react";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import type { CycleFilterOption } from "./cardFilterCycles";

type FilterOption = { value: string; label: string };

type FilterMenuProps = {
    field: string;
    options: FilterOption[];
    selected: readonly string[];
    boardsDictionary: BoardsDictionary;
    onToggle: (value: string) => void;
};

const toggled = <Value extends string>(
    values: readonly Value[],
    value: Value
): Value[] =>
    values.includes(value)
        ? values.filter((item) => item !== value)
        : [...values, value];

function FilterMenu({
    field,
    options,
    selected,
    boardsDictionary,
    onToggle,
}: FilterMenuProps) {
    const filtersCopy = boardsDictionary.board.filters;
    const count = selected.length;
    let ariaLabel = field;
    if (count === 1) {
        ariaLabel = fillMessage(filtersCopy.selectedOne, { field });
    } else if (count > 1) {
        ariaLabel = fillMessage(filtersCopy.selected, { field, count });
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    aria-label={ariaLabel}
                    className="gap-1.5 max-md:h-11"
                    type="button"
                    variant="outline"
                >
                    {field}
                    {count > 0 ? <Badge variant="info">{count}</Badge> : null}
                    <ChevronDownIcon aria-hidden className="size-3.5" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
                {options.map((option) => (
                    <DropdownMenuCheckboxItem
                        checked={selected.includes(option.value)}
                        key={option.value}
                        onCheckedChange={() => onToggle(option.value)}
                        onSelect={(event) => event.preventDefault()}
                    >
                        {option.label}
                    </DropdownMenuCheckboxItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

type BoardCardFiltersProps = {
    filter: CardFilter;
    cycles: CycleFilterOption[];
    matched: number;
    total: number;
    boardsDictionary: BoardsDictionary;
    onChange: (next: CardFilter) => void;
};

export function BoardCardFilters({
    filter,
    cycles,
    matched,
    total,
    boardsDictionary,
    onChange,
}: BoardCardFiltersProps) {
    const filtersCopy = boardsDictionary.board.filters;
    const formatDateTime = useFormatDisplayDateTime();
    const barRef = useRef<HTMLFieldSetElement>(null);
    const active = isCardFilterActive(filter);

    const turnOptions = CARD_FILTER_TURNS.map((value) => ({
        value,
        label: filtersCopy.turn[value],
    }));
    const statusOptions = CARD_FILTER_STATUSES.map((value) => ({
        value,
        label: filtersCopy.status[
            value === "pull_request_open" ? "pullRequestOpen" : value
        ],
    }));
    const cycleOptions = cycles.map((cycle) => {
        let label = filtersCopy.cycle.ended;
        if (cycle.known && cycle.startedAt !== null) {
            label = fillMessage(filtersCopy.cycle.startedAt, {
                date: formatDateTime(cycle.startedAt),
            });
        } else if (cycle.known && cycle.createdAt !== null) {
            label = fillMessage(filtersCopy.cycle.queuedAt, {
                date: formatDateTime(cycle.createdAt),
            });
        }
        return { value: cycle.id, label };
    });

    return (
        <fieldset
            aria-label={filtersCopy.label}
            className="m-0 flex min-w-0 flex-wrap items-center gap-2 border-0 p-0"
            ref={barRef}
        >
            <FilterMenu
                boardsDictionary={boardsDictionary}
                field={filtersCopy.turn.label}
                onToggle={(value) =>
                    onChange(
                        normalizeCardFilter({
                            ...filter,
                            turns: toggled<CardFilterTurn>(
                                filter.turns,
                                value as CardFilterTurn
                            ),
                        })
                    )
                }
                options={turnOptions}
                selected={filter.turns}
            />
            <FilterMenu
                boardsDictionary={boardsDictionary}
                field={filtersCopy.status.label}
                onToggle={(value) =>
                    onChange(
                        normalizeCardFilter({
                            ...filter,
                            statuses: toggled<CardFilterStatus>(
                                filter.statuses,
                                value as CardFilterStatus
                            ),
                        })
                    )
                }
                options={statusOptions}
                selected={filter.statuses}
            />
            {cycleOptions.length > 0 ? (
                <FilterMenu
                    boardsDictionary={boardsDictionary}
                    field={filtersCopy.cycle.label}
                    onToggle={(value) =>
                        onChange(
                            normalizeCardFilter({
                                ...filter,
                                cycleIds: toggled(filter.cycleIds, value),
                            })
                        )
                    }
                    options={cycleOptions}
                    selected={filter.cycleIds}
                />
            ) : null}
            {active ? (
                <>
                    <output className="text-muted-foreground text-xs tabular-nums">
                        {matched === 0
                            ? filtersCopy.none
                            : fillMessage(filtersCopy.showing, {
                                  count: matched,
                                  total,
                              })}
                    </output>
                    <Button
                        className="max-md:h-11"
                        onClick={() => {
                            barRef.current?.querySelector("button")?.focus();
                            onChange(EMPTY_CARD_FILTER);
                        }}
                        size="sm"
                        type="button"
                        variant="ghost"
                    >
                        {filtersCopy.clear}
                    </Button>
                </>
            ) : null}
        </fieldset>
    );
}
