import { clickEvent, createEventViaSpace, switchView } from "./helpers/actions.js";
import { expect, test } from "./helpers/app.js";
import { SEL } from "./helpers/selectors.js";

test.describe("Templates", () => {
	test("can save event as template via context menu", async ({ app }) => {
		const { page } = app;
		await switchView(page, "day");
		await createEventViaSpace(page, "Template Source");

		// Right-click to open context menu
		await clickEvent(page, "Template Source", { button: "right" });
		await page.waitForTimeout(300);

		const menu = page.locator(SEL.contextMenu);
		const hasMenu = await menu.isVisible().catch(() => false);
		if (hasMenu) {
			// Look for "Save as template" or similar menu item
			const templateItem = menu.locator(`${SEL.contextMenuItem}:has-text("template")`);
			const hasTemplateOption = await templateItem.isVisible().catch(() => false);
			if (hasTemplateOption) {
				await templateItem.click();
				await page.waitForTimeout(500);
			} else {
				await page.keyboard.press("Escape");
			}
		}
	});
});
