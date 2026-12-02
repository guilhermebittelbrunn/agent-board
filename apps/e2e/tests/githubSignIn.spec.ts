import { expect, test } from "@playwright/test";
import { LOCALE, ptBr } from "../support/dictionary";
import { signInThroughEmulatorPopup } from "../support/githubSignIn";
import { signInPath } from "../support/signIn";
import { APP_URL } from "../support/urls";

const profileDropdownCopy = ptBr.apps.app.shared.profileDropdown;
const apiErrors = ptBr.packages.utils.apiErrors;

const uniqueEmail = (label: string) => `gh-${label}-${Date.now()}@example.com`;

test("signing in with GitHub through the emulator popup shows the GitHub login", async ({
    page,
}) => {
    await signInThroughEmulatorPopup(page, {
        email: uniqueEmail("e2e"),
        displayName: "E2E Octocat",
        screenName: "e2e-octocat",
    });

    await expect(page).toHaveURL(`${APP_URL}/${LOCALE}/boards`);
    // The sign-in screen lands here with a full page load, and a click on the trigger
    // before hydration does not open the menu.
    await expect(async () => {
        await page
            .getByRole("button", { name: profileDropdownCopy.triggerLabel })
            .click();
        await expect(page.getByText("@e2e-octocat")).toBeVisible({
            timeout: 5000,
        });
    }).toPass();
});

test("a screen name that is not a GitHub login keeps the user on sign-in", async ({
    page,
}) => {
    await signInThroughEmulatorPopup(page, {
        email: uniqueEmail("bad"),
        displayName: "Bad Login",
        screenName: "-bad",
    });

    await expect(
        page.getByText(apiErrors.AUTH_GITHUB_PROFILE_UNAVAILABLE)
    ).toBeVisible();
    await expect(page).toHaveURL(`${APP_URL}${signInPath}`);
    // The auth provider may finish writing the cookie from the popup after the API has
    // refused the account, and only then deletes it.
    await expect
        .poll(async () =>
            (await page.context().cookies()).some(
                (cookie) => cookie.name === "access-token"
            )
        )
        .toBe(false);
});
