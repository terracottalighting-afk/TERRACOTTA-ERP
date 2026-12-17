import "server-only";
import { chromium } from "playwright-core";

export async function launchPdfBrowser() {
  if (process.env.VERCEL && process.platform === "linux") {
    const { default: bundled } = await import("@sparticuz/chromium");
    return chromium.launch({
      args: bundled.args.filter(arg => !arg.startsWith("--disable-web-security") && !arg.startsWith("--disable-site-isolation")),
      executablePath: await bundled.executablePath(),
      headless: true,
    });
  }
  const executablePath = process.env.ERP_CHROME_EXECUTABLE;
  return chromium.launch(executablePath ? { executablePath } : { channel: "chrome" });
}
