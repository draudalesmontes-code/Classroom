import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";

export let lastPdfEngine = "none";

export async function renderSlidesPdf(html: string): Promise<Uint8Array> {
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await page.setJavaScriptEnabled(false);
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => {
      for (const sheet of document.querySelectorAll<HTMLElement>(".sheet")) {
        const columns = sheet.querySelector<HTMLElement>(".columns");
        if (!columns) continue;
        const bottom = sheet.getBoundingClientRect().bottom - sheet.clientWidth * 0.03;
        for (let scale = .95; scale > .15 && columns.getBoundingClientRect().bottom > bottom; scale -= .05) {
          for (const el of sheet.querySelectorAll<HTMLElement>(".title,.lines")) el.style.zoom = String(scale);
        }
      }
    });
    const pdf = await page.pdf({
      width: "13.333in",
      height: "7.5in",
      printBackground: true,
      preferCSSPageSize: true,
    });
    return pdf;
  } finally {
    await browser.close();
  }
}

async function launchBrowser() {
  chromium.setGraphicsMode = false;
  const attempts: { name: string; executablePath: string; args: string[] }[] = [];
  try {
    attempts.push({
      name: "sparticuz",
      executablePath: await chromium.executablePath(),
      args: [...chromium.args],
    });
  } catch {
    // The packaged binary is optional on a developer machine. Vercel still ships it.
  }
  if (!process.env.VERCEL) {
    attempts.push({
      name: "local-chrome",
      executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome-stable",
      args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
    });
  }
  let last: unknown;
  for (const attempt of attempts) {
    try {
      const browser = await puppeteer.launch({
        args: attempt.args,
        executablePath: attempt.executablePath,
        headless: true,
      });
      lastPdfEngine = attempt.name;
      return browser;
    } catch (error) {
      last = error;
    }
  }
  throw last instanceof Error ? last : new Error("Couldn't start a browser for the PDF.");
}
