import { getStore } from '@netlify/blobs';
import { env, enviarBrevo } from './acesso.mjs';

// Diário dos webhooks da Kiwify (aceitos, ignorados e recusados), para o admin ver o que chegou.
export const whlog = () => getStore({ name: 'webhooks', consistency: 'strong' });
const MAX = 300;

export async function anotar(d) {
  try {
    const st = whlog();
    await st.setJSON(new Date().toISOString() + '-' + Math.random().toString(36).slice(2, 7), d);
    const { blobs } = await st.list();
    if (blobs.length > MAX) await Promise.all(blobs.map(b => b.key).sort().slice(0, blobs.length - MAX).map(k => st.delete(k)));
  } catch (e) { console.warn('whlog', e.message); }
  if (d.alerta) {
    const para = env('ALERTA_EMAIL');
    if (para) try {
      await enviarBrevo({ para, nome: '', assunto: '⚠️ Webhook da Kiwify com problema: ' + d.resultado, html: `<p>Um webhook da Kiwify não liberou acesso.</p><p><b>Resultado:</b> ${d.resultado}<br><b>Evento:</b> ${d.evento || '-'} / ${d.status || '-'}<br><b>Produto:</b> ${String(d.produto || '-').replace(/[<>&]/g, '')}<br><b>E-mail:</b> ${String(d.email || '-').replace(/[<>&]/g, '')}</p><p>Confira no /admin e, se for compra paga, libere manualmente.</p>`, texto: `Webhook da Kiwify com problema: ${d.resultado}. Evento ${d.evento || '-'} / ${d.status || '-'}. Produto ${d.produto || '-'}. E-mail ${d.email || '-'}. Confira no /admin.` });
    } catch (e) { console.warn('alerta', e.message); }
  }
}

export async function ultimos(n = 60) {
  const st = whlog();
  const { blobs } = await st.list();
  const ks = blobs.map(b => b.key).sort().reverse().slice(0, n);
  return Promise.all(ks.map(async k => ({ quando: k.slice(0, 24), ...((await st.get(k, { type: 'json' })) || {}) })));
}
