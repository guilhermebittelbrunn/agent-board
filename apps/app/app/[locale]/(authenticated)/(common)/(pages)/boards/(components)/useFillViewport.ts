import { type RefObject, useLayoutEffect } from "react";

/**
 * Publishes the distance from the top of the page to the element as `--board-top`, so its
 * height can run to the bottom of the window whatever the header above it takes.
 */
export function useFillViewport(ref: RefObject<HTMLElement | null>) {
    useLayoutEffect(() => {
        const element = ref.current;
        if (!element) {
            return;
        }
        const measure = () =>
            element.style.setProperty(
                "--board-top",
                `${element.getBoundingClientRect().top + window.scrollY}px`
            );
        measure();
        window.addEventListener("resize", measure);
        const observer = new ResizeObserver(measure);
        observer.observe(document.body);
        for (
            let node: HTMLElement | null = element;
            node && node !== document.body;
            node = node.parentElement
        ) {
            for (
                let sibling = node.previousElementSibling;
                sibling;
                sibling = sibling.previousElementSibling
            ) {
                observer.observe(sibling);
            }
        }
        const mutations = new MutationObserver(measure);
        mutations.observe(document.body, { childList: true, subtree: true });
        return () => {
            window.removeEventListener("resize", measure);
            observer.disconnect();
            mutations.disconnect();
        };
    }, [ref]);
}
