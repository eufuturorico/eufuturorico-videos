// O app pode responder em dois endereços. Os dados do cliente ficam no aparelho, presos ao endereço em que ele usa o app,
// por isso cada cliente recebe sempre o link do SEU endereço. Nunca use env('URL') nos e-mails: ele muda quando o domínio principal muda.
export const ANTIGO = 'https://eufuturorico.netlify.app';
export const NOVO = ''; // preencher com https://www.dominio.com.br quando o domínio novo estiver no ar
export const siteVenda = () => NOVO || ANTIGO;                  // quem compra agora
export const siteDe = a => (a && a.site) || ANTIGO;             // quem já é cliente (o campo site é gravado na compra)
export const siteReq = req => { try { const o = new URL(req.url).origin; return NOVO && o === NOVO ? NOVO : ANTIGO; } catch { return ANTIGO; } }; // onde a pessoa está agora
