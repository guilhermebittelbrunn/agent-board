"use client";

import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { CheckIcon } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Container } from "@/shared/components/ui/Container";
import { Footer } from "@/shared/components/ui/Footer";
import { Header } from "@/shared/components/ui/Header";
import { LoadErrorState } from "@/shared/components/ui/LoadErrorState";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { COMMON_ROUTES } from "../../../../paths";
import { AdminRequiredNotice } from "../../(components)/AdminRequiredNotice";
import { BoardColumnsPreview } from "../../(components)/BoardColumnsPreview";
import { BoardConfigFileCard } from "../../(components)/BoardConfigFileCard";
import { BoardRulesSummary } from "../../(components)/BoardRulesSummary";
import {
    type BoardsDictionary,
    fillMessage,
} from "../../(components)/boardConfigIssueMessage";
import {
    blockedCreateHint,
    repositoryAccessLine,
    wizardStepCopy,
} from "../../(components)/newBoardWizardCopy";
import { RepoSetupStep } from "../../(components)/RepoSetupStep";
import { RepositoryLinkForm } from "../../(components)/RepositoryLinkForm";
import { RepositoryPicker } from "../../(components)/RepositoryPicker";
import {
    RepositoryStepTabs,
    type RepositoryTab,
} from "../../(components)/RepositoryStepTabs";
import { RepositorySummary } from "../../(components)/RepositorySummary";
import { useBoardCrud } from "../../(hooks)/useBoardCrud";
import { useListImportableRepositories } from "../../(hooks)/useListImportableRepositories";
import { usePreviewBoardImport } from "../../(hooks)/usePreviewBoardImport";
import { useRepoSetupDetection } from "../../(hooks)/useRepoSetupDetection";
import { useVerifyRepository } from "../../(hooks)/useVerifyRepository";
import { parseRepositoryLink } from "../../(validations)/repositoryLinkSchema";

const TOTAL_STEPS = 3;
const CREATE_STEP = 3;

const linkTabUrl = (createUrl: string, fullName: string | null) =>
    fullName
        ? `${createUrl}?tab=link&link=${encodeURIComponent(fullName)}`
        : `${createUrl}?tab=link`;

type WizardStepsProps = {
    current: 1 | 2 | 3;
    preparing: boolean;
    boardsDictionary: BoardsDictionary;
};

function WizardSteps({
    current,
    preparing,
    boardsDictionary,
}: WizardStepsProps) {
    const stepsCopy = boardsDictionary.wizard.steps;
    const steps = [
        stepsCopy.repository,
        preparing ? stepsCopy.prepare : stepsCopy.readConfig,
        stepsCopy.create,
    ];

    return (
        <nav aria-label={stepsCopy.label} className="flex flex-col gap-3">
            <p className="font-medium text-muted-foreground text-xs tabular-nums lg:hidden">
                {fillMessage(stepsCopy.progress, {
                    current,
                    total: TOTAL_STEPS,
                })}
            </p>
            <ol className="hidden flex-col gap-0.5 lg:flex">
                {steps.map((label, index) => {
                    const step = index + 1;
                    const done = step < current;
                    const active = step === current;
                    return (
                        <li
                            aria-current={active ? "step" : undefined}
                            className={cn(
                                "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-muted-foreground text-sm",
                                active &&
                                    "bg-accent font-medium text-foreground",
                                done && "text-foreground"
                            )}
                            key={label}
                        >
                            <span
                                aria-hidden
                                className={cn(
                                    "flex size-5 shrink-0 items-center justify-center rounded-full border font-mono text-[11px] tabular-nums",
                                    active &&
                                        "border-primary bg-primary text-primary-foreground",
                                    done &&
                                        "border-success/30 bg-success/10 text-success"
                                )}
                            >
                                {done ? <CheckIcon className="size-3" /> : step}
                            </span>
                            {label}
                        </li>
                    );
                })}
            </ol>
            <p className="hidden text-pretty px-2.5 text-muted-foreground text-xs lg:block">
                {boardsDictionary.wizard.kitHint}
            </p>
        </nav>
    );
}

export function NewBoardClient() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const selectedRepository = searchParams.get("repository");
    const tab: RepositoryTab =
        searchParams.get("tab") === "link" ? "link" : "app";
    const linkedRepository = searchParams.get("link");
    // The GitHub install page returns here with only the repository we sent as `state`.
    const returnedRepository = parseRepositoryLink(
        searchParams.get("state") ?? ""
    );
    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale);
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const wizardCopy = boardsDictionary.wizard;

    const formatError = (error: unknown) =>
        error ? handleClientError(new FormattedError(error, locale)) : null;

    const repositories = useListImportableRepositories(!selectedRepository);
    const verification = useVerifyRepository(
        selectedRepository ? null : linkedRepository
    );
    const detection = useRepoSetupDetection(selectedRepository);
    const access = useVerifyRepository(selectedRepository);
    const needsSetup = detection.data?.status === "needs_setup";
    const detectionSettled = !detection.isLoading;
    const repositoryAccess = access.data?.access;
    // The preview refuses anyone who is not admin, so a maintain skips it and waits for an admin.
    const adminRequired =
        detection.data?.status === "ready" &&
        repositoryAccess?.canCreateBoard === false;
    // An unreadable preset (not configured, unreachable) falls back to reading the board.yml.
    const preview = usePreviewBoardImport(
        selectedRepository &&
            detectionSettled &&
            !needsSetup &&
            !access.isLoading &&
            !adminRequired
            ? selectedRepository
            : null
    );
    const { createBoardMutation } = useBoardCrud({
        onCreated: (board) => router.push(routes.boards.detail(board.id).url),
    });

    const chooseRepository = (fullName: string | null) =>
        router.push(
            fullName
                ? routes.boards.createFor(fullName).url
                : routes.boards.create.url
        );

    const createUrl = routes.boards.create.url;
    const linkUrl = (fullName: string | null) =>
        linkTabUrl(createUrl, fullName);

    useEffect(() => {
        if (!selectedRepository && returnedRepository) {
            router.replace(linkTabUrl(createUrl, returnedRepository));
        }
    }, [selectedRepository, returnedRepository, createUrl, router]);

    const previewData = preview.data;
    const existingBoard =
        previewData && previewData.board !== null ? previewData.board : null;
    const canCreate = previewData?.status === "valid" && existingBoard === null;
    let currentStep: 1 | 2 | 3 = selectedRepository ? 2 : 1;
    if (adminRequired) {
        currentStep = CREATE_STEP;
    }
    const stepCopy = wizardStepCopy(
        wizardCopy,
        Boolean(selectedRepository),
        needsSetup,
        adminRequired
    );

    const readConfigBody = () => {
        if (preview.isLoading) {
            return null;
        }
        const previewError = formatError(preview.error);
        if (previewError || !previewData) {
            return (
                <LoadErrorState
                    message={previewError ?? wizardCopy.readConfig.loadError}
                />
            );
        }
        const createHint = blockedCreateHint(previewData, wizardCopy.footer);
        return (
            <>
                {existingBoard ? (
                    <LoadErrorState
                        message={wizardCopy.readConfig.alreadyHasBoard}
                    />
                ) : null}
                <BoardConfigFileCard
                    boardsDictionary={boardsDictionary}
                    isFetching={preview.isFetching}
                    onReadAgain={() => preview.refetch()}
                    preview={previewData}
                />
                {previewData.status === "missing" ? null : (
                    <BoardColumnsPreview
                        boardsDictionary={boardsDictionary}
                        config={previewData.config}
                        issues={previewData.issues}
                        rawStages={previewData.rawStages}
                    />
                )}
                {previewData.config ? (
                    <BoardRulesSummary
                        boardsDictionary={boardsDictionary}
                        config={previewData.config}
                    />
                ) : null}
                <div className="flex flex-col gap-1">
                    {createHint ? (
                        <p className="text-right text-muted-foreground text-xs">
                            {createHint}
                        </p>
                    ) : null}
                    <Footer
                        backLabel={wizardCopy.footer.cancel}
                        confirmLabel={wizardCopy.footer.create}
                        disabled={!canCreate || createBoardMutation.isPending}
                        isLoading={createBoardMutation.isPending}
                        onBack={() => router.push(routes.boards.list.url)}
                        onConfirm={() =>
                            createBoardMutation.mutate(selectedRepository ?? "")
                        }
                    />
                </div>
            </>
        );
    };

    const preparedBody = () => {
        if (adminRequired && selectedRepository) {
            if (repositoryAccess?.board) {
                return (
                    <LoadErrorState
                        message={wizardCopy.readConfig.alreadyHasBoard}
                    />
                );
            }
            return (
                <AdminRequiredNotice
                    boardsDictionary={boardsDictionary}
                    link={`${window.location.origin}${routes.boards.createFor(selectedRepository).url}`}
                />
            );
        }
        return preparedContent();
    };

    const preparedContent = () =>
        needsSetup && detection.data ? (
            <RepoSetupStep
                boardsDictionary={boardsDictionary}
                detection={detection.data}
                onBack={() => chooseRepository(null)}
                onMerged={() => detection.refetch()}
            />
        ) : (
            <>
                {detection.error && previewData?.status === "missing" ? (
                    <LoadErrorState message={wizardCopy.prepare.unavailable} />
                ) : null}
                {readConfigBody()}
            </>
        );

    return (
        <>
            <Header
                breadcrumbs={[
                    {
                        label: routes.boards.list.label,
                        href: routes.boards.list.url,
                    },
                ]}
                page={routes.boards.create.label}
            />
            <Container
                header={
                    <PageHeader
                        description={stepCopy.subtitle}
                        title={stepCopy.title}
                    />
                }
                loading={
                    Boolean(selectedRepository) &&
                    (detection.isLoading ||
                        access.isLoading ||
                        preview.isLoading)
                }
            >
                <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
                    <WizardSteps
                        boardsDictionary={boardsDictionary}
                        current={currentStep}
                        preparing={needsSetup}
                    />
                    <div className="flex min-w-0 flex-col gap-6">
                        {selectedRepository ? (
                            <>
                                <RepositorySummary
                                    accessLine={repositoryAccessLine(
                                        previewData,
                                        wizardCopy.readConfig
                                    )}
                                    boardsDictionary={boardsDictionary}
                                    fullName={
                                        previewData?.repository.fullName ??
                                        selectedRepository
                                    }
                                    onChange={() => chooseRepository(null)}
                                />
                                {preparedBody()}
                            </>
                        ) : (
                            <RepositoryStepTabs
                                appCount={repositories.data.length}
                                boardsDictionary={boardsDictionary}
                                link={
                                    <RepositoryLinkForm
                                        boardsDictionary={boardsDictionary}
                                        boardUrl={(boardId) =>
                                            routes.boards.detail(boardId).url
                                        }
                                        isVerifying={verification.isFetching}
                                        onChoose={chooseRepository}
                                        onVerify={(fullName) =>
                                            router.replace(linkUrl(fullName))
                                        }
                                        repository={linkedRepository}
                                        verification={verification.data}
                                        verifyError={formatError(
                                            verification.error
                                        )}
                                    />
                                }
                                onValueChange={(next) =>
                                    router.replace(
                                        next === "link"
                                            ? linkUrl(null)
                                            : routes.boards.create.url
                                    )
                                }
                                value={tab}
                                withApp={
                                    <RepositoryPicker
                                        boardsDictionary={boardsDictionary}
                                        boardUrl={(boardId) =>
                                            routes.boards.detail(boardId).url
                                        }
                                        isLoading={repositories.isLoading}
                                        loadError={formatError(
                                            repositories.error
                                        )}
                                        onChoose={chooseRepository}
                                        repositories={repositories.data}
                                    />
                                }
                            />
                        )}
                    </div>
                </div>
            </Container>
        </>
    );
}
