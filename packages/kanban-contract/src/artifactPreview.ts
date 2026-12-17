const BYTES_PER_KIB = 1024;

/** The Contents API of GitHub only sends a file's body inline up to 1 MB. */
export const ARTIFACT_PREVIEW_MAX_BYTES = BYTES_PER_KIB * BYTES_PER_KIB;

export const ARTIFACT_CSV_PREVIEW_MAX_ROWS = 200;

export const ARTIFACT_PREVIEW_KINDS = [
    "markdown",
    "text",
    "csv",
    "html",
] as const;
export type ArtifactPreviewKind = (typeof ARTIFACT_PREVIEW_KINDS)[number];

const TEXT_EXTENSIONS = [
    "txt",
    "log",
    "json",
    "jsonc",
    "yml",
    "yaml",
    "toml",
    "ini",
    "xml",
    "ts",
    "tsx",
    "js",
    "jsx",
    "mjs",
    "cjs",
    "css",
    "scss",
    "sh",
    "py",
    "rb",
    "go",
    "rs",
    "java",
    "kt",
    "sql",
    "graphql",
    "prisma",
    "rules",
    "diff",
    "patch",
];

const KIND_BY_EXTENSION: Record<string, ArtifactPreviewKind> = {
    md: "markdown",
    markdown: "markdown",
    csv: "csv",
    html: "html",
    htm: "html",
    ...Object.fromEntries(
        TEXT_EXTENSIONS.map((extension) => [extension, "text"])
    ),
};

/** How a committed file can be read in the board, or `null` when only the GitHub link fits. */
export function artifactPreviewKindOf(
    path: string
): ArtifactPreviewKind | null {
    const fileName = path.split("/").at(-1) ?? "";
    const dot = fileName.lastIndexOf(".");
    if (dot <= 0) {
        return null;
    }
    return KIND_BY_EXTENSION[fileName.slice(dot + 1).toLowerCase()] ?? null;
}
