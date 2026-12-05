"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { HookFormImageUpload } from "@repo/design-system/components/form/hookform/hookformImageUpload";
import { HookFormInput } from "@repo/design-system/components/form/hookform/hookformInput";
import { Form } from "@repo/design-system/components/ui/form";
import { Input } from "@repo/design-system/components/ui/input";
import { Label } from "@repo/design-system/components/ui/label";
import { getDictionary } from "@repo/internationalization/client";
import type { AccountDTO } from "@repo/sdk/src/types";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { Footer } from "@/shared/components/ui/Footer";
import { FormContainer } from "@/shared/components/ui/FormContainer";
import { SettingsSection } from "@/shared/components/ui/SettingsSection";
import { useFileUpload } from "@/shared/hooks/useFileUpload";
import { isStorageEnabled } from "@/shared/lib/storageEnabled";
import { useAccountMutations } from "../(hooks)/useAccountMutations";
import {
    type AccountProfileFormValues,
    buildAccountProfileSchema,
} from "../(validations)/accountFormSchema";

type AccountProfileFormProps = {
    account: AccountDTO | undefined;
};

export function AccountProfileForm({ account }: AccountProfileFormProps) {
    const { dictionary } = getDictionary();
    const accountProfile = dictionary.apps.app.pages.common.account.profile;
    const { updateProfileMutation } = useAccountMutations();
    const { uploadFile, isUploading } = useFileUpload();
    const canUploadAvatar = isStorageEnabled();

    const schema = useMemo(
        () => buildAccountProfileSchema(dictionary),
        [dictionary]
    );

    const form = useForm<AccountProfileFormValues>({
        resolver: zodResolver(schema),
        defaultValues: { displayName: "", phone: "", avatar: "" },
    });

    useEffect(() => {
        if (account) {
            form.reset({
                displayName: account.displayName ?? "",
                phone: account.phone ?? "",
                avatar: account.avatar ?? "",
            });
        }
    }, [account, form]);

    const onSubmit = (values: AccountProfileFormValues) => {
        updateProfileMutation.mutate({
            displayName: values.displayName.trim(),
            phone: values.phone.trim() || null,
            avatar: values.avatar.trim() || null,
        });
    };

    // The dialog has its own <form> and React bubbles `submit` through portals, so it
    // stays outside the profile form or confirming it would also save the profile.
    return (
        <>
            <SettingsSection
                description={accountProfile.details.description}
                headingLevel={3}
                title={accountProfile.details.title}
            >
                <Form {...form}>
                    <form
                        className="flex w-full flex-1 flex-col"
                        onSubmit={form.handleSubmit(onSubmit)}
                    >
                        <FormContainer>
                            <div className="col-span-1 md:col-span-2">
                                <HookFormInput
                                    autoComplete="name"
                                    label={accountProfile.displayName}
                                    name="displayName"
                                    placeholder={
                                        accountProfile.displayNamePlaceholder
                                    }
                                    required
                                    type="text"
                                />
                            </div>

                            <div className="col-span-1 md:col-span-2">
                                <HookFormInput
                                    autoComplete="tel"
                                    label={accountProfile.phone}
                                    name="phone"
                                    placeholder={
                                        accountProfile.phonePlaceholder
                                    }
                                    type="tel"
                                />
                            </div>

                            <div className="col-span-1 md:col-span-2">
                                {canUploadAvatar ? (
                                    <HookFormImageUpload
                                        label={
                                            accountProfile.avatarUpload.label
                                        }
                                        name="avatar"
                                        previewSrc={account?.avatarUrl}
                                        texts={accountProfile.avatarUpload}
                                        upload={uploadFile}
                                    />
                                ) : (
                                    <>
                                        <HookFormInput
                                            autoCapitalize="none"
                                            autoComplete="url"
                                            label={accountProfile.avatar}
                                            name="avatar"
                                            placeholder={
                                                accountProfile.avatarPlaceholder
                                            }
                                            spellCheck={false}
                                            type="url"
                                        />
                                        <p className="mt-1 text-muted-foreground text-xs">
                                            {accountProfile.avatarHint}
                                        </p>
                                    </>
                                )}
                            </div>
                        </FormContainer>
                        <Footer
                            confirmLabel={accountProfile.save}
                            disabled={isUploading}
                            isLoading={updateProfileMutation.isPending}
                            showBack={false}
                            sticky={false}
                        />
                    </form>
                </Form>
            </SettingsSection>
            <SettingsSection
                description={accountProfile.emailDescription}
                headingLevel={3}
                title={accountProfile.email}
            >
                <div className="flex flex-col gap-2">
                    <Label htmlFor="account-email">
                        {accountProfile.email}
                    </Label>
                    <Input
                        disabled
                        id="account-email"
                        readOnly
                        value={account?.email ?? ""}
                    />
                </div>
            </SettingsSection>
        </>
    );
}
