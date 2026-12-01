"use client";

import { toast } from "sonner";

export const useAlert = () => ({
    successAlert: (message: string) => toast.success(message),
    infoAlert: (message: string) => toast.info(message),
    warningAlert: (message: string) => toast.warning(message),
    errorAlert: (message: string) => toast.error(message),
});

export default useAlert;
