"use client";

import { useCookieConsent } from "@repo/analytics/consent-context";
import useAuth from "@repo/auth/provider";
import {
    Avatar,
    AvatarFallback,
    AvatarImage,
} from "@repo/design-system/components/ui/avatar";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@repo/design-system/components/ui/dropdown-menu";
import { getDictionary } from "@repo/internationalization/client";
import {
    ChevronDownIcon,
    CircleHelpIcon,
    CookieIcon,
    LogOutIcon,
    Settings2Icon,
    SlidersHorizontalIcon,
    UserIcon,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { COMMON_ROUTES } from "@/app/[locale]/(authenticated)/(common)/paths";
import { useMyAccount } from "@/shared/hooks/useMyAccount";
import { withLocalePath } from "@/shared/lib/localePath";
import { unsubscribeThisDevice } from "@/shared/lib/webPush";

export default function ProfileDropdown() {
    const { user, signOut } = useAuth();
    const { dictionary, locale } = getDictionary();
    const { data: account } = useMyAccount();
    const params = useParams<{ id?: string }>();
    const boardId = typeof params?.id === "string" ? params.id : null;
    const cookieConsent = useCookieConsent();
    const profileDropdown = dictionary.apps.app.shared.profileDropdown;
    const accountTabs = dictionary.apps.app.pages.common.account.tabs;

    // The Firebase client user is the fallback, not the source: it does not know the
    // avatar reference and keeps a stale display name until the token refreshes.
    const displayName = account?.displayName ?? user?.displayName ?? null;
    const email = account?.email ?? user?.email ?? null;
    const avatarSrc = account?.avatarUrl ?? user?.photoURL ?? "";
    const githubLogin = account?.github?.login ?? null;
    const initials =
        displayName?.slice(0, 2) ?? email?.split("@")[0]?.slice(0, 2) ?? "";

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                aria-label={profileDropdown.triggerLabel}
                className="pointer-coarse:after:-inset-1 relative flex h-9 max-w-56 items-center gap-2 rounded-md px-1 transition-colors after:absolute after:content-[''] hover:bg-accent data-[state=open]:bg-accent md:pr-2"
            >
                <Avatar className="size-7">
                    <AvatarImage alt="" src={avatarSrc} />
                    <AvatarFallback className="text-xs uppercase">
                        {initials}
                    </AvatarFallback>
                </Avatar>
                <span className="hidden truncate font-medium text-sm md:inline">
                    {displayName?.split(" ")[0] ?? email?.split("@")[0]}
                </span>
                <ChevronDownIcon
                    aria-hidden
                    className="hidden size-3.5 shrink-0 text-muted-foreground md:block"
                />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuGroup className="flex flex-col gap-0.5 px-2 py-1.5">
                    <DropdownMenuLabel className="truncate p-0 font-medium text-sm">
                        {displayName}
                    </DropdownMenuLabel>
                    <DropdownMenuLabel className="truncate p-0 font-normal text-muted-foreground text-xs">
                        {githubLogin ? `@${githubLogin}` : email}
                    </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                    <DropdownMenuItem asChild>
                        <Link
                            href={withLocalePath(
                                locale,
                                "/account?tab=profile"
                            )}
                        >
                            <UserIcon className="text-muted-foreground" />
                            <span>{accountTabs.profile}</span>
                        </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link
                            href={withLocalePath(
                                locale,
                                "/account?tab=preferences"
                            )}
                        >
                            <SlidersHorizontalIcon className="text-muted-foreground" />
                            <span>{accountTabs.preferences}</span>
                        </Link>
                    </DropdownMenuItem>
                    {boardId ? (
                        <DropdownMenuItem asChild>
                            <Link
                                href={
                                    COMMON_ROUTES(
                                        dictionary,
                                        locale
                                    ).boards.settings(boardId).url
                                }
                            >
                                <Settings2Icon className="text-muted-foreground" />
                                <span>{profileDropdown.settings}</span>
                            </Link>
                        </DropdownMenuItem>
                    ) : null}
                    <DropdownMenuItem asChild>
                        <Link href={withLocalePath(locale, "/help")}>
                            <CircleHelpIcon className="text-muted-foreground" />
                            <span>{profileDropdown.help}</span>
                        </Link>
                    </DropdownMenuItem>
                    {cookieConsent.available ? (
                        <DropdownMenuItem
                            onClick={cookieConsent.openPreferences}
                        >
                            <CookieIcon className="text-muted-foreground" />
                            <span>
                                {
                                    dictionary.components.cookieConsent.trigger
                                        .label
                                }
                            </span>
                        </DropdownMenuItem>
                    ) : null}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                    <DropdownMenuItem
                        onClick={() => {
                            unsubscribeThisDevice().finally(() =>
                                signOut.mutate()
                            );
                        }}
                    >
                        <LogOutIcon className="text-muted-foreground" />
                        <span>{profileDropdown.signOut}</span>
                    </DropdownMenuItem>
                </DropdownMenuGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
