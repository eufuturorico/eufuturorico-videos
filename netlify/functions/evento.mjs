import { registrar } from '../lib/funil.mjs';

const PUBLICOS = ['visita', 'rolou', 'teste', 'outra', 'preco', 'checkout', 'planos', 'plano_mensal', 'plano_vitalicio', 'viu_teste', 'teste_eua', 'teste_fii', 'teste_rf', 'teste_ind', 'teste_sim'];
// Robôs e prévias de link (YouTube, Google, redes, ferramentas) abrem a página e rodam o JS: não entram no funil.
const ROBO = /bot|crawl|spider|slurp|preview|headless|lighthouse|phantom|puppeteer|playwright|facebookexternalhit|meta-externalagent|whatsapp|telegram|discord|skype|slack|google-|googleother|apis-google|mediapartners|feedfetcher|python|curl|wget|httpclient|okhttp|axios|node-fetch|go-http/i;
export const ehRobo = (ua) => !ua || ua.length < 20 || ROBO.test(ua);

export default async (req, context) => {
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  const raw = await req.text();
  if (raw.length > 400) return new Response(null, { status: 413 });
  let b; try { b = JSON.parse(raw); } catch { return new Response(null, { status: 400 }); }
  if (!PUBLICOS.includes(b.e) || !b.v) return new Response(null, { status: 400 });
  if (ehRobo(req.headers.get('user-agent') || '')) return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
  // Verificador de links do YouTube: abre cada link logo após a postagem, de fora do Brasil, com user-agent comum. Conta à parte.
  let s = String(b.s || '');
  const pais = context?.geo?.country?.code;
  if (/^youtube\.(descricao|comentario)\./i.test(s) && pais && pais !== 'BR') s = 'robo.' + s;
  try { await registrar(b.e, s, b.v); } catch (e) { console.warn('evento falhou', e.message); }
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
};

export const config = { path: '/api/evento' };
