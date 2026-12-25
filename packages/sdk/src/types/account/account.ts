import type {
    NotificationPreferences,
    NotificationPreferencesPatch,
} from "../notification/notification";
import type { UserPreferences, UserWithAuthDTO } from "../user/user";

export type AccountDTO = Omit<UserWithAuthDTO, "preferences"> & {
    phone: string | null;
    avatar: string | null;
    avatarUrl: string | null;
    preferences: Omit<UserPreferences, "notifications"> & {
        notifications: NotificationPreferences;
    };
};

export type UpdateAccountRequest = {
    displayName?: string | null;
    phone?: string | null;
    avatar?: string | null;
    preferences?: Partial<Omit<UserPreferences, "notifications">> & {
        notifications?: NotificationPreferencesPatch;
    };
};
