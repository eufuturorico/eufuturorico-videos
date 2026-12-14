import { acessoAtivo, json, lerToken } from '../lib/acesso.mjs';
import { inscritos, lerSair } from '../lib/alertas.mjs';

const pagina = (t, m) => new Response(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t}</title></head><body style="margin:0;background:#0A0B0E;color:#F3F3F5;font-family:Arial,Helvetica,sans-serif;display:grid;place-items:center;min-height:100vh;padding:24px"><div style="max-width:420px;text-align:center"><p style="color:#E8B64A;font-size:12px;letter-spacing:2px">EU FUTURO RICO</p><h1 style="font-size:22px">${t}</h1><p style="color:#9A9CA6">${m}</p><p><a href="/" style="color:#E8B64A">Abrir o app</a></p></div></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

export default async (req) => {
  const st = inscritos();
  if (req.method === 'GET') {
    const email = lerSair(new URL(req.url).searchParams.get('sair'));
    if (!email) return pagina('Link inválido', 'Abra o app e desligue os alertas por e-mail no Radar da sua lista.');
    const a = (await st.get(email, { type: 'json' })) || {};
    await st.setJSON(email, { ...a, on: false, atualizado: new Date().toISOString() });
    return pagina('Alertas desligados', 'Você não vai mais receber os alertas da sua lista por e-mail. Dá para ligar de novo no Radar, dentro do app.');
  }
  if (req.method !== 'POST') return json({ erro: 'metodo' }, 405);
  const d = lerToken((req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  if (!d) return json({ erro: 'sessao_invalida' }, 401);
  if (!(await acessoAtivo(d.e))) return json({ erro: 'revogado' }, 403);
  let b = {}; try { b = await req.json(); } catch {}
  const tickers = [...new Set((Array.isArray(b.tickers) ? b.tickers : []).map(t => String(t).toUpperCase().trim()).filter(t => /^[A-Z0-9]{4,7}$/.test(t)))].slice(0, 80);
  const ant = (await st.get(d.e, { type: 'json' })) || {};
  await st.setJSON(d.e, { ...ant, tickers, on: b.on !== false, atualizado: new Date().toISOString(), criado: ant.criado || new Date().toISOString() });
  return json({ ok: true, n: tickers.length, on: b.on !== false });
};

export const config = { path: '/api/alertas' };
