/**
 * Content script de Minerva: corre DENTRO de las páginas del campus,
 * en cada marco (la página principal y sus iframes).
 *
 * Reparto de tareas:
 *  - Marco principal: muestra el widget y entiende lo que pide el estudiante.
 *  - Todos los marcos: saben en qué nodo del mapa están y, si el siguiente
 *    clic está en su página, lo resaltan.
 *
 * Los marcos se coordinan con chrome.storage: el objetivo elegido se guarda
 * ahí y cada marco escucha sus cambios. Así no se pierde al cambiar de página.
 */
import {
  AUTOSERVICIO,
  enAutoservicio,
  nodo,
  nodoDePagina,
  nombresDeRuta,
  objetivos,
  opcionesDeAutoservicio,
  rutaDe,
  siguientePaso,
  textoVisible,
  urlDirecta,
} from '../graph/mapa';
import { buscar, clasificar, construirIndice, type Indice, type Resultado as ResultadoBusqueda } from '../intent/buscar';
import { aprender, cargarAprendidas, exportarAprendidas, olvidar, type Aprendidas } from '../intent/memoria';
import { dosPedidos, type Parte } from '../intent/dobles';
import { construirIndiceConFuera, FUERA, temaFueraDelCampus } from '../intent/fuera';
import { alCambiarGrabacion, borrarGrabacion, CLAVE_GRABANDO, exportarGrabacion, iniciarGrabador, leerGrabacion } from '../grabacion/grabador';
import { preguntaPorMinerva } from '../intent/perfil';
import { pareceDoble, preguntaPorOpcion, respuestaSocial } from '../intent/reglas';
import { Conversacion, explicar, resolver } from '../llm/arbitro';
import { candidatosPara } from '../llm/candidatos';
import { abrirInstalador, modeloListo, motorRemoto } from '../llm/cliente';
import { esperarElemento, estaDesactivado, quitarResaltado, resaltar } from '../ui/resaltado';
import { montarAvatar } from '../ui/avatar';
import { montarWidget, type Acciones, type Widget } from '../ui/widget';
import type { EventoVoz, MensajeVoz } from '../voice/mensajes';

// Las URL de PeopleSoft siempre contienen /psp/ (portal) o /psc/ (contenido).
const PATRONES_PEOPLESOFT = ['*://*/psp/*', '*://*/psc/*'];

const CLAVE_OBJETIVO = 'minerva:objetivo';
const CLAVE_AVISO = 'minerva:aviso';
const CLAVE_SILENCIO = 'minerva:silencio';
// Un marco encontró el siguiente paso en su página (para saber si hay que avisar "No encuentro...").
const CLAVE_VISTO = 'local:minerva:paso-visto';
// Tiempo que se espera a que el siguiente paso aparezca en algún marco (PeopleSoft carga lento).
const ESPERA_PASO = 9000;
// Lo segundo de una frase que pedía dos cosas: se ofrece al llegar a lo primero.
const CLAVE_PENDIENTE = 'local:minerva:pendiente';
interface Pendiente {
  frase: string;
  label: string;
}

/** Pide al documento offscreen que diga un texto en voz alta (si no está silenciada). */
async function decir(texto: string) {
  if (await storage.getItem<boolean>(`local:${CLAVE_SILENCIO}`)) return;
  const mensaje: MensajeVoz = { tipo: 'voz:hablar', texto };
  browser.runtime.sendMessage(mensaje).catch(() => {});
}

export default defineContentScript({
  matches: PATRONES_PEOPLESOFT,
  allFrames: true, // también dentro de los iframes de PeopleSoft
  runAt: 'document_idle', // espera a que la página termine de cargar: no la frena

  main() {
    const esPrincipal = window === window.top;
    // En qué nodo del mapa está ESTE marco. Se calcula cada vez porque el campus
    // real pone el título de la página después de cargarla.
    const dondeEstoy = () => nodoDePagina(location.pathname, document.title);
    const actual = dondeEstoy();
    console.info('[Minerva] cargada', {
      marcoPrincipal: esPrincipal,
      nodo: actual?.id ?? '(desconocido)',
    });

    let detenerEspera = () => {};
    let temporizadorPaso: ReturnType<typeof setTimeout> | undefined;

    /** Termina la guía con un aviso (lo muestra el marco principal). */
    async function terminarConAviso(texto: string) {
      await storage.setItem(`local:${CLAVE_OBJETIVO}`, null);
      await storage.setItem(`local:${CLAVE_AVISO}`, { texto, momento: Date.now() });
    }

    /**
     * Los pasos que faltan desde `desdeId` hasta el objetivo. En los menús que se
     * despliegan (como Autoservicio) se busca primero el más profundo que ya se vea:
     * si una carpeta ya está abierta, pulsarla otra vez la cerraría.
     */
    const pasosDesde = (objetivoId: string, desdeId: string) => {
      const ruta = rutaDe(objetivoId);
      return ruta.slice(
        Math.max(
          0,
          ruta.findIndex((r) => r.id === desdeId),
        ),
      );
    };

    /** Tras pulsar un paso sin página propia, resalta el siguiente de la ruta en este mismo marco. */
    function seguirSinCambiarDePagina(el: HTMLElement, pasoId: string, objetivoId: string) {
      el.addEventListener(
        'click',
        () => {
          quitarResaltado();
          const destino = nodo(objetivoId)!;
          if (pasoId === objetivoId) {
            terminarConAviso(`¡Llegaste a "${destino.label}"!`);
            return;
          }
          const ruta = rutaDe(objetivoId);
          const siguiente = ruta[ruta.findIndex((r) => r.id === pasoId) + 1];
          if (!siguiente) return;
          detenerEspera();
          const pendientes = pasosDesde(objetivoId, siguiente.id);
          detenerEspera = esperarElemento(
            pendientes.map(textoVisible).reverse(),
            (sig, texto) => {
              resaltar(sig);
              decir(`Haz clic en ${texto}`);
              const n = pendientes.find((p) => textoVisible(p) === texto);
              if (n && !n.pagina) seguirSinCambiarDePagina(sig, n.id, objetivoId);
            },
            ESPERA_PASO,
          );
        },
        { once: true },
      );
    }

    /** Revisa el objetivo guardado y resalta el siguiente clic si está en este marco. */
    async function actualizarGuia() {
      detenerEspera();
      clearTimeout(temporizadorPaso);
      quitarResaltado();
      const objetivoId = (await storage.getItem<string>(`local:${CLAVE_OBJETIVO}`)) ?? null;
      if (!objetivoId) return;

      const aqui = dondeEstoy();
      const paso = siguientePaso(objetivoId, aqui);
      if (paso.tipo === 'llegaste') {
        const destino = nodo(objetivoId)!;
        await storage.setItem(`local:${CLAVE_OBJETIVO}`, null);
        await storage.setItem(`local:${CLAVE_AVISO}`, {
          texto: `¡Llegaste a "${destino.label}"!`,
          momento: Date.now(),
        });
        return;
      }
      // Un iframe con una página que no está en el mapa (por ejemplo, la que el campus
      // abre por defecto) no sabe dónde está: busca cualquiera de los pasos de la ruta,
      // del último al primero, en vez de mandar a Inicio.
      let textos: string[] = paso.tipo === 'clic' || paso.tipo === 'volver-inicio' ? [paso.texto] : [];
      if (paso.tipo === 'clic' && !paso.nodo.pagina) textos = pasosDesde(objetivoId, paso.nodo.id).map(textoVisible).reverse();
      if (window !== window.top && !aqui && paso.tipo === 'volver-inicio') {
        textos = rutaDe(objetivoId).map(textoVisible).reverse();
      }
      if (!textos.length) return;

      // El marco que encuentra el elemento lo revisa EN VIVO: si está gris o
      // bloqueado avisa en vez de guiar; si no, lo resalta y lo dice en voz alta.
      const inicio = Date.now();
      detenerEspera = esperarElemento(
        textos,
        (el, texto) => {
          storage.setItem(CLAVE_VISTO, { momento: Date.now() });
          if (estaDesactivado(el)) {
            const c = nodo(objetivoId)?.contacto ?? FUERA.contacto;
            terminarConAviso(`"${texto}" está desactivada en el campus, así que no puedo seguir. Escríbele a ${c.area} (${c.correo}).`);
            return;
          }
          resaltar(el);
          decir(`Haz clic en ${texto}`);
          // Pasos que no cambian de página (menús que se despliegan): al pulsarlo,
          // seguimos aquí mismo con el siguiente paso o avisamos que llegó.
          const n = paso.tipo === 'clic' ? pasosDesde(objetivoId, paso.nodo.id).find((p) => textoVisible(p) === texto) : undefined;
          if (n && !n.pagina) seguirSinCambiarDePagina(el, n.id, objetivoId);
        },
        ESPERA_PASO,
      );

      // El marco principal vigila: si ningún marco encontró el paso a tiempo, lo dice.
      if (window === window.top) {
        temporizadorPaso = setTimeout(async () => {
          const visto = await storage.getItem<{ momento: number }>(CLAVE_VISTO);
          const sigue = (await storage.getItem<string>(`local:${CLAVE_OBJETIVO}`)) === objetivoId;
          if (sigue && (!visto || visto.momento < inicio - 3000)) {
            terminarConAviso(`No encuentro "${textos[0]}" en esta página. Puede que el campus haya cambiado. Vuelve a Inicio y pídemelo de nuevo.`);
          }
        }, ESPERA_PASO + 500);
      }
    }

    // Cada marco reacciona cuando cambia el objetivo.
    storage.watch<string>(`local:${CLAVE_OBJETIVO}`, () => actualizarGuia());
    actualizarGuia();

    // Herramienta de exploración: cada marco lista sus opciones clicables.
    browser.runtime.onMessage.addListener((mensaje) => {
      if (mensaje?.tipo === 'listar-opciones') listarOpcionesClicables();
    });

    // Modo grabación (para armar el mapa del campus real): corre en todos los marcos.
    iniciarGrabador();

    if (esPrincipal) iniciarWidget();
  },
});

/** Solo en el marco principal: widget + comprensión de lo que pide el estudiante. */
function iniciarWidget() {
  let indice: Indice | null = null; // se construye la primera vez que se usa (carga diferida)
  let indiceFuera: Indice | null = null; // el mismo, más los temas de fuera del campus
  let dobles: [Parte, Parte] | null = null; // frase con dos pedidos, esperando "¿cuál primero?"
  let widget: Widget;
  let ultimaFrase = ''; // lo último que escribió el estudiante
  let adivinado: string | null = null; // objetivo que Minerva eligió sola (para "No era esto")
  // Modelo de lenguaje: la conversación en curso (con sus aclaraciones) y cómo cancelarla.
  let conversacion: Conversacion | null = null;
  let pensandoAhora: AbortController | null = null;
  let mostrandoPensando = false; // el widget dice "Pensando…" (el botón Cancelar detiene al modelo)

  const reconstruir = (aprendidas: Aprendidas) => {
    indice = construirIndice(objetivos(), aprendidas);
    indiceFuera = construirIndiceConFuera(objetivos(), aprendidas);
  };

  /** Si quedó algo pendiente de una frase doble, ofrece seguir con eso. */
  async function ofrecerPendiente(texto: string): Promise<boolean> {
    const p = await storage.getItem<Pendiente>(CLAVE_PENDIENTE);
    if (!p) return false;
    const pregunta = `${texto} ¿Seguimos con ${p.label}?`;
    widget.mostrarOpciones(pregunta, [{ id: '__seguir', label: 'Sí, seguir' }]);
    decir(pregunta);
    return true;
  }

  /** Detiene lo que el modelo esté pensando (frase nueva, micrófono o botón Cancelar). */
  function dejarDePensar() {
    pensandoAhora?.abort();
    pensandoAhora = null;
    if (mostrandoPensando) {
      mostrandoPensando = false;
      widget.pensando(false);
      avatar.estado('reposo');
    }
  }

  async function guiarHacia(objetivoId: string, puedeCorregir = false) {
    const destino = nodo(objetivoId)!;
    if (destino.estado && destino.estado !== 'disponible') {
      const motivo = destino.estado === 'sin_permiso' ? 'no tienes permiso para esta opción' : 'esta opción aún no funciona en el campus';
      const contacto = destino.contacto
        ? `Escríbele a ${destino.contacto.area}${destino.contacto.correo !== 'PENDIENTE' ? ` (${destino.contacto.correo})` : ''}.`
        : '';
      if (await ofrecerPendiente(`Lo siento, ${motivo}. ${contacto}`)) return;
      widget.mostrarTexto(`Lo siento, ${motivo}. ${contacto}`);
      decir(`Lo siento, ${motivo}.`);
      avatar.estado('triste');
      return;
    }
    // Autoservicio no tiene acceso directo desde el inicio: se muestra su menú aquí.
    if (objetivoId === AUTOSERVICIO) return mostrarAutoservicio();
    // Las opciones de Autoservicio se abren directo, sin recorrer Registros Académicos.
    const directa = enAutoservicio(objetivoId) && destino.pagina ? urlDirecta(destino.pagina, location.pathname, location.origin) : null;
    if (directa) {
      // Sin voz aquí: la página cambia al instante y la nueva dice "¡Llegaste!".
      widget.mostrarTexto(`Te llevo directo a "${destino.label}"…`);
      await storage.setItem(`local:${CLAVE_OBJETIVO}`, objetivoId); // la página nueva dirá "¡Llegaste!"
      location.href = directa;
      return;
    }
    widget.mostrarTexto(
      `Te guío a "${destino.label}". Haz clic en lo que resalte.`,
      nombresDeRuta(objetivoId).length ? `Ruta: ${nombresDeRuta(objetivoId).join(' › ')}` : undefined,
    );
    widget.guiando(true, puedeCorregir);
    await storage.setItem(`local:${CLAVE_OBJETIVO}`, objetivoId);
  }

  /** El menú de Autoservicio dentro de Minerva: cada opción abre su página directamente. */
  function mostrarAutoservicio() {
    const opciones = opcionesDeAutoservicio();
    ultimaFrase = ''; // elegir del menú no es una frase que aprender
    conversacion = null;
    if (!opciones.length) return widget.mostrarTexto('Este campus no tiene menú de Autoservicio en el mapa.');
    // Si dos opciones se llaman igual ("Consulta Formulario Est"), se agrega su carpeta.
    const repetido = (l: string) => objetivos().filter((n) => n.label === l).length > 1;
    widget.mostrarOpciones(
      'Autoservicio: elige una opción y te llevo directo.',
      opciones.map((n) => ({ id: n.id, label: repetido(n.label) && n.padre ? `${n.label} (${nodo(n.padre)!.label})` : n.label })),
    );
  }

  /** Lo que se mostraba antes del modelo: opciones del buscador o la lista completa. */
  function mostrarSinModelo(r: ResultadoBusqueda, aviso = '') {
    if (r.tipo === 'dudas') widget.mostrarOpciones(`${aviso}¿Te refieres a alguna de estas?`, r.opciones);
    else {
      // No entendió: en vez de soltar la lista entera (casi todo Autoservicio), pide decirlo de otra forma.
      const texto = 'No te entendí bien. ¿Me lo dices de otra forma?';
      widget.mostrarTexto(
        `${aviso}${texto}`,
        'Por ejemplo: «ver mis notas», «pagar la matrícula», «mi horario» o «certificado de estudio». También puedes abrir ☰ Autoservicio.',
      );
      decir(texto);
    }
  }

  /**
   * El buscador dudó: le pedimos ayuda al modelo (árbitro). Puede guiar, hacer
   * una pregunta de aclaración (máximo 2 vueltas) o devolver el control al buscador.
   */
  async function consultarModelo(conv: Conversacion, r: ResultadoBusqueda) {
    dejarDePensar();
    const control = new AbortController();
    pensandoAhora = control;
    widget.pensando(true);
    mostrandoPensando = true;
    avatar.estado('pensando');
    const resultado = await resolver(conv, candidatosPara(conv.fraseCompleta, indice!), motorRemoto, control.signal);
    if (control.signal.aborted && resultado.tipo === 'respaldo' && resultado.motivo === 'cancelado') {
      // Cancelado por el estudiante o por una frase nueva: no mostramos nada viejo.
      return;
    }
    widget.pensando(false);
    mostrandoPensando = false;
    avatar.estado('reposo');

    switch (resultado.tipo) {
      case 'guiar': {
        conversacion = null;
        adivinado = resultado.id;
        await guiarHacia(resultado.id, true);
        // Explicación corta en lectura fácil (si no pasa la validación, plantilla fija).
        // Corre "de fondo": una frase nueva la cancela y nunca se mezcla con otra respuesta.
        const destino = nodo(resultado.id)!;
        if (destino.estado === 'disponible') {
          const { texto } = await explicar(conv, destino, motorRemoto, control.signal);
          if (texto && !control.signal.aborted) {
            widget.agregarNota(texto);
            decir(texto);
          }
        }
        if (pensandoAhora === control) pensandoAhora = null;
        break;
      }
      case 'preguntar':
        pensandoAhora = null;
        // La conversación sigue abierta: lo próximo que diga o escriba es la respuesta.
        widget.mostrarOpciones(
          resultado.pregunta,
          resultado.opciones.map((id) => nodo(id)!),
        );
        decir(resultado.pregunta);
        break;
      case 'ninguna':
        pensandoAhora = null;
        conversacion = null;
        mostrarSinModelo({ tipo: 'nada' });
        break;
      case 'respaldo':
        pensandoAhora = null;
        conversacion = null;
        if (r.tipo === 'directo') {
          // Era una frase "doble" que el buscador ya entendía: se guía como antes.
          adivinado = r.nodo.id;
          guiarHacia(r.nodo.id, true);
        } else {
          mostrarSinModelo(r, resultado.motivo === 'tiempo' ? 'Tardé mucho en pensar. ' : '');
        }
        break;
    }
  }

  /**
   * Entiende una frase. `interno` = la pide la propia Minerva (la segunda parte
   * de una frase doble), así que no borra lo pendiente.
   */
  async function pedir(frase: string, interno = false) {
    dejarDePensar();
    if (!indice) reconstruir(await cargarAprendidas());

    // ¿Responde a una pregunta de aclaración del modelo? Entonces sigue la misma conversación.
    if (conversacion?.esperandoRespuesta) {
      conversacion.responder(frase);
      const r = buscar(conversacion.fraseCompleta, indice!);
      return consultarModelo(conversacion, r);
    }
    conversacion = null;
    dobles = null;
    ultimaFrase = frase;
    if (!interno) await storage.setItem(CLAVE_PENDIENTE, null);

    // Situaciones resueltas con reglas, sin modelo.
    const social = respuestaSocial(frase);
    if (social) {
      widget.mostrarTexto(social);
      decir(social);
      return;
    }
    // Preguntas sobre Minerva: quién es, cómo está, qué puede hacer...
    const sobreMi = preguntaPorMinerva(frase);
    if (sobreMi) {
      widget.mostrarTexto(sobreMi.respuesta);
      decir(sobreMi.respuesta);
      avatar.estado('feliz');
      return;
    }
    const porOpcion = preguntaPorOpcion(frase);
    if (porOpcion) {
      const [mejor] = clasificar(porOpcion, indice!);
      const n = mejor && mejor[1] >= 0.3 ? nodo(mejor[0]) : undefined;
      if (n) {
        const texto = n.descripcion
          ? `${n.label}: ${n.descripcion}.`
          : `No tengo esa información.${n.contacto ? ` Puedes escribirle a ${n.contacto.area} (${n.contacto.correo}).` : ''}`;
        widget.mostrarOpciones(texto, [n]);
        decir(texto);
        return;
      }
    }

    // Temas de la universidad que no están en el campus (cafetería, carné, parqueadero...).
    const fuera = temaFueraDelCampus(frase, indiceFuera!);
    if (fuera) {
      const { area, correo } = FUERA.contacto;
      widget.mostrarTexto(FUERA.respuesta, `Pregunta en ${area}: ${correo}`);
      decir(FUERA.respuesta);
      avatar.estado('triste');
      return;
    }

    // ¿Pide dos cosas del campus? Se hacen una por una: el estudiante elige el orden.
    const dos = dosPedidos(frase, indice!);
    if (dos) {
      dobles = dos;
      const pregunta = 'Me pediste dos cosas. ¿Cuál hacemos primero?';
      widget.mostrarOpciones(
        pregunta,
        dos.map((p, i) => ({ id: `__parte:${i}`, label: p.label })),
      );
      decir(pregunta);
      return;
    }

    avatar.estado('pensando');
    const r = buscar(frase, indice!);
    setTimeout(() => avatar.estado('reposo'), 400);

    // El modelo entra solo si el buscador duda (o si la frase parece pedir dos cosas).
    const segundo = clasificar(frase, indice!)[1];
    const dudoso = r.tipo === 'dudas' || (r.tipo === 'directo' && pareceDoble(frase) && (segundo?.[1] ?? 0) >= 0.4);
    if (dudoso && (await modeloListo())) {
      conversacion = new Conversacion(frase);
      return consultarModelo(conversacion, r);
    }

    if (r.tipo === 'directo') {
      adivinado = r.nodo.id;
      guiarHacia(r.nodo.id, true);
    } else {
      mostrarSinModelo(r);
    }
  }

  const acciones: Acciones = {
    alPedir: (frase) => pedir(frase),
    async alElegir(objetivoId) {
      dejarDePensar();
      // Frase doble: eligió por cuál empezar. La otra queda pendiente.
      const parte = /^__parte:(\d)$/.exec(objetivoId);
      if (parte && dobles) {
        const [elegida, otra] = parte[1] === '0' ? dobles : [dobles[1], dobles[0]];
        dobles = null;
        await storage.setItem<Pendiente>(CLAVE_PENDIENTE, {
          frase: otra.frase,
          label: otra.label,
        });
        if (elegida.nodo) {
          ultimaFrase = elegida.frase;
          adivinado = elegida.nodo.id;
          return guiarHacia(elegida.nodo.id, true);
        }
        return pedir(elegida.frase, true);
      }
      if (objetivoId === '__seguir') {
        const p = await storage.getItem<Pendiente>(CLAVE_PENDIENTE);
        await storage.setItem(CLAVE_PENDIENTE, null);
        if (p) return pedir(p.frase, true);
        return;
      }
      // El estudiante resolvió la duda: su frase original se convierte en un ejemplo nuevo.
      const frase = conversacion?.fraseOriginal ?? ultimaFrase;
      if (frase) reconstruir(await aprender(frase, objetivoId));
      conversacion = null;
      adivinado = null;
      guiarHacia(objetivoId);
    },
    async alNoEraEsto() {
      await storage.setItem(`local:${CLAVE_OBJETIVO}`, null);
      if (adivinado) reconstruir(await olvidar(ultimaFrase, adivinado));
      // Ofrecemos las siguientes opciones más parecidas (sin la equivocada).
      const otras = clasificar(ultimaFrase, indice!)
        .filter(([id]) => id !== adivinado)
        .slice(0, 3)
        .map(([id]) => nodo(id)!);
      widget.guiando(false);
      widget.mostrarOpciones('Perdón. ¿Cuál de estas buscabas? Lo recordaré para la próxima.', otras.length ? otras : objetivos());
      adivinado = null;
    },
    async alCancelar() {
      if (mostrandoPensando) {
        dejarDePensar();
        conversacion = null;
        widget.mostrarTexto('Listo, dejé de pensar. Escribe o di lo que necesitas.');
        return;
      }
      await storage.setItem(`local:${CLAVE_OBJETIVO}`, null);
      await storage.setItem(CLAVE_PENDIENTE, null);
      widget.guiando(false);
      widget.mostrarTexto('Guía cancelada.');
    },
    alExportar: exportarAprendidas,
    alListar() {
      browser.runtime.sendMessage({ tipo: 'listar-opciones' });
      widget.mostrarTexto('Abre la consola (F12) para ver la tabla de opciones de cada marco.');
    },
    alMicrofono() {
      // Un clic empieza a escuchar; otro clic mientras escucha lo detiene.
      escuchandoAhora = !escuchandoAhora;
      const mensaje: MensajeVoz = {
        tipo: escuchandoAhora ? 'voz:escuchar' : 'voz:parar',
      };
      if (escuchandoAhora) {
        enviarVoz({ tipo: 'voz:callar' });
        if (mostrandoPensando) conversacion = null;
        dejarDePensar(); // voz y modelo no compiten por la CPU
      }
      enviarVoz(mensaje);
      widget.escuchando(escuchandoAhora, escuchandoAhora ? 'Te escucho…' : '');
      avatar.estado(escuchandoAhora ? 'escuchando' : 'reposo');
    },
    async alSilenciar(silencio) {
      await storage.setItem(`local:${CLAVE_SILENCIO}`, silencio);
      widget.silenciado(silencio);
      if (silencio) enviarVoz({ tipo: 'voz:callar' });
    },
    alInstalarModelo: abrirInstalador,
    alAutoservicio() {
      dejarDePensar();
      mostrarAutoservicio();
    },
    async alGrabar() {
      const grabando = !!(await storage.getItem<boolean>(CLAVE_GRABANDO));
      if (!grabando) {
        await borrarGrabacion();
        await storage.setItem(CLAVE_GRABANDO, true);
        widget.grabando(true, 0);
        widget.mostrarTexto(
          'Grabando. Navega el campus como siempre: entra a cada opción que un estudiante podría necesitar y vuelve a Inicio entre una y otra. Solo guardo el nombre de cada página y el texto de lo que pulsas.',
        );
        return;
      }
      await storage.setItem(CLAVE_GRABANDO, false);
      widget.grabando(false);
      const n = await exportarGrabacion();
      widget.mostrarTexto(
        n
          ? `Listo: guardé ${n} pasos en "minerva-grabacion.json" (carpeta Descargas). Envíalo para armar el mapa.`
          : 'No se grabó ningún paso, así que no descargué nada. Prueba de nuevo: pulsa Grabar y mira que el contador del botón suba al abrir cada página.',
      );
    },
  };
  widget = montarWidget(acciones);
  // Dos caras que se mueven igual: la del panel (botón para hablar) y la del botón flotante.
  const caras = [montarAvatar(widget.contenedorAvatar), montarAvatar(widget.contenedorAvatarBoton, 'minerva-boton')];
  const avatar: ReturnType<typeof montarAvatar> = {
    estado: (e) => caras.forEach((c) => c.estado(e)),
    boca: (n) => caras.forEach((c) => c.boca(n)),
  };
  // Si el modelo aún no está instalado, se ofrece instalarlo (Minerva funciona igual sin él).
  modeloListo().then((listo) => widget.mostrarInstalarModelo(!listo));
  widget.mostrarAutoservicio(opcionesDeAutoservicio().length > 0);
  // Botón de grabar: muestra si está grabando y cuántos pasos lleva.
  storage.getItem<boolean>(CLAVE_GRABANDO).then(async (g) => widget.grabando(!!g, g ? (await leerGrabacion()).length : 0));
  alCambiarGrabacion(async (pasos) => {
    if (await storage.getItem<boolean>(CLAVE_GRABANDO)) widget.grabando(true, pasos);
  });

  // ---- Voz: eventos que llegan del documento offscreen (vía background) ----
  let escuchandoAhora = false;
  function enviarVoz(mensaje: MensajeVoz) {
    browser.runtime.sendMessage(mensaje).catch(() => {});
  }
  storage.getItem<boolean>(`local:${CLAVE_SILENCIO}`).then((s) => widget.silenciado(!!s));

  browser.runtime.onMessage.addListener((mensaje: { tipo?: string; evento?: EventoVoz }) => {
    if (mensaje?.tipo !== 'voz:evento' || !mensaje.evento) return;
    const e = mensaje.evento;
    switch (e.tipo) {
      case 'voz:cargando':
        widget.escuchando(true, 'Cargando la voz (solo la primera vez)…');
        break;
      case 'voz:nivel':
        widget.nivelMicrofono(e.nivel);
        break;
      case 'voz:parcial':
        widget.textoParcial(e.texto);
        break;
      case 'voz:final':
        escuchandoAhora = false;
        widget.escuchando(false, '');
        avatar.estado('reposo');
        if (e.texto.trim()) {
          widget.textoParcial(e.texto);
          pedir(e.texto);
        } else {
          widget.mostrarTexto('No escuché nada. Prueba de nuevo o escribe tu pregunta.');
        }
        break;
      case 'voz:error':
        escuchandoAhora = false;
        avatar.estado('reposo');
        widget.escuchando(false, '');
        widget.mostrarTexto(e.permiso ? 'Necesito permiso para el micrófono. Te abrí una pestaña para darlo.' : `Problema con la voz: ${e.mensaje}`);
        break;
      case 'voz:boca':
        if (!escuchandoAhora) avatar.estado('hablando');
        avatar.boca(e.nivel);
        break;
      case 'voz:fin-habla':
        avatar.estado(escuchandoAhora ? 'escuchando' : 'reposo');
        break;
    }
  });

  // Si hay una guía en curso (venimos de otra página), lo mostramos.
  storage.getItem<string>(`local:${CLAVE_OBJETIVO}`).then((id) => {
    if (id && nodo(id)) {
      widget.abrir();
      widget.guiando(true);
      widget.mostrarTexto(`Seguimos hacia "${nodo(id)!.label}".`, `Ruta: ${nombresDeRuta(id).join(' › ')}`);
    }
  });

  // Avisos que mandan otros marcos (por ejemplo, el iframe dice "llegaste").
  // Varios marcos pueden avisar lo mismo a la vez: ignoramos repeticiones cercanas.
  let ultimoAviso = { texto: '', momento: 0 };
  storage.watch<{ texto: string; momento: number }>(`local:${CLAVE_AVISO}`, (aviso) => {
    if (!aviso) return;
    if (aviso.texto === ultimoAviso.texto && aviso.momento - ultimoAviso.momento < 3000) return;
    ultimoAviso = aviso;
    widget.abrir();
    widget.guiando(false);
    ofrecerPendiente(aviso.texto).then((ofrecido) => {
      if (ofrecido) return;
      widget.mostrarTexto(aviso.texto);
      decir(aviso.texto);
    });
    // Los ojos acompañan el aviso: alegría al llegar, tristeza si algo no se pudo.
    avatar.estado(aviso.texto.startsWith('¡Llegaste') ? 'feliz' : 'triste');
  });
}

/**
 * Herramienta de exploración: muestra en la consola una tabla con las opciones
 * clicables visibles de este marco. Con ella se ajusta el mapa al campus real.
 */
function listarOpcionesClicables() {
  const selector = 'a[href], button, [role="link"], [role="button"], [onclick]';
  const opciones = [...document.querySelectorAll<HTMLElement>(selector)]
    .filter((el) => el.offsetParent !== null && !el.closest('#minerva-raiz'))
    .map((el) => ({
      texto: (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' '),
      etiqueta: el.tagName.toLowerCase(),
      id: el.id || '(sin id)',
    }))
    .filter((o) => o.texto.length > 0);

  console.info(`[Minerva] ${opciones.length} opciones en`, window === window.top ? 'el marco principal' : `un iframe (${location.pathname})`);
  console.table(opciones);
}
