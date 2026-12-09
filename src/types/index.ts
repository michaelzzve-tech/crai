// Tipos compartidos por toda la aplicación. Sirven para todos los módulos
// (laptops, cubículos…): un recurso numerado y sus préstamos o reservas.

export type EstadoRecurso = 'disponible' | 'ocupado' | 'mantenimiento';

export interface Recurso {
  id: string; // Lo que se muestra en los menús: "1", "2"… o un nombre como "POD"
  numero: number; // Orden en las listas
  estado: EstadoRecurso;
  notas?: string;
}

/** Un préstamo de laptop o una reserva de cubículo. */
export interface Registro {
  id: string;
  recursoId: string;
  nombre: string;
  solicitadoPor?: string | null;
  genero?: string; // Vacío en registros anteriores a este campo
  instituto: string;
  condicion: string;
  carrera: string;
  semestre?: string; // Vacío en registros anteriores a este campo
  usuarios?: number; // Cantidad de usuarios (solo reservas de cubículos)
  motivo: string;
  inicio: string; // Hora de inicio, ISO 8601
  fin?: string; // Hora de fin prevista, ISO 8601 (cubículos o laptops con finalización automática)
  finReal?: string; // Cuándo se devolvió o liberó; vacío mientras está activo
  serieId?: string; // Igual en todas las fechas de una reserva recurrente (solo cubículos); vacío si es única
  fechaRegistro?: string; // "Fecha de registro": cuándo se pidió la reserva, "AAAA-MM-DD"; solo informativa (solo cubículos)
  creado?: string; // Cuándo se registró en el sistema, ISO 8601 (vacío en registros anteriores a este campo)
}

/** Datos del formulario, en el mismo orden en que se muestran. */
export interface NuevoRegistro {
  nombre: string;
  solicitadoPor?: string | null;
  genero: string;
  instituto: string;
  condicion: string;
  carrera: string;
  semestre: string;
  usuarios: string; // Vacío en módulos sin cantidad de usuarios
  recursoId: string;
  motivo: string;
  fecha: string; // Día de la reserva, "AAAA-MM-DD" (solo módulos con hora de fin; si no, hoy)
  horaInicio: string; // "HH:MM"
  fechaFin?: string; // Día de finalización automática de laptops, "AAAA-MM-DD"
  horaFin: string; // "HH:MM"; opcional en laptops
  fechaRegistro: string; // "AAAA-MM-DD"; solo en módulos con conFechaRegistro
}

/** Una reserva de una sala especial (Sala Javier, Loyola…). */
export interface ReservaSala {
  id: string;
  salaId: string; // Ver SALAS en src/config/salas.ts
  instituto: string;
  carrera: string;
  semestre: string;
  actividad: string;
  usuarios: number; // Total de usuarios
  solicitante: string; // "Solicitado por"
  profesor: string; // "Profesor(a)"
  inicio: string; // ISO 8601
  fin: string; // ISO 8601
  creada: string; // Cuándo se registró la reserva, ISO 8601
  fechaSolicitud?: string; // Día en que se pidió la sala, "AAAA-MM-DD"; solo informativo (vacío en reservas viejas)
  serieId?: string; // Igual en todas las fechas de una reserva recurrente; vacío si es única
  finReal?: string; // Hora real de salida, si se fueron antes de la hora de fin (ISO 8601)
}

/** Hasta cuándo se usa de verdad una reserva de sala: la salida registrada o, si no hay, la hora de fin. */
export const finDeSala = (r: ReservaSala): string => r.finReal ?? r.fin;

/**
 * Mantenimiento de una sala especial: desde `inicio` la sala no se puede reservar.
 * Sin `fin`, dura hasta que se marque disponible.
 */
export interface MantenimientoSala {
  id: string;
  salaId: string;
  inicio: string; // ISO 8601
  fin?: string; // ISO 8601; vacío mientras siga en mantenimiento
  nota?: string; // Motivo (opcional)
  creado: string; // Cuándo se registró, ISO 8601
}

/** Datos del formulario de reserva de sala. */
export interface NuevaReservaSala {
  salaId: string;
  instituto: string;
  carrera: string;
  semestre: string;
  fecha: string; // "Fecha de la reserva": día en que se usará la sala, "AAAA-MM-DD"
  fechaSolicitud: string; // "Fecha de solicitud": día en que se pidió la sala, "AAAA-MM-DD"; solo informativo
  horaInicio: string; // "HH:MM"
  horaFin: string; // "HH:MM"
  actividad: string;
  usuarios: string;
  solicitante: string;
  profesor: string;
}

/** Mantenimiento de un cubículo o del Podcast. */
export interface MantenimientoCubiculo extends Omit<MantenimientoSala, 'salaId'> {
  recursoId: string;
}
