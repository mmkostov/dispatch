import { expect, test } from "@playwright/test"

test("Dispatch login, navigation, and document submission flow", async ({ page }) => {
  await page.goto("/login")
  await expect(page.getByText("Sign in to Dispatch")).toBeVisible()

  await page.getByLabel("Work Email").fill("admin@dispatch.dev")
  await page.getByLabel("Password").fill("DispatchAdmin123!")
  await page.getByRole("button", { name: "Sign in" }).click()

  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible()

  // Navigate to Inbox & submit manual text
  await page.getByRole("link", { name: "Inbox" }).click()
  await expect(page.getByRole("heading", { name: "Document Inbox" })).toBeVisible()
  await page.getByRole("button", { name: "Manual Text Input" }).click()
  await page.getByRole("button", { name: "Submit Document" }).click()
  await expect(page.getByText("supplier-invoice-sample.txt").first()).toBeVisible()

  // Navigate to Workflows & open Visual Editor
  await page.getByRole("link", { name: "Workflows" }).click()
  await expect(page.getByRole("heading", { name: "Workflows" })).toBeVisible()
  await page.getByRole("link", { name: "Open Visual Editor" }).first().click()
  await expect(page.getByText("Node Palette")).toBeVisible()
})
