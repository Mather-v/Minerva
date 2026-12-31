/**
 * Página que se abre sola al instalar Minerva: descarga el modelo de
 * lenguaje, lo guarda en el equipo y lo prueba (prueba de velocidad).
 *
 * Respaldo: si Hugging Face no responde, el estudiante puede elegir el
 * archivo .gguf a mano.
 */
import { objetivos } from '../../graph/mapa';
import { construirIndice } from '../../intent/buscar';
import { bytesGuardados, descargarModelo, guardarDesdeArchivo, modeloGuardado } from '../../llm/almacen';
import { Conversacion, resolver } from '../../llm/arbitro';
import { candidatosPara } from '../../llm/candidatos';
import { CLAVES, MEMORIA_MINIMA_GB, MODELO, type EstadoModelo } from '../../llm/config';
import { crearMotorLocal } from '../../llm/motor-local';
import { cargarPiper, sintetizar, VOZ_PIPER, vozPiperGuardada } from '../../voice/piper';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const barra = $<HTMLProgressElement>('barra');
const estado = $<HTMLParagraphElement>('estado');
const detalle = $<HTMLParagraphElement>('detalle');
const reintentar = $<HTMLButtonElement>('reintentar');
const archivo = $<HTMLInputElement>('archivo');
$('nombre').textContent = MODELO.nombre;
$<HTMLAnchorElement>('enlace').href = MODELO.url;

const MB = (bytes: number) => Math.round(bytes / 1_048_576);
const guardarEstado = (e: EstadoModelo) => storage.setItem(CLAVES.estado, e);

function mostrar(texto: string, extra = '', clase = '') {
  estado.textContent = texto;
  estado.className = `estado ${clase}`;
  detalle.textContent = extra;
}

let ultimoGuardado = 0;
function progreso(hecho: number, total: number, verbo: string) {
  barra.value = Math.floor((hecho / total) * 100);
  mostrar(`${verbo}… ${barra.value} %`, `${MB(hecho)} de ${MB(total)} MB`);
  // No escribimos en storage en cada trozo: una vez por segundo basta.
  if (Date.now() - ultimoGuardado > 1000) {
    ultimoGuardado = Date.now();
    guardarEstado({ fase: 'descargando', bajados: hecho, total });
  }
}

/** Prueba de velocidad: carga el modelo y resuelve tres frases ambiguas reales. */
async function probar() {
  mostrar('Probando el modelo en tu equipo…', 'Esto toma unos segundos y solo pasa una vez.');
  barra.removeAttribute('value'); // barra "indeterminada"
  await guardarEstado({ fase: 'probando' });
  const modelo = await modeloGuardado();
  if (!modelo) throw new Error('El archivo del modelo quedó incompleto.');

  const motor = await crearMotorLocal(modelo);
  const indice = construirIndice(objetivos());
  const frases = ['necesito un certificado', 'quiero meter clases para el otro semestre', 'cambiar mi numero de celular'];
  const tiempos: number[] = [];
  try {
    for (const frase of frases) {
      const inicio = performance.now();
      const r = await resolver(new Conversacion(frase), candidatosPara(frase, indice), motor);
      tiempos.push((performance.now() - inicio) / 1000);
      if (r.tipo === 'respaldo') throw new Error(`La prueba falló (${r.motivo}).`);
    }
  } finally {
    await motor.cerrar();
  }
  const segundosRespuesta = tiempos.reduce((a, b) => a + b, 0) / tiempos.length;
  await guardarEstado({ fase: 'listo', segundosCarga: motor.segundosCarga, segundosRespuesta, fecha: Date.now() });
  barra.value = 100;
  mostrar(
    '¡Listo! El modelo quedó instalado.',
    `En tu equipo carga en ${motor.segundosCarga.toFixed(1)} s y responde en ${segundosRespuesta.toFixed(1)} s en promedio. Ya puedes cerrar esta pestaña.`,
    'ok',
  );
  $('respaldo').hidden = true;
}

async function fallar(error: unknown) {
  const mensaje = (error as Error).message ?? String(error);
  await guardarEstado({ fase: 'error', mensaje });
  mostrar('No se pudo terminar.', `${mensaje} Puedes reintentar o elegir el archivo a mano.`, 'error');
  reintentar.hidden = false;
}

async function instalar() {
  reintentar.hidden = true;
  try {
    // 1. ¿El equipo alcanza? (navigator.deviceMemory redondea hacia abajo: 6 GB → 4)
    const memoria = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    if (memoria !== undefined && memoria < MEMORIA_MINIMA_GB) {
      const motivo = `Este equipo reporta ${memoria} GB de memoria y el modelo necesita al menos ${MEMORIA_MINIMA_GB}.`;
      await guardarEstado({ fase: 'no-compatible', motivo });
      mostrar('El modelo no se instalará en este equipo.', `${motivo} Minerva seguirá funcionando sin él.`, 'error');
      $('respaldo').hidden = true;
      return;
    }
    // 2. Pedimos que el navegador no borre el modelo para liberar espacio.
    await navigator.storage.persist?.();

    // 3. Descargar (o continuar), salvo que ya esté.
    if (!(await modeloGuardado())) {
      const yaTenia = await bytesGuardados();
      mostrar(yaTenia ? 'Continuando la descarga…' : 'Descargando el modelo…');
      await descargarModelo((hecho, total) => progreso(hecho, total, 'Descargando el modelo'));
    }
    // 4. Probar.
    await probar();
  } catch (error) {
    await fallar(error);
  }
}

/**
 * Voz natural (Piper, unos 63 MB): va por su lado, aunque el modelo de
 * lenguaje no quepa en el equipo. Mientras no termine, Minerva habla con meSpeak.
 */
async function instalarVoz() {
  const barraVoz = $<HTMLProgressElement>('barra-voz');
  const estadoVoz = $<HTMLParagraphElement>('estado-voz');
  try {
    if (!(await vozPiperGuardada())) {
      await cargarPiper((hecho, total) => {
        barraVoz.value = Math.floor((hecho / total) * 100);
        estadoVoz.textContent = `Descargando la voz… ${MB(hecho)} de ${MB(total)} MB`;
      });
    }
    if (!(await vozPiperGuardada())) throw new Error('La voz quedó incompleta.');
    barraVoz.value = 100;
    estadoVoz.textContent = `¡Lista! ${VOZ_PIPER.nombre} quedó en tu equipo.`;
    estadoVoz.className = 'detalle ok';
    $('probar-voz').hidden = false;
  } catch (error) {
    estadoVoz.textContent = `No se pudo descargar la voz (${(error as Error).message}). Minerva usará la voz básica; recarga esta página para reintentar.`;
    estadoVoz.className = 'detalle error';
  }
}

/** Botón para oír la voz: también dice cuánto tarda en preparar una frase en este equipo. */
$('probar-voz').addEventListener('click', async () => {
  const estadoVoz = $<HTMLParagraphElement>('estado-voz');
  const inicio = performance.now();
  const wav = await sintetizar('Hola, soy Minerva. Te acompaño paso a paso por el campus virtual.');
  const segundos = (performance.now() - inicio) / 1000;
  new Audio(URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }))).play();
  estadoVoz.textContent = `¡Lista! En tu equipo prepara esa frase en ${segundos.toFixed(1)} s.`;
});

reintentar.addEventListener('click', instalar);
archivo.addEventListener('change', async () => {
  const elegido = archivo.files?.[0];
  if (!elegido) return;
  reintentar.hidden = true;
  try {
    await guardarDesdeArchivo(elegido, (hecho, total) => progreso(hecho, total, 'Copiando el archivo'));
    await probar();
  } catch (error) {
    await fallar(error);
  }
});

instalarVoz();
instalar();
