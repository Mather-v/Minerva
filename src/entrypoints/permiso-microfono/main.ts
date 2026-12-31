/**
 * La página invisible (offscreen) no puede mostrar la ventanita de permiso del
 * micrófono. Por eso, la primera vez, abrimos esta página visible: el
 * estudiante da permiso aquí y desde entonces la extensión puede escuchar.
 */
const estado = document.getElementById('estado')!;

document.getElementById('permitir')!.addEventListener('click', async () => {
  try {
    const microfono = await navigator.mediaDevices.getUserMedia({ audio: true });
    microfono.getTracks().forEach((t) => t.stop()); // solo queríamos el permiso
    estado.textContent = '¡Listo! Ya puedes cerrar esta pestaña y volver a hablarle a Minerva.';
    setTimeout(() => window.close(), 1500);
  } catch {
    estado.textContent =
      'No se concedió el permiso. Revisa el icono del candado en la barra de direcciones e inténtalo de nuevo.';
  }
});
