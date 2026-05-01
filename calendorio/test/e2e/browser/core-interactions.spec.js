/**
 * Core user interactions via Firefox/Selenium.
 * Tests that the browser-mode app loads and basic interactions work.
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, stopServer } from './helpers/server.js';
import { createDriver } from './helpers/driver.js';
import { By, Key, until } from 'selenium-webdriver';

let server;
let driver;

before(async () => {
  server = await startServer(13580);
  driver = await createDriver();
  await driver.get(server.baseUrl);
  // Wait for the app to render
  await driver.wait(until.elementLocated(By.id('calendar-container')), 10_000);
  // Wait for extensions to finish loading (undo button appears in header)
  await driver.wait(until.elementLocated(By.css('.undo-btn')), 10_000);
});

after(async () => {
  await driver?.quit();
  stopServer(server);
});

describe('Browser mode core interactions', () => {
  it('page loads and shows calendar container', async () => {
    const container = await driver.findElement(By.id('calendar-container'));
    assert.ok(await container.isDisplayed());
  });

  it('header bar is visible', async () => {
    const header = await driver.findElement(By.id('header-bar'));
    assert.ok(await header.isDisplayed());
  });

  it('sidebar is visible', async () => {
    const sidebar = await driver.findElement(By.id('calendar-panel'));
    assert.ok(await sidebar.isDisplayed());
  });

  it('pressing "d" switches to day view', async () => {
    // Blur any focused input first
    await driver.executeScript('document.activeElement?.blur?.()');
    const body = await driver.findElement(By.css('body'));
    await body.sendKeys('d');
    await driver.sleep(1000);

    const cols = await driver.findElements(By.css('#calendar-container .day-column'));
    assert.equal(cols.length, 1);
  });

  it('pressing "w" switches to week view', async () => {
    const body = await driver.findElement(By.css('body'));
    await body.sendKeys('w');
    await driver.sleep(500);

    const cols = await driver.findElements(By.css('#calendar-container .day-column'));
    assert.equal(cols.length, 7);
  });

  it('Space opens event creation dialog', async () => {
    const body = await driver.findElement(By.css('body'));
    await body.sendKeys(' ');
    await driver.wait(until.elementLocated(By.id('evt-title')), 5000);

    const titleInput = await driver.findElement(By.id('evt-title'));
    assert.ok(await titleInput.isDisplayed());

    // Close dialog
    await body.sendKeys(Key.ESCAPE);
    await driver.sleep(300);
  });

  it('create and see event in view', async () => {
    const body = await driver.findElement(By.css('body'));
    await body.sendKeys(' ');
    await driver.wait(until.elementLocated(By.id('evt-title')), 5000);

    const titleInput = await driver.findElement(By.id('evt-title'));
    await titleInput.clear();
    await titleInput.sendKeys('Browser Test Event');

    // Click save button
    const saveBtn = await driver.findElement(By.css('.modal .btn-primary'));
    await saveBtn.click();
    await driver.sleep(500);

    // Event should appear in the view
    const events = await driver.findElements(By.css('.event-block-title'));
    const titles = await Promise.all(events.map(e => e.getText()));
    assert.ok(titles.some(t => t.includes('Browser Test Event')));
  });
});
