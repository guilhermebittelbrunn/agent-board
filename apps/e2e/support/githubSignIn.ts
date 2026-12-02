import type { Page } from "@playwright/test";
import { ptBr } from "./dictionary";
import { signInPath } from "./signIn";

const signInCopy = ptBr.apps.app.pages.signIn;

export type EmulatorGithubAccount = {
    email: string;
    displayName: string;
    /** Becomes the GitHub login of the profile. */
    screenName: string;
};

/**
 * The Auth emulator serves its own account picker in the popup. These ids come from the
 * HTML of firebase-tools (pinned in the root package.json) and change with its version;
 * the picker has no labels to select by.
 */
const emulatorPopup = {
    addAccount: (popup: Page) =>
        popup.getByRole("button", { name: "Add new account" }),
    email: (popup: Page) => popup.locator("#email-input"),
    displayName: (popup: Page) => popup.locator("#display-name-input"),
    screenName: (popup: Page) => popup.locator("#screen-name-input"),
    submit: (popup: Page) => popup.locator("#sign-in"),
};

export async function signInThroughEmulatorPopup(
    page: Page,
    account: EmulatorGithubAccount
) {
    await page.goto(signInPath);
    const popupOpened = page.waitForEvent("popup");
    await page.getByRole("button", { name: signInCopy.githubSignIn }).click();
    const popup = await popupOpened;
    // The picker wires its buttons once the page has loaded; a click before that is lost
    // and the account form never opens.
    await popup.waitForLoadState();

    await emulatorPopup.addAccount(popup).click();
    await emulatorPopup.email(popup).fill(account.email);
    await emulatorPopup.displayName(popup).fill(account.displayName);
    await emulatorPopup.screenName(popup).fill(account.screenName);
    await emulatorPopup.submit(popup).click();
}
