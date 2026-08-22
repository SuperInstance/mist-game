import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e).slice(0,150)));
page.on('requestfailed', r => errs.push('REQ: ' + r.url().slice(0,90)));
await page.goto('https://mist-quilt.casey-digennaro.workers.dev/view', { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(3000);
const body = await page.textContent('body');
console.log('SHEET:', /SHEET/i.test(body), '| DAW:', /\bDAW\b/.test(body), '| CHAT:', /CHAT/i.test(body));
const cells = await page.locator('[class*="cell"], td, [data-cell]').count();
console.log('cell-ish elements:', cells);
// tab sweep
for (const t of ['DAW','CHAT']) {
  const tab = page.locator(`[role="tab"]:has-text("${t}"), button:has-text("${t}")`).first();
  if (await tab.count()) { await tab.click({ timeout: 3000 }).catch(e=>console.log(t,'click err')); await page.waitForTimeout(1000); console.log(t, 'tab clicked'); }
}
await page.screenshot({ path: '/home/eileen/.openclaw/workspace/media/mist-quilt-daw.png' });
// chat round-trip from page context
const chat = await page.evaluate(async () => {
  try {
    const r = await fetch('https://mist-quilt.casey-digennaro.workers.dev/chat', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ question: 'why is the flock spreading out?' })});
    const j = await r.json(); return (j.answer||j.text||'').slice(0,120);
  } catch(e) { return 'ERR ' + String(e).slice(0,80); }
});
console.log('chat answer:', chat);
console.log('errors:', errs.length); errs.slice(0,3).forEach(e=>console.log(' -',e));
await page.screenshot({ path: '/home/eileen/.openclaw/workspace/media/mist-quilt-sheet.png' });
await browser.close();
