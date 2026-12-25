import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const API_ROOT = path.resolve(__dirname, "..");
const SCANNED_DIRS = ["(shared)", "app"];
const SOURCE_FILE = /\.tsx?$/;
const CARD_COLLECTION = /CARD_TABLE|collection\(\s*["']card["']\s*\)/;
const BOARD_REVISION_IMPORT = /from\s+["']\.\/board-revision["']/;

/** The card mapper owns the collection name; the others write cards and move the revision. */
const CARD_WRITERS = [
    "(shared)/mappers/card.mapper.ts",
    "(shared)/repositories/card.repository.ts",
    "(shared)/repositories/card-event.repository.ts",
    "(shared)/repositories/comment-delivery.ts",
    "(shared)/repositories/run.repository.ts",
    "(shared)/repositories/runner.repository.ts",
];
const REVISION_WRITERS = [
    "(shared)/repositories/card.repository.ts",
    "(shared)/repositories/card-event.repository.ts",
    "(shared)/repositories/comment-delivery.ts",
    "(shared)/repositories/run.repository.ts",
    "(shared)/repositories/cycle.repository.ts",
    "(shared)/repositories/runner.repository.ts",
];

function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((entry) => {
        const full = path.join(dir, entry);
        if (statSync(full).isDirectory()) {
            return sourceFiles(full);
        }
        return SOURCE_FILE.test(full) ? [full] : [];
    });
}

/**
 * A card write that skips the revision leaves every open board blind to it until a reload,
 * so cards are only touched where the revision moves with them.
 */
describe("board revision writers", () => {
    const files = SCANNED_DIRS.flatMap((dir) =>
        sourceFiles(path.join(API_ROOT, dir))
    ).map((file) => path.relative(API_ROOT, file).split(path.sep).join("/"));

    it("touches the card collection only from the repositories that move the revision", () => {
        const touching = files.filter((file) =>
            CARD_COLLECTION.test(
                readFileSync(path.join(API_ROOT, file), "utf8")
            )
        );

        expect(touching.sort()).toEqual([...CARD_WRITERS].sort());
    });

    it("has every card and cycle writer import the revision helpers", () => {
        const missing = REVISION_WRITERS.filter(
            (file) =>
                !BOARD_REVISION_IMPORT.test(
                    readFileSync(path.join(API_ROOT, file), "utf8")
                )
        );

        expect(missing).toEqual([]);
    });
});
