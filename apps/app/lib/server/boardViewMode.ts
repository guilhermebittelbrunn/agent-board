import { cookies } from "next/headers";
import {
    BOARD_VIEW_COOKIE,
    type BoardViewMode,
    resolveBoardViewMode,
} from "@/shared/lib/boardViewMode";

/** The mode the browser stored on a previous visit; Kanban when there is none or it is invalid. */
export async function resolvePreferredBoardView(): Promise<BoardViewMode> {
    const cookieStore = await cookies();
    return resolveBoardViewMode(cookieStore.get(BOARD_VIEW_COOKIE)?.value);
}
