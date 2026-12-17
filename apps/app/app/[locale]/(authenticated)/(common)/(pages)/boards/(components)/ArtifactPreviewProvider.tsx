"use client";

import type { BoardConfig } from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useMemo, useState } from "react";
import { ArtifactPreviewDialog } from "./ArtifactPreviewDialog";
import {
    ArtifactPreviewContext,
    type ArtifactPreviewTarget,
} from "./artifactPreviewContext";
import { artifactTargetFromSearch } from "./artifactPreviewLink";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

type ArtifactPreviewProviderProps = {
    board: Pick<BoardViewDTO, "id" | "repository"> & { config: BoardConfig };
    card: Pick<CardDTO, "slug">;
    boardsDictionary: BoardsDictionary;
    children: ReactNode;
};

/** Lets any artifact inside the card open one shared preview, and opens the one a shared address names. */
export function ArtifactPreviewProvider({
    board,
    card,
    boardsDictionary,
    children,
}: ArtifactPreviewProviderProps) {
    const searchParams = useSearchParams();
    const [trail, setTrail] = useState<ArtifactPreviewTarget[]>(() => {
        const initial = artifactTargetFromSearch(searchParams);
        return initial ? [initial] : [];
    });
    const value = useMemo(
        () => ({ open: (target: ArtifactPreviewTarget) => setTrail([target]) }),
        []
    );
    const current = trail.at(-1) ?? null;

    const close = () => {
        setTrail([]);
        const params = new URLSearchParams(window.location.search);
        if (artifactTargetFromSearch(params)) {
            window.history.replaceState(null, "", window.location.pathname);
        }
    };

    return (
        <ArtifactPreviewContext.Provider value={value}>
            {children}
            <ArtifactPreviewDialog
                board={board}
                boardsDictionary={boardsDictionary}
                canGoBack={trail.length > 1}
                card={card}
                onBack={() => setTrail((items) => items.slice(0, -1))}
                onClose={close}
                onOpenRepoFile={(path) => {
                    if (current) {
                        setTrail((items) => [
                            ...items,
                            { eventId: current.eventId, path },
                        ]);
                    }
                }}
                onReplace={(target) => setTrail([target])}
                target={current}
            />
        </ArtifactPreviewContext.Provider>
    );
}
