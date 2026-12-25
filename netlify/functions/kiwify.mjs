import { createHmac } from 'node:crypto';
import { acessos, codigos, env, json, normEmail, emailOk, safeEq } from '../lib/acesso.mjs';
import { registrar } from '../lib/funil.mjs';
import { enviarBoasVindas } from '../lib/boasvindas.mjs';
import { recuperas } from '../lib/recupera.mjs';
import { siteVenda, siteDe } from '../lib/site.mjs';
import { anotar } from '../lib/webhooklog.mjs';

const LIBERA = ['paid', 'approved', 'order_approved', 'order_paid', 'completed', 'compra_aprovada', 'subscription_renewed', 'subscription_active', 'subscription_created', 'subscription_started', 'assinatura_renovada', 'assinatura_ativa', 'active'];
const SUB_FIM = ['subscription_canceled', 'subscription_cancelled', 'canceled', 'cancelled', 'assinatura_cancelada'];
const SUB_ATRASO = ['subscription_late', 'subscription_overdue', 'late', 'overdue', 'assinatura_atrasada'];
const DIA = 864e5;
const ABANDONA = ['abandoned', 'abandoned_cart', 'cart_abandoned', 'carrinho_abandonado', 'checkout_abandoned', 'refused', 'order_refused', 'compra_recusada', 'pix_created', 'billet_created', 'boleto_created', 'waiting_payment'];
const EXCLUI = ['refunded', 'chargedback', 'chargeback', 'order_refunded', 'order_chargedback', 'compra_reembolsada', 'canceled', 'cancelled', 'order_canceled', 'subscription_canceled'];
const dataOk = v => { const t = Date.parse(v || ''); return isFinite(t) && t > Date.now() - 400 * DIA ? new Date(t).toISOString() : ''; };

export default async (req) => {
  if (req.method !== 'POST') return json({ erro: 'metodo' }, 405);
  const url = new URL(req.url);
  const raw = await req.text();
  const chave = env('WEBHOOK_KEY');
  // vários webhooks na Kiwify (um por produto) têm tokens diferentes: KIWIFY_TOKEN aceita uma lista separada por vírgula
  const tokens = env('KIWIFY_TOKEN').split(/[,;\s]+/).filter(Boolean);
  const porChave = chave && safeEq(url.searchParams.get('k') || '', chave);
  const assinatura = url.searchParams.get('signature') || '';
  const porAssinatura = !!assinatura && tokens.some(t => safeEq(createHmac('sha1', t).update(raw).digest('hex'), assinatura));
  let b = null; try { b = JSON.parse(raw); } catch {}
  const o0 = (b && (b.order || b.data || b)) || {};
  const info = { evento: String(o0.webhook_event_type || (b && b.webhook_event_type) || '').toLowerCase(), status: String(o0.order_status || o0.status || '').toLowerCase(), produto: String((o0.Product && (o0.Product.product_name || o0.Product.name)) || o0.product_name || '').slice(0, 120), email: String(((o0.Customer || o0.customer || {}).email) || o0.email || '').toLowerCase().slice(0, 200) };
  const fim = async (obj, code = 200, alerta = false) => { await anotar({ ...info, plano: obj.plano || '', resultado: obj.status || obj.ignorado || obj.erro || 'ok', ok: code < 400 && !alerta, alerta }); return json(obj, code); };
  if (!porChave && !porAssinatura) { console.warn('webhook recusado: chave/assinatura inválida', info.evento, info.produto); return fim({ erro: 'nao_autorizado' }, 401, true); }
  if (!b) return fim({ erro: 'json' }, 400, true);
  const o = b.order || b.data || b;
  const cli = o.Customer || o.customer || {};
  const email = normEmail(cli.email || o.email || b.email);
  const evento = String(o.webhook_event_type || b.webhook_event_type || '').toLowerCase();
  const status = String(o.order_status || o.status || '').toLowerCase();
  const sinais = [evento, status, o.checkout_link && !o.order_id ? 'abandoned' : ''].filter(Boolean);
  const tp = o.TrackingParameters || o.tracking_parameters || {};
  const src = tp.utm_source || tp.src || 'kiwify';
  const pedidoId = o.order_id || o.order_ref || '';
  const marcar = async ev => { try { await registrar(ev, src, pedidoId); } catch (e) { console.warn('funil falhou', e.message); } };
  if (!emailOk(email)) { console.warn('webhook sem e-mail', evento, status); return fim({ ok: true, ignorado: 'sem_email' }, 200, sinais.some(z => LIBERA.includes(z))); }

  const st = acessos();
  const sub = o.Subscription || o.subscription || null;
  const subId = o.subscription_id || (sub && (sub.id || sub.subscription_id)) || '';
  const prodNome = String((o.Product && (o.Product.product_name || o.Product.name)) || o.product_name || '') + ' ' + String((o.Product && o.Product.offer_name) || o.offer_name || (sub && sub.plan && sub.plan.name) || '');
  const ehSub = !!(subId || sub || evento.startsWith('subscription') || /mensal|assinatura|mensalidade|monthly/i.test(prodNome));
  const reembolso = sinais.some(s => ['refunded', 'chargedback', 'chargeback', 'order_refunded', 'order_chargedback', 'compra_reembolsada'].includes(s));
  const a0 = !reembolso && sinais.some(s => SUB_FIM.includes(s) || SUB_ATRASO.includes(s)) ? await st.get(email, { type: 'json' }) : null;
  if (!reembolso && sinais.some(s => SUB_FIM.includes(s) || SUB_ATRASO.includes(s)) && (ehSub || (a0 && a0.plano === 'mensal'))) {
    const a = a0;
    if (!a || a.plano !== 'mensal') { console.log('evento de assinatura ignorado (sem plano mensal)', evento || status); return fim({ ok: true, ignorado: 'sem_assinatura' }); }
    const cancel = sinais.some(s => SUB_FIM.includes(s));
    const prox = dataOk(sub && (sub.next_payment || sub.current_period_end));
    await st.setJSON(email, { ...a, ate: prox && Date.parse(prox) > Date.parse(a.ate || 0) ? prox : a.ate, cancelada: cancel ? new Date().toISOString() : a.cancelada || '', atrasada: cancel ? '' : new Date().toISOString(), evento: evento || status, atualizado: new Date().toISOString() });
    if (cancel) await marcar('cancelamento');
    console.log(cancel ? 'assinatura cancelada: acesso até' : 'assinatura atrasada: acesso até', a.ate, email.replace(/(.).+@/, '$1***@'));
    return fim({ ok: true, status: cancel ? 'cancelada' : 'atrasada' });
  }
  if (sinais.some(s => EXCLUI.includes(s))) {
    await st.delete(email);
    await codigos().delete(email);
    await marcar('reembolso');
    console.log('acesso excluido', evento || status, email.replace(/(.).+@/, '$1***@'));
    return fim({ ok: true, status: 'excluido' });
  }
  if (!sinais.some(s => LIBERA.includes(s)) && sinais.some(s => ABANDONA.includes(s))) {
    const ja = await st.get(email, { type: 'json' });
    if (ja && ja.status === 'ativo') return fim({ ok: true, ignorado: 'ja_comprou' });
    const rs = recuperas(), ant = await rs.get(email, { type: 'json' });
    if (!ant || ant.comprou) {
      await rs.setJSON(email, { email, nome: cli.full_name || cli.first_name || cli.name || o.name || b.name || '', link: o.checkout_link || b.checkout_link || '', evento: evento || status || 'abandoned', plano: ehSub || String(o.checkout_link || b.checkout_link || '').includes('FQZNmN5') ? 'mensal' : '', origem: src, criado: new Date().toISOString(), enviados: [] });
      await marcar('abandono');
    } else if (!ant.link && (o.checkout_link || b.checkout_link)) await rs.setJSON(email, { ...ant, link: o.checkout_link || b.checkout_link });
    console.log('recuperacao agendada', evento || status, email.replace(/(.).+@/, '$1***@'));
    return fim({ ok: true, status: 'recuperacao' });
  }
  if (!sinais.some(s => LIBERA.includes(s))) { console.log('webhook ignorado', evento, status); return fim({ ok: true, ignorado: evento || status || 'evento' }); }
  const novo = 'ativo';

  const ant = (await st.get(email, { type: 'json' })) || {};
  const vital = ant.status === 'ativo' && ant.plano !== 'mensal';
  const plano = ehSub && !vital ? 'mensal' : 'vitalicio';
  const prox = dataOk(sub && (sub.next_payment || sub.current_period_end));
  const ate = plano === 'mensal' ? (prox && Date.parse(prox) > Date.now() ? prox : new Date(Date.now() + 32 * DIA).toISOString()) : '';
  await st.setJSON(email, {
    ...ant, status: novo, plano, ate, assinatura: plano === 'mensal' ? subId || ant.assinatura || '' : '', cancelada: '', atrasada: '', nome: cli.full_name || cli.first_name || cli.name || ant.nome || '',
    pedido: o.order_id || o.order_ref || ant.pedido || '', produto: (o.Product && (o.Product.product_name || o.Product.name)) || ant.produto || '',
    site: ant.criado ? ant.site || '' : siteVenda(),
    evento: evento || status, origem: 'kiwify', atualizado: new Date().toISOString(), criado: ant.criado || new Date().toISOString()
  });
  if (!(ant.status === 'ativo' && plano === 'mensal' && ant.plano === 'mensal')) await marcar(plano === 'mensal' ? 'assinatura' : 'venda'); else await marcar('renovacao');
  try { const rs = recuperas(), rc = await rs.get(email, { type: 'json' }); if (rc) { if ((rc.enviados || []).length) await marcar('recuperado'); await rs.delete(email); } } catch (e) { console.warn('recupera limpeza', e.message); }
  if (!ant.boasVindas || ant.status !== 'ativo') {
    try {
      const r = await enviarBoasVindas(email, cli.full_name || cli.first_name || cli.name || ant.nome || '', ant.criado ? siteDe(ant) : siteVenda(), plano);
      const atual = (await st.get(email, { type: 'json' })) || {};
      await st.setJSON(email, { ...atual, boasVindas: r.ok ? new Date().toISOString() : '', boasVindasErro: r.ok ? '' : r.motivo });
      console.log('boas-vindas', r.ok ? 'enviado' : 'falhou ' + r.motivo);
    } catch (e) { console.error('boas-vindas erro', e.message); }
  }
  console.log('acesso', novo, email.replace(/(.).+@/, '$1***@'));
  return fim({ ok: true, status: novo, plano });
};

export const config = { path: '/api/kiwify' };
