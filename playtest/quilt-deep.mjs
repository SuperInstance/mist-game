import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('console', m => { if (m.type()==='error') console.log('CONSOLE-ERR:', m.text().slice(0,150)); });
await page.goto('https://mist-quilt.casey-digennaro.workers.dev/view', { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(3500);
const text = await page.evaluate(() => document.body.innerText.replace(/\n{2,}/g,'\n').slice(0, 900));
console.log('=== BODY TEXT ==='); console.log(text);
await browser.close();
