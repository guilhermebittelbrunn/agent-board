import { panelPageMetadata } from "@/lib/server/panelMetadata";
import { HelpClient } from "./HelpClient";

export const generateMetadata = panelPageMetadata("/help");

export default function HelpPage() {
    return <HelpClient />;
}
