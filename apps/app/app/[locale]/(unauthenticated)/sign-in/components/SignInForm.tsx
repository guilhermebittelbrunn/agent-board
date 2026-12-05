"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ANALYTICS_EVENT } from "@repo/analytics/events";
import { useAnalyticsEvent } from "@repo/analytics/events-context";
import useAuth from "@repo/auth/provider";
import { HookFormInput } from "@repo/design-system/components/form/hookform/hookformInput";
import { HookFormInputPassword } from "@repo/design-system/components/form/hookform/hookformInputPassword";
import { Button } from "@repo/design-system/components/ui/button";
import { Form } from "@repo/design-system/components/ui/form";
import { GithubIcon } from "@repo/design-system/components/ui/github-icon";
import useAlert from "@repo/design-system/hooks/useAlert";
import { getDictionary } from "@repo/internationalization/client";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useMutation } from "@tanstack/react-query";
import type { UserCredential } from "firebase/auth";
import { KeyRoundIcon, ShieldIcon } from "lucide-react";
import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { FullScreenLoader } from "@/shared/components/ui/FullScreenLoader";
import { useSignedInRedirect } from "@/shared/hooks/useSignedInRedirect";
import { apiClient } from "@/shared/lib/client";
import { isEmulatorSignInEnabled } from "@/shared/lib/emulatorSignIn";
import { signInWithGithubViaApi } from "@/shared/lib/githubSignInApi";
import { resolveAppPostLoginPath } from "@/shared/lib/postLoginNavigation";
import {
    buildSignInSchema,
    type SignInFormValues,
} from "../validations/signInSchema";

export const SignInForm = () => {
    const { dictionary, locale } = getDictionary();
    const { errorAlert, successAlert } = useAlert();
    const { signIn, user, loading: authLoading } = useAuth();
    useSignedInRedirect();

    const trackEvent = useAnalyticsEvent();

    const githubSignIn = useMutation({
        mutationFn: () =>
            signInWithGithubViaApi({
                onAccountCreated: () =>
                    trackEvent(ANALYTICS_EVENT.signUp, { method: "github" }),
            }),
        onError: (error) =>
            errorAlert(handleClientError(new FormattedError(error, locale))),
        onSuccess: async (result) => {
            successAlert(dictionary.packages.auth.provider.onSuccess);
            const path = await resolveAppPostLoginPath({
                idToken: result.idToken,
                locale,
                fallbackPath: `/${locale}/boards`,
            });
            window.location.replace(path);
        },
    });

    const isLoading = signIn.isPending || githubSignIn.isPending;
    const signInCopy = dictionary.apps.app.pages.signIn;
    const showEmulatorAccess = isEmulatorSignInEnabled();

    const schema = useMemo(() => buildSignInSchema(dictionary), [dictionary]);

    const form = useForm<SignInFormValues>({
        resolver: zodResolver(schema),
        defaultValues: {
            email: "",
            password: "",
        },
    });

    const handleSuccessSignIn = async (credentials: UserCredential) => {
        const accessToken = await credentials.user.getIdToken();

        if (accessToken) {
            apiClient.setAuthorizationHeader(accessToken);
        }
    };

    if (authLoading || user) {
        return <FullScreenLoader />;
    }

    return (
        <div className="flex w-full flex-col gap-6">
            <div className="flex flex-col gap-2">
                <h1 className="font-semibold text-2xl tracking-tight">
                    {signInCopy.meta.title}
                </h1>
                <p className="text-muted-foreground text-sm">
                    {signInCopy.promise}
                </p>
            </div>

            <div className="flex flex-col gap-5 rounded-lg border bg-card p-5">
                <Button
                    className="w-full"
                    disabled={isLoading}
                    loading={githubSignIn.isPending}
                    onClick={() => githubSignIn.mutate()}
                    size="lg"
                    type="button"
                >
                    <GithubIcon aria-hidden />
                    {signInCopy.githubSignIn}
                </Button>

                <ul className="flex flex-col gap-3 text-muted-foreground text-xs leading-5">
                    <li className="flex items-start gap-2">
                        <ShieldIcon
                            aria-hidden
                            className="mt-0.5 size-3.5 shrink-0"
                        />
                        <span>{signInCopy.permissionNote}</span>
                    </li>
                    <li className="flex items-start gap-2">
                        <KeyRoundIcon
                            aria-hidden
                            className="mt-0.5 size-3.5 shrink-0"
                        />
                        <span>{signInCopy.tokenNote}</span>
                    </li>
                </ul>

                {showEmulatorAccess && (
                    <>
                        <div className="flex items-center gap-3 text-muted-foreground text-xs">
                            <span
                                aria-hidden
                                className="h-px flex-1 bg-border"
                            />
                            <span>{signInCopy.emulatorAccess}</span>
                            <span
                                aria-hidden
                                className="h-px flex-1 bg-border"
                            />
                        </div>

                        <Form {...form}>
                            <form
                                className="space-y-4"
                                noValidate
                                onSubmit={form.handleSubmit((data) =>
                                    signIn.mutate(
                                        { ...data },
                                        { onSuccess: handleSuccessSignIn }
                                    )
                                )}
                            >
                                <HookFormInput
                                    label={signInCopy.form.email}
                                    name="email"
                                    placeholder={
                                        signInCopy.form.emailPlaceholder
                                    }
                                    type="email"
                                />

                                <HookFormInputPassword
                                    label={signInCopy.form.password}
                                    name="password"
                                    placeholder={
                                        signInCopy.form.passwordPlaceholder
                                    }
                                />

                                <Button
                                    className="w-full"
                                    disabled={isLoading}
                                    loading={signIn.isPending}
                                    type="submit"
                                    variant="outline"
                                >
                                    {signInCopy.form.submit}
                                </Button>
                            </form>
                        </Form>
                    </>
                )}
            </div>
        </div>
    );
};
