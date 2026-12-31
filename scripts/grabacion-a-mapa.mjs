/**
 * Convierte una grabación del campus real en un borrador del mapa.
 *
 *   npm run grabacion-a-mapa -- minerva-grabacion.json
 *
 * Crea data/campus-borrador.json. Revísalo (nombres, objetivos, sinónimos)
 * y luego pasa sus nodos a data/campus.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { convertir } from '../src/grabacion/convertir.ts';

const archivo = process.argv[2];
if (!archivo) {
  console.error('Uso: npm run grabacion-a-mapa -- ruta/a/minerva-grabacion.json');
  process.exit(1);
}
const { eventos } = JSON.parse(readFileSync(archivo, 'utf8'));
const borrador = convertir(eventos);
writeFileSync('data/campus-borrador.json', JSON.stringify(borrador, null, 2) + '\n');
console.log(`Listo: ${borrador.nodos.length} páginas en data/campus-borrador.json`);
for (const a of borrador.avisos) console.log(' -', a);
