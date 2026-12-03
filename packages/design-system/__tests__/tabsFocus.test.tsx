import {
    Dialog,
    DialogContent,
    DialogTitle,
} from "@repo/design-system/components/ui/dialog";
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from "@repo/design-system/components/ui/tabs";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

afterEach(cleanup);

const KEYBOARD_ONLY_FOCUS = /(?:^|\s)focus:/;

describe("visible keyboard focus", () => {
    it("rings the tab panel when it takes focus", () => {
        render(
            <Tabs defaultValue="profile">
                <TabsList>
                    <TabsTrigger value="profile">Perfil</TabsTrigger>
                </TabsList>
                <TabsContent value="profile">Painel</TabsContent>
            </Tabs>
        );
        const panel = screen.getByRole("tabpanel");
        expect(panel.className).toContain("focus-visible:ring-2");
        expect(panel.className).toContain("focus-visible:ring-ring");
    });

    it("rings the dialog close button only for the keyboard", () => {
        render(
            <Dialog open>
                <DialogContent aria-describedby={undefined}>
                    <DialogTitle>Título</DialogTitle>
                </DialogContent>
            </Dialog>
        );
        const close = document.querySelector('[data-slot="dialog-close"]');
        expect(close?.className).toContain("focus-visible:ring-2");
        expect(close?.className).not.toMatch(KEYBOARD_ONLY_FOCUS);
    });
});
