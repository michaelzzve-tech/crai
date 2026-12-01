import { nombreRecurso, type Modulo } from '../config/modulos';
import { diaDe, horaActual } from '../utils/fechas';
import type { Registro } from '../types';
import { estaPorVencer, estaVencido } from './registroService';

export type TipoNotificacion = 'por-vencer' | 'vencido';

interface AvisoReserva {
  clave: string; // Única por registro y tipo, para recordar cuáles se leyeron
  tipo: TipoNotificacion;
  modulo: Modulo;
  registro: Registro;
  minutos: number; // Que faltan (por vencer) o que pasaron (vencido)
}

export type Notificacion = AvisoReserva | { tipo: 'llaves'; clave: string };

export function recordatorioLlaves(ahora: Date): Notificacion[] {
  const dia = diaDe(ahora);
  const hora = horaActual(ahora);
  if (new Date(dia).getUTCDay() !== 5 || hora < '17:30' || hora >= '19:00') return [];
  return [{ tipo: 'llaves', clave: `llaves:${dia}` }];
}

/** Avisos de los registros activos con hora de fin: por vencer y vencidos (estos primero). */
export function calcularNotificaciones(modulo: Modulo, registros: Registro[], ahora = new Date()): Notificacion[] {
  const lista: Notificacion[] = [];
  for (const registro of registros) {
    if (!registro.fin) continue;
    const diferencia = Math.round((new Date(registro.fin).getTime() - ahora.getTime()) / 60_000);
    if (estaVencido(registro, ahora)) {
      lista.push({ clave: `${registro.id}:vencido`, tipo: 'vencido', modulo, registro, minutos: Math.max(0, -diferencia) });
    } else if (estaPorVencer(registro, ahora)) {
      lista.push({ clave: `${registro.id}:por-vencer`, tipo: 'por-vencer', modulo, registro, minutos: Math.max(1, diferencia) });
    }
  }
  return lista.sort((a, b) => (a.tipo === b.tipo ? 0 : a.tipo === 'vencido' ? -1 : 1));
}

/** Título y detalle para mostrar una notificación. */
export function textoNotificacion(n: Notificacion): { titulo: string; detalle: string } {
  if (n.tipo === 'llaves') return { titulo: 'Salas especiales', detalle: 'Recuerda dejar las llaves de las Salas especiales en vigilancia' };
  const nombre = `${n.modulo.recurso} ${nombreRecurso(n.registro.recursoId)}`;
  if (n.tipo === 'vencido') {
    return {
      titulo: `${nombre}: reserva vencida`,
      detalle: `${n.registro.nombre} debía salir hace ${n.minutos} min.`,
    };
  }
  return {
    titulo: `${nombre}: faltan ${n.minutos} min`,
    detalle: `La reserva de ${n.registro.nombre} está por terminar.`,
  };
}
