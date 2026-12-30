import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseBoardConfigYaml } from "../src/boardConfigYaml";
import { KIT_VERSION } from "../src/kit";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const APPLY = join(ROOT, "kit/apply.mjs");
const START = "<!-- board-mode:start -->";
const END = "<!-- board-mode:end -->";

// Digest of the managed sections of each kit version. When a managed section of the kit
// changes: bump KIT_VERSION, write the new number to kit/.kanban/kit-version and add the
// new digest here.
const MANAGED_DIGESTS: Record<number, string> = {
    1: "601f07f8dff16e6994773e2dd749916f438dd694fa45bf8de0dc065279312351",
    2: "e5dde5ca7169fb5cdf3e2c68dcc2bc2d0ee0b05549428eedef7de68e5e136a25",
    3: "29b5da16ce07b4e66fa0361cf143e23fb81c0643460f5f561783b56b526c32da",
    4: "2993058704266bbfa7a7965dc1085d810b371e53f0a3b5006db98b6a5c2bb5c5",
    5: "56c7b450cc03e76770f01241d60f3a8118b2bb7cbedc88a406cac0a83c3a7e11",
    6: "e8d7de5c35fb683caa87694404bd1cf7f69568cb524d53cea1c8e687f24461da",
    7: "1e41a061058d88fbbb09c6dc393dc81080a30d5c4cbd457ea7200924a1b8e2cc",
    8: "849eb30f84f9dbe9f53085d136834a6b263ea8a94af7f1f8a5220a9a14cf3c7e",
    9: "88ac5a2706e0516a4db46e318ff931147422d2ca5841856ec223a0f7d8430ab9",
    10: "8f58e74eee7736fd1f21017dbd435157198637f679d956eb40f03568edbc3dfd",
    11: "590355e3449114120aec84615114b5177b7ce5187dc4af56ee3862553a7d1fa1",
    12: "6a7b79af74b83ebfebce5808c93639073db54a6948b3629230559fbb6216e157",
    13: "8bc0b8b81a3e597da784c6fed5766169c2304441a622d2b1a21821a4d6401fdb",
    14: "b892ad07b2b4a3960a558f56fd384ba496c1702ef8f0ac61738b7229add62062",
};

const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

function managedSection(path: string): string {
    const text = read(path);
    return text.slice(text.indexOf(START), text.indexOf(END) + END.length);
}

function managedDigest(): string {
    const sections = [
        ...readdirSync(join(ROOT, "kit/commands")).map(
            (file) => `kit/commands/${file}`
        ),
        ...readdirSync(join(ROOT, "kit/.claude/commands")).map(
            (file) => `kit/.claude/commands/${file}`
        ),
    ].sort();
    const hash = createHash("sha256");
    hash.update(read("kit/.claude/rules/board-mode.md"));
    for (const path of sections) {
        hash.update(`\n${path}\n${managedSection(path)}`);
    }
    return hash.digest("hex");
}

function boardCommands(path: string): string[] {
    const parsed = parseBoardConfigYaml(read(path));
    if (!parsed.ok) {
        throw new Error(`${path} is not a valid board.yml`);
    }
    const { stages, specAuthoring } = parsed.config;
    return [
        ...stages.flatMap((stage) => [
            stage.command,
            stage.onPrComment,
            stage.onConflict,
            stage.onChecksFailed,
        ]),
        specAuthoring.command,
    ].filter((command): command is string => Boolean(command));
}

describe("kit sync", () => {
    it("keeps kit/.kanban/kit-version equal to KIT_VERSION", () => {
        expect(read("kit/.kanban/kit-version")).toBe(`${KIT_VERSION}\n`);
    });

    it("bumps KIT_VERSION whenever a managed section of the kit changes", () => {
        expect(
            managedDigest(),
            "A managed section of kit/ changed: bump KIT_VERSION in src/kit.ts, update kit/.kanban/kit-version and register the new digest in MANAGED_DIGESTS."
        ).toBe(MANAGED_DIGESTS[KIT_VERSION]);
    });

    it("keeps this repository's .claude and .kanban in sync with the kit", () => {
        const run = spawnSync(process.execPath, [APPLY, ROOT, "--check"], {
            encoding: "utf8",
        });
        expect(
            run.status,
            `${run.stdout}\nThe kit and this repository's .claude diverge: make the same change in kit/ and in .claude/, then run node kit/apply.mjs . --update --yes.`
        ).toBe(0);
    });

    it.each([
        ["kit", "kit/.kanban/board.yml"],
        ["this repository", ".kanban/board.yml"],
    ])(
        "finds every %s board.yml command with the board-mode section",
        (_name, boardYml) => {
            for (const command of boardCommands(boardYml)) {
                const file = `.claude/commands/${command.slice(1)}.md`;
                expect(
                    existsSync(join(ROOT, file)),
                    `${boardYml}: ${command} has no ${file}`
                ).toBe(true);
                const text = read(file);
                expect(
                    text.includes(START) && text.includes(END),
                    `${boardYml}: ${file} lacks the board-mode markers`
                ).toBe(true);
            }
        }
    );
});
