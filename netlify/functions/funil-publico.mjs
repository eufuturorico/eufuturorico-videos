import { resumo } from '../lib/funil.mjs';

const ABERTOS = ['visita', 'rolou', 'teste', 'outra', 'preco', 'checkout', 'venda', 'assinatura', 'renovacao', 'cancelamento', 'reembolso', 'planos', 'plano_mensal', 'plano_vitalicio', 'viu_teste', 'teste_eua', 'teste_fii', 'teste_rf', 'teste_ind', 'teste_sim'];
const filtra = o => Object.fromEntries(Object.entries(o || {}).filter(([k]) => ABERTOS.includes(k)));

export default async (req) => {
  const u = new URL(req.url), dias = Math.max(1, Math.min(30, +u.searchParams.get('dias') || 14));
  const r = await resumo(dias);
  const porDiaOrigem = {};
  for (const [dia, os] of Object.entries(r.porDiaOrigem || {})) for (const [o, evs] of Object.entries(os)) { const f = filtra(evs); if (Object.keys(f).length) (porDiaOrigem[dia] ||= {})[o] = f; }
  return new Response(JSON.stringify({ ok: true, dias, desde: r.desde, nota: 'Só contagens (sem nomes, e-mails ou valores). venda = plano vitalício, assinatura = nova assinatura mensal. Origem = utm_source.utm_medium.utm_campaign.', total: filtra(r.total), porDiaOrigem }, null, 1), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });
};

export const config = { path: '/api/funil-publico' };
