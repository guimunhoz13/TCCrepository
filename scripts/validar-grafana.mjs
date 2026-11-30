import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

const out = 'docs/evidencias/b2/geradas/grafana-ui';
mkdirSync(out, { recursive: true });
const password = readFileSync('.env.observability', 'utf8').match(/^GF_SECURITY_ADMIN_PASSWORD=(.+)$/m)?.[1].trim();
assert.ok(password);
const require = createRequire(new URL('../frontend/package.json', import.meta.url));
const { chromium } = require('@playwright/test');
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1600, height: 1500 },
  locale: 'pt-BR', timezoneId: 'America/Sao_Paulo',
});
const base = 'http://localhost:3001';
const diagnostics = [];
try {
  let ready = false;
  for (let i = 0; i < 40; i++) {
    try { ready = (await context.request.get(`${base}/api/health`)).ok(); } catch { /* inicializando */ }
    if (ready) break;
    await delay(2000);
  }
  assert.ok(ready, 'Grafana não inicializou.');
  const login = await context.request.post(`${base}/login`, { data: { user: 'admin', password } });
  assert.ok(login.ok());
  const page = await context.newPage();
  page.on('pageerror', error => diagnostics.push(`pageerror: ${error.stack}`));
  page.on('console', message => { if (message.type() === 'error') diagnostics.push(`console: ${message.text()}`); });
  page.on('requestfailed', request => diagnostics.push(`requestfailed: ${request.url()} ${request.failure()?.errorText}`));
  page.on('response', response => { if (response.status() >= 400) diagnostics.push(`HTTP ${response.status()}: ${response.url()}`); });
  try {
    await page.goto(`${base}/d/lexnexo-b2?from=now-5m&to=now&kiosk`, { waitUntil: 'domcontentloaded' });
    await page.getByText('CPU dos containers', { exact: false }).first().waitFor({ timeout: 30000 });
    console.log('Interface Grafana carregou os painéis.');
  } finally {
    await page.screenshot({ path: `${out}/grafana-ui.png`, fullPage: true });
    writeFileSync(`${out}/browser.txt`, `${page.url()}\n${diagnostics.join('\n')}\n\n${await page.locator('body').innerText()}`);
    console.log(diagnostics.join('\n'));
  }
} finally { await browser.close(); }
