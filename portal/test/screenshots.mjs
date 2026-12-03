import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const outDir = "/opt/cursor/artifacts/portal";
const base = process.env.PORTAL_URL || "http://127.0.0.1:8080/portal/?demo=1";
const widths = [
  [375, 667],
  [390, 844],
  [430, 932],
];

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 375, height: 667 },
  isMobile: true,
  hasTouch: true,
  colorScheme: "light",
  deviceScaleFactor: 1,
});
const errors = [];
page.on("pageerror", (error) => errors.push(String(error)));
await mkdir(outDir, { recursive: true });

await page.goto(base);
await page.evaluate(() => localStorage.clear());
await page.goto(base);
await page.getByRole("heading", { name: "Sign in" }).waitFor();

for (const theme of ["light", "dark"]) {
  await setTheme(page, theme);
  for (const [width, height] of widths) {
    await page.setViewportSize({ width, height });
    await expand(page, true);
    await page.screenshot({ path: `${outDir}/signin-${theme}-${width}.png`, fullPage: true });
  }
}

await setTheme(page, "light");
await page.setViewportSize({ width: 375, height: 667 });
await expand(page, false);
await page.locator("#email").fill("owner@example.com");
await page.locator("#business").fill("Harbor Hardware");
await page.getByRole("button", { name: "Email me a sign-in link" }).click();
await page.getByRole("button", { name: "Continue in this preview" }).click();
await page.getByRole("heading", { name: "Choose a tier" }).waitFor();
const tiersText = await page.locator("article.tier-plus").innerText();
if (!tiersText.includes("$249")) throw new Error("Plus price missing");
if (!tiersText.includes("10 or more employees")) throw new Error("Plus threshold missing");
if (/hardship/i.test(tiersText)) throw new Error("Hardship pricing appeared in the tier picker");

for (const theme of ["light", "dark"]) {
  await setTheme(page, theme);
  for (const [width, height] of widths) {
    await page.setViewportSize({ width, height });
    await expand(page, true);
    await page.screenshot({ path: `${outDir}/tiers-${theme}-${width}.png`, fullPage: true });
  }
}

await setTheme(page, "light");
await expand(page, false);
await page.setViewportSize({ width: 375, height: 667 });
await page.locator("article.tier-plus button").click();
await page.getByRole("button", { name: "Mark this plan active in the preview" }).click();
await page.getByRole("heading", { name: "Harbor Hardware" }).waitFor();
await page.getByRole("button", { name: "Requests" }).click();
await page.locator("#request-body").fill("Saturday hours should be 9 to 2.");
await page.getByRole("button", { name: "Save request" }).click();
await page.locator(".request-list").getByText("Saturday hours should be 9 to 2.").waitFor();
await page.getByRole("button", { name: "Overview" }).click();

const score = await page.locator(".score-card").innerText();
if (!score.includes("Pending")) throw new Error("Score was not pending: " + score);
if (/\d/.test(score)) throw new Error("Pending score card showed a digit: " + score);

for (const theme of ["light", "dark"]) {
  await setTheme(page, theme);
  await page.getByRole("button", { name: "Overview" }).click();
  for (const [width, height] of widths) {
    await page.setViewportSize({ width, height });
    await expand(page, true);
    await page.screenshot({ path: `${outDir}/dashboard-${theme}-${width}.png`, fullPage: true });
  }
}

await setTheme(page, "light");
await expand(page, false);
await page.setViewportSize({ width: 375, height: 667 });
await page.getByRole("button", { name: "Assistant" }).click();
await page.locator(".panel-assistant textarea").fill("What is my visibility score?");
await page.locator(".panel-assistant button[type=submit]").click();
await page.locator(".bubble-assistant").waitFor();
const reply = await page.locator(".bubble-assistant").innerText();
if (!reply.includes("I don't have that yet")) throw new Error("Assistant invented an answer: " + reply);
if (/\d/.test(reply)) throw new Error("Assistant reply contained a number: " + reply);

const composer = await page.locator(".panel-assistant .composer").boundingBox();
const tabbar = await page.locator(".tabbar").boundingBox();
if (!composer || !tabbar || composer.y + composer.height > tabbar.y + 1) {
  throw new Error("Assistant composer is not pinned above the tab bar");
}

for (const theme of ["light", "dark"]) {
  await setTheme(page, theme);
  await page.getByRole("button", { name: "Assistant" }).click();
  for (const [width, height] of widths) {
    await page.setViewportSize({ width, height });
    await page.screenshot({ path: `${outDir}/assistant-${theme}-${width}.png` });
  }
}

if (errors.length) throw new Error("Page errors:\n" + errors.join("\n"));
await browser.close();
console.log("screenshots ok", outDir);

async function setTheme(page, theme) {
  const current = await page.evaluate(() => {
    const chosen = document.documentElement.getAttribute("data-theme");
    if (chosen === "light" || chosen === "dark") return chosen;
    return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  if (current === theme) return;
  await page.getByRole("button", { name: current === "dark" ? "Light mode" : "Dark mode" }).click();
}

async function expand(page, on) {
  await page.evaluate((enabled) => {
    document.getElementById("shot-style")?.remove();
    if (!enabled) return;
    const style = document.createElement("style");
    style.id = "shot-style";
    style.textContent = `
      .app { height: auto !important; overflow: visible !important; }
      .workspace, .panel-overview, .auth, .scroll { overflow: visible !important; height: auto !important; flex: none !important; }
      .panel-requests, .panel-assistant { display: none !important; }
    `;
    document.head.appendChild(style);
  }, on);
}
