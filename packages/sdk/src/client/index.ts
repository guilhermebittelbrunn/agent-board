/** biome-ignore-all lint/complexity/noUselessConstructor: subclasses wire action modules */

import AccountActions from "../actions/account/action";
import ApplicationActions from "../actions/application/application";
import AuthActions from "../actions/auth/action";
import BoardActions from "../actions/board/action";
import BoardActivityActions from "../actions/boardActivity/action";
import BoardBacklogAuditActions from "../actions/boardBacklogAudit/action";
import BoardCardActions from "../actions/boardCard/action";
import BoardChatWebhookActions from "../actions/boardChatWebhook/action";
import BoardCredentialActions from "../actions/boardCredential/action";
import BoardCycleActions from "../actions/boardCycle/action";
import BoardDiscoveryActions from "../actions/boardDiscovery/action";
import BoardDraftActions from "../actions/boardDraft/action";
import BoardExecutorOptionsActions from "../actions/boardExecutorOptions/action";
import BoardMemberActions from "../actions/boardMember/action";
import BoardMetricsActions from "../actions/boardMetrics/action";
import BoardStageEstimatesActions from "../actions/boardStageEstimates/action";
import FileActions from "../actions/file/action";
import NotificationActions from "../actions/notification/action";
import PushReplyActions from "../actions/pushReply/action";
import PushSubscriptionActions from "../actions/pushSubscription/action";
import RepoSetupActions from "../actions/repoSetup/action";
import RunnerActions from "../actions/runner/action";
import BaseClient, { type Config } from "./base";

export class Client extends BaseClient {
    application!: ApplicationActions;
    authApi!: AuthActions;
    board!: BoardActions;
    boardActivity!: BoardActivityActions;
    boardBacklogAudit!: BoardBacklogAuditActions;
    boardCard!: BoardCardActions;
    boardChatWebhook!: BoardChatWebhookActions;
    boardCredential!: BoardCredentialActions;
    boardCycle!: BoardCycleActions;
    boardDiscovery!: BoardDiscoveryActions;
    boardDraft!: BoardDraftActions;
    boardExecutorOptions!: BoardExecutorOptionsActions;
    boardMember!: BoardMemberActions;
    boardMetrics!: BoardMetricsActions;
    boardStageEstimates!: BoardStageEstimatesActions;
    file!: FileActions;
    notification!: NotificationActions;
    account!: AccountActions;
    repoSetup!: RepoSetupActions;
    runner!: RunnerActions;
    pushReply!: PushReplyActions;
    pushSubscription!: PushSubscriptionActions;

    constructor(config: Config) {
        super(config);
        this.account = new AccountActions(this);
        this.application = new ApplicationActions(this);
        this.authApi = new AuthActions(this);
        this.board = new BoardActions(this);
        this.boardActivity = new BoardActivityActions(this);
        this.boardBacklogAudit = new BoardBacklogAuditActions(this);
        this.boardCard = new BoardCardActions(this);
        this.boardChatWebhook = new BoardChatWebhookActions(this);
        this.boardCredential = new BoardCredentialActions(this);
        this.boardCycle = new BoardCycleActions(this);
        this.boardDiscovery = new BoardDiscoveryActions(this);
        this.boardDraft = new BoardDraftActions(this);
        this.boardExecutorOptions = new BoardExecutorOptionsActions(this);
        this.boardMember = new BoardMemberActions(this);
        this.boardMetrics = new BoardMetricsActions(this);
        this.boardStageEstimates = new BoardStageEstimatesActions(this);
        this.file = new FileActions(this);
        this.notification = new NotificationActions(this);
        this.repoSetup = new RepoSetupActions(this);
        this.runner = new RunnerActions(this);
        this.pushReply = new PushReplyActions(this);
        this.pushSubscription = new PushSubscriptionActions(this);
    }
}
