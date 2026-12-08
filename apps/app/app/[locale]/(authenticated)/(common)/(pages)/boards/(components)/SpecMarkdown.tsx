import { Checkbox } from "@repo/design-system/components/ui/checkbox";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import {
    artifactPreviewKindOf,
    folderOf,
    resolveRepoPath,
} from "@repo/kanban-contract";
import { marked, type Token, type Tokens } from "marked";
import { type ReactNode, useMemo } from "react";
import { fillMessage } from "./boardConfigIssueMessage";
import { githubFileUrl } from "./githubFileUrl";

/** Where relative links of the document point: the file's folder, on this ref of the repository. */
export type SpecLinkBase = {
    owner: string;
    name: string;
    ref: string;
    /** Path of the document in the repository; `""` resolves links from the root. */
    documentPath: string;
};

type SpecMarkdownProps = {
    content: string;
    links: SpecLinkBase;
    className?: string;
    /** Opens a repository file that has a preview inside the board instead of on GitHub. */
    onOpenRepoFile?: (path: string) => void;
};

type RenderContext = {
    links: SpecLinkBase;
    onOpenRepoFile?: (path: string) => void;
    imageLabel: (alt: string) => string;
    taskLabel: (checked: boolean) => string;
};

const HTTP_LINK = /^https?:\/\//i;
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

// The lexer hands text over already HTML-escaped. React escapes it again, so the five
// entities `marked` produces are decoded first or the reader would see `&amp;`.
const ENTITIES: [RegExp, string][] = [
    [/&lt;/g, "<"],
    [/&gt;/g, ">"],
    [/&quot;/g, '"'],
    [/&#39;/g, "'"],
    [/&amp;/g, "&"],
];

export function decodeMarkedText(text: string): string {
    let decoded = text;
    for (const [entity, character] of ENTITIES) {
        decoded = decoded.replace(entity, character);
    }
    return decoded;
}

/** The repository path a relative link points to, or `null` for web links, anchors, other schemes and paths outside the root. */
export function resolveRepoLinkPath(
    href: string,
    links: SpecLinkBase
): string | null {
    const target = href.trim();
    if (
        HTTP_LINK.test(target) ||
        target === "" ||
        target.startsWith("#") ||
        target.startsWith("//") ||
        HAS_SCHEME.test(target)
    ) {
        return null;
    }
    const [path = ""] = target.split("#", 1);
    return resolveRepoPath(folderOf(links.documentPath), path);
}

/** Only web links and paths inside the repository become links; any other scheme stays text. */
export function resolveSpecHref(
    href: string,
    links: SpecLinkBase
): string | null {
    const target = href.trim();
    if (HTTP_LINK.test(target)) {
        return target;
    }
    const resolved = resolveRepoLinkPath(target, links);
    if (resolved === null) {
        return null;
    }
    const anchor = target.split("#", 2)[1];
    const url = githubFileUrl(links.owner, links.name, links.ref, resolved);
    return anchor ? `${url}#${encodeURIComponent(anchor)}` : url;
}

const MAX_HEADING_LEVEL = 6;

const HEADING_BASE =
    "mt-3 scroll-mt-24 text-balance font-semibold tracking-tight first:mt-0";

const HEADING_CLASS: Record<number, string> = {
    2: "text-lg leading-7",
    3: "text-base leading-6",
    4: "text-sm",
    5: "text-sm text-muted-foreground",
    6: "text-muted-foreground text-xs uppercase tracking-wide",
};

const LINK_CLASS =
    "text-signal underline decoration-signal/40 underline-offset-2 transition-colors hover:decoration-signal";

function renderInline(
    tokens: Token[] | undefined,
    ctx: RenderContext
): ReactNode {
    return (tokens ?? []).map((token, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: tokens have no id and never reorder
        <InlineToken ctx={ctx} key={index} token={token} />
    ));
}

function InlineToken({ token, ctx }: { token: Token; ctx: RenderContext }) {
    switch (token.type) {
        case "strong":
            return <strong>{renderInline(token.tokens, ctx)}</strong>;
        case "em":
            return <em>{renderInline(token.tokens, ctx)}</em>;
        case "del":
            return <del>{renderInline(token.tokens, ctx)}</del>;
        case "codespan":
            return (
                <code className="rounded-xs bg-muted px-1 py-px font-mono text-[0.9em]">
                    {decodeMarkedText(token.text)}
                </code>
            );
        case "br":
            return <br />;
        case "link": {
            const link = token as Tokens.Link;
            const href = resolveSpecHref(link.href, ctx.links);
            const children = renderInline(link.tokens, ctx);
            if (href === null) {
                return <span>{children}</span>;
            }
            const repoPath = ctx.onOpenRepoFile
                ? resolveRepoLinkPath(link.href, ctx.links)
                : null;
            const openInBoard =
                repoPath !== null && artifactPreviewKindOf(repoPath) !== null
                    ? repoPath
                    : null;
            return (
                <a
                    className={LINK_CLASS}
                    href={href}
                    onClick={
                        openInBoard === null
                            ? undefined
                            : (event) => {
                                  if (
                                      event.metaKey ||
                                      event.ctrlKey ||
                                      event.shiftKey ||
                                      event.button !== 0
                                  ) {
                                      return;
                                  }
                                  event.preventDefault();
                                  ctx.onOpenRepoFile?.(openInBoard);
                              }
                    }
                    rel="noreferrer noopener"
                    target="_blank"
                >
                    {children}
                </a>
            );
        }
        case "image": {
            const image = token as Tokens.Image;
            const href = resolveSpecHref(image.href, ctx.links);
            const label = ctx.imageLabel(decodeMarkedText(image.text));
            if (href === null) {
                return <span>{label}</span>;
            }
            return (
                <a
                    className={LINK_CLASS}
                    href={href}
                    rel="noreferrer noopener"
                    target="_blank"
                >
                    {label}
                </a>
            );
        }
        case "html":
            return <span>{token.raw}</span>;
        case "text":
        case "escape":
            return "tokens" in token && token.tokens
                ? renderInline(token.tokens, ctx)
                : decodeMarkedText(token.text);
        default:
            return token.raw;
    }
}

function ListBlock({ list, ctx }: { list: Tokens.List; ctx: RenderContext }) {
    const items = list.items.map((item, index) => (
        <li
            className={cn(
                "pl-0.5",
                item.task && "-ml-5 flex list-none items-start gap-2"
            )}
            // biome-ignore lint/suspicious/noArrayIndexKey: list items have no id and never reorder
            key={index}
        >
            {item.task ? (
                <Checkbox
                    aria-label={ctx.taskLabel(item.checked === true)}
                    checked={item.checked === true}
                    className="mt-0.5"
                    disabled
                />
            ) : null}
            <div className="min-w-0">{renderBlocks(item.tokens, ctx)}</div>
        </li>
    ));
    return list.ordered ? (
        <ol
            className="flex list-decimal flex-col gap-1 pl-5 marker:text-muted-foreground marker:tabular-nums"
            start={typeof list.start === "number" ? list.start : undefined}
        >
            {items}
        </ol>
    ) : (
        <ul className="flex list-disc flex-col gap-1 pl-5 marker:text-muted-foreground">
            {items}
        </ul>
    );
}

function TableBlock({
    table,
    ctx,
}: {
    table: Tokens.Table;
    ctx: RenderContext;
}) {
    const alignOf = (index: number) => table.align[index] ?? undefined;
    return (
        <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full border-collapse text-sm">
                <thead>
                    <tr>
                        {table.header.map((cell, index) => (
                            <th
                                className="border-border border-b bg-muted/60 px-3 py-1.5 text-left font-medium text-muted-foreground text-xs"
                                // biome-ignore lint/suspicious/noArrayIndexKey: cells have no id and never reorder
                                key={index}
                                style={{ textAlign: alignOf(index) }}
                            >
                                {renderInline(cell.tokens, ctx)}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {table.rows.map((row, rowIndex) => (
                        <tr
                            className="border-border border-b last:border-b-0"
                            // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id and never reorder
                            key={rowIndex}
                        >
                            {row.map((cell, index) => (
                                <td
                                    className="px-3 py-1.5 align-top"
                                    // biome-ignore lint/suspicious/noArrayIndexKey: cells have no id and never reorder
                                    key={index}
                                    style={{ textAlign: alignOf(index) }}
                                >
                                    {renderInline(cell.tokens, ctx)}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function BlockToken({ token, ctx }: { token: Token; ctx: RenderContext }) {
    switch (token.type) {
        case "space":
        case "def":
            return null;
        case "heading": {
            const heading = token as Tokens.Heading;
            // The page title is the only h1, so the spec's own headings start one level below.
            const level = Math.min(heading.depth + 1, MAX_HEADING_LEVEL);
            const Tag = `h${level}` as "h2";
            return (
                <Tag className={cn(HEADING_BASE, HEADING_CLASS[level])}>
                    {renderInline(heading.tokens, ctx)}
                </Tag>
            );
        }
        case "paragraph":
            return <p>{renderInline(token.tokens, ctx)}</p>;
        case "text":
            return (
                <p>
                    {renderInline(
                        "tokens" in token ? token.tokens : [token],
                        ctx
                    )}
                </p>
            );
        case "list":
            return <ListBlock ctx={ctx} list={token as Tokens.List} />;
        case "code":
            return (
                <pre
                    className="overflow-x-auto rounded-md bg-muted px-3 py-2.5 font-mono text-[13px] leading-5"
                    translate="no"
                >
                    <code>{token.text}</code>
                </pre>
            );
        case "blockquote":
            return (
                <blockquote className="flex flex-col gap-2 border-border border-l-2 pl-3 text-muted-foreground">
                    {renderBlocks(token.tokens, ctx)}
                </blockquote>
            );
        case "table":
            return <TableBlock ctx={ctx} table={token as Tokens.Table} />;
        case "hr":
            return <hr className="border-border" />;
        case "html":
            return (
                <p className="whitespace-pre-wrap font-mono text-[13px] text-muted-foreground">
                    {token.raw}
                </p>
            );
        default:
            return <p className="whitespace-pre-wrap">{token.raw}</p>;
    }
}

function renderBlocks(
    tokens: Token[] | undefined,
    ctx: RenderContext
): ReactNode {
    return (tokens ?? []).map((token, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: tokens have no id and never reorder
        <BlockToken ctx={ctx} key={index} token={token} />
    ));
}

/**
 * Draws a markdown document from someone else's repository. Only the lexer of `marked`
 * runs; every token becomes a React element, so raw HTML shows as text and no string
 * reaches the DOM as markup.
 */
function renderContextFor(
    links: SpecLinkBase,
    onOpenRepoFile?: (path: string) => void
): RenderContext {
    const { dictionary } = getDictionary();
    const detailCopy = dictionary.apps.app.pages.common.boards.cardDetail;
    return {
        links,
        onOpenRepoFile,
        imageLabel: (alt) =>
            alt
                ? fillMessage(detailCopy.imageLink, { alt })
                : detailCopy.imageLinkNoAlt,
        taskLabel: (checked) =>
            checked ? detailCopy.taskDone : detailCopy.taskOpen,
    };
}

export function SpecMarkdown({
    content,
    links,
    className,
    onOpenRepoFile,
}: SpecMarkdownProps) {
    const ctx = renderContextFor(links, onOpenRepoFile);
    const tokens = useMemo(
        () => marked.lexer(content, { gfm: true }),
        [content]
    );

    return (
        <div
            className={cn(
                "flex min-w-0 max-w-[70ch] flex-col gap-3 break-words text-sm leading-6",
                className
            )}
        >
            {renderBlocks(tokens, ctx)}
        </div>
    );
}

/** One line of markdown with inline marks only (code, emphasis, links), for a list entry. */
export function SpecInlineMarkdown({
    content,
    links,
}: {
    content: string;
    links: SpecLinkBase;
}) {
    return renderInline(
        marked.Lexer.lexInline(content, { gfm: true }),
        renderContextFor(links)
    );
}
