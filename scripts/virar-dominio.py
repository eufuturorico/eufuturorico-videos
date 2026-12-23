"""Liga o domínio novo para quem compra daqui em diante. Rodar UMA vez, só depois que o endereço novo abrir com https.
Uso: python3 scripts/virar-dominio.py eufuturorico.com.br  (o domínio PRINCIPAL no Netlify, sem www; o www só redireciona)
Quem já é cliente continua recebendo o endereço antigo (netlify/lib/site.mjs). Desfazer: git revert do commit."""
import re, sys
H = sys.argv[1]
assert re.fullmatch(r'[a-z0-9-]+(\.[a-z0-9-]+)+', H), 'domínio inválido'
ANT = 'eufuturorico.netlify.app'


def troca(f, *pares):
    s = open(f, encoding='utf-8').read()
    for a, b in pares:
        assert a in s, (f, a)
        s = s.replace(a, b)
    open(f, 'w', encoding='utf-8').write(s)


troca('netlify/lib/site.mjs', ("export const NOVO = '';", f"export const NOVO = 'https://{H}';"))
for f in ('index.html', 'oferta/index.html', 'sitemap.xml', 'robots.txt'):
    troca(f, (ANT, H))
troca('app.js', (ANT + '/oferta', H.removeprefix('www.') + '/oferta'),
      ('''rel="noopener">@eu.futuro.rico</a></p>`}\n  </div>`;''',
       '''rel="noopener">@eu.futuro.rico</a></p>${location.hostname === '%s' ? `<p class="disc">Já usava o app antes? Seus dados estão salvos em <a href="https://%s/">%s</a>. Continue entrando por lá.</p>` : ''}`}\n  </div>`;''' % (H, ANT, ANT)))
s = open('sw.js').read()
s = re.sub(r"efr-v(\d+)", lambda m: f"efr-v{int(m[1]) + 1}", s, count=1)
open('sw.js', 'w').write(s)
print('pronto para', H)
