import { describe, expect, it } from "vitest";
import {
    choosablePaths,
    detectionRows,
    initialFormValues,
    planCounts,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/repoSetupModel";
import {
    toFileChoices,
    toSetupOptions,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(validations)/repoSetupFormSchema";
import { detectionFixture } from "./fixtures/repoSetupDetection";

const REWORK_LOOPS = 3;

const row = (
    detection: ReturnType<typeof detectionFixture>,
    key: ReturnType<typeof detectionRows>[number]["key"]
) => detectionRows(detection).find((item) => item.key === key);

describe("detectionRows", () => {
    it("marks everything missing in an empty repository", () => {
        const rows = detectionRows(detectionFixture());

        expect(rows.every((item) => item.state === "missing")).toBe(true);
    });

    it("reports commands that exist without the board mode section as partial", () => {
        const detection = detectionFixture();
        const command = detection.manifest.files.find((file) =>
            file.to.startsWith(".claude/commands/")
        );
        const facts = {
            ...detection.facts,
            existing: command ? [command.to] : [],
            commandSections: command ? { [command.to]: "absent" as const } : {},
        };

        const commands = row({ ...detection, facts }, "commands");

        expect(commands?.state).toBe("partial");
        expect(commands?.note).toBe("commandsWithoutSection");
    });

    it("counts the pipeline skills the repository already has", () => {
        const detection = detectionFixture();
        const [first] = Object.keys(detection.lock.skills);
        const skills = row(
            {
                ...detection,
                facts: { ...detection.facts, skills: [first] },
            },
            "skills"
        );

        expect(skills?.found).toBe(1);
        expect(skills?.state).toBe("partial");
    });
});

describe("initialFormValues", () => {
    it("seeds the form from the repository and the preset model", () => {
        const initial = initialFormValues(detectionFixture());

        expect(initial?.values).toMatchObject({
            name: "loja",
            baseBranch: "main",
            install: "npm ci",
            adapt: true,
            backlogSource: "specs",
            specAuthoring: true,
        });
        expect(initial?.stageLabels.size).toBe(initial?.values.stages.length);
    });

    it("leaves adaptation off when the stack matches the agent-board", () => {
        const initial = initialFormValues(
            detectionFixture({
                stackMatchesAgentBoard: true,
                suggestedInstall: null,
            })
        );

        expect(initial?.values.adapt).toBe(false);
        expect(initial?.values.install).toBe("");
    });

    it("gives up when the template has no stages", () => {
        expect(
            initialFormValues(detectionFixture({ boardTemplate: "name: x" }))
        ).toBeNull();
    });
});

describe("existing files", () => {
    it("offers a choice only for files that would be replaced", () => {
        const detection = detectionFixture();
        const plain = detection.manifest.files.find(
            (file) =>
                file.mode === "create" && file.to.startsWith(".claude/rules/")
        );
        const facts = { ...detection.facts, existing: plain ? [plain.to] : [] };

        expect(choosablePaths({ ...detection, facts })).toEqual(
            plain ? [plain.to] : []
        );
    });
});

describe("form conversion", () => {
    it("turns form strings back into the contract options", () => {
        const initial = initialFormValues(detectionFixture());
        const values = {
            ...(initial?.values as NonNullable<typeof initial>["values"]),
            install: "  ",
            maxReworkLoops: String(REWORK_LOOPS),
            backlogSource: "manual" as const,
            fileChoices: [{ path: "a.md", choice: "preset" as const }],
        };

        const options = toSetupOptions(values);

        expect(options.install).toBeNull();
        expect(options.maxReworkLoops).toBe(REWORK_LOOPS);
        expect(options.specAuthoring).toBe(false);
        expect(toFileChoices(values)).toEqual({ "a.md": "preset" });
    });
});

describe("planCounts", () => {
    it("separates new, section and kept items", () => {
        expect(
            planCounts([
                { kind: "file", path: "a", status: "new", choosable: false },
                {
                    kind: "file",
                    path: "b",
                    status: "section",
                    choosable: false,
                },
                {
                    kind: "file",
                    path: "c",
                    status: "existing",
                    choosable: true,
                },
                {
                    kind: "skill",
                    name: "d",
                    source: "own",
                    group: "own",
                    status: "new",
                },
            ])
        ).toEqual({ created: 2, sections: 1, kept: 1 });
    });
});
