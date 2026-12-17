import {
    DEFAULT_FLOW_METRICS_PERIOD,
    type FlowMetricsPeriod,
    isFlowMetricsPeriod,
} from "@repo/kanban-contract";
import { isValidIanaTimeZone } from "@repo/shared/utils/helpers/auth-request-headers";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { z } from "zod";

const TIME_ZONE_MAX = 64;

const flowMetricsQuerySchema = z.object({
    period: z.coerce
        .number()
        .refine(isFlowMetricsPeriod)
        .default(DEFAULT_FLOW_METRICS_PERIOD),
    timeZone: z
        .string()
        .max(TIME_ZONE_MAX)
        .refine(isValidIanaTimeZone)
        .default("UTC"),
});

export type FlowMetricsQuery = { period: FlowMetricsPeriod; timeZone: string };

export function parseFlowMetricsQuery(
    req: Request
): { ok: true; value: FlowMetricsQuery } | { ok: false; response: Response } {
    const params = new URL(req.url).searchParams;
    const parsed = flowMetricsQuerySchema.safeParse({
        period: params.get("period") || undefined,
        timeZone: params.get("timeZone") || undefined,
    });
    if (!parsed.success) {
        return {
            ok: false,
            response: Response.json(
                { error: { code: "VALIDATION_FAILED" } },
                { status: HTTP_STATUS.BAD_REQUEST }
            ),
        };
    }
    return {
        ok: true,
        value: {
            period: parsed.data.period as FlowMetricsPeriod,
            timeZone: parsed.data.timeZone,
        },
    };
}
