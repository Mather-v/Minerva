/**
 * Maqueta local del campus (imita Oracle PeopleSoft Fluid).
 *
 * Sirve para probar Minerva cuando el campus real no está disponible.
 * No usa datos reales: solo la ESTRUCTURA de menús de los 5 trámites.
 *
 * Imita tres rasgos de PeopleSoft que Minerva debe soportar:
 *  - URLs con /psp/ (portal) y /psc/ (contenido).
 *  - Página de inicio con recuadros (tiles) e ids internos en inglés.
 *  - Contenido dentro de un iframe (id "ptifrmtgtframe").
 *
 * Uso:  npm run campus   →   http://localhost:4000
 */
import http from 'node:http';

const PUERTO = 4000;
const BASE = '/psp/CAMPUS/EMPLOYEE/SA/c';
const BASE_CONTENIDO = '/psc/CAMPUS/EMPLOYEE/SA/c';
const INICIO = `${BASE}/NUI_FRAMEWORK.PT_LANDINGPAGE.GBL`;

// Recuadros de la página de inicio. "pagina" = componente PeopleSoft al que lleva.
const RECUADROS = [
  { texto: 'Centro del Alumno', pagina: 'SSR_STUDENT_CENTER.GBL' },
  { texto: 'Gestión de trámites', pagina: 'SA_TRAMITES.GBL' },
  { texto: 'Matrícula académica', pagina: 'SSR_ACADEMIC_ENRL.GBL' },
  { texto: 'Finanzas del estudiante', pagina: 'SSF_STUDENT_FIN.GBL' },
  { texto: 'Perfil', pagina: 'HCSC_PROFILE.GBL' },
  { texto: 'Biblioteca virtual', pagina: null }, // opción sin funcionalidad
];

// Páginas de contenido (dentro del iframe). Cada enlace lleva a otra página.
const PAGINAS = {
  'SSR_STUDENT_CENTER.GBL': {
    titulo: 'Centro del Alumno',
    enlaces: [
      { texto: 'Calificaciones', a: 'SSR_GRADES.GBL' },
      { texto: 'Horario de clases', a: 'SSR_SCHEDULE.GBL' },
    ],
  },
  'SSR_GRADES.GBL': {
    titulo: 'Calificaciones',
    enlaces: [
      { texto: 'Notas parciales', a: 'SSR_GRADES_PARTIAL.GBL' },
      { texto: 'Notas finales', a: 'SSR_GRADES_FINAL.GBL' },
    ],
  },
  'SA_TRAMITES.GBL': {
    titulo: 'Gestión de trámites',
    enlaces: [
      { texto: 'Certificados', a: 'SA_CERTIFICADOS.GBL' },
      { texto: 'Solicitudes académicas', a: 'SA_SOLICITUDES.GBL' },
    ],
  },
  'SA_CERTIFICADOS.GBL': {
    titulo: 'Certificados',
    enlaces: [
      { texto: 'Certificados de estudio', a: 'SA_CERT_ESTUDIO.GBL' },
      { texto: 'Certificado de notas', a: 'SA_CERT_NOTAS.GBL' },
      { texto: 'Paz y salvo', a: null }, // sin permiso
    ],
  },
  'SSR_ACADEMIC_ENRL.GBL': {
    titulo: 'Matrícula académica',
    enlaces: [
      { texto: 'Inscripción de materias', a: 'SSR_SSENRL_CART.GBL' },
      { texto: 'Retiro de materias', a: 'SSR_SSENRL_DROP.GBL' },
    ],
  },
  'SSF_STUDENT_FIN.GBL': {
    titulo: 'Finanzas del estudiante',
    enlaces: [
      { texto: 'Estado de cuenta', a: 'SSF_ACCOUNT.GBL' },
      { texto: 'Becas y descuentos', a: 'SSF_AID.GBL' },
    ],
  },
  'SSF_ACCOUNT.GBL': {
    titulo: 'Estado de cuenta',
    enlaces: [
      { texto: 'Pago de matrícula', a: 'SSF_PAYMENT.GBL' },
      { texto: 'Historial de pagos', a: 'SSF_HISTORY.GBL' },
    ],
  },
  'HCSC_PROFILE.GBL': {
    titulo: 'Perfil',
    enlaces: [
      { texto: 'Datos personales', a: 'HCSC_PERSONAL_DATA.GBL' },
      { texto: 'Cambiar contraseña', a: 'HCSC_PASSWORD.GBL' },
    ],
  },
};

// Páginas finales (objetivos) y otras hojas: solo muestran un título.
const TITULO_HOJA = {
  'SSR_GRADES_FINAL.GBL': 'Notas finales',
  'SSR_GRADES_PARTIAL.GBL': 'Notas parciales',
  'SSR_SCHEDULE.GBL': 'Horario de clases',
  'SA_CERT_ESTUDIO.GBL': 'Certificados de estudio',
  'SA_CERT_NOTAS.GBL': 'Certificado de notas',
  'SA_SOLICITUDES.GBL': 'Solicitudes académicas',
  'SSR_SSENRL_CART.GBL': 'Inscripción de materias',
  'SSR_SSENRL_DROP.GBL': 'Retiro de materias',
  'SSF_PAYMENT.GBL': 'Pago de matrícula',
  'SSF_HISTORY.GBL': 'Historial de pagos',
  'SSF_AID.GBL': 'Becas y descuentos',
  'HCSC_PERSONAL_DATA.GBL': 'Datos personales',
  'HCSC_PASSWORD.GBL': 'Cambiar contraseña',
};

const ESTILOS = `
  body { margin: 0; font: 15px/1.4 Arial, sans-serif; background: #f2f4f7; color: #222; }
  header { background: #1f4e79; color: #fff; padding: 12px 20px; display: flex; align-items: center; gap: 16px; }
  header a { color: #fff; }
  main { padding: 20px; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 16px; }
  .ps_grouplet { background: #fff; border-radius: 6px; padding: 24px 16px; min-height: 90px;
    box-shadow: 0 1px 3px rgba(0,0,0,.15); cursor: pointer; display: flex; align-items: flex-end; font-weight: bold; }
  .ps_grouplet.disabled { opacity: .5; cursor: not-allowed; }
  iframe#ptifrmtgtframe { width: 100%; height: calc(100vh - 60px); border: 0; background: #fff; }
  .PSHYPERLINK { display: block; margin: 10px 0; color: #0b5cad; }
  .PSHYPERLINK.disabled { color: #999; pointer-events: none; }
`;

const pagina = (titulo, cuerpo) => `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titulo}</title><style>${ESTILOS}</style></head><body>${cuerpo}</body></html>`;

const cabecera = (titulo) =>
  `<header><a id="PT_HOME" href="${INICIO}">Inicio</a><strong>${titulo}</strong></header>`;

function inicio() {
  const tiles = RECUADROS.map((r, i) =>
    r.pagina
      ? `<div class="ps_grouplet" id="PTNUI_LAND_REC_GROUPLET$${i}" role="link" tabindex="0"
           onclick="location.href='${BASE}/${r.pagina}'">${r.texto}</div>`
      : `<div class="ps_grouplet disabled" id="PTNUI_LAND_REC_GROUPLET$${i}" aria-disabled="true"
           title="Opción no disponible">${r.texto}</div>`,
  ).join('');
  return pagina(
    'Página de inicio del alumno',
    `${cabecera('Página de inicio del alumno')}<main><div class="tiles">${tiles}</div></main>`,
  );
}

// Página del portal (/psp/): cabecera + iframe con el contenido (/psc/).
function portal(componente) {
  const titulo = PAGINAS[componente]?.titulo ?? TITULO_HOJA[componente] ?? 'Página';
  return pagina(
    titulo,
    `${cabecera(titulo)}<iframe id="ptifrmtgtframe" name="TargetContent" title="${titulo}"
      src="${BASE_CONTENIDO}/${componente}"></iframe>`,
  );
}

// Contenido (/psc/): lo que se ve dentro del iframe.
function contenido(componente) {
  const datos = PAGINAS[componente];
  if (datos) {
    const enlaces = datos.enlaces.map((e, i) =>
      e.a
        ? `<a class="PSHYPERLINK" id="DERIVED_SSS_SCL_LINK$${i}" href="${BASE_CONTENIDO}/${e.a}">${e.texto}</a>`
        : `<a class="PSHYPERLINK disabled" id="DERIVED_SSS_SCL_LINK$${i}" aria-disabled="true">${e.texto} (sin permiso)</a>`,
    ).join('');
    return pagina(datos.titulo, `<main><h1>${datos.titulo}</h1>${enlaces}</main>`);
  }
  const titulo = TITULO_HOJA[componente] ?? 'Página no encontrada';
  return pagina(
    titulo,
    `<main><h1>${titulo}</h1><p>Esta es la página final del trámite (maqueta sin datos reales).</p></main>`,
  );
}

http
  .createServer((req, res) => {
    const ruta = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (ruta === '/') {
      res.writeHead(302, { Location: INICIO });
      return res.end();
    }
    let html = null;
    if (ruta === INICIO) html = inicio();
    else if (ruta.startsWith(`${BASE}/`)) html = portal(ruta.slice(BASE.length + 1));
    else if (ruta.startsWith(`${BASE_CONTENIDO}/`)) html = contenido(ruta.slice(BASE_CONTENIDO.length + 1));

    res.writeHead(html ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html ?? pagina('No encontrada', '<main>Página no encontrada</main>'));
  })
  .listen(PUERTO, () => {
    console.log(`Maqueta del campus lista en http://localhost:${PUERTO}`);
  });
