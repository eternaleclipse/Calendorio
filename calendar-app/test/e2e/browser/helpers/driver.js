/**
 * WebDriver setup/teardown for Firefox.
 *
 * Respects CALENDORIO_E2E_GUI env var:
 *   - unset: runs headless (default)
 *   - set to any truthy value: opens visible Firefox window
 *
 * To switch to Chrome: change Browser.FIREFOX to Browser.CHROME,
 * swap geckodriver for chromedriver, and use chrome.Options.
 */

import { Builder, Browser } from 'selenium-webdriver';
import firefox from 'selenium-webdriver/firefox.js';

export async function createDriver() {
  const options = new firefox.Options();

  if (!process.env.CALENDORIO_E2E_GUI) {
    options.addArguments('--headless');
  }

  const driver = await new Builder()
    .forBrowser(Browser.FIREFOX)
    .setFirefoxOptions(options)
    .build();

  return driver;
}
