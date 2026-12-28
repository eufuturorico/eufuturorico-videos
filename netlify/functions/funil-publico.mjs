import { resumo } from '../lib/funil.mjs';
import { ultimos } from '../lib/webhooklog.mjs';

const ABERTOS = ['visita', 'rolou', 'teste', 'outra', 'preco', 'checkout', 'venda', 'assinatura', 'renovacao', 'cancelamento', 'reembolso', 'abandono', 'recuperado', 'planos', 'plano_mensal', 'plano_vitalicio', 'viu_teste', 'teste_eua', 'teste_fii', 'teste_rf', 'teste_ind', 'teste_sim'];
const filtra = o => Object.fromEntries(Object.entries(o || {}).filter(([k]) => ABERTOS.includes(k)));

export default async (req) => {
  const u = new URL(req.url), dias = Math.max(1, Math.min(30, +u.searchParams.get('dias') || 14));
  const r = await resumo(dias);
  const porDiaOrigem = {};
  for (const [dia, os] of Object.entries(r.porDiaOrigem || {})) for (const [o, evs] of Object.entries(os)) { const f = filtra(evs); if (Object.keys(f).length) (porDiaOrigem[dia] ||= {})[o] = f; }
  // Webhooks da Kiwify que chegaram no período, só contados por tipo e resultado (sem e-mail, nome ou produto):
  // mostra se a Kiwify manda mesmo o "carrinho abandonado" de cada plano.
  const webhooks = {};
  try {
    for (const w of await ultimos(300)) {
      if (String(w.quando || '').slice(0, 10) < r.desde) continue;
      const k = [w.evento || w.status || 'sem_evento', w.resultado || '', w.plano || ''].map(x => String(x).toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 40)).join('|');
      const e = webhooks[k] ||= { n: 0, ultimo: '' };
      e.n++; if (w.quando > e.ultimo) e.ultimo = String(w.quando).slice(0, 10);
    }
  } catch (e) { webhooks.erro = { n: 1, ultimo: '' }; }
  return new Response(JSON.stringify({ ok: true, dias, desde: r.desde, nota: 'Só contagens (sem nomes, e-mails ou valores). venda = plano vitalício, assinatura = nova assinatura mensal. Origem = utm_source.utm_medium.utm_campaign. webhooks = evento|resultado|plano dos avisos da Kiwify.', total: filtra(r.total), porDiaOrigem, webhooks }, null, 1), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });
};

export const config = { path: '/api/funil-publico' };
