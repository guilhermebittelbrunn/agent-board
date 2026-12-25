"use client";

import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@repo/design-system/components/ui/dialog";
import Image from "next/image";
import { useState } from "react";
import { fillMessage } from "./boardConfigIssueMessage";

export type PreviewImage = {
    id: string;
    name: string;
    /** `null` when there is no link to show. */
    url: string | null;
    /** Said in place of the picture, also when its link fails to load. */
    unavailableText: string;
    description: string;
};

/** Thumbnails in two columns; each one opens full size in a dialog. */
export function ImagePreviewGrid({
    images,
    openLabel,
}: {
    images: PreviewImage[];
    /** The thumbnail's accessible name, with `{label}` for the picture's name. */
    openLabel: string;
}) {
    const [openId, setOpenId] = useState<string | null>(null);
    const [failedIds, setFailedIds] = useState<ReadonlySet<string>>(
        () => new Set()
    );
    const urlOf = (image: PreviewImage) =>
        failedIds.has(image.id) ? null : image.url;
    const markFailed = (id: string) =>
        setFailedIds((current) => new Set(current).add(id));

    const opened = images.find((image) => image.id === openId) ?? null;
    const openedUrl = opened ? urlOf(opened) : null;

    return (
        <>
            <ul className="grid grid-cols-2 gap-2">
                {images.map((image) => {
                    const url = urlOf(image);
                    return (
                        <li key={image.id}>
                            <button
                                aria-label={fillMessage(openLabel, {
                                    label: image.name,
                                })}
                                className="group flex w-full flex-col gap-1 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
                                disabled={url === null}
                                onClick={() => setOpenId(image.id)}
                                type="button"
                            >
                                <span className="relative block aspect-video w-full overflow-hidden rounded-md border border-border bg-muted">
                                    {url === null ? (
                                        <span className="flex size-full items-center justify-center p-2 text-center text-muted-foreground text-xs">
                                            {image.unavailableText}
                                        </span>
                                    ) : (
                                        <Image
                                            alt=""
                                            className="object-cover object-top transition-opacity group-hover:opacity-90"
                                            fill
                                            onError={() => markFailed(image.id)}
                                            sizes="(max-width: 768px) 50vw, 200px"
                                            src={url}
                                            unoptimized
                                        />
                                    )}
                                </span>
                                <span className="truncate text-muted-foreground text-xs">
                                    {image.name}
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
            <Dialog
                onOpenChange={(next) => {
                    if (!next) {
                        setOpenId(null);
                    }
                }}
                open={opened !== null}
            >
                <DialogContent className="sm:max-w-5xl">
                    {opened ? (
                        <>
                            <DialogHeader>
                                <DialogTitle>{opened.name}</DialogTitle>
                                <DialogDescription>
                                    {opened.description}
                                </DialogDescription>
                            </DialogHeader>
                            {openedUrl === null ? (
                                <p className="text-muted-foreground text-sm">
                                    {opened.unavailableText}
                                </p>
                            ) : (
                                <Image
                                    alt={opened.name}
                                    className="h-auto max-h-[75vh] w-full rounded-md border border-border object-contain"
                                    height={0}
                                    onError={() => markFailed(opened.id)}
                                    sizes="100vw"
                                    src={openedUrl}
                                    unoptimized
                                    width={0}
                                />
                            )}
                        </>
                    ) : null}
                </DialogContent>
            </Dialog>
        </>
    );
}
