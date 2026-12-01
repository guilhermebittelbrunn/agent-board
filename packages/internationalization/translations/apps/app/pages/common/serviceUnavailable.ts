export const serviceUnavailablePageTranslations = {
    "pt-br": {
        title: "O board está fora do ar",
        cause: "A cota diária de leituras do Firestore deste projeto acabou. Toda chamada que lê o banco é recusada até ela zerar.",
        resetLabel: "Quando volta sozinho",
        resetAt:
            "A cota zera em {local} ({utc} UTC), meia-noite no horário do Pacífico.",
        effectLabel: "O que isso afeta",
        effect: "Cards em execução podem não fechar, porque o agente não consegue registrar o fim da etapa. Os runners seguem tentando até a cota voltar.",
        actionLabel: "O que fazer",
        action: "Espere o horário acima ou ative o plano Blaze no console do Firebase para tirar o limite diário.",
        retry: "Tentar de novo",
    },
};
