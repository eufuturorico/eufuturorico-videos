// Tela REAL do app para os vídeos: analisa um ativo no app e monta o cartão sobre um fundo 1080x1920.
// Uso (na raiz do repositório):
//   node scripts/appshot.cjs <acao|fii|eua> <TICKER> <fundo.jpg> <saida.jpg> [--aba analise|sim] [--sim valor,aporte,anos] [--ver pat|renda|cotas] [--titulo "texto curto"] [--comparar]
// Exemplos:
//   node scripts/appshot.cjs acao ITUB4 img/fundo.jpg img/s2_app.jpg
//   node scripts/appshot.cjs fii MXRF11 img/fundo.jpg img/s3_app.jpg --aba sim --sim 1000,0,5 --ver renda --titulo "R$ 1.000 no MXRF11"
// O cartão fica na área segura (x 120 a 960, y 250 a ~1450). Precisa de playwright (já instalado nas sessões).
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const a = process.argv.slice(2);
if (a.length < 4) { console.error('uso: node scripts/appshot.cjs <acao|fii|eua> <TICKER> <fundo.jpg> <saida.jpg> [--aba analise|sim] [--sim valor,aporte,anos] [--ver pat|renda|cotas] [--titulo "..."]'); process.exit(1); }
const [tipo, tk0, fundo, saida] = a; const tk = tk0.toUpperCase();
const opt = k => { const i = a.indexOf('--' + k); return i > 0 ? a[i + 1] : null; };
const COMPARAR = a.includes('--comparar');
const aba = opt('aba') || 'analise', sim = (opt('sim') || '').split(',').filter(Boolean).map(Number), ver = opt('ver') || 'pat', titulo = opt('titulo');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => {
  let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html';
  if (f.startsWith('/api/')) { r.writeHead(200, { 'content-type': 'application/json' }); return r.end('{"ok":true}'); }
  const fp = path.join(ROOT, f); if (!fp.startsWith(ROOT) || !fs.existsSync(fp)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(r);
});
(async () => {
  await new Promise(r => server.listen(0, r)); const base = 'http://localhost:' + server.address().port + '/';
  const b = await chromium.launch({ args: ['--lang=pt-BR'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 1700 }, deviceScaleFactor: 2.5, serviceWorkers: 'block', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
    const tok = btoa(JSON.stringify({ e: 'demo@ex.com', exp: Date.now() + 864e5 * 90 })).replace(/=+$/, '') + '.x';
    localStorage.setItem('efr.sessao', JSON.stringify({ token: tok, email: 'demo@ex.com', nome: 'Você' }));
    localStorage.setItem('efr.carteira.v1', JSON.stringify({ v: 1, onboarded: true, name: 'Você', settings: { meta: 5000, aporte: 500, yieldMeta: 0.08 }, tx: [], analyses: [], assets: [], divs: [] }));
    sessionStorage.setItem('efr.splash', '1');
  });
  await p.goto(base + '#analisar', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
  const pick = async (inp, sugs) => {
    await p.fill(inp, tk); await p.keyboard.press('Enter'); await p.waitForTimeout(1000);
    if (!(await p.$('.verdict2'))) { const s = await p.$(sugs); if (s) { await s.click(); await p.waitForTimeout(1000); } }
  };
  if (tipo === 'acao') await pick('input[data-a="code"]', '#sugs button');
  else { await p.click(`[data-ant="${tipo === 'fii' ? 'fiis' : 'eua'}"]`); await p.waitForTimeout(2500); await pick(tipo === 'fii' ? '#fiiq' : '#euaq', tipo === 'fii' ? '#fiisugs button' : '#euasugs button'); }
  if (!(await p.$('.verdict2'))) { console.error('ERRO: o app não encontrou ' + tk + ' (' + tipo + ')'); await b.close(); server.close(); process.exit(2); }
  await p.evaluate((COMPARAR) => { const t = document.getElementById('toast'); if (t) t.hidden = true; const st = document.createElement('style'); st.textContent = '.tabbar,.tabfade,.antabs,#fab,.topbar,header{display:none!important}#simres>.tiny.dim,#simres .smgraf>.tiny.dim{display:none!important}' + (COMPARAR ? '' : '#simres .smcmp{display:none!important}'); document.head.appendChild(st); }, COMPARAR);
  let shot;
  if (aba === 'sim') {
    await p.click('[data-rt="sim"]'); await p.waitForTimeout(500);
    const keys = ['valor', 'aporte', 'anos'];
    if (sim.length) { await p.click('[data-smopen]'); await p.waitForTimeout(300);
      for (let i = 0; i < sim.length && i < 3; i++) { await p.fill(`[data-smi="${keys[i]}"]`, String(sim[i]).replace('.', ',')); await p.waitForTimeout(150); }
      await p.click('[data-smopen]'); await p.waitForTimeout(300); }
    if (ver !== 'pat') { await p.click(`[data-smv="${ver}"]`); await p.waitForTimeout(300); }
    const box = await p.$('#simres'); await box.scrollIntoViewIfNeeded();
    shot = await box.screenshot({ type: 'png' });
  } else {
    const v = await p.$('.verdict2'); await v.scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
    shot = await v.screenshot({ type: 'png' });
  }
  const bg = fs.readFileSync(fundo).toString('base64'), card = shot.toString('base64');
  const page = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0;width:1080px;height:1920px;overflow:hidden;font-family:Inter,system-ui,sans-serif">
  <div style="position:absolute;inset:0;background:url(data:image/jpeg;base64,${bg}) center/cover"></div>
  <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,8,30,.55),rgba(5,8,30,.15) 70%,rgba(5,8,30,0))"></div>
  <div id="w" style="position:absolute;left:130px;right:130px;top:250px;display:flex;flex-direction:column;align-items:center;gap:18px">
    <div style="padding:12px 26px;border-radius:999px;background:#F5C13D;color:#1A1300;font-weight:900;font-size:34px;letter-spacing:.5px;box-shadow:0 10px 30px rgba(0,0,0,.35)">${(titulo || 'TELA REAL DO APP').replace(/[<>&]/g, '')}</div>
    <img id="c" src="data:image/png;base64,${card}" style="width:100%;border-radius:34px;box-shadow:0 30px 80px rgba(0,0,0,.55),0 0 0 3px rgba(245,193,61,.55)">
  </div></body></html>`);
  await page.waitForTimeout(300);
  const h = await page.evaluate(() => document.getElementById('w').getBoundingClientRect().bottom);
  if (h > 1460) await page.evaluate(h => { const w = document.getElementById('w'), s = (1460 - 250) / (h - 250); w.style.transformOrigin = 'top center'; w.style.transform = `scale(${s})`; }, h);
  await page.screenshot({ path: saida, type: saida.endsWith('.png') ? 'png' : 'jpeg', quality: saida.endsWith('.png') ? undefined : 92 });
  console.log('ok', saida, tipo, tk, aba, errs.length ? 'erros: ' + errs.join(' | ') : 'sem erros');
  await b.close(); server.close();
})().catch(e => { console.error('ERRO', e.message); process.exit(3); });
