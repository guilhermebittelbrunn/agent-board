const WSL_KERNEL = /microsoft/i;

export function isWsl(
    platform: NodeJS.Platform,
    release: string,
    env: NodeJS.ProcessEnv
): boolean {
    return (
        platform === "linux" &&
        (WSL_KERNEL.test(release) || Boolean(env.WSL_DISTRO_NAME))
    );
}

/** `scripts/install-bin.mjs` repeats this sentence: it runs without TypeScript stripping. */
export const NATIVE_WINDOWS_REFUSAL =
    "o runner não roda direto no Windows. Abra o Ubuntu do WSL2 (no PowerShell: wsl ~) e rode o comando lá dentro. Se você já está no WSL, o Node em uso é o do Windows: instale o Node dentro do Ubuntu. Passo a passo na aba Windows da Configuração do board.";
