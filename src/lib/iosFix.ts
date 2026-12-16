// iPhone (app instalada): al cerrarse el teclado o la ruedita de fecha/hora,
// Safari a veces deja la pantalla "corrida" y las barras fijas (la de abajo y
// la franja de la hora) quedan en el medio. Forzamos a que recalcule.
export function installIOSViewportFix() {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!ios) return;
  let t: ReturnType<typeof setTimeout> | null = null;
  const reset = () => {
    if (t) clearTimeout(t);
    t = setTimeout(() => {
      const vv = window.visualViewport;
      // si quedó un desplazamiento del visor (teclado ya cerrado), lo devolvemos a su lugar
      if (!vv || vv.offsetTop > 0 || Math.abs(vv.height - window.innerHeight) < 2) window.scrollTo(window.scrollX, window.scrollY);
      document.documentElement.style.minHeight = '100.1%';
      requestAnimationFrame(() => (document.documentElement.style.minHeight = ''));
    }, 120);
  };
  document.addEventListener('focusout', reset, true);
  window.visualViewport?.addEventListener('resize', reset);
  window.addEventListener('orientationchange', reset);
  window.addEventListener('pageshow', reset);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && reset());
}
