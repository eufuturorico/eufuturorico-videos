// Mesma regra do app (analyze em app.js) com os ajustes padrão: 4 critérios e cara/barata pelo preço de Graham.
export const PADRAO = { premio: 0.0275, cresMax: 0.12, dividaMax: 3.6, roeMin: 0.10, plMax: 25 };
export function estado(q, selic) {
  const P = PADRAO, price = q.preco, lpa = q.lpa, vpa = q.vpa;
  const pl = lpa > 0 ? price / lpa : NaN, ey = price > 0 ? lpa / price : NaN;
  const graham = lpa > 0 && vpa > 0 ? Math.sqrt(22.5 * lpa * vpa) : NaN, margem = isFinite(graham) ? 1 - price / graham : NaN;
  const cres = Math.max(0, Math.min((q.roe || 0) * (1 - Math.min(1, q.payout || 0)), P.cresMax));
  const dyU = Math.min(q.dy || 0, isFinite(ey) ? Math.max(0, ey) : 0), ret = dyU + cres;
  const fin = !!q.financeira, nodiv = !fin && q.div_ebitda == null;
  const ok = [q.roe >= P.roeMin, fin ? true : nodiv ? false : q.div_ebitda <= P.dividaMax, isFinite(pl) && pl >= 3 && pl <= P.plMax, ret > selic + P.premio];
  const k = !isFinite(graham) ? 'n' : margem >= 0.2 ? 'b' : margem <= -0.1 ? 'c' : 'j';
  return { ok: ok.every(Boolean), k, p: price, bal: q.periodo || '' };
}
export function mudancas(a, b) {
  const m = [];
  if (!a || !b) return m;
  if (a.ok && !b.ok) m.push(['g', 'entrou no filtro (passou nos 4 critérios)']);
  else if (!a.ok && b.ok) m.push(['r', 'saiu do filtro']);
  if (a.k !== b.k && (a.k === 'b' || a.k === 'c')) m.push([a.k === 'b' ? 'g' : 'r', a.k === 'b' ? 'ficou barata pelo preço justo' : 'ficou cara pelo preço justo']);
  const d = b.p ? a.p / b.p - 1 : 0;
  if (Math.abs(d) >= 0.05) m.push([d > 0 ? 'g' : 'r', `${d > 0 ? 'subiu' : 'caiu'} ${(Math.abs(d) * 100).toFixed(1).replace('.', ',')}% no último pregão`]);
  if (a.bal && b.bal && a.bal !== b.bal) m.push(['b', `publicou o balanço do ${a.bal}`]);
  return m;
}
