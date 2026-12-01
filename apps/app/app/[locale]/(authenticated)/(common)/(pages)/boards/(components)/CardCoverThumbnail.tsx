"use client";

import type { CardCoverImageDTO } from "@repo/sdk/src/types";
import Image from "next/image";
import { useState } from "react";

const THUMBNAIL_WIDTH = 48;
const THUMBNAIL_HEIGHT = 32;

type CardCoverThumbnailProps = {
    cover: CardCoverImageDTO;
    alt: string;
};

/** The card's newest picture beside its title; a link that stopped working shows nothing. */
export function CardCoverThumbnail({ cover, alt }: CardCoverThumbnailProps) {
    const [failedUrl, setFailedUrl] = useState<string | null>(null);
    if (failedUrl === cover.url) {
        return null;
    }
    return (
        <Image
            alt={alt}
            className="shrink-0 self-center rounded-sm border border-border bg-muted object-cover object-top"
            height={THUMBNAIL_HEIGHT}
            onError={() => setFailedUrl(cover.url)}
            src={cover.url}
            unoptimized
            width={THUMBNAIL_WIDTH}
        />
    );
}
