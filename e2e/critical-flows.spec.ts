import { test, expect, type Page } from "@playwright/test";

const adminEmail = process.env.E2E_ADMIN_EMAIL || "admin@havenstay.test";
const adminPassword = process.env.E2E_ADMIN_PASSWORD || "Admin@123";

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(adminEmail);
  await page.getByLabel("Password").fill(adminPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("Guesthouse overview", { exact: false })).toBeVisible();
}

test.describe("Critical flows", () => {
  test("login as admin", async ({ page }) => {
    await login(page);
  });

  test("create reservation", async ({ page }) => {
    await login(page);
    await page.goto("/reservations");
    await page.getByRole("button", { name: /New reservation/i }).click();

    const stamp = Date.now();
    await page.getByLabel("First name *").fill("E2E");
    await page.getByLabel("Last name *").fill(`Guest${stamp}`);
    await page.getByLabel("Phone *").fill("+251900000000");

    // pick first available room
    const roomSelect = page.getByLabel("Room *");
    await roomSelect.selectOption({ index: 1 });

    // use suggested deposit
    await page.getByRole("button", { name: /Use 50% deposit|Use first-night price/i }).click();

    await page.getByRole("button", { name: "Create reservation" }).click();
    await expect(page.getByText(/Reservation created successfully|Open stay created/i)).toBeVisible();
  });

  test("record payment", async ({ page }) => {
    await login(page);
    await page.goto("/payments/new");

    // Select first reservation if available
    const reservationSelect = page.locator("select").first();
    await reservationSelect.selectOption({ index: 1 });

    await page.getByLabel(/Amount/i).fill("100");
    await page.getByRole("button", { name: /Record Payment|Save/i }).click();
    await expect(page.getByText(/Payment recorded|success/i)).toBeVisible();
  });

  test("add expense and see profit summary", async ({ page }) => {
    await login(page);
    await page.goto("/expenses");

    await page.getByRole("button", { name: /Add expense/i }).click();
    await page.getByLabel("Title *").fill(`E2E Expense ${Date.now()}`);
    await page.getByLabel(/Amount/i).fill("250");
    await page.getByRole("button", { name: "Add expense" }).click();

    await expect(page.getByText("Expense added successfully.")).toBeVisible();
    await expect(page.getByText(/Net profit/i).first()).toBeVisible();
    await expect(page.getByText(/Revenue \(/i).first()).toBeVisible();
  });
});
