import { CUBICULOS, LAPTOPS, nombreRecurso } from '../config/modulos';
import { ANIOS, CARRERA_POR_INSTITUTO, CARRERAS, CARRERAS_CFJO, CONDICIONES_LAPTOPS } from '../config/opciones';
import { SALAS } from '../config/salas';
import { repositorio } from '../data';
import type { Registro, ReservaSala } from '../types';
import { diaDe, formatearDia, minutosDelDia } from '../utils/fechas';

// Informe con el formato del reporte mensual del CRAI: beneficiarios por servicio
// (con el detalle por institución y condición) y cuadros comparativos mes a mes.

/** Rango de días (en hora de Caracas), ambos incluidos: "2026-10-01" a "2026-10-31". */
export interface Periodo {
  desde: string;
  hasta: string;
}

/** "Administración (38)", "estudio (78)". */
export interface Conteo {
  etiqueta: string;
  cantidad: number;
}

/** Estudiantes, Docentes… de una institución (en salas especiales, cada sala). */
export interface Grupo {
  titulo: string;
  cantidad: number;
  usuarias: number;
  usuarios: number;
  cursantes: Conteo[];
  motivos: Conteo[];
  usuariosCubiculos?: number; // Cubículos y salas: suma de la cantidad de usuarios
  minutos: number;
}

export interface BloqueInstitucion {
  nombre: string;
  cantidad: number;
  usuarias: number;
  usuarios: number;
  usuariosCubiculos?: number;
  minutos: number;
  grupos: Grupo[];
}

/** Un servicio del informe, con Podcast separado de los cubículos de estudio. */
export interface Servicio {
  tipo: 'cubiculos' | 'podcast' | 'laptops' | 'salas';
  titulo: string;
  unidad: string; // "reservas" o "solicitudes"
  totales: { etiqueta: string; valor: string }[];
  instituciones: BloqueInstitucion[];
}

/** Un cuadro comparativo: una fila por género o institución y una columna por mes. */
export interface Cuadro {
  titulo: string; // "Reservas de CUBÍCULOS DE ESTUDIO"
  grafica: string; // Título de su gráfica
  columna: string; // "GÉNERO" o "INSTITUCIÓN"
  meses: string[]; // "sep-25", "oct-25"…
  filas: { etiqueta: string; valores: number[] }[];
  horas: boolean; // true: los valores son minutos y se muestran como "H:MM"
}

export interface SeccionCuadros {
  titulo: string; // "POR GÉNERO"
  cuadros: Cuadro[];
}

/** Un mes de la tabla de horas de préstamo de laptops. */
export interface MesHoras {
  mes: string; // "Enero"
  prestamos: number;
  minutos: number; // Horas de préstamo del mes, en minutos
  acumulado: number; // Minutos sumados desde enero hasta este mes
}

/** Horas de préstamo de laptops de cada mes del año del informe, de enero al mes del período. */
export interface HorasLaptops {
  anio: string;
  meses: MesHoras[];
  // Horas de cada laptop prestada en el año: minutos de cada mes (en el orden de `meses`) y su total.
  porLaptop: { laptop: string; prestamos: number; minutos: number[]; total: number }[];
}

/**
 * Qué registros entran en el informe, además de las fechas. Una lista vacía o un
 * campo en blanco no filtra nada.
 */
export interface FiltroInforme {
  horaDesde: string; // "HH:MM": hora de inicio desde (incluida)
  horaHasta: string; // "HH:MM": hora de inicio hasta (incluida)
  instituciones: string[]; // De OPCIONES_FILTRO.instituciones
  carreras: string[]; // De OPCIONES_FILTRO.carreras
  anios: string[]; // "1"…"6" (años de ITJO)
  horasMin: string; // Duración mínima en horas ("1.5")
  horasMax: string; // Duración máxima en horas
}

export const SIN_FILTRO: FiltroInforme = {
  horaDesde: '', horaHasta: '', instituciones: [], carreras: [], anios: [], horasMin: '', horasMax: '',
};

export interface Informe {
  periodo: Periodo;
  filtros: { etiqueta: string; valor: string }[]; // Filtros activos, para la portada

  titulo: string; // "SEPTIEMBRE, 2026" o "01/09/2026 al 15/09/2026"
  servicios: Servicio[];
  horasLaptops: HorasLaptops;
  comparativos: SeccionCuadros[];
  detallePrestamos: Registro[]; // Cada préstamo del período, del más antiguo al más reciente
  detalleReservas: Registro[]; // Reservas de cubículos, sin Podcast
  detallePodcast: Registro[]; // Reservas de la sala Podcast
  detalleSalas: ReservaSala[]; // Cada reserva de sala especial del período, igual
}

/** Colores de las líneas de las gráficas, siempre en este orden (validados para daltonismo; la leyenda nombra cada línea). */
export const COLORES_SERIES = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4'];

/** Cuántos meses muestran los cuadros comparativos (hasta el mes del período). */
const MESES_COMPARATIVOS = 13;

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_LARGOS = [
  'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
  'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE',
];

/** Nombre de cada condición en plural, en el orden del reporte. */
const GRUPOS: Record<string, string> = {
  Estudiante: 'Estudiantes',
  Docente: 'Docentes',
  Psicólogo: 'Psicólogos',
  DTI: 'DTI',
  Otro: 'Otros',
};

const INSTITUCIONES = ['ITJO', 'IUJO', 'CFJO'];
const GENEROS = ['Femenino', 'Masculino', 'No aplica']; // Orden de los cuadros del reporte
const OTROS = 'OTROS';
const OTROS_DTI = 'OTROS (DTI)';

/** Opciones que ofrece cada filtro, en el orden del reporte. */
export const OPCIONES_FILTRO = {
  instituciones: [...INSTITUCIONES, OTROS, OTROS_DTI],
  carreras: [...CARRERAS, ...CARRERAS_CFJO],
  anios: ANIOS,
};

/** Del primer día del mes actual a hoy. */
export function periodoDelMes(hoy = new Date()): Periodo {
  const dia = diaDe(hoy);
  return { desde: `${dia.slice(0, 8)}01`, hasta: dia };
}

/** Un mes completo: "2026-09" → del 01/09 al 30/09. */
export function periodoDeMes(mes: string): Periodo {
  const [a, m] = mes.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { desde: `${mes}-01`, hasta: `${mes}-${String(ultimo).padStart(2, '0')}` };
}

/** 7 → "07", como los números del reporte. */
export const dosCifras = (n: number) => String(n).padStart(2, '0');

/** 498 → "08 horas, 18 minutos". */
export const horasYMinutos = (minutos: number) =>
  `${dosCifras(Math.floor(minutos / 60))} horas, ${dosCifras(minutos % 60)} minutos`;

/** 498 → "8:18", para los cuadros. */
export const horasCortas = (minutos: number) => `${Math.floor(minutos / 60)}:${dosCifras(minutos % 60)}`;

const minutosEntre = (inicio: string, fin: string) =>
  Math.max(0, Math.round((new Date(fin).getTime() - new Date(inicio).getTime()) / 60_000));

/** Laptops: de la hora de inicio a la devolución (0 si aún no se devuelve). */
const usoLaptop = (r: Registro) => (r.finReal ? minutosEntre(r.inicio, r.finReal) : 0);
/** Cubículos: hasta la salida real; si sigue activa, hasta la hora de fin. */
const usoCubiculo = (r: Registro) => {
  const fin = r.finReal ?? r.fin;
  return fin ? minutosEntre(r.inicio, fin) : 0;
};

/** Salas: de la hora de inicio a la salida registrada o, si no hay, a la hora de fin. */
const usoSala = (r: ReservaSala) => minutosEntre(r.inicio, r.finReal ?? r.fin);

function enPeriodo<T extends { inicio: string }>(registros: T[], { desde, hasta }: Periodo): T[] {
  return registros.filter((r) => {
    const dia = diaDe(r.inicio);
    return dia >= desde && dia <= hasta;
  });
}

/** DTI va aparte, como en el reporte; la institución "Otro" se agrupa en OTROS. */
const institucionDe = (r: Registro) => (r.condicion === 'DTI' ? OTROS_DTI : r.instituto === 'Otro' ? OTROS : r.instituto);

/** "Año 3" para ITJO; la carrera para los demás; nada si no aplica. */
function cursante(r: { instituto: string; carrera: string }): string {
  if (!r.carrera || r.carrera === 'No aplica') return '';
  const campo = CARRERA_POR_INSTITUTO[r.instituto];
  return campo?.tipo === 'menu' && campo.opciones.every((o) => /^\d+$/.test(o)) ? `Año ${r.carrera}` : r.carrera;
}

function contar<T>(registros: T[], clave: (r: T) => string): Conteo[] {
  const conteo = new Map<string, number>();
  for (const r of registros) {
    const k = clave(r);
    if (k) conteo.set(k, (conteo.get(k) ?? 0) + 1);
  }
  return [...conteo.entries()]
    .map(([etiqueta, cantidad]) => ({ etiqueta, cantidad }))
    .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es', { numeric: true }));
}

const sumar = <T>(registros: T[], valor: (r: T) => number) => registros.reduce((t, r) => t + valor(r), 0);
const deGenero = (registros: Registro[], genero: string) => registros.filter((r) => r.genero === genero).length;

function servicio(
  tipo: Servicio['tipo'],
  titulo: string,
  unidad: string,
  registros: Registro[],
  minutos: (r: Registro) => number,
  conUsuarios: boolean,
): Servicio {
  const usuariosCubiculos = (lista: Registro[]) => (conUsuarios ? sumar(lista, (r) => r.usuarios ?? 0) : undefined);
  const porCondicion = (c: string) => registros.filter((r) => r.condicion === c).length;
  const total = sumar(registros, minutos);
  const Unidad = unidad[0].toUpperCase() + unidad.slice(1);

  const totales = conUsuarios
    ? [
        { etiqueta: `Total de ${unidad} realizadas`, valor: dosCifras(registros.length) },
        { etiqueta: `Total de usuarios en ${RECURSOS[tipo]}`, valor: dosCifras(usuariosCubiculos(registros) ?? 0) },
        { etiqueta: `Total de ${unidad} por estudiantes`, valor: dosCifras(porCondicion('Estudiante')) },
        { etiqueta: `Total de ${unidad} por docentes`, valor: dosCifras(porCondicion('Docente')) },
      ]
    : [
        { etiqueta: `Total ${unidad} realizadas`, valor: dosCifras(registros.length) },
        { etiqueta: `${Unidad} por estudiantes`, valor: dosCifras(porCondicion('Estudiante')) },
        { etiqueta: `${Unidad} por docentes`, valor: dosCifras(porCondicion('Docente')) },
      ];
  totales.push(
    { etiqueta: `${conUsuarios ? `Total de ${unidad}` : Unidad} por otros`,
      valor: dosCifras(registros.length - porCondicion('Estudiante') - porCondicion('Docente')) },
    { etiqueta: 'Total de usuarias', valor: dosCifras(deGenero(registros, 'Femenino')) },
    { etiqueta: 'Total de usuarios', valor: dosCifras(deGenero(registros, 'Masculino')) },
    // Género "No aplica": solo aparece si hay alguno, para que los totales cuadren.
    ...(deGenero(registros, 'No aplica') > 0
      ? [{ etiqueta: 'Género no aplica', valor: dosCifras(deGenero(registros, 'No aplica')) }]
      : []),
    { etiqueta: conUsuarios ? 'Tiempo total de uso general' : 'Tiempo total de horas de uso',
      valor: `${Math.floor(total / 60)} horas con ${dosCifras(total % 60)} minutos` },
  );

  const presentes = new Set(registros.map(institucionDe));
  const nombres = [...INSTITUCIONES, ...[OTROS, OTROS_DTI].filter((n) => presentes.has(n)),
    ...[...presentes].filter((n) => ![...INSTITUCIONES, OTROS, OTROS_DTI].includes(n))];
  const instituciones = nombres.map((nombre): BloqueInstitucion => {
    const lista = registros.filter((r) => institucionDe(r) === nombre);
    // En OTROS (DTI) todos son de DTI: no hace falta separarlos por condición.
    const condiciones = nombre === OTROS_DTI ? [] : [...CONDICIONES_LAPTOPS, ...new Set(lista.map((r) => r.condicion))];
    const grupos = [...new Set(condiciones)]
      .map((c) => ({ c, deCondicion: lista.filter((r) => r.condicion === c) }))
      .filter(({ deCondicion }) => deCondicion.length > 0)
      .map(({ c, deCondicion }) => ({
        titulo: GRUPOS[c] ?? c,
        cantidad: deCondicion.length,
        usuarias: deGenero(deCondicion, 'Femenino'),
        usuarios: deGenero(deCondicion, 'Masculino'),
        cursantes: contar(deCondicion, cursante),
        motivos: contar(deCondicion, (r) => r.motivo),
        usuariosCubiculos: usuariosCubiculos(deCondicion),
        minutos: sumar(deCondicion, minutos),
      }));
    return {
      nombre,
      cantidad: lista.length,
      usuarias: deGenero(lista, 'Femenino'),
      usuarios: deGenero(lista, 'Masculino'),
      usuariosCubiculos: usuariosCubiculos(lista),
      minutos: sumar(lista, minutos),
      grupos,
    };
  });

  return { tipo, titulo, unidad, totales, instituciones };
}

/**
 * Salas especiales, con la misma forma que los otros servicios. No piden género ni
 * condición: el detalle de cada institución se separa por sala, y en vez de motivos
 * de uso se cuentan las actividades.
 */
function servicioSalas(reservas: ReservaSala[]): Servicio {
  const total = sumar(reservas, usoSala);
  const usuarios = (lista: ReservaSala[]) => sumar(lista, (r) => r.usuarios);
  const totales = [
    { etiqueta: 'Total de reservas realizadas', valor: dosCifras(reservas.length) },
    { etiqueta: 'Total de usuarios en salas', valor: dosCifras(usuarios(reservas)) },
    ...SALAS.map((s) => ({ etiqueta: `Reservas de ${s.nombre}`, valor: dosCifras(reservas.filter((r) => r.salaId === s.id).length) })),
    { etiqueta: 'Tiempo total de uso general', valor: `${Math.floor(total / 60)} horas con ${dosCifras(total % 60)} minutos` },
  ];
  const institucion = (r: ReservaSala) => (INSTITUCIONES.includes(r.instituto) ? r.instituto : OTROS);
  const presentes = new Set(reservas.map(institucion));
  const nombres = [...INSTITUCIONES, ...(presentes.has(OTROS) ? [OTROS] : [])];
  const instituciones = nombres.map((nombre): BloqueInstitucion => {
    const lista = reservas.filter((r) => institucion(r) === nombre);
    const grupos = SALAS
      .map((s) => ({ s, deSala: lista.filter((r) => r.salaId === s.id) }))
      .filter(({ deSala }) => deSala.length > 0)
      .map(({ s, deSala }): Grupo => ({
        titulo: s.nombre,
        cantidad: deSala.length,
        usuarias: 0,
        usuarios: 0,
        cursantes: contar(deSala, cursante),
        motivos: contar(deSala, (r) => r.actividad),
        usuariosCubiculos: usuarios(deSala),
        minutos: sumar(deSala, usoSala),
      }));
    return { nombre, cantidad: lista.length, usuarias: 0, usuarios: 0, usuariosCubiculos: usuarios(lista), minutos: sumar(lista, usoSala), grupos };
  });
  return { tipo: 'salas', titulo: 'Salas Especiales', unidad: 'reservas', totales, instituciones };
}

/** Los meses de los cuadros: "2025-09"… "2026-09". */
function mesesHasta(hasta: string): string[] {
  const [a, m] = hasta.split('-').map(Number);
  return Array.from({ length: MESES_COMPARATIVOS }, (_, i) => {
    const total = a * 12 + (m - 1) - (MESES_COMPARATIVOS - 1 - i);
    return `${Math.floor(total / 12)}-${dosCifras((total % 12) + 1)}`;
  });
}

/** "2025-09" → "sep-25". */
const etiquetaMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]}-${mes.slice(2, 4)}`;

function cuadro<T extends { inicio: string }>(
  titulo: string,
  grafica: string,
  columna: string,
  meses: string[],
  registros: T[],
  filas: string[],
  claveFila: (r: T) => string,
  valor: (r: T) => number = () => 1,
  horas = false,
): Cuadro {
  const valores = filas.map(() => meses.map(() => 0));
  for (const r of registros) {
    const fila = filas.indexOf(claveFila(r));
    const mes = meses.indexOf(diaDe(r.inicio).slice(0, 7));
    if (fila >= 0 && mes >= 0) valores[fila][mes] += valor(r);
  }
  return {
    titulo, grafica, columna, horas,
    meses: meses.map(etiquetaMes),
    filas: filas.map((etiqueta, i) => ({ etiqueta, valores: valores[i] })),
  };
}

function comparativos(prestamos: Registro[], todasReservas: Registro[], salas: ReservaSala[], hasta: string): SeccionCuadros[] {
  const meses = mesesHasta(hasta);
  const reservas = todasReservas.filter((r) => r.recursoId !== 'POD');
  const podcast = todasReservas.filter((r) => r.recursoId === 'POD');
  const institucion = (r: Registro) => (INSTITUCIONES.includes(r.instituto) && r.condicion !== 'DTI' ? r.instituto : OTROS);
  const institucionSala = (r: ReservaSala) => (INSTITUCIONES.includes(r.instituto) ? r.instituto : OTROS);
  const nombreSala = (r: ReservaSala) => SALAS.find((s) => s.id === r.salaId)?.nombre ?? '';
  const filasInstitucion = [...INSTITUCIONES, OTROS];
  return [
    {
      titulo: 'POR GÉNERO',
      cuadros: [
        cuadro('Reservas de CUBÍCULOS DE ESTUDIO', 'Reservas de cubículos de estudio por género', 'GÉNERO', meses, reservas, GENEROS, (r) => r.genero ?? ''),
        cuadro('Reservas de SALA PODCAST', 'Reservas de sala Podcast por género', 'GÉNERO', meses, podcast, GENEROS, (r) => r.genero ?? ''),
        cuadro('Solicitudes de LAPTOPS', 'Solicitud de laptops por género', 'GÉNERO', meses, prestamos, GENEROS, (r) => r.genero ?? ''),
      ],
    },
    {
      titulo: 'POR INSTITUCIÓN',
      cuadros: [
        cuadro('Reservas de CUBÍCULOS DE ESTUDIO', 'Reserva de cubículos de estudio por institución', 'INSTITUCIÓN', meses, reservas, filasInstitucion, institucion),
        cuadro('Reservas de SALA PODCAST', 'Reserva de sala Podcast por institución', 'INSTITUCIÓN', meses, podcast, filasInstitucion, institucion),
        cuadro('Solicitudes de LAPTOPS', 'Solicitud de laptops por institución', 'INSTITUCIÓN', meses, prestamos, filasInstitucion, institucion),
        cuadro('Reservas de SALAS ESPECIALES', 'Reserva de salas especiales por institución', 'INSTITUCIÓN', meses, salas, filasInstitucion, institucionSala),
      ],
    },
    {
      titulo: 'TOTAL USUARIOS DE CUBÍCULOS DE ESTUDIO Y PODCAST',
      cuadros: [
        cuadro('Usuarios en CUBÍCULOS DE ESTUDIO', 'Usuarios de cubículos de estudio por institución', 'INSTITUCIÓN', meses, reservas,
          filasInstitucion, institucion, (r) => r.usuarios ?? 0),
        cuadro('Usuarios en SALA PODCAST', 'Usuarios de sala Podcast por institución', 'INSTITUCIÓN', meses, podcast,
          filasInstitucion, institucion, (r) => r.usuarios ?? 0),
      ],
    },
    {
      titulo: 'HORAS DE USO DE CUBÍCULOS DE ESTUDIO Y PODCAST',
      cuadros: [
        cuadro('Horas de uso CUBÍCULOS DE ESTUDIO', 'Horas de uso de cubículos de estudio', 'INSTITUCIÓN', meses, reservas,
          filasInstitucion, institucion, usoCubiculo, true),
        cuadro('Horas de uso SALA PODCAST', 'Horas de uso de sala Podcast', 'INSTITUCIÓN', meses, podcast,
          filasInstitucion, institucion, usoCubiculo, true),
      ],
    },
    {
      titulo: 'HORAS DE USO DE LAPTOPS POR INSTITUCIÓN',
      cuadros: [
        cuadro('Horas de uso LAPTOPS', 'Horas de uso de laptops por institución', 'INSTITUCIÓN', meses, prestamos,
          filasInstitucion, institucion, usoLaptop, true),
      ],
    },
    {
      titulo: 'RESERVAS POR SALA ESPECIAL',
      cuadros: [
        cuadro('Reservas por SALA ESPECIAL', 'Reservas de cada sala especial', 'SALA', meses, salas,
          SALAS.map((s) => s.nombre), nombreSala),
      ],
    },
    {
      titulo: 'TOTAL USUARIOS DE SALAS ESPECIALES',
      cuadros: [
        cuadro('Usuarios en SALAS ESPECIALES', 'Usuarios de salas especiales por institución', 'INSTITUCIÓN', meses, salas,
          filasInstitucion, institucionSala, (r) => r.usuarios),
      ],
    },
    {
      titulo: 'HORAS DE USO DE SALAS ESPECIALES',
      cuadros: [
        cuadro('Horas de uso SALAS ESPECIALES', 'Horas de uso de salas especiales por institución', 'INSTITUCIÓN', meses, salas,
          filasInstitucion, institucionSala, usoSala, true),
      ],
    },
  ];
}

/**
 * Suma las horas de préstamo de laptops (de la salida a la devolución) de cada mes del año,
 * de enero al mes en que termina el período, y las va acumulando.
 */
function horasLaptopsPorMes(prestamos: Registro[], hasta: string): HorasLaptops {
  const anio = hasta.slice(0, 4);
  const ultimo = Number(hasta.slice(5, 7));
  let acumulado = 0;
  const meses = Array.from({ length: ultimo }, (_, i) => {
    const clave = `${anio}-${dosCifras(i + 1)}`;
    const delMes = prestamos.filter((r) => diaDe(r.inicio).startsWith(clave));
    const minutos = delMes.reduce((t, r) => t + usoLaptop(r), 0);
    acumulado += minutos;
    const nombre = MESES_LARGOS[i];
    return { mes: nombre[0] + nombre.slice(1).toLowerCase(), prestamos: delMes.length, minutos, acumulado };
  });
  // Por laptop: solo las que se prestaron en el año, en el orden del menú de laptops.
  const delAnio = prestamos.filter((r) => diaDe(r.inicio).slice(0, 7) >= `${anio}-01` && diaDe(r.inicio).slice(0, 7) <= `${anio}-${dosCifras(ultimo)}`);
  const orden = (id: string) => { const i = LAPTOPS.opciones.indexOf(id); return i < 0 ? Infinity : i; };
  const ids = [...new Set(delAnio.map((r) => r.recursoId))].sort((a, b) => orden(a) - orden(b) || a.localeCompare(b));
  const porLaptop = ids.map((id) => {
    const suyos = delAnio.filter((r) => r.recursoId === id);
    const minutos = meses.map((_, i) => suyos
      .filter((r) => Number(diaDe(r.inicio).slice(5, 7)) === i + 1)
      .reduce((t, r) => t + usoLaptop(r), 0));
    return { laptop: nombreRecurso(id), prestamos: suyos.length, minutos, total: minutos.reduce((a, b) => a + b, 0) };
  });
  return { anio, meses, porLaptop };
}

/** "13:30" → "1:30 p. m." */
function hora12(hora: string): string {
  const [h, m] = hora.split(':').map(Number);
  return `${h % 12 || 12}:${dosCifras(m)} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/** 1.5 → "1,5 horas"; 1 → "1 hora". */
const textoHoras = (horas: string) => `${horas.replace('.', ',')} ${Number(horas) === 1 ? 'hora' : 'horas'}`;

/** Los filtros activos en palabras, para la portada del informe y del PDF. */
export function describirFiltro(f: FiltroInforme): { etiqueta: string; valor: string }[] {
  const lineas: { etiqueta: string; valor: string }[] = [];
  if (f.horaDesde || f.horaHasta) {
    lineas.push({ etiqueta: 'Horario', valor: f.horaDesde && f.horaHasta
      ? `de ${hora12(f.horaDesde)} a ${hora12(f.horaHasta)}`
      : f.horaDesde ? `desde las ${hora12(f.horaDesde)}` : `hasta las ${hora12(f.horaHasta)}` });
  }
  if (f.instituciones.length) lineas.push({ etiqueta: 'Instituciones', valor: f.instituciones.join(', ') });
  if (f.carreras.length) lineas.push({ etiqueta: 'Carreras', valor: f.carreras.join(', ') });
  if (f.anios.length) lineas.push({ etiqueta: 'Años (ITJO)', valor: f.anios.map((a) => `Año ${a}`).join(', ') });
  if (f.horasMin || f.horasMax) {
    lineas.push({ etiqueta: 'Duración', valor: f.horasMin && f.horasMax
      ? `de ${textoHoras(f.horasMin)} a ${textoHoras(f.horasMax)}`
      : f.horasMin ? `desde ${textoHoras(f.horasMin)}` : `hasta ${textoHoras(f.horasMax)}` });
  }
  return lineas;
}

/** Deja solo los registros que cumplen el filtro (la institución y la duración se calculan según el servicio). */
function filtrar<T extends { inicio: string; instituto: string; carrera: string }>(
  registros: T[],
  f: FiltroInforme,
  institucion: (r: T) => string,
  minutos: (r: T) => number,
): T[] {
  const aMinutos = (hora: string) => { const [h, m] = hora.split(':').map(Number); return h * 60 + m; };
  const desde = f.horaDesde ? aMinutos(f.horaDesde) : 0;
  const hasta = f.horaHasta ? aMinutos(f.horaHasta) : 24 * 60;
  const cursantes = new Set([...f.carreras, ...f.anios.map((a) => `Año ${a}`)]);
  const min = f.horasMin ? Number(f.horasMin) * 60 : 0;
  const max = f.horasMax ? Number(f.horasMax) * 60 : Infinity;
  return registros.filter((r) => {
    const hora = minutosDelDia(r.inicio);
    if (hora < desde || hora > hasta) return false;
    if (f.instituciones.length && !f.instituciones.includes(institucion(r))) return false;
    if (cursantes.size && !cursantes.has(cursante(r))) return false;
    const uso = minutos(r);
    return uso >= min && uso <= max;
  });
}

/** "SEPTIEMBRE, 2026" si el período es un mes completo; si no, "01/09/2026 al 15/09/2026". */
function tituloPeriodo(periodo: Periodo): string {
  const mes = periodo.desde.slice(0, 7);
  const completo = periodoDeMes(mes);
  return periodo.desde === completo.desde && periodo.hasta === completo.hasta
    ? `${MESES_LARGOS[Number(mes.slice(5, 7)) - 1]}, ${mes.slice(0, 4)}`
    : `${formatearDia(periodo.desde)} al ${formatearDia(periodo.hasta)}`;
}

/** Arma el informe del período con el formato del reporte mensual. */
export async function generarInforme(periodo: Periodo, filtro: FiltroInforme = SIN_FILTRO): Promise<Informe> {
  const [todosPrestamos, todasReservas, todasSalas] = await Promise.all([
    repositorio.listarRegistros(LAPTOPS.tablaRegistros),
    repositorio.listarRegistros(CUBICULOS.tablaRegistros),
    repositorio.listarReservasSalas(),
  ]);
  // El filtro se aplica a todo, también a los cuadros comparativos y a las horas del año.
  const institucionSala = (r: ReservaSala) => (INSTITUCIONES.includes(r.instituto) ? r.instituto : OTROS);
  const prestamos = filtrar(todosPrestamos, filtro, institucionDe, usoLaptop);
  const reservas = filtrar(todasReservas, filtro, institucionDe, usoCubiculo);
  const salas = filtrar(todasSalas, filtro, institucionSala, usoSala);
  const porInicio = (a: { inicio: string }, b: { inicio: string }) => a.inicio.localeCompare(b.inicio);
  const p = enPeriodo(prestamos, periodo).sort(porInicio);
  const r = enPeriodo(reservas, periodo).sort(porInicio);
  const s = enPeriodo(salas, periodo).sort(porInicio);
  return {
    periodo,
    titulo: tituloPeriodo(periodo),
    filtros: describirFiltro(filtro),
    servicios: [
      servicio('cubiculos', 'Cubículos de Estudio', 'reservas', r.filter((r) => r.recursoId !== 'POD'), usoCubiculo, true),
      servicio('podcast', 'Sala Podcast', 'reservas', r.filter((r) => r.recursoId === 'POD'), usoCubiculo, true),
      servicio('laptops', 'Préstamos de Laptops', 'solicitudes', p, usoLaptop, false),
      servicioSalas(s),
    ],
    horasLaptops: horasLaptopsPorMes(prestamos, periodo.hasta),
    comparativos: comparativos(prestamos, reservas, salas, periodo.hasta),
    detallePrestamos: p,
    detalleReservas: r.filter((r) => r.recursoId !== 'POD'),
    detallePodcast: r.filter((r) => r.recursoId === 'POD'),
    detalleSalas: s,
  };
}

/** Las líneas de un grupo o institución, iguales en pantalla y en el PDF. */
export function lineasGrupo(g: Grupo, servicio: Servicio): string[] {
  const Unidad = servicio.unidad[0].toUpperCase() + servicio.unidad.slice(1);
  const lista = (c: Conteo[]) => c.map((x) => `${x.etiqueta} (${dosCifras(x.cantidad)})`).join(', ');
  const salas = servicio.tipo === 'salas'; // Sin género; actividades en vez de motivos
  return [
    salas ? `${Unidad}: ${dosCifras(g.cantidad)}.` : `${Unidad}: ${dosCifras(g.cantidad)} (${dosCifras(g.usuarias)} usuarias, ${dosCifras(g.usuarios)} usuarios).`,
    ...(g.cursantes.length ? [`Cursantes de: ${lista(g.cursantes)}`] : []),
    `${salas ? 'Actividades' : 'Motivos de uso'}: ${lista(g.motivos)}`,
    ...(g.usuariosCubiculos !== undefined ? [`Total usuarios en ${RECURSOS[servicio.tipo]}: ${dosCifras(g.usuariosCubiculos)}`] : []),
    `Horas de uso: ${horasYMinutos(g.minutos)}.`,
  ];
}

const RECURSOS: Record<Servicio['tipo'], string> = { cubiculos: 'cubículos', podcast: 'sala Podcast', laptops: 'laptops', salas: 'salas' };

export function lineasInstitucion(b: BloqueInstitucion, servicio: Servicio): string[] {
  const { unidad, tipo } = servicio;
  if (b.cantidad === 0) return [`Cantidad de ${unidad}: 00`];
  return [
    `Cantidad de ${unidad}: ${dosCifras(b.cantidad)}`,
    ...(tipo === 'salas' ? [] : [`Usuarias: ${dosCifras(b.usuarias)} | Usuarios: ${dosCifras(b.usuarios)}`]),
    ...(b.usuariosCubiculos !== undefined ? [`Usuarios en ${RECURSOS[tipo]}: ${dosCifras(b.usuariosCubiculos)}`] : []),
    `Uso total de ${RECURSOS[tipo]}: ${horasYMinutos(b.minutos)}`,
  ];
}

/** Cantidad de operaciones del período después de aplicar los filtros. */
export function metricasPeriodo(informe: Informe) {
  return [
    { etiqueta: 'Préstamos de laptops', valor: informe.detallePrestamos.length },
    { etiqueta: 'Reservas de cubículos', valor: informe.detalleReservas.length },
    { etiqueta: 'Reservas de Podcast', valor: informe.detallePodcast.length },
    { etiqueta: 'Reservas de salas especiales', valor: informe.detalleSalas.length },
  ];
}
