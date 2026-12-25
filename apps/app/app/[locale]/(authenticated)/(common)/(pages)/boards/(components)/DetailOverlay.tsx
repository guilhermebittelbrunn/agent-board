"use client";

import { Button } from "@repo/design-system/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from "@repo/design-system/components/ui/dialog";
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetTitle,
} from "@repo/design-system/components/ui/sheet";
import { getDictionary } from "@repo/internationalization/client";
import { XIcon } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { useDetailOpenMode } from "@/shared/lib/detailOpenPreference";
import { CardDetailClient } from "../(pages)/[id]/cards/[slug]/CardDetailClient";
import { CycleDetailClient } from "../(pages)/[id]/cycles/[cycleId]/CycleDetailClient";
import { DiscoveryDetailClient } from "../(pages)/[id]/discoveries/[discoveryId]/DiscoveryDetailClient";
import { CardColumnNav } from "./CardColumnNav";
import { DetailModeSwitch } from "./DetailModeSwitch";
import { DetailOverlayTrail } from "./DetailOverlayTrail";
import { type DetailOverlayState, pathOfHref } from "./detailOverlayContext";

type DetailOverlayProps = {
    boardId: string;
    overlay: DetailOverlayState | null;
    onClose: () => void;
    /** Closes the detail and shows the page at `href`. */
    onLeave: (href: string) => void;
};

function OverlayBody({
    boardId,
    overlay,
}: {
    boardId: string;
    overlay: DetailOverlayState;
}) {
    const { target } = overlay;
    if (target.kind === "card") {
        return <CardDetailClient embedded={{ boardId, slug: target.slug }} />;
    }
    if (target.kind === "cycle") {
        return (
            <CycleDetailClient
                embedded={{ boardId, cycleId: target.cycleId }}
            />
        );
    }
    return (
        <DiscoveryDetailClient
            embedded={{ boardId, discoveryId: target.discoveryId }}
        />
    );
}

function OverlayToolbar({
    boardId,
    overlay,
    onClose,
    onLeave,
    onPage,
}: {
    boardId: string;
    overlay: DetailOverlayState;
    onClose: () => void;
    onLeave: (href: string) => void;
    onPage: () => void;
}) {
    const { dictionary } = getDictionary();
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const modeCopy = boardsDictionary.detailMode;
    const { target } = overlay;
    return (
        <div className="flex items-center gap-2 border-b px-4 py-2">
            <DetailOverlayTrail
                boardId={boardId}
                onLeave={onLeave}
                target={target}
            />
            <div className="flex shrink-0 items-center gap-2">
                <DetailModeSwitch
                    boardsDictionary={boardsDictionary}
                    onChange={(mode) => {
                        if (mode === "page") {
                            onPage();
                        }
                    }}
                />
                {target.kind === "card" ? (
                    <CardColumnNav
                        boardId={boardId}
                        boardsDictionary={boardsDictionary}
                        embedded
                        slug={target.slug}
                    />
                ) : null}
                <Button
                    aria-label={modeCopy.close}
                    onClick={onClose}
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                >
                    <XIcon aria-hidden />
                </Button>
            </div>
        </div>
    );
}

export function DetailOverlay({
    boardId,
    overlay,
    onClose,
    onLeave,
}: DetailOverlayProps) {
    const mode = useDetailOpenMode();
    const panelRef = useRef<HTMLDivElement>(null);
    const focusContent = (event: Event) => {
        event.preventDefault();
        panelRef.current?.focus();
    };
    const { dictionary } = getDictionary();
    const modeCopy = dictionary.apps.app.pages.common.boards.detailMode;

    if (!overlay || mode === "page") {
        return null;
    }

    const toolbar = (
        <OverlayToolbar
            boardId={boardId}
            onClose={onClose}
            onLeave={onLeave}
            onPage={() => {
                window.location.replace(overlay.href);
            }}
            overlay={overlay}
        />
    );
    const body: ReactNode = (
        <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
            <OverlayBody
                boardId={boardId}
                key={pathOfHref(overlay.href)}
                overlay={overlay}
            />
        </div>
    );

    if (mode === "modal") {
        return (
            <Dialog onOpenChange={(next) => !next && onClose()} open>
                <DialogContent
                    className="flex h-dvh max-h-dvh max-w-none flex-col gap-0 rounded-none p-0 md:h-auto md:max-h-[90dvh] md:max-w-[min(88rem,94vw)] md:rounded-xl"
                    onOpenAutoFocus={focusContent}
                    ref={panelRef}
                    showCloseButton={false}
                >
                    <DialogTitle className="sr-only">
                        {modeCopy.title}
                    </DialogTitle>
                    <DialogDescription className="sr-only">
                        {modeCopy.title}
                    </DialogDescription>
                    {toolbar}
                    {body}
                </DialogContent>
            </Dialog>
        );
    }

    return (
        <Sheet modal={false} onOpenChange={(next) => !next && onClose()} open>
            <SheetContent
                className="w-full gap-0 p-0 md:w-[min(44rem,60vw)] md:max-w-none"
                onEscapeKeyDown={(event) => {
                    if (!panelRef.current?.contains(document.activeElement)) {
                        event.preventDefault();
                    }
                }}
                onFocusOutside={(event) => event.preventDefault()}
                onInteractOutside={(event) => event.preventDefault()}
                onOpenAutoFocus={focusContent}
                ref={panelRef}
                showCloseButton={false}
                showOverlay={false}
                side="right"
            >
                <SheetTitle className="sr-only">{modeCopy.title}</SheetTitle>
                <SheetDescription className="sr-only">
                    {modeCopy.title}
                </SheetDescription>
                {toolbar}
                {body}
            </SheetContent>
        </Sheet>
    );
}
