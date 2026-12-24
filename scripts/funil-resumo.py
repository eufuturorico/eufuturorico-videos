"""Resume o funil por origem e avisa o que está estranho.
Uso: python3 scripts/funil-resumo.py metricas/funil.json [visitas_ao_perfil_em_30_dias]"""
import json, sys
from collections import Counter, defaultdict
from datetime import date, timedelta

d = json.load(open(sys.argv[1]))
perfil = int(sys.argv[2]) if len(sys.argv) > 2 else 0
dias = d['porDiaOrigem']
fim = date.fromisoformat(max(dias))

def grupo(s):
    if s.startswith('robo'): return 'robôs'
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
            for s, e in origens.items(): r[grupo(s)].update(e)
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
if t['checkout'] >= 8 and not t['abandono']:
    al.append(f"{t['checkout']} idas à Kiwify e nenhum carrinho abandonado recebido: conferir o webhook 'carrinho abandonado' nos DOIS produtos (ou as pessoas saem antes do e-mail)")
if t['checkout'] >= 10 and compras(t) / t['checkout'] < .1:
    al.append(f"só {compras(t)} compra(s) em {t['checkout']} idas à Kiwify: a perda maior está depois do botão de comprar")
if t['abandono'] >= 5 and not t['recuperado']:
    al.append(f"{t['abandono']} carrinhos abandonados e nenhum recuperado: ler os e-mails com revisar-venda.mjs --ler")
if t['checkout'] >= 10 and not t['venda']:
    al.append('nenhuma venda do vitalício em 30 dias: comparar com a Kiwify e conferir o webhook desse produto')
for g, e in r.items():
    if e['visita'] >= 200 and not compras(e) and 'robô' not in g:
        al.append(f"{g}: {e['visita']} visitas, {e['checkout']} idas à Kiwify e nenhuma compra")
if perfil:
    v = r['Instagram bio e stories']['visita']
    print(f'\nperfil>página: {v} de {perfil} ({pct(v, perfil)})')
    if v / perfil < .05: al.append(f'só {pct(v, perfil)} de quem abre o perfil chega à página: bio, link e fixados')
print(f'\n## ALERTAS ({len(al)})')
for a in al: print('ALERTA ' + a)
