"""Resume o funil por origem e avisa o que está estranho.
Uso: python3 scripts/funil-resumo.py metricas/funil.json [visitas_ao_perfil_em_30_dias]"""
import json, sys
from collections import Counter, defaultdict
from datetime import date, timedelta

d = json.load(open(sys.argv[1]))
perfil = int(sys.argv[2]) if len(sys.argv) > 2 else 0
dias = d['porDiaOrigem']
fim = date.fromisoformat(max(dias))

def grupo(s, dia=''):
    if s.startswith('robo'): return 'robôs'
    # desde 21/12 o anúncio do TikTok chega com ttclid (tiktok.paid.ttclid); 'tiktok.referencia' passa a ser o perfil
    if s == 'tiktok.referencia' and dia >= '2026-12-21': return 'TikTok perfil'
    if s.startswith('youtube'): return 'YouTube (quase tudo robô)'
    if '.paid' in s or 'ttclid' in s or s == 'tiktok.referencia': return 'anúncios (IG e TikTok)'
    if '.dm' in s: return 'direct'
    if s.split('.')[0] in ('ig', 'instagram', 'stories'): return 'Instagram bio e stories'
    if s.split('.')[0] == 'email': return 'e-mail'
    return s.split('.')[0]

def soma(n, antes=0):
    a, b = fim - timedelta(days=n + antes - 1), fim - timedelta(days=antes)
    r = defaultdict(Counter)
    for dia, origens in dias.items():
        if a <= date.fromisoformat(dia) <= b:
            for s, e in origens.items(): r[grupo(s, dia)].update(e)
    return r

def total(r):
    t = Counter()
    for g, e in r.items():
        if 'robô' not in g: t.update(e)
    return t

compras = lambda e: e['venda'] + e['assinatura']
pct = lambda a, b: f'{100 * a / b:.1f}%' if b else '-'
for nome, r in (('7 dias', soma(7)), ('7 dias anteriores', soma(7, 7)), ('30 dias', soma(30))):
    print(f'\n## {nome}\norigem | visitas | testes | preço | kiwify | compras | visita>kiwify')
    for g, e in sorted(r.items(), key=lambda x: -x[1]['visita']):
        print(f"{g} | {e['visita']} | {e['teste']} | {e['preco']} | {e['checkout']} | {compras(e)} | {pct(e['checkout'], e['visita'])}")
    t = total(r)
    print(f"SEM ROBÔS | {t['visita']} | {t['teste']} | {t['preco']} | {t['checkout']} | {compras(t)} | {pct(t['checkout'], t['visita'])}; kiwify>compra {pct(compras(t), t['checkout'])}")

r, t = soma(30), total(soma(30))
al = []
wh = d.get('webhooks') if isinstance(d, dict) else None
if wh is not None:
    print('\n## webhooks da Kiwify no período (evento|resultado|plano: quantos, último dia)')
    for k, v in sorted(wh.items(), key=lambda x: -x[1]['n']): print(f"{k}: {v['n']}, {v['ultimo']}")
    aband = sum(v['n'] for k, v in wh.items() if any(z in k.split('|')[0] for z in ('abandon', 'refused', 'recusad', 'pix_created', 'billet', 'boleto', 'waiting')))
    if t['checkout'] >= 8 and not aband:
        al.append(f"{t['checkout']} idas à Kiwify e a Kiwify não mandou NENHUM aviso de carrinho abandonado ou Pix gerado: ligar esse webhook nos DOIS produtos")
elif t['checkout'] >= 8 and not t['abandono']:
    al.append('o funil.json não traz a lista de webhooks: o zero de abandono pode ser de medição (conferir /api/funil-publico)')
if wh is not None and aband and not t['abandono']:
    al.append(f"a Kiwify mandou {aband} aviso(s) de abandono/Pix e o funil contou 0: ver resultado desses webhooks (sem e-mail? recusado?) no kiwify.mjs")
if t['checkout'] >= 10 and compras(t) / t['checkout'] < .1:
    al.append(f"só {compras(t)} compra(s) em {t['checkout']} idas à Kiwify: a perda maior está depois do botão de comprar")
if t['abandono'] >= 5 and not t['recuperado']:
    al.append(f"{t['abandono']} carrinhos abandonados e nenhum recuperado: ler os e-mails com revisar-venda.mjs --ler")
if t['checkout'] >= 10 and not t['venda']:
    al.append('nenhuma venda do vitalício em 30 dias: comparar com a Kiwify e conferir o webhook desse produto')
for g, e in r.items():
    if e['visita'] >= 200 and not compras(e) and 'robô' not in g:
        al.append(f"{g}: {e['visita']} visitas, {e['checkout']} idas à Kiwify e nenhuma compra")
tt7 = soma(7)['TikTok perfil']['visita']
if tt7 < 3:
    al.append(f"TikTok perfil: {tt7} visita(s) em 7 dias, mesmo com milhares de views: conferir se há link na bio do TikTok e se o vídeo aponta para ele")
if perfil:
    v = r['Instagram bio e stories']['visita']
    print(f'\nperfil>página: {v} de {perfil} ({pct(v, perfil)})')
    if v / perfil < .05: al.append(f'só {pct(v, perfil)} de quem abre o perfil chega à página: bio, link e fixados')
print(f'\n## ALERTAS ({len(al)})')
for a in al: print('ALERTA ' + a)
