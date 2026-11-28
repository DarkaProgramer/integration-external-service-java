"""Genera assets/data/codigos_postales.json.gz a partir del catálogo de SEPOMEX.

Fuente: https://github.com/IcaliaLabs/sepomex (lib/sepomex_db.csv, se actualiza cada mes desde la exportación
oficial de Correos de México). Uso:

    curl -o sepomex_db.csv https://raw.githubusercontent.com/IcaliaLabs/sepomex/main/lib/sepomex_db.csv
    python tool/generar_codigos_postales.py sepomex_db.csv assets/data/codigos_postales.json.gz
"""
import collections
import gzip
import json
import sys


def main(origen, destino):
    estados, municipios = [], []
    idx_e, idx_m = {}, {}
    cps = collections.OrderedDict()

    def idx(tabla, lista, k):
        if k not in tabla:
            tabla[k] = len(lista)
            lista.append(k)
        return tabla[k]

    with open(origen, encoding='utf-8') as f:
        for linea in f:
            c = linea.rstrip('\n').split('|')
            if len(c) < 6:
                continue
            cp, colonia, municipio, estado = c[0], c[1].strip(), c[3].strip(), c[4].strip()
            if estado == 'México':
                estado = 'Estado de México'  # mismo nombre que assets/data/mexico.json
            fila = cps.setdefault(cp, [idx(idx_e, estados, estado), idx(idx_m, municipios, municipio), []])
            if colonia not in fila[2]:
                fila[2].append(colonia)

    datos = json.dumps({'estados': estados, 'municipios': municipios, 'cp': cps}, ensure_ascii=False,
                       separators=(',', ':')).encode('utf-8')
    with open(destino, 'wb') as f:
        f.write(gzip.compress(datos, 9))
    print(f'{len(cps)} códigos postales')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
