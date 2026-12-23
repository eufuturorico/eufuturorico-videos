import { getStore } from '@netlify/blobs';
import { createHmac } from 'node:crypto';
import { env, safeEq } from './acesso.mjs';
import { ANTIGO } from './site.mjs';

export const inscritos = () => getStore({ name: 'alertas', consistency: 'strong' });
export const fotos = () => getStore({ name: 'alertas-snap', consistency: 'strong' });
const sig = e => createHmac('sha256', env('SESSION_SECRET') || 'x').update('sair:' + e).digest('base64url').slice(0, 24);
export const linkSair = (e, site = ANTIGO) => site + '/api/alertas?sair=' + Buffer.from(e).toString('base64url') + '.' + sig(e);
export function lerSair(v) {
  const [p, s] = String(v || '').split('.');
  if (!p || !s) return null;
  let e = ''; try { e = Buffer.from(p, 'base64url').toString(); } catch { return null; }
  return safeEq(sig(e), s) ? e : null;
}
