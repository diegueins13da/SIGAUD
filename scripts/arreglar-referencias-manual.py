"""Corrige en los capítulos del manual los números de las imágenes: se busca cada imagen por su nombre (la parte
posterior al número), que es lo estable cuando se vuelve a sacar un capítulo."""
import glob, os, re, sys
raiz = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'md', 'manual')
imagenes = os.listdir(os.path.join(raiz, 'img'))
sin_resolver = []
for ruta in sorted(glob.glob(os.path.join(raiz, '*.md'))):
    texto = open(ruta, encoding='utf-8', newline='').read()
    def cambiar(m):
        cap, nombre = m.group(1), m.group(3)
        if m.group(0).split('/')[1] in imagenes:
            return m.group(0)
        candidatas = [i for i in imagenes if re.fullmatch(cap + r'-\d+-' + re.escape(nombre) + r'\.webp', i)]
        if len(candidatas) == 1:
            return 'img/' + candidatas[0]
        sin_resolver.append((os.path.basename(ruta), m.group(0)))
        return m.group(0)
    nuevo = re.sub(r'img/(\d\d)-(\d+)-([a-z0-9-]+)\.webp', cambiar, texto)
    if nuevo != texto:
        open(ruta, 'w', encoding='utf-8', newline='').write(nuevo)
for r in sin_resolver:
    print('SIN RESOLVER', r)
print('listo')
