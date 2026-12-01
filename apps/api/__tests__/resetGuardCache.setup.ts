import { beforeEach } from "vitest";
import { resetGuardCache } from "@/(shared)/lib/guard-cache";

beforeEach(() => {
    resetGuardCache();
});
