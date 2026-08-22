import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e).slice(0,120)));
page.on('requestfailed', r => errs.push('REQFAIL: ' + r.url().slice(0,100)));
await page.goto('https://fleet-static-host.casey-digennaro.workers.dev/mist/', { waitUntil: 'networkidle', timeout: 45000 });
await page.waitForTimeout(2500);
const bodyLen = (await page.textContent('body')).trim().length;
const title = await page.title();
await page.screenshot({ path: '/home/eileen/.openclaw/workspace/media/mist-playtest-mobile.png' });
console.log('mobile body length:', bodyLen, '| title:', title, '| errors:', errs.length);
errs.slice(0,4).forEach(e => console.log(' -', e));
// isolated bark.wav fetch from page context
const bark = await page.evaluate(async () => { const r = await fetch('/mist/audio/bark.wav'); return r.status; }).catch(e => 'ERR:' + String(e).slice(0,80));
console.log('bark.wav fetch from mobile page:', bark);
await browser.close();
