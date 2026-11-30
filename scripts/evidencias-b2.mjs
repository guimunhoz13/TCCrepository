// Captura somente sistemas em execução. Falha se scrape, métricas ou alerta faltarem.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const root = fileURLToPath(new URL('..', import.meta.url));
const mode = process.argv[2] || 'compose';
assert.ok(['compose', 'k8s'].includes(mode), 'Use compose ou k8s.');
const out = fileURLToPath(new URL(`../docs/evidencias/b2/geradas/${mode}/`, import.meta.url));
mkdirSync(out, { recursive: true });
const env = Object.fromEntries(readFileSync(new URL('../.env.observability', import.meta.url), 'utf8')
  .split(/\r?\n/).filter(line => line && !line.startsWith('#')).map(line => {
    const index = line.indexOf('='); return [line.slice(0, index), line.slice(index + 1)];
  }));
assert.ok(env.GF_SECURITY_ADMIN_PASSWORD, 'Gere .env.observability primeiro.');
const auth = { Authorization: `Basic ${Buffer.from(`admin:${env.GF_SECURITY_ADMIN_PASSWORD}`).toString('base64')}` };
const grafana = 'http://localhost:3001';
const prometheus = 'http://localhost:9090';
const mailpit = 'http://localhost:8025';
const app = 'http://localhost:3000';
const run = (file, args) => execFileSync(file, args, { cwd: root, encoding: 'utf8', timeout: 30000 });
const kubectl = args => run('kubectl', ['--context', 'kind-lexnexo-b2', ...args]);
const compose = args => run('docker', ['compose', '--env-file', '.env.observability', '-f', 'compose.observability.yaml', ...args]);
async function json(url, headers = {}) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
  assert.ok(response.ok, `${url}: HTTP ${response.status}`);
  return response.json();
}
async function until(description, callback, timeout = 120000) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    try { const value = await callback(); if (value) return value; } catch (error) { last = error.message; }
    await delay(3000);
  }
  throw new Error(`${description}: tempo esgotado. ${last || ''}`);
}
async function query(expr) {
  const result = await json(`${prometheus}/api/v1/query?query=${encodeURIComponent(expr)}`);
  assert.equal(result.status, 'success');
  return result.data.result;
}
const manifest = { mode, capturedAt: new Date().toISOString(), commit: run('git', ['rev-parse', 'HEAD']).trim(), checks: [] };
await until('Frontend e dependências prontos', async () => {
  const response = await fetch(`${app}/api/ready/`, { signal: AbortSignal.timeout(5000) });
  return response.status === 200;
});
// Apenas leituras de uma página pública; produz séries reais sem dados de negócio.
for (let i = 0; i < 80; i++) {
  const response = await fetch(`${app}/api/docs/`);
  assert.equal(response.status, 200, 'Proxy Next.js -> Django deve responder.');
  await delay(300);
}
// Mantém leituras durante os scrapes: taxas/histogramas precisam de pelo menos
// duas amostras com variação, além da simples existência de um contador.
const trafficTimer = setInterval(() => {
  fetch(`${app}/api/docs/`, { signal: AbortSignal.timeout(5000) }).catch(() => {});
}, 500);
trafficTimer.unref();
const targets = await until('Targets saudáveis', async () => {
  const data = await json(`${prometheus}/api/v1/targets`);
  const targets = data.data.activeTargets;
  const jobs = mode === 'k8s' ? ['backend', 'cadvisor', 'prometheus', 'kube-state-metrics'] : ['backend', 'cadvisor', 'prometheus'];
  return jobs.every(job => targets.some(t => t.labels.job === job && t.health === 'up')) &&
    targets.every(t => t.health === 'up') ? targets : false;
});
manifest.checks.push('Frontend, readiness e proxy HTTP', 'Todos os targets Prometheus saudáveis');
for (const expr of ['sum(lexnexo_http_requests_total)',
  'sum(rate(lexnexo_http_requests_total[2m]))',
  'histogram_quantile(0.95, sum by (le) (rate(lexnexo_http_request_duration_seconds_bucket[2m])))',
  'sum(container_memory_working_set_bytes{job="cadvisor",image!=""})',
  'sum(rate(container_cpu_usage_seconds_total{job="cadvisor",image!=""}[2m]))',
  ...(mode === 'k8s' ? ['kube_deployment_status_replicas_available{namespace="lexnexo",deployment="backend"}'] : [])]) {
  await until(`Métrica coletada: ${expr}`, async () => {
    const values = await query(expr);
    return values.length && values.every(v => Number.isFinite(Number(v.value[1]))) ? values : false;
  });
}
manifest.checks.push('Métricas reais de aplicação, CPU e memória');
// A consulta instantânea pode estar válida antes do último ponto alinhado da
// consulta de intervalo do Grafana. Aguarda mais dois scrapes com tráfego ativo.
await delay(30000);
const dashboard = await json(`${grafana}/api/dashboards/uid/lexnexo-b2`, auth);
assert.equal(dashboard.dashboard.panels.length, 10);
const rules = await json(`${grafana}/api/v1/provisioning/alert-rules`, auth);
assert.equal(rules.filter(r => r.uid.startsWith('lexnexo-')).length, 4);
writeFileSync(`${out}/targets.json`, JSON.stringify(targets, null, 2));
manifest.checks.push('Dashboard e quatro regras provisionados');

const require = createRequire(new URL('../frontend/package.json', import.meta.url));
const { chromium } = require('@playwright/test');
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1600, height: 1500 }, deviceScaleFactor: 1,
  locale: 'pt-BR', timezoneId: 'America/Sao_Paulo',
});
const login = await context.request.post(`${grafana}/login`, { data: { user: 'admin', password: env.GF_SECURITY_ADMIN_PASSWORD } });
assert.ok(login.ok(), 'Login Grafana falhou.');
const page = await context.newPage();
async function screenshot(url, file, text) {
  try {
    const target = new URL(url);
    if (target.pathname === '/alerting/list') target.searchParams.set('view', 'list');
    await page.goto(target.toString(), { waitUntil: 'domcontentloaded' });
    if (url.includes('/alerting/list')) {
      // Mesmo em lista, o Grafana inicia a pasta recolhida.
      await page.getByText('LexNexo', { exact: true }).last().waitFor();
      if (!(await page.getByText('API indisponível', { exact: false }).first().isVisible())) {
        await page.getByText('LexNexo', { exact: true }).last().click();
      }
    }
    if (text) await page.getByText(text, { exact: false }).first().waitFor({ timeout: 45000 });
    await delay(8000);
    await page.screenshot({ path: `${out}/${file}`, fullPage: true });
  } catch (error) {
    await page.screenshot({ path: `${out}/erro-${file}`, fullPage: true });
    writeFileSync(`${out}/erro-navegacao.txt`, `${page.url()}\n${await page.locator('body').innerText()}`);
    throw error;
  }
}
function escape(text) { return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'); }
try {
  await screenshot(`${grafana}${dashboard.meta.url}?from=now-5m&to=now&refresh=10s&kiosk`, '01-grafana-dashboard.png', 'CPU dos containers');
  await screenshot(`${grafana}/alerting/list`, '02-grafana-regras.png', 'API indisponível');
  if (mode === 'k8s') {
    const commands = [
      ['get', 'nodes', '-o', 'wide'],
      ['-n', 'lexnexo', 'get', 'deployments,statefulsets,pods,services,pvc', '-o', 'wide'],
      ['-n', 'lexnexo', 'describe', 'deployment', 'backend'],
    ];
    for (let index = 0; index < commands.length; index++) {
      const args = commands[index]; const output = kubectl(args);
      writeFileSync(`${out}/kubectl-${index + 1}.txt`, output);
      await page.setContent(`<html lang="pt-BR"><meta charset="utf-8"><style>body{background:#101827;color:#e5edf8;padding:32px;font:16px monospace}pre{white-space:pre-wrap;line-height:1.7}h1{color:#5eead4;font:28px sans-serif}</style><h1>LexNexo — evidência real do Kubernetes</h1><p>${escape(new Date().toISOString())}</p><pre>$ kubectl --context kind-lexnexo-b2 ${escape(args.join(' '))}\n\n${escape(output)}</pre></html>`);
      await page.screenshot({ path: `${out}/0${index + 3}-kubernetes.png`, fullPage: true });
    }
  } else {
    writeFileSync(`${out}/compose-ps.txt`, compose(['ps', '-a']));
  }
  if (process.argv.includes('--testar-alerta')) {
    clearInterval(trafficTimer);
    // Falha controlada, somente na stack acadêmica; restaura a API mesmo se o teste falhar.
    let changed = false;
    try {
      const previousMessages = await json(`${mailpit}/api/v1/messages`);
      const previousIds = new Set((previousMessages.messages || []).map(message => message.ID));
      if (mode === 'k8s') kubectl(['-n', 'lexnexo', 'scale', 'deployment/backend', '--replicas=0']);
      else compose(['stop', 'backend']);
      changed = true;
      const messages = await until('Alerta entregue ao Mailpit', async () => {
        const data = await json(`${mailpit}/api/v1/messages`);
        return data.messages?.some(m => !previousIds.has(m.ID) && m.Subject?.includes('FIRING') && m.Subject.includes('API indisponível')) ? data : false;
      }, 240000);
      writeFileSync(`${out}/mailpit-alerta.json`, JSON.stringify(messages, null, 2));
      await screenshot(`${grafana}/alerting/list`, '06-alerta-disparado.png', 'API indisponível');
      await screenshot(mailpit, '07-email-recebido.png', 'API indisponível');
      manifest.checks.push('Alerta API indisponível efetivamente enviado por SMTP e recebido no Mailpit');
    } finally {
      if (changed) {
        if (mode === 'k8s') kubectl(['-n', 'lexnexo', 'scale', 'deployment/backend', '--replicas=1']);
        else compose(['start', 'backend']);
        await until('API restaurada', async () => (await query('min(up{job="backend"})')).some(v => Number(v.value[1]) === 1));
      }
    }
  }
  writeFileSync(`${out}/validacao.json`, JSON.stringify(manifest, null, 2));
  console.log(`Evidências reais e relatório gravados em ${out}`);
} finally {
  clearInterval(trafficTimer);
  await browser.close();
}
