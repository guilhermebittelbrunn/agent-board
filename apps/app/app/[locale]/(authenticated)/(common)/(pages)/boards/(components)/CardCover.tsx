"use client";

import type { CardCoverImageDTO } from "@repo/sdk/src/types";
import Image from "next/image";
import { useState } from "react";

type CardCoverProps = {
    cover: CardCoverImageDTO;
    alt: string;
};

/** The card's cover across its top; a link that stopped working shows nothing and reserves no space. */
export function CardCover({ cover, alt }: CardCoverProps) {
    const [failedUrl, setFailedUrl] = useState<string | null>(null);
    if (failedUrl === cover.url) {
        return null;
    }
    return (
        <div className="relative h-30 w-full shrink-0 overflow-hidden rounded-sm border border-border bg-muted">
            <Image
                alt={alt}
                className="object-cover object-top"
                draggable={false}
                fill
                onError={() => setFailedUrl(cover.url)}
                sizes="24rem"
                src={cover.url}
                unoptimized
            />
        </div>
    );
}
