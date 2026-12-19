"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { Input } from "@repo/design-system/components/ui/input";
import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import { RefreshCwIcon, SearchIcon } from "lucide-react";
import { type Key, type ReactNode, useMemo, useState } from "react";

const LOADING_ROWS = 3;

export type TableColumn<T> = {
    title?: ReactNode;
    dataIndex?: string;
    align?: "left" | "center" | "right";
    width?: number | string;
    className?: string;
    // biome-ignore lint/suspicious/noExplicitAny: each column picks its own cell type, as the callers already do.
    render?: (value: any, record: T, index: number) => ReactNode;
};

export interface TableProps<T extends object = Record<string, unknown>> {
    columns: TableColumn<T>[];
    dataSource?: readonly T[] | T[];
    rowKey?: string | ((record: T) => Key);
    loading?: boolean;
    locale?: { emptyText?: ReactNode };
    className?: string;
    /** Kept for callers written against the previous table; every list renders unpaginated. */
    pagination?: false;
    /** When set, shows a search field and filters rows by these keys (string values, case-insensitive). */
    searchFields?: string[];
    searchPlaceholder?: string;
    /** Optional refresh action (e.g. refetch query). */
    onRefresh?: () => void;
    refreshLoading?: boolean;
    refreshLabel?: string;
    /** Server-driven paging: renders a button under the table while more pages exist. */
    onLoadMore?: () => void;
    hasMore?: boolean;
    loadMoreLoading?: boolean;
    loadMoreLabel?: string;
    /** Below md, each row becomes a block and every cell after the first shows its column title. */
    stackOnMobile?: boolean;
}

const ALIGN_CLASS = {
    left: "text-left",
    center: "text-center",
    right: "text-right",
} as const;

export function TableRefreshButton({
    onClick,
    loading,
    label,
    className,
}: {
    onClick: () => void;
    loading?: boolean;
    label: string;
    className?: string;
}) {
    return (
        <Button
            className={className}
            icon={<RefreshCwIcon aria-hidden />}
            loading={loading}
            onClick={onClick}
            size="sm"
            type="button"
            variant="outline"
        >
            {label}
        </Button>
    );
}

function resolveRowKey<T extends object>(
    record: T,
    index: number,
    rowKey: TableProps<T>["rowKey"]
): Key {
    if (typeof rowKey === "function") {
        return rowKey(record);
    }
    const field = rowKey ?? "id";
    const value = (record as Record<string, unknown>)[field];
    return typeof value === "string" || typeof value === "number"
        ? value
        : index;
}

export function Table<T extends Record<string, unknown>>({
    columns,
    className,
    searchFields,
    searchPlaceholder,
    onRefresh,
    refreshLoading,
    refreshLabel,
    onLoadMore,
    hasMore,
    loadMoreLoading,
    loadMoreLabel,
    stackOnMobile,
    dataSource,
    locale,
    loading,
    rowKey,
}: TableProps<T>) {
    const { dictionary } = getDictionary();
    const tableCopy = dictionary.components.table;
    const [search, setSearch] = useState("");

    const rows = useMemo(() => {
        const all = dataSource ? [...dataSource] : [];
        const query = search.trim().toLowerCase();
        if (!(searchFields?.length && query)) {
            return all;
        }
        return all.filter((row) =>
            searchFields.some((field) =>
                String(row[field] ?? "")
                    .toLowerCase()
                    .includes(query)
            )
        );
    }, [dataSource, search, searchFields]);

    const showToolbar = Boolean(searchFields?.length || onRefresh);

    // The search only sees the rows already fetched, so an empty result while pages are
    // still pending does not mean the record is absent; saying "nothing here" would be
    // false.
    const searchMissesPendingPages = Boolean(
        searchFields?.length && search.trim() && hasMore
    );
    const emptyText = searchMissesPendingPages
        ? tableCopy.searchPendingPages
        : (locale?.emptyText ?? tableCopy.empty);

    return (
        <div className="flex w-full flex-col gap-3" data-slot="table">
            {showToolbar ? (
                <div
                    className={cn(
                        "flex flex-col gap-2 sm:flex-row sm:items-center",
                        searchFields?.length
                            ? "sm:justify-between"
                            : "sm:justify-end"
                    )}
                >
                    {searchFields?.length ? (
                        <div className="relative w-full max-w-sm">
                            <SearchIcon
                                aria-hidden
                                className="-translate-y-1/2 pointer-events-none absolute top-1/2 left-2.5 size-4 text-muted-foreground"
                            />
                            <Input
                                aria-label={
                                    searchPlaceholder ??
                                    tableCopy.searchPlaceholder
                                }
                                autoComplete="off"
                                className="pl-8"
                                onChange={(event) =>
                                    setSearch(event.target.value)
                                }
                                placeholder={
                                    searchPlaceholder ??
                                    tableCopy.searchPlaceholder
                                }
                                type="search"
                                value={search}
                            />
                        </div>
                    ) : null}
                    {onRefresh ? (
                        <TableRefreshButton
                            label={refreshLabel ?? tableCopy.refresh}
                            loading={refreshLoading}
                            onClick={onRefresh}
                        />
                    ) : null}
                </div>
            ) : null}
            <div
                className={cn(
                    "w-full overflow-x-auto rounded-lg border bg-card",
                    className
                )}
            >
                <table
                    aria-busy={loading || undefined}
                    className={cn(
                        "w-full caption-bottom border-collapse text-sm",
                        stackOnMobile && "max-md:block"
                    )}
                >
                    <thead
                        className={stackOnMobile ? "max-md:hidden" : undefined}
                    >
                        <tr className="border-b bg-muted/50">
                            {columns.map((column, columnIndex) => (
                                <th
                                    className={cn(
                                        "h-9 whitespace-nowrap px-3 font-medium text-muted-foreground text-xs",
                                        ALIGN_CLASS[column.align ?? "left"]
                                    )}
                                    key={column.dataIndex ?? columnIndex}
                                    scope="col"
                                    style={
                                        column.width
                                            ? { width: column.width }
                                            : undefined
                                    }
                                >
                                    {column.title}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody
                        className={stackOnMobile ? "max-md:block" : undefined}
                    >
                        {loading && rows.length === 0
                            ? Array.from({ length: LOADING_ROWS }, (_, row) => (
                                  // biome-ignore lint/suspicious/noArrayIndexKey: placeholder rows have no identity.
                                  <tr
                                      className="border-b last:border-b-0"
                                      key={row}
                                  >
                                      {columns.map((column, columnIndex) => (
                                          <td
                                              className={cn(
                                                  "px-3 py-3",
                                                  stackOnMobile && "max-md:block"
                                              )}
                                              key={column.dataIndex ?? columnIndex}
                                          >
                                              <Skeleton className="h-4 w-3/4" />
                                          </td>
                                      ))}
                                  </tr>
                              ))
                            : null}
                        {!loading && rows.length === 0 ? (
                            <tr>
                                <td
                                    className={cn(
                                        "px-3 py-10 text-center text-muted-foreground",
                                        stackOnMobile && "max-md:block"
                                    )}
                                    colSpan={columns.length}
                                >
                                    {emptyText}
                                </td>
                            </tr>
                        ) : null}
                        {rows.map((record, rowIndex) => (
                            <tr
                                className={cn(
                                    "border-b transition-colors last:border-b-0 hover:bg-muted/40",
                                    stackOnMobile &&
                                        "max-md:flex max-md:flex-col max-md:gap-2 max-md:px-3 max-md:py-3 max-md:hover:bg-transparent"
                                )}
                                key={resolveRowKey(record, rowIndex, rowKey)}
                            >
                                {columns.map((column, columnIndex) => {
                                    const value = column.dataIndex
                                        ? record[column.dataIndex]
                                        : undefined;
                                    return (
                                        <td
                                            className={cn(
                                                "px-3 py-2.5 align-middle",
                                                ALIGN_CLASS[column.align ?? "left"],
                                                column.className,
                                                stackOnMobile &&
                                                    (columnIndex === 0
                                                        ? "max-md:p-0 max-md:text-left max-md:font-medium"
                                                        : "max-md:grid max-md:grid-cols-[7rem_minmax(0,1fr)] max-md:items-start max-md:gap-x-3 max-md:p-0 max-md:text-left")
                                            )}
                                            key={column.dataIndex ?? columnIndex}
                                        >
                                            {stackOnMobile && columnIndex > 0 ? (
                                                <span className="text-muted-foreground text-xs md:hidden">
                                                    {column.title}
                                                </span>
                                            ) : null}
                                            {column.render
                                                ? column.render(
                                                      value,
                                                      record,
                                                      rowIndex
                                                  )
                                                : (value as ReactNode)}
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {onLoadMore && hasMore ? (
                <div className="flex justify-center">
                    <Button
                        disabled={loadMoreLoading}
                        loading={loadMoreLoading}
                        onClick={onLoadMore}
                        type="button"
                        variant="outline"
                    >
                        {loadMoreLabel ?? tableCopy.loadMore}
                    </Button>
                </div>
            ) : null}
        </div>
    );
}
