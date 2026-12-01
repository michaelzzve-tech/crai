import { useEffect, useState } from 'react';

/** La hora actual, actualizada cada `intervaloMs` (para tiempos que corren en pantalla). */
export function useAhora(intervaloMs = 30_000): Date {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const actualizar = () => setAhora(new Date());
    let id: ReturnType<typeof setTimeout>;
    const programar = () => {
      clearTimeout(id);
      actualizar();
      id = setTimeout(programar, intervaloMs - Date.now() % intervaloMs);
    };
    programar();
    document.addEventListener('visibilitychange', programar);
    // Evita mostrar un mantenimiento activo con la hora anterior al terminarlo.
    window.addEventListener('biblioteca:cambio', actualizar);
    return () => {
      clearTimeout(id);
      document.removeEventListener('visibilitychange', programar);
      window.removeEventListener('biblioteca:cambio', actualizar);
    };
  }, [intervaloMs]);
  return ahora;
}
