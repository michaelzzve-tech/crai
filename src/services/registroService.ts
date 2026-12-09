import { LAPTOPS, nombreRecurso, type Modulo } from '../config/modulos';
import { repositorio, usaBaseDeDatos } from '../data';
import type { NuevoRegistro, Recurso, Registro } from '../types';
import { diaALas, diaDe, formatearDia, formatearHora } from '../utils/fechas';
import { revisarMantenimientoCubiculo } from './mantenimientoCubiculos';
import { generarId } from '../utils/id';
import { validarSerie, type Recurrencia } from './recurrencia';

/**
 * Reglas del negocio, iguales para todos los módulos (préstamo de laptops,
 * reserva de cubículos…). Los componentes llaman a estas funciones y nunca
 * hablan directamente con el almacenamiento.
 */

/** Minutos antes de la hora de fin en que se avisa que una reserva está por vencer. */
export const MINUTOS_AVISO = 10;

/** Evento del navegador que se emite tras registrar o finalizar, para refrescar las notificaciones. */
export const EVENTO_CAMBIO = 'biblioteca:cambio';
const avisarCambio = () => window.dispatchEvent(new Event(EVENTO_CAMBIO));

export function estaVencido(registro: Registro, ahora = new Date()): boolean {
  return !registro.finReal && !!registro.fin && new Date(registro.fin) <= ahora;
}

/** Activo y a MINUTOS_AVISO minutos o menos de su hora de fin (sin haberla pasado). */
export function estaPorVencer(registro: Registro, ahora = new Date()): boolean {
  if (registro.finReal || !registro.fin) return false;
  const restante = new Date(registro.fin).getTime() - ahora.getTime();
  return restante > 0 && restante <= MINUTOS_AVISO * 60_000;
}

/** Reserva hecha para más tarde (otra hora u otro día) que todavía no empieza. */
export function estaProgramado(registro: Registro, ahora = new Date()): boolean {
  return !registro.finReal && new Date(registro.inicio) > ahora;
}

/** Hora de fin de un registro para comparar choques; sin hora de fin, sigue en uso. */
const finPara = (r: Registro) => (r.fin ? new Date(r.fin) : new Date(8.64e15));

/**
 * Marca como en uso los recursos cuyas reservas programadas ya empezaron.
 * Se llama al cargar el módulo y cada minuto.
 */
export async function activarProgramados(modulo: Modulo, ahora = new Date()): Promise<void> {
  const [recursos, registros] = await Promise.all([
    repositorio.listarRecursos(modulo.tablaRecursos),
    repositorio.listarRegistros(modulo.tablaRegistros),
  ]);
  let cambio = false;
  for (const r of registros) {
    if (r.finReal || new Date(r.inicio) > ahora || finPara(r) <= ahora) continue;
    const recurso = recursos.find((x) => x.id === r.recursoId);
    if (recurso?.estado === 'disponible') {
      recurso.estado = 'ocupado';
      await repositorio.guardarRecurso(modulo.tablaRecursos, recurso);
      cambio = true;
    }
  }
  if (cambio) avisarCambio();
}

/** Crea los recursos del módulo (sus opciones del menú) que todavía no existan. */
export async function asegurarRecursos(modulo: Modulo): Promise<void> {
  const recursos = await repositorio.listarRecursos(modulo.tablaRecursos);
  const existentes = new Set(recursos.map((r) => r.id));
  // "numero" no se puede repetir; los nuevos van después del mayor ya guardado.
  let siguiente = Math.max(0, ...recursos.map((r) => r.numero)) + 1;
  for (const id of modulo.opciones) {
    if (!existentes.has(id)) {
      await repositorio.guardarRecurso(modulo.tablaRecursos, { id, numero: siguiente++, estado: 'disponible' });
    }
  }
}

export async function cambiarMantenimiento(modulo: Modulo, recurso: Recurso, enMantenimiento: boolean) {
  if (recurso.estado === 'ocupado') {
    throw new Error(`No se puede cambiar el estado: está en uso (${modulo.ocupado.toLowerCase()}).`);
  }
  await repositorio.guardarRecurso(modulo.tablaRecursos, {
    ...recurso,
    estado: enMantenimiento ? 'mantenimiento' : 'disponible',
  });
}

/** Fin que se usa para los choques: sin hora de fin (laptops), el préstamo ocupa la laptop hasta el final de su día. */
const finEstimado = (r: Registro) => (r.fin ? new Date(r.fin) : diaALas(diaDe(r.inicio), '23:59'));

/** Error de un registro que choca con otro del mismo recurso. */
class ChoqueDeHorario extends Error {}

/**
 * Falla si el recurso ya tiene otro registro sin terminar (de `existentes`) que se cruce con ese horario.
 * `excluirId` deja fuera el registro que se está editando.
 */
function revisarChoque(modulo: Modulo, existentes: Registro[], recursoId: string, inicio: Date, fin?: Date, excluirId?: string) {
  const hasta = fin ?? diaALas(diaDe(inicio), '23:59');
  const choque = existentes.find(
    (r) => r.recursoId === recursoId && r.id !== excluirId && !r.finReal && new Date(r.inicio) < hasta && inicio < finEstimado(r),
  );
  if (choque) {
    const nombre = `${modulo.recurso} ${nombreRecurso(recursoId)}`;
    throw new ChoqueDeHorario(choque.fin
      ? `${nombre} ya está reservado de ${formatearHora(choque.inicio)} a ${formatearHora(choque.fin)} el ${formatearDia(diaDe(choque.inicio))}.`
      : `${nombre} ya tiene un préstamo el ${formatearDia(diaDe(choque.inicio))} desde las ${formatearHora(choque.inicio)}`);
  }
}

/** Revisa los datos y arma el registro, sin guardarlo. `programado`: es para más tarde y aún no ocupa el recurso. */
/** `anterior`: la reserva que se modifica (conserva su id, serie y salida; puede quedar en su fecha aunque ya pasó). */
async function prepararRegistro(modulo: Modulo, datos: NuevoRegistro, recursos: Recurso[], existentes: Registro[], serieId?: string, anterior?: Registro) {
  const recurso = recursos.find((r) => r.id === datos.recursoId);
  if (!recurso) throw new Error(`Seleccione un ${modulo.recurso.toLowerCase()}.`);

  const dia = datos.fecha || diaDe();
  if (dia < diaDe() && dia !== (anterior && diaDe(anterior.inicio))) throw new Error('La fecha de la reserva no puede ser anterior a hoy.');
  const inicio = diaALas(dia, datos.horaInicio);
  const conFinLaptop = modulo.conPrestamoEnMasa && !!(datos.fechaFin || datos.horaFin);
  if (conFinLaptop && (!datos.fechaFin || !datos.horaFin)) {
    throw new Error('Indique la fecha y la hora de finalización, o deje ambas vacías.');
  }
  const fin = modulo.conHoraFin ? diaALas(dia, datos.horaFin)
    : conFinLaptop ? diaALas(datos.fechaFin!, datos.horaFin) : undefined;
  if (fin && !Number.isFinite(fin.getTime())) throw new Error('La fecha y hora de finalización no son válidas.');
  if (fin && fin <= inicio) {
    throw new Error('La hora de fin debe ser posterior a la hora de inicio.');
  }

  // Una reserva para más tarde no ocupa el recurso todavía: se marca en uso al llegar su hora.
  if (conFinLaptop && !anterior?.finReal && fin! <= new Date()) {
    throw new Error('La finalización automática debe ser posterior al momento actual.');
  }
  const programado = inicio > new Date();
  // Con hora de fin (cubículos), un recurso en uso solo impide la reserva si el horario choca
  // (lo revisa revisarChoque); un préstamo sin hora de fin necesita el recurso libre ahora.
  const mismoRecurso = anterior?.recursoId === recurso.id;
  if ((recurso.estado === 'mantenimiento' && !mismoRecurso) || (!mismoRecurso && !programado && !modulo.conHoraFin && recurso.estado !== 'disponible')) {
    throw new Error(`${modulo.recurso} ${nombreRecurso(recurso.id)} no está disponible.`);
  }
  if (modulo.id === 'cubiculos' && !anterior?.finReal) {
    revisarMantenimientoCubiculo(await repositorio.listarMantenimientosCubiculos(), recurso.id, inicio, fin ?? new Date(8.64e15));
  }
  const usuarios = modulo.conUsuarios ? Number(datos.usuarios) : undefined;
  if (usuarios !== undefined && (!Number.isInteger(usuarios) || usuarios < 1)) {
    throw new Error('La cantidad de usuarios debe ser un número entero mayor que 0.');
  }

  if (modulo.id === 'laptops' && datos.solicitadoPor != null && !datos.solicitadoPor.trim()) {
    throw new Error('Escriba el nombre del solicitante.');
  }
  if (!datos.motivo.trim()) throw new Error('Escriba el motivo de uso.');
  if (modulo.conFechaRegistro) {
    if (!datos.fechaRegistro) throw new Error('Indique la fecha de registro.');
    if (datos.fechaRegistro > diaDe()) throw new Error('La fecha de registro no puede ser posterior a hoy.');
  }

  if (!anterior?.finReal) revisarChoque(modulo, existentes, recurso.id, inicio, fin, anterior?.id);

  const registro: Registro = {
    ...anterior, // Al modificar: conserva serie y hora de salida
    id: anterior?.id ?? generarId(),
    recursoId: recurso.id,
    nombre: datos.nombre.trim(),
    ...(modulo.id === 'laptops' && datos.solicitadoPor !== undefined
      ? { solicitadoPor: datos.solicitadoPor?.trim() ?? (anterior?.solicitadoPor ? null : undefined) }
      : {}),
    genero: datos.genero,
    instituto: datos.instituto,
    condicion: datos.condicion,
    carrera: datos.carrera,
    semestre: datos.semestre,
    usuarios,
    motivo: datos.motivo.trim(),
    inicio: inicio.toISOString(),
    fin: fin?.toISOString(),
    ...(serieId ? { serieId } : {}),
    ...(modulo.conFechaRegistro ? { fechaRegistro: datos.fechaRegistro } : {}),
    creado: anterior?.creado ?? new Date().toISOString(),
  };
  return { registro, recurso, programado };
}

export async function registrar(modulo: Modulo, datos: NuevoRegistro): Promise<Registro> {
  const [recursos, existentes] = await Promise.all([
    repositorio.listarRecursos(modulo.tablaRecursos),
    repositorio.listarRegistros(modulo.tablaRegistros),
  ]);
  const { registro, recurso, programado } = await prepararRegistro(modulo, datos, recursos, existentes);
  await repositorio.guardarRegistro(modulo.tablaRegistros, registro);
  if (!programado) await repositorio.guardarRecurso(modulo.tablaRecursos, { ...recurso, estado: 'ocupado' });
  avisarCambio();
  return registro;
}

/**
 * Préstamo en masa: un préstamo por cada recurso de `ids` (por ejemplo, varias laptops), todos
 * con los mismos datos de la persona, fecha y hora. Se revisan todos antes de guardar: si
 * alguno no se puede, no se guarda ninguno y se dice cuál falló.
 */
export async function registrarEnMasa(modulo: Modulo, datos: NuevoRegistro, ids: string[]): Promise<Registro[]> {
  if (ids.length === 0) throw new Error(`Seleccione al menos un ${modulo.recurso.toLowerCase()}.`);
  const [recursos, existentes] = await Promise.all([
    repositorio.listarRecursos(modulo.tablaRecursos),
    repositorio.listarRegistros(modulo.tablaRegistros),
  ]);
  const nuevos = await Promise.all(ids.map(async (id) => {
    try {
      return await prepararRegistro(modulo, { ...datos, recursoId: id }, recursos, existentes);
    } catch (e) {
      throw new Error(`${modulo.recurso} ${nombreRecurso(id)}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }));
  for (const n of nuevos) {
    await repositorio.guardarRegistro(modulo.tablaRegistros, n.registro);
    if (!n.programado) await repositorio.guardarRecurso(modulo.tablaRecursos, { ...n.recurso, estado: 'ocupado' });
  }
  avisarCambio();
  return nuevos.map((n) => n.registro);
}

/**
 * Préstamos en masa que siguen activos o programados: los de una misma persona registrados
 * juntos (mismo nombre y misma hora de inicio exacta, como los crea registrarEnMasa).
 * Solo cuentan los grupos de 2 o más; cada grupo va ordenado por recurso.
 */
export function gruposEnMasa(registros: Registro[], modulo: Modulo): Registro[][] {
  const grupos = new Map<string, Registro[]>();
  for (const r of registros) {
    if (r.finReal) continue;
    const clave = `${r.nombre}|${new Date(r.inicio).getTime()}`;
    grupos.set(clave, [...(grupos.get(clave) ?? []), r]);
  }
  const orden = (r: Registro) => modulo.opciones.indexOf(r.recursoId);
  return [...grupos.values()]
    .filter((g) => g.length > 1)
    .map((g) => g.sort((a, b) => orden(a) - orden(b)))
    .sort((a, b) => a[0].inicio.localeCompare(b[0].inicio));
}

/**
 * Modifica a la vez todos los préstamos de un grupo en masa con los mismos datos (persona,
 * fecha, hora, motivo…); cada uno conserva su recurso. Se revisan todos antes de guardar.
 */
export async function modificarEnMasa(modulo: Modulo, grupo: Registro[], datos: NuevoRegistro): Promise<Registro[]> {
  const [recursos, existentes] = await Promise.all([
    repositorio.listarRecursos(modulo.tablaRecursos),
    repositorio.listarRegistros(modulo.tablaRegistros),
  ]);
  const nuevos = await Promise.all(grupo.map(async (anterior) => {
    try {
      return (await prepararRegistro(modulo, { ...datos, recursoId: anterior.recursoId }, recursos, existentes, undefined, anterior)).registro;
    } catch (e) {
      throw new Error(`${modulo.recurso} ${nombreRecurso(anterior.recursoId)}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }));
  for (const r of nuevos) await repositorio.guardarRegistro(modulo.tablaRegistros, r);
  for (const r of nuevos) await actualizarEstadoRecurso(modulo, r.recursoId);
  avisarCambio();
  return nuevos;
}

/** Cancela todos los préstamos de un grupo en masa: se borran (no cuentan en estadísticas) y sus recursos quedan disponibles. */
export async function cancelarEnMasa(modulo: Modulo, grupo: Registro[]) {
  for (const r of grupo) await repositorio.borrarRegistro(modulo.tablaRegistros, r.id);
  for (const r of grupo) await actualizarEstadoRecurso(modulo, r.recursoId);
  avisarCambio();
}

/** Finaliza (devuelve) todos los préstamos de un grupo en masa a la misma hora. */
export async function finalizarEnMasa(modulo: Modulo, grupo: Registro[], momento = new Date()) {
  for (const r of grupo) await finalizar(modulo, r, momento);
}

/**
 * Reserva (de cubículo) con préstamo de laptop: con los mismos datos de la persona, la
 * fecha y la hora de inicio se crea también el préstamo de `laptopId` en Laptops. Se revisan
 * los dos antes de guardar: si la laptop o el cubículo no se pueden, no se guarda ninguno.
 */
export async function registrarConLaptop(modulo: Modulo, datos: NuevoRegistro, laptopId: string): Promise<[Registro, Registro]> {
  if (!laptopId) throw new Error('Seleccione la laptop que se presta.');
  const [recursos, existentes, laptops, prestamos] = await Promise.all([
    repositorio.listarRecursos(modulo.tablaRecursos),
    repositorio.listarRegistros(modulo.tablaRegistros),
    repositorio.listarRecursos(LAPTOPS.tablaRecursos),
    repositorio.listarRegistros(LAPTOPS.tablaRegistros),
  ]);
  const reserva = await prepararRegistro(modulo, datos, recursos, existentes);
  const prestamo = await prepararRegistro(LAPTOPS, { ...datos, recursoId: laptopId, usuarios: '', horaFin: '', fechaRegistro: '' }, laptops, prestamos);
  await repositorio.guardarRegistro(modulo.tablaRegistros, reserva.registro);
  await repositorio.guardarRegistro(LAPTOPS.tablaRegistros, prestamo.registro);
  if (!reserva.programado) await repositorio.guardarRecurso(modulo.tablaRecursos, { ...reserva.recurso, estado: 'ocupado' });
  if (!prestamo.programado) await repositorio.guardarRecurso(LAPTOPS.tablaRecursos, { ...prestamo.recurso, estado: 'ocupado' });
  avisarCambio();
  return [reserva.registro, prestamo.registro];
}

/**
 * Reserva recurrente: el mismo registro en cada fecha de datos.fecha a `recurrencia.hasta` que caiga
 * en los días elegidos. Se revisan todas antes de guardar: si alguna fecha choca, no se crea ninguna
 * y se dice cuáles chocan.
 */
export async function registrarSerie(modulo: Modulo, datos: NuevoRegistro, recurrencia: Recurrencia): Promise<Registro[]> {
  const fechas = validarSerie(datos.fecha, recurrencia);
  const [recursos, existentes] = await Promise.all([
    repositorio.listarRecursos(modulo.tablaRecursos),
    repositorio.listarRegistros(modulo.tablaRegistros),
  ]);
  const serieId = generarId();
  const nuevas: Awaited<ReturnType<typeof prepararRegistro>>[] = [];
  const choques: string[] = [];
  for (const fecha of fechas) {
    try {
      nuevas.push(await prepararRegistro(modulo, { ...datos, fecha }, recursos, [...existentes, ...nuevas.map((n) => n.registro)], serieId));
    } catch (e) {
      if (!(e instanceof ChoqueDeHorario)) throw e; // Datos incompletos: el mismo error para todas
      choques.push(formatearDia(fecha));
    }
  }
  if (choques.length) {
    throw new Error(`No se creó la reserva recurrente: ${modulo.recurso} ${nombreRecurso(datos.recursoId)} ya está ocupado a esa hora el ${choques.join(', ')}.`);
  }
  for (const n of nuevas) await repositorio.guardarRegistro(modulo.tablaRegistros, n.registro);
  const ahora = nuevas.find((n) => !n.programado); // La primera fecha puede ser hoy y ya haber empezado
  if (ahora) await repositorio.guardarRecurso(modulo.tablaRecursos, { ...ahora.recurso, estado: 'ocupado' });
  avisarCambio();
  return nuevas.map((n) => n.registro);
}

export interface NuevoHorario {
  fecha: string; // "AAAA-MM-DD"
  horaInicio: string; // "HH:MM"
  horaFin: string; // "HH:MM"
  usuarios?: string; // Solo en módulos con "Cantidad de usuarios"
}

/**
 * Modifica todos los datos de una reserva (persona, cubículo, fecha, horario, motivo…) con las
 * mismas reglas que al crearla. El estado de los cubículos (el anterior y el nuevo) se actualiza.
 */
export async function modificarRegistro(modulo: Modulo, anterior: Registro, datos: NuevoRegistro): Promise<Registro> {
  const [recursos, existentes] = await Promise.all([
    repositorio.listarRecursos(modulo.tablaRecursos),
    repositorio.listarRegistros(modulo.tablaRegistros),
  ]);
  const { registro } = await prepararRegistro(modulo, datos, recursos, existentes, undefined, anterior);
  await repositorio.guardarRegistro(modulo.tablaRegistros, registro);
  await actualizarEstadoRecurso(modulo, anterior.recursoId);
  if (registro.recursoId !== anterior.recursoId) await actualizarEstadoRecurso(modulo, registro.recursoId);
  avisarCambio();
  return registro;
}

/**
 * Cambia la fecha, el horario y (si el módulo la pide) la cantidad de usuarios de una reserva sin terminar. Si pasa a ser para más
 * tarde, el cubículo se libera mientras tanto; si ya empezó, se marca en uso.
 */
export async function editarHorario(modulo: Modulo, registro: Registro, horario: NuevoHorario) {
  const { fecha, horaInicio, horaFin } = horario;
  const usuarios = modulo.conUsuarios ? Number(horario.usuarios) : registro.usuarios;
  if (modulo.conUsuarios && (!Number.isInteger(usuarios) || (usuarios ?? 0) < 1)) {
    throw new Error('La cantidad de usuarios debe ser un número entero mayor que 0.');
  }
  if (fecha < diaDe() && fecha !== diaDe(registro.inicio)) {
    throw new Error('La fecha de la reserva no puede ser anterior a hoy.');
  }
  const inicio = diaALas(fecha, horaInicio);
  const fin = diaALas(fecha, horaFin);
  if (fin <= inicio) throw new Error('La hora de fin debe ser posterior a la hora de inicio.');
  if (modulo.id === 'cubiculos') {
    revisarMantenimientoCubiculo(await repositorio.listarMantenimientosCubiculos(), registro.recursoId, inicio, fin);
  }
  revisarChoque(modulo, await repositorio.listarRegistros(modulo.tablaRegistros), registro.recursoId, inicio, fin, registro.id);

  await repositorio.guardarRegistro(modulo.tablaRegistros, { ...registro, inicio: inicio.toISOString(), fin: fin.toISOString(), usuarios });

  await actualizarEstadoRecurso(modulo, registro.recursoId);
  avisarCambio();
}

/** Marca el recurso en uso si alguno de sus registros sin terminar ya empezó; si no, disponible (salvo mantenimiento). */
async function actualizarEstadoRecurso(modulo: Modulo, recursoId: string) {
  const ahora = new Date();
  const [recursos, registros] = await Promise.all([
    repositorio.listarRecursos(modulo.tablaRecursos),
    repositorio.listarRegistros(modulo.tablaRegistros),
  ]);
  const recurso = recursos.find((r) => r.id === recursoId);
  if (recurso && recurso.estado !== 'mantenimiento') {
    const enUso = registros.some((r) => r.recursoId === recurso.id && !r.finReal && new Date(r.inicio) <= ahora);
    const estado = enUso ? 'ocupado' : 'disponible';
    if (recurso.estado !== estado) await repositorio.guardarRecurso(modulo.tablaRecursos, { ...recurso, estado });
  }
}

/**
 * Cancela una reserva en cualquier momento (programada, en curso o ya terminada): se borra
 * del sistema, así que no aparece en el historial ni cuenta en las estadísticas. Si estaba
 * en uso, el recurso queda disponible.
 */
export async function cancelarReserva(modulo: Modulo, registro: Registro) {
  await repositorio.borrarRegistro(modulo.tablaRegistros, registro.id);
  await actualizarEstadoRecurso(modulo, registro.recursoId);
  avisarCambio();
}

/**
 * Cancela esta reserva programada y las siguientes de su serie que todavía no empiezan;
 * las anteriores y las que ya empezaron quedan. Devuelve cuántas se cancelaron.
 */
export async function cancelarSerieDesde(modulo: Modulo, registro: Registro): Promise<number> {
  if (!estaProgramado(registro)) throw new Error('La reserva ya empezó; registre la salida.');
  const deLaSerie = registro.serieId
    ? (await repositorio.listarRegistros(modulo.tablaRegistros))
      .filter((r) => r.serieId === registro.serieId && r.inicio >= registro.inicio && estaProgramado(r))
    : [registro];
  for (const r of deLaSerie) await repositorio.borrarRegistro(modulo.tablaRegistros, r.id);
  avisarCambio();
  return deLaSerie.length;
}

/** Devuelve la laptop o libera el cubículo; la hora de fin real es la del momento. */
/** Guarda el momento exacto en que se devuelve o libera, sea antes o después de la hora de fin. */
export async function finalizar(modulo: Modulo, registro: Registro, momento = new Date()) {
  await repositorio.guardarRegistro(modulo.tablaRegistros, {
    ...registro,
    finReal: momento.toISOString(),
  });
  const recursos = await repositorio.listarRecursos(modulo.tablaRecursos);
  const recurso = recursos.find((r) => r.id === registro.recursoId);
  if (recurso) await actualizarEstadoRecurso(modulo, recurso.id);
  avisarCambio();
}

/** En modo local se recuperan también los vencimientos ocurridos con la página cerrada.
 * En Supabase lo hace Cron, con actualizaciones condicionales dentro de una transacción. */
export async function finalizarLaptopsProgramadas(ahora = new Date()): Promise<void> {
  if (usaBaseDeDatos) return;
  const registros = await repositorio.listarRegistros(LAPTOPS.tablaRegistros);
  const vencidos = registros.filter((r) => !r.finReal && r.fin && new Date(r.fin) <= ahora);
  for (const r of vencidos) {
    await repositorio.guardarRegistro(LAPTOPS.tablaRegistros, { ...r, finReal: r.fin });
  }
  for (const id of new Set(vencidos.map((r) => r.recursoId))) await actualizarEstadoRecurso(LAPTOPS, id);
  if (vencidos.length) avisarCambio();
}
