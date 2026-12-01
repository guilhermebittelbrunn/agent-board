import {
    Alert,
    AlertDescription,
} from "@repo/design-system/components/ui/alert";
import { InfoIcon } from "lucide-react";

/** What a settings section does and where it is changed; a note, not an alert to announce. */
export function SettingsHelp({ children }: { children: string }) {
    return (
        <Alert className="bg-muted/40" data-settings-help="" role="note">
            <InfoIcon aria-hidden />
            <AlertDescription className="text-pretty">
                {children}
            </AlertDescription>
        </Alert>
    );
}
