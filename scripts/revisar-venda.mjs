// Lê todas as mensagens que o comprador recebe, nos dois planos, e aponta contradições. Não envia nada.
// Uso: node scripts/revisar-venda.mjs        (só os problemas)
//      node scripts/revisar-venda.mjs --ler  (também imprime os textos, para revisar como cliente)
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
const stub = 'data:text/javascript,' + encodeURIComponent('export const getStore=()=>({})');
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s,c,n){return s==='@netlify/blobs'?{url:${JSON.stringify(stub)},shortCircuit:true}:n(s,c)}`));
const raiz = new URL('../', import.meta.url);
const { montarRecupera } = await import(new URL('netlify/lib/recupera.mjs', raiz));
const { montarBoasVindas } = await import(new URL('netlify/lib/boasvindas.mjs', raiz));
const { ANTIGO, siteVenda } = await import(new URL('netlify/lib/site.mjs', raiz));
const oferta = readFileSync(new URL('oferta/index.html', raiz), 'utf8');
const pega = n => (oferta.match(new RegExp(`const ${n} = '([^']+)'`)) || [])[1] || '';
const LINK = { mensal: pega('CHECKOUT_MENSAL'), vitalicio: pega('CHECKOUT') };
const ERRADO = { mensal: /vital[ií]ci|R\$\s?47|pagamento único|uma vez só/i, vitalicio: /9,90|por mês|mensalidade|\/mês/i };
const PROIBIDO = /gr[aá]tis|de graça|10 segundos/i;
const semTag = h => h.replace(/<(style|title)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

const msgs = [];
for (const plano of ['mensal', 'vitalicio']) {
  for (let i = 0; i < 3; i++) msgs.push({ nome: `carrinho ${i + 1}`, plano, link: LINK[plano], m: montarRecupera(i, { email: 'teste@exemplo.com', nome: 'Ana', plano, link: LINK[plano] }) });
  msgs.push({ nome: 'boas-vindas, cliente novo', plano, link: siteVenda(), m: montarBoasVindas('Ana', siteVenda(), plano) });
  msgs.push({ nome: 'boas-vindas, cliente antigo', plano, link: ANTIGO, m: montarBoasVindas('Ana', ANTIGO, plano) });
}
const erros = [];
for (const { nome, plano, link, m } of msgs) {
  for (const [parte, t] of [['html', semTag(m.html)], ['texto', m.texto], ['assunto', m.assunto]]) {
    const e = t.match(ERRADO[plano]); if (e) erros.push(`${nome} (${plano}, ${parte}): fala "${e[0]}", que não é deste plano`);
    const p = t.match(PROIBIDO); if (p) erros.push(`${nome} (${plano}, ${parte}): termo proibido "${p[0]}"`);
    if (/\b(as|os) (outr|demais )/i.test(t) && !/\b[A-Z]{4}\d{1,2}\b|Petrobras/.test(t)) erros.push(`${nome} (${plano}, ${parte}): diz "as outras" sem ter citado nenhuma ação antes`);
    if (/undefined|null|NaN|\$\{/.test(t)) erros.push(`${nome} (${plano}, ${parte}): texto quebrado`);
  }
  for (const parte of ['html', 'texto']) if (!link || !m[parte].includes(link)) erros.push(`${nome} (${plano}, ${parte}): não leva para ${link || 'link ausente na oferta'}`);
  if (process.argv.includes('--ler')) console.log(`\n===== ${nome} · ${plano}\nAssunto: ${m.assunto}\n${m.texto}`);
}
// quem envia as boas-vindas precisa informar o plano, senão o texto certo nunca chega ao comprador
for (const f of ['kiwify', 'admin']) {
  const c = readFileSync(new URL(`netlify/functions/${f}.mjs`, raiz), 'utf8').split('\n').filter(l => l.includes('await enviarBoasVindas('));
  if (!c.length || c.some(l => !/siteVenda\(\), .*plano/.test(l))) erros.push(`${f}.mjs: envia as boas-vindas sem informar o plano`);
}
// todo evento que o funil registra precisa sair no /api/funil-publico, senão o zero do relatório é falso (abandono e recuperado sumiam até 28/12)
{
  const ev = (readFileSync(new URL('netlify/lib/funil.mjs', raiz), 'utf8').match(/EVENTOS = \[([^\]]+)\]/) || [])[1] || '';
  const ab = (readFileSync(new URL('netlify/functions/funil-publico.mjs', raiz), 'utf8').match(/ABERTOS = \[([^\]]+)\]/) || [])[1] || '';
  const lista = t => t.match(/'[^']+'/g) || [];
  for (const e of lista(ev)) if (!lista(ab).includes(e)) erros.push(`funil-publico.mjs: o evento ${e} é registrado mas não sai no relatório público (vira zero falso)`);
}
for (const p of ['9,90', '47']) if (!oferta.includes(p)) erros.push(`oferta: preço ${p} não aparece`);
console.log(`\n${msgs.length} mensagens lidas, ${erros.length} problema(s)`);
erros.forEach(e => console.log('ERRO ' + e));
process.exit(erros.length ? 1 : 0);
