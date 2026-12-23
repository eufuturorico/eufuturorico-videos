import { acessoAtivo, env, enviarBrevo } from '../lib/acesso.mjs';
import { inscritos, fotos, linkSair } from '../lib/alertas.mjs';
import { ANTIGO, siteDe } from '../lib/site.mjs';
import { estado, mudancas } from '../lib/filtro.mjs';

// Todo dia, depois da atualização dos dados (dados.yml roda 06:17 de Brasília): compara o pregão novo com o anterior
// e manda UM e-mail por pessoa com o que mudou nas ações da lista e da carteira dela.
const esc = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const COR = { g: '#34C88A', r: '#F0647A', b: '#E8B64A' };

export default async () => {
  const r = await fetch(ANTIGO + '/data/dados.json?t=' + Date.now());
  if (!r.ok) { console.error('alertas: dados.json', r.status); return; }
  const D = await r.json(), dia = D.data_cotacao, selic = (D.mercado && D.mercado.selic && D.mercado.selic.valor) || 0.15;
  const fs = fotos(), ant = await fs.get('estado', { type: 'json' });
  if (ant && ant.dia === dia) { console.log('alertas: pregão já processado', dia); return; }
  const st = inscritos(), { blobs } = await st.list();
  const subs = (await Promise.all(blobs.map(async b => ({ email: b.key, ...((await st.get(b.key, { type: 'json' })) || {}) })))).filter(s => s.on !== false && (s.tickers || []).length);
  const atual = {};
  for (const t of new Set(subs.flatMap(s => s.tickers))) { const q = D.acoes && D.acoes[t]; if (q && q.preco) atual[t] = estado(q, selic); }
  await fs.setJSON('estado', { dia, t: { ...((ant && ant.t) || {}), ...atual } });
  if (!ant) { console.log('alertas: primeira foto do pregão', dia, Object.keys(atual).length, 'ações'); return; }
  let env_ = 0;
  for (const s of subs) {
    if (s.ultimo === dia) continue;
    const itens = s.tickers.flatMap(t => mudancas(atual[t], ant.t[t]).map(([c, txt]) => ({ t, c, txt, nome: (D.acoes[t] && D.acoes[t].nome) || '' })));
    if (!itens.length) continue;
    const ac = await acessoAtivo(s.email);
    if (!ac) continue;
    const site = siteDe(ac);
    const dBR = dia.slice(8, 10) + '/' + dia.slice(5, 7);
    const html = `<!doctype html><html><body style="margin:0;background:#0A0B0E;font-family:Arial,Helvetica,sans-serif;color:#F3F3F5">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 16px">
<table width="100%" style="max-width:480px;background:#111217;border:1px solid #23252c;border-radius:18px;padding:26px" cellpadding="0" cellspacing="0"><tr><td>
<p style="margin:0 0 6px;color:#E8B64A;font-size:11px;letter-spacing:2px">EU FUTURO RICO · RADAR DA SUA LISTA</p>
<h1 style="margin:0 0 6px;font-size:21px;font-weight:600">${itens.length} ${itens.length > 1 ? 'mudanças' : 'mudança'} no pregão de ${dBR}</h1>
<p style="margin:0 0 18px;color:#9A9CA6;font-size:14px">Nas ações que você salvou ou tem na carteira.</p>
${itens.slice(0, 15).map(i => `<table width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #23252c"><tr><td width="14" valign="top" style="padding:13px 0"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${COR[i.c]}"></span></td><td style="padding:10px 0"><b style="font-size:15px">${esc(i.t)}</b> <span style="color:#6C6F7A;font-size:12px">${esc(i.nome)}</span><br><span style="color:#C9CAD1;font-size:14px">${esc(i.txt)}</span></td></tr></table>`).join('')}
<p style="margin:22px 0 0"><a href="${site}/#analisar" style="display:inline-block;background:#E8B64A;color:#1a1300;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:999px;font-size:14px">Ver no app</a></p>
<p style="margin:22px 0 0;color:#6C6F7A;font-size:11px;line-height:1.5">Ferramenta educativa, não é recomendação de compra ou venda. Critérios com os ajustes padrão do app. <a href="${linkSair(s.email, site)}" style="color:#6C6F7A">Desligar estes alertas</a></p>
</td></tr></table></td></tr></table></body></html>`;
    const texto = `Radar da sua lista · pregão de ${dBR}\n\n` + itens.slice(0, 15).map(i => `${i.t}: ${i.txt}`).join('\n') + `\n\nVer no app: ${site}/#analisar\nDesligar: ${linkSair(s.email, site)}`;
    const e = await enviarBrevo({ para: s.email, nome: '', assunto: `📡 ${itens[0].t} ${itens[0].txt}${itens.length > 1 ? ` e mais ${itens.length - 1}` : ''}`, html, texto });
    if (e.ok) { env_++; await st.setJSON(s.email, { ...s, email: undefined, ultimo: dia }); }
  }
  console.log('alertas:', dia, subs.length, 'inscritos,', env_, 'e-mails');
};

export const config = { schedule: '40 10 * * *' };
