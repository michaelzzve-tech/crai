import { sumarDias } from './fechas';

function habil(dia: string) {
  const semana = new Date(dia).getUTCDay();
  return semana >= 1 && semana <= 5;
}

/** El primer día hábil posterior al préstamo cuenta como día uno. */
export function vencimientoLibro(inicio: string) {
  let dia = inicio;
  let restantes = 15;
  while (restantes > 0) {
    dia = sumarDias(dia, 1);
    if (habil(dia)) restantes--;
  }
  return dia;
}

export function retrasoLibro(vencimiento: string, hasta: string) {
  let retraso = 0;
  for (let dia = vencimiento; dia < hasta;) {
    dia = sumarDias(dia, 1);
    if (habil(dia)) retraso++;
  }
  return retraso;
}
