import { BotIcon, UserIcon } from "lucide-react";
import type { TurnActor } from "./turnActor";

export function TurnActorIcon({ actor }: { actor: TurnActor }) {
    if (actor === null) {
        return null;
    }
    const Icon = actor === "agent" ? BotIcon : UserIcon;
    return <Icon aria-hidden className="shrink-0" data-turn-actor={actor} />;
}
