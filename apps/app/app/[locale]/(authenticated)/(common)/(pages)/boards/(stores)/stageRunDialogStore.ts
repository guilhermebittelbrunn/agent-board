import type { CardDTO } from "@repo/sdk/src/types";
import { create } from "zustand";
import type { TriggerRequest } from "../(components)/TriggerStageDialog";

type RunDialogOpener = { cardId: string; element: Element | null };

type StageRunDialogState = {
    trigger: TriggerRequest | null;
    stopCard: CardDTO | null;
    newSpecOpen: boolean;
    /** Where the focus goes back to once a run dialog closes; read by the dialog, never rendered. */
    opener: RunDialogOpener | null;
    requestTrigger: (request: TriggerRequest) => void;
    requestStop: (card: CardDTO) => void;
    openNewSpec: () => void;
    setNewSpecOpen: (open: boolean) => void;
    close: () => void;
    takeOpener: () => RunDialogOpener | null;
    reset: () => void;
};

const initialState = {
    trigger: null,
    stopCard: null,
    newSpecOpen: false,
    opener: null,
};

const openerOf = (card: CardDTO): RunDialogOpener => ({
    cardId: card.id,
    element: document.activeElement,
});

export const useStageRunDialogStore = create<StageRunDialogState>()(
    (set, get) => ({
        ...initialState,
        requestTrigger: (request) =>
            set({ trigger: request, opener: openerOf(request.card) }),
        requestStop: (card) => set({ stopCard: card, opener: openerOf(card) }),
        openNewSpec: () => set({ newSpecOpen: true }),
        setNewSpecOpen: (open) => set({ newSpecOpen: open }),
        close: () => set({ trigger: null, stopCard: null }),
        takeOpener: () => {
            const { opener } = get();
            set({ opener: null });
            return opener;
        },
        reset: () => set(initialState),
    })
);
