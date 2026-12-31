/** Une el buscador con el árbitro: qué opciones se le muestran al modelo. */
import { nodo } from '../graph/mapa';
import { clasificar, type Indice } from '../intent/buscar';
import { FRENOS } from './config';
import type { Candidato } from './prompt';

/** Puntaje mínimo para que una opción llegue al modelo. */
const PISO = 0.1;

export function candidatosPara(frase: string, indice: Indice): Candidato[] {
  return clasificar(frase, indice)
    .filter(([, s]) => s >= PISO)
    .slice(0, FRENOS.maxCandidatos)
    .map(([id, puntaje]) => {
      const n = nodo(id)!;
      return { id, label: n.label, descripcion: n.descripcion, puntaje };
    });
}
