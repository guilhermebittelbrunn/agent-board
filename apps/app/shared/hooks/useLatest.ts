import { type RefObject, useLayoutEffect, useRef } from "react";

/**
 * A ref that always holds the value of the last commit. A callback that reads it can keep
 * one identity across renders, so a memoized child that receives it does not re-render.
 * Read it in event handlers only: during render it can still hold the previous value.
 */
export function useLatest<T>(value: T): RefObject<T> {
    const ref = useRef(value);
    useLayoutEffect(() => {
        ref.current = value;
    });
    return ref;
}
