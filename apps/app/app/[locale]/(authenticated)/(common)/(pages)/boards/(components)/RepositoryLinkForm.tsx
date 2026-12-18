"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { HookFormInput } from "@repo/design-system/components/form/hookform/hookformInput";
import {
    Button,
    buttonVariants,
} from "@repo/design-system/components/ui/button";
import { Card } from "@repo/design-system/components/ui/card";
import { Form } from "@repo/design-system/components/ui/form";
import { getDictionary } from "@repo/internationalization/client";
import type { RepositoryVerificationDTO } from "@repo/sdk/src/types";
import { ArrowRightIcon, GithubIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { LoadErrorState } from "@/shared/components/ui/LoadErrorState";
import {
    buildRepositoryLinkSchema,
    parseRepositoryLink,
    type RepositoryLinkFormValues,
} from "../(validations)/repositoryLinkSchema";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

type RepositoryLinkFormProps = {
    repository: string | null;
    verification: RepositoryVerificationDTO | undefined;
    isVerifying: boolean;
    verifyError: string | null;
    onVerify: (fullName: string) => void;
    onChoose: (fullName: string) => void;
    boardUrl: (boardId: string) => string;
    boardsDictionary: BoardsDictionary;
};

export function RepositoryLinkForm({
    repository,
    verification,
    isVerifying,
    verifyError,
    onVerify,
    onChoose,
    boardUrl,
    boardsDictionary,
}: RepositoryLinkFormProps) {
    const { dictionary } = getDictionary();
    const wizardCopy = boardsDictionary.wizard;
    const linkCopy = wizardCopy.link;
    const schema = useMemo(
        () => buildRepositoryLinkSchema(dictionary),
        [dictionary]
    );
    const form = useForm<RepositoryLinkFormValues>({
        resolver: zodResolver(schema),
        defaultValues: { link: repository ?? "" },
    });

    useEffect(() => {
        if (repository) {
            form.setValue("link", repository);
        }
    }, [repository, form]);

    const onSubmit = (values: RepositoryLinkFormValues) => {
        const fullName = parseRepositoryLink(values.link);
        if (fullName) {
            onVerify(fullName);
        }
    };

    return (
        <div className="flex flex-col gap-4">
            <Form {...form}>
                <form
                    className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_auto]"
                    noValidate
                    onSubmit={form.handleSubmit(onSubmit)}
                >
                    <HookFormInput
                        autoCapitalize="none"
                        autoComplete="off"
                        label={linkCopy.label}
                        name="link"
                        placeholder={linkCopy.placeholder}
                        required
                        spellCheck={false}
                        type="text"
                    />
                    <Button
                        className="sm:mt-[1.625rem]"
                        loading={isVerifying}
                        type="submit"
                    >
                        {linkCopy.verify}
                    </Button>
                </form>
            </Form>

            {verifyError ? <LoadErrorState message={verifyError} /> : null}

            <RepositoryVerificationResult
                boardsDictionary={boardsDictionary}
                boardUrl={boardUrl}
                onChoose={onChoose}
                verification={verification}
            />
        </div>
    );
}

type RepositoryVerificationResultProps = {
    verification: RepositoryVerificationDTO | undefined;
    onChoose: (fullName: string) => void;
    boardUrl: (boardId: string) => string;
    boardsDictionary: BoardsDictionary;
};

function RepositoryVerificationResult({
    verification,
    onChoose,
    boardUrl,
    boardsDictionary,
}: RepositoryVerificationResultProps) {
    const wizardCopy = boardsDictionary.wizard;
    const linkCopy = wizardCopy.link;
    const board = verification?.access?.board ?? null;

    return (
        <>
            {verification?.installation === "missing" ? (
                <Card className="gap-3 p-4">
                    <h2 className="font-semibold text-sm">
                        {linkCopy.appMissing.title}
                    </h2>
                    <p className="text-pretty text-muted-foreground text-sm">
                        {verification.installUrl
                            ? linkCopy.appMissing.description
                            : linkCopy.appMissing.installUnavailable}
                    </p>
                    {verification.installUrl ? (
                        <a
                            className={buttonVariants({
                                className: "self-start",
                            })}
                            href={verification.installUrl}
                        >
                            <GithubIcon aria-hidden />
                            {linkCopy.appMissing.install}
                        </a>
                    ) : null}
                </Card>
            ) : null}

            {verification?.access ? (
                <Card className="flex-row flex-wrap items-center gap-3 p-4">
                    <GithubIcon aria-hidden className="size-5 shrink-0" />
                    <div className="flex min-w-40 flex-1 flex-col">
                        <span
                            className="break-all font-medium font-mono text-[13px]"
                            translate="no"
                        >
                            {verification.access.repository.fullName}
                        </span>
                        <span className="text-muted-foreground text-xs">
                            {linkCopy.ready}
                        </span>
                    </div>
                    {board === "taken" ? (
                        <span className="text-muted-foreground text-xs">
                            {wizardCopy.repository.taken}
                        </span>
                    ) : null}
                    {board !== null && board !== "taken" ? (
                        <Link
                            className={buttonVariants({
                                variant: "ghost",
                                size: "sm",
                            })}
                            href={boardUrl(board.boardId)}
                        >
                            {wizardCopy.repository.openBoard}
                            <ArrowRightIcon aria-hidden />
                        </Link>
                    ) : null}
                    {board === null ? (
                        <Button
                            onClick={() =>
                                onChoose(
                                    verification.access?.repository.fullName ??
                                        ""
                                )
                            }
                            type="button"
                        >
                            {linkCopy.choose}
                        </Button>
                    ) : null}
                </Card>
            ) : null}
        </>
    );
}
