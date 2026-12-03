import { create } from "zustand";

type BoardAnnouncerState = {
    message: string;
    announce: (message: string) => void;
    reset: () => void;
};

export const useBoardAnnouncerStore = create<BoardAnnouncerState>()((set) => ({
    message: "",
    announce: (message) => set({ message }),
    reset: () => set({ message: "" }),
}));
