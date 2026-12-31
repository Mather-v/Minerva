/**
 * Prepara las librerías de voz para que funcionen dentro de una extensión MV3.
 * Se ejecuta solo tras "npm install" (postinstall). Genera, en public/:
 *
 * 1. vosk-worker.js: vosk-browser trae su Web Worker escondido en base64 y lo
 *    arranca desde una URL blob:, que las extensiones MV3 bloquean (CSP).
 *    Lo sacamos a un archivo normal que la extensión sí puede cargar.
 *
 * 3. piper/: piper_phonemize (eSpeak-ng compilado, con sus datos), que pasa el
 *    texto a fonemas para la voz natural (Piper). La librería lo busca por
 *    defecto en un CDN, y una extensión MV3 no puede cargar código de internet:
 *    lo copiamos dentro de la extensión. (onnxruntime-web lo copia el empaquetador.)
 *
 *    Además, ese worker (Emscripten + embind) arma funciones con "new Function",
 *    algo que la política de seguridad de las extensiones MV3 prohíbe: el
 *    worker fallaba en silencio y Minerva se quedaba en "Cargando la voz".
 *    Cambiamos esas tres funciones por versiones equivalentes sin eval.
 *
 * 2. mespeak/: meSpeak (eSpeak compilado a JavaScript) es un paquete antiguo
 *    en formato CommonJS que el empaquetador no logra procesar. Lo unimos en un
 *    solo script clásico (mespeak.js) más la voz en español y su configuración.
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);

// ---------- Vosk sin eval (CSP de MV3) ----------
/** Reemplaza la función "nombre" completa (hasta su llave de cierre) por "nueva". */
function reemplazarFuncion(codigo, nombre, nueva) {
  const inicio = codigo.indexOf(`function ${nombre}(`);
  if (inicio === -1) throw new Error(`No encontré ${nombre} en el worker de Vosk`);
  let nivel = 0;
  for (let i = codigo.indexOf('{', inicio); i < codigo.length; i++) {
    if (codigo[i] === '{') nivel++;
    else if (codigo[i] === '}' && --nivel === 0) return codigo.slice(0, inicio) + nueva + codigo.slice(i + 1);
  }
  throw new Error(`No encontré el final de ${nombre}`);
}

function sinEval(codigo) {
  codigo = reemplazarFuncion(
    codigo,
    'createNamedFunction',
    `function createNamedFunction(name,body){name=makeLegalFunctionName(name);var o={};o[name]=function(){"use strict";return body.apply(this,arguments)};return o[name]}`,
  );
  codigo = reemplazarFuncion(
    codigo,
    'craftInvokerFunction',
    `function craftInvokerFunction(humanName,argTypes,classType,cppInvokerFunc,cppTargetFunc){var argCount=argTypes.length;if(argCount<2){throwBindingError("argTypes array size mismatch! Must at least get return value and 'this' types!")}var isClassMethodFunc=argTypes[1]!==null&&classType!==null;var needsDestructorStack=false;for(var i=1;i<argTypes.length;++i){if(argTypes[i]!==null&&argTypes[i].destructorFunction===undefined){needsDestructorStack=true;break}}var returns=argTypes[0].name!=="void";var expected=argCount-2;var base=isClassMethodFunc?2:1;return function(){if(arguments.length!==expected){throwBindingError("function "+humanName+" called with "+arguments.length+" arguments, expected "+expected+" args!")}var destructors=needsDestructorStack?[]:null;var wired=[cppTargetFunc];var thisWired;if(isClassMethodFunc){thisWired=argTypes[1].toWireType(destructors,this);wired.push(thisWired)}for(var i=0;i<expected;++i){wired.push(argTypes[i+2].toWireType(destructors,arguments[i]))}var rv=cppInvokerFunc.apply(null,wired);if(needsDestructorStack){runDestructors(destructors)}else{for(var i=isClassMethodFunc?1:2;i<argTypes.length;++i){var param=i===1?thisWired:wired[i-2+base];if(argTypes[i].destructorFunction!==null){argTypes[i].destructorFunction(param)}}}if(returns){return argTypes[0].fromWireType(rv)}}}`,
  );
  codigo = reemplazarFuncion(
    codigo,
    '__emval_get_method_caller',
    `function __emval_get_method_caller(argCount,argTypes){var types=__emval_lookupTypes(argCount,argTypes);var retType=types[0];var invokerFunction=function(handle,name,destructors,args){var offset=0;var a=new Array(argCount-1);for(var i=0;i<argCount-1;++i){a[i]=types[i+1].readValueFromPointer(args+offset);offset+=types[i+1]["argPackAdvance"]}var rv=handle[name].apply(handle,a);for(var i=0;i<argCount-1;++i){if(types[i+1]["deleteObject"]){types[i+1].deleteObject(a[i])}}if(!retType.isVoid){return retType.toWireType(destructors,rv)}};return __emval_addMethodCaller(invokerFunction)}`,
  );
  if (/new Function\(|new_\(Function/.test(codigo)) throw new Error('El worker de Vosk aún usa new Function');
  return codigo;
}


// ---------- 1. Worker de Vosk ----------
const vosk = readFileSync(require.resolve('vosk-browser/dist/vosk.js'), 'utf8');
const marca = "createBase64WorkerFactory('";
const inicio = vosk.indexOf(marca);
if (inicio === -1) throw new Error('No encontré el worker dentro de vosk.js');
const base64 = vosk.slice(inicio + marca.length, vosk.indexOf("'", inicio + marca.length));
// Misma lógica que usa vosk.js: decodificar y quitar la primera línea (comentario).
const fuente = Buffer.from(base64, 'base64').toString('utf8');
mkdirSync('public', { recursive: true });
writeFileSync('public/vosk-worker.js', sinEval(fuente.substring(fuente.indexOf('\n', 10) + 1)));

// ---------- 2. meSpeak como script clásico ----------
const carpeta = dirname(require.resolve('mespeak/src/index.js'));
const espeak = readFileSync(join(carpeta, 'ESpeak.js'), 'utf8');
const indice = readFileSync(join(carpeta, 'index.js'), 'utf8');
const unido = `/* meSpeak (GPL) empaquetado para Minerva. Expone self.meSpeak */
(function () {
  var moduloESpeak = { exports: {} };
  (function (module) {
${espeak}
  })(moduloESpeak);
  var moduloMeSpeak = { exports: {} };
  (function (module, require) {
${indice}
  })(moduloMeSpeak, function () { return moduloESpeak.exports; });
  self.meSpeak = moduloMeSpeak.exports;
})();
`;
mkdirSync('public/mespeak', { recursive: true });
writeFileSync('public/mespeak/mespeak.js', unido);
copyFileSync(join(carpeta, 'mespeak_config.json'), 'public/mespeak/config.json');
copyFileSync(require.resolve('mespeak/voices/es-la.json'), 'public/mespeak/es-la.json');

// ---------- 3. Motor de Piper ----------
mkdirSync('public/piper', { recursive: true });
const fonemas = 'node_modules/@diffusionstudio/piper-wasm/build';
for (const nombre of ['piper_phonemize.wasm', 'piper_phonemize.data'])
  copyFileSync(join(fonemas, nombre), join('public/piper', nombre));

console.log('[Minerva] librerías de voz listas en public/ (vosk-worker.js, mespeak/ y piper/)');
