const CODE_SPAN = /`([^`]+)`/;

/** A dictionary sentence with its commands between backticks; nothing else is interpreted. */
export function TextWithCode({ children }: { children: string }) {
    return children.split(CODE_SPAN).map((part, index) =>
        index % 2 === 0 ? (
            part
        ) : (
            <code
                className="break-words rounded-xs bg-muted px-1 py-px font-mono text-[0.9em]"
                // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one sentence never reorder
                key={index}
                translate="no"
            >
                {part}
            </code>
        )
    );
}
