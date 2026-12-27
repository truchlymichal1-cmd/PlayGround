#!/usr/bin/env bash
set -euo pipefail

CAPTURE_URL="${CAPTURE_URL:?CAPTURE_URL is required}"
CAPTURE_DIR="${CAPTURE_DIR:?CAPTURE_DIR is required}"
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

mkdir -p "$CAPTURE_DIR"

/usr/bin/time -p node <<'JS'
const { chromium } = require('playwright');

(async () => {
  const url = process.env.CAPTURE_URL;
  const dir = process.env.CAPTURE_DIR;
  const browser = await chromium.launch({ headless: true });
  const failures = [];

  try {
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    desktop.on('console', msg => {
      if (msg.type() === 'error') failures.push(`console: ${msg.text()}`);
    });
    desktop.on('pageerror', err => failures.push(`pageerror: ${err.message}`));

    let response;
    try {
      response = await desktop.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
    } catch (err) {
      console.error(`Navigation failed: ${err.message}`);
      process.exitCode = 75;
      return;
    }

    await desktop.waitForSelector('#title-screen', { state: 'visible', timeout: 15000 });
    await desktop.waitForTimeout(1200);
    await desktop.screenshot({ path: `${dir}/final-desktop.png`, fullPage: true });

    const titleVisible = await desktop.locator('#title-screen').isVisible();
    const startVisible = await desktop.locator('#start-btn').isVisible();
    if (!response || !response.ok() || !titleVisible || !startVisible) {
      failures.push(`rendering defect: response=${response && response.status()}, title=${titleVisible}, start=${startVisible}`);
    }

    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    mobile.on('console', msg => {
      if (msg.type() === 'error') failures.push(`mobile console: ${msg.text()}`);
    });
    mobile.on('pageerror', err => failures.push(`mobile pageerror: ${err.message}`));

    try {
      await mobile.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
      await mobile.waitForSelector('#title-screen', { state: 'visible', timeout: 15000 });
      await mobile.waitForTimeout(1200);
    } catch (err) {
      console.error(`Mobile navigation failed: ${err.message}`);
      process.exitCode = 75;
      return;
    }

    await mobile.screenshot({ path: `${dir}/final-mobile.png`, fullPage: true });
    if (!(await mobile.locator('#start-btn').isVisible())) {
      failures.push('mobile rendering defect: start button is not visible');
    }

    if (failures.length) {
      console.error(failures.join('\n'));
      process.exitCode = 1;
    } else {
      console.log(`Captured desktop and mobile views in ${dir}`);
    }
  } finally {
    await browser.close();
  }
})().catch(err => {
  console.error(`Capture script defect: ${err.stack || err.message}`);
  process.exitCode = 1;
});
JS
