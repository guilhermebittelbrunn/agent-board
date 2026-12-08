import type { ArtifactPreviewTarget } from "./artifactPreviewContext";

const ARTIFACT_PARAM = "artifact";
const PATH_PARAM = "path";

type SearchSource = { get(name: string): string | null };

/** The preview a shared card address asks to open, or `null` when it asks for none. */
export function artifactTargetFromSearch(
    params: SearchSource | null
): ArtifactPreviewTarget | null {
    const eventId = params?.get(ARTIFACT_PARAM);
    if (!eventId) {
        return null;
    }
    return { eventId, path: params?.get(PATH_PARAM) || null };
}

export function artifactPreviewUrl(
    cardUrl: string,
    target: ArtifactPreviewTarget
): string {
    const url = new URL(cardUrl);
    url.searchParams.set(ARTIFACT_PARAM, target.eventId);
    if (target.path) {
        url.searchParams.set(PATH_PARAM, target.path);
    }
    return url.toString();
}
