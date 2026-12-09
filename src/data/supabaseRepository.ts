import type { SupabaseClient } from '@supabase/supabase-js';
import { TABLA_MANTENIMIENTO_SALAS, TABLA_RESERVAS_SALAS } from '../config/salas';
import type { MantenimientoCubiculo, MantenimientoSala, Recurso, Registro, ReservaSala } from '../types';
import type { Repositorio } from './repository';

// La base de datos usa nombres en snake_case (ver supabase/esquema.sql);
// estas funciones traducen entre esas columnas y los tipos de la app.
// Todas las tablas de recursos tienen las mismas columnas, y también
// todas las de registros.

interface FilaRecurso {
  id: string;
  numero: number;
  estado: Recurso['estado'];
  notas: string | null;
}

interface FilaRegistro {
  id: string;
  recurso_id: string;
  nombre: string;
  solicitado_por?: string | null;
  genero: string | null;
  instituto: string;
  condicion: string;
  carrera: string;
  semestre: string | null;
  usuarios: number | null;
  motivo: string;
  hora_inicio: string;
  hora_fin: string | null;
  fin_real: string | null;
  serie_id?: string | null; // Solo existe en la tabla de reservas de cubículos
  fecha_registro?: string | null; // Ídem
  creado?: string | null; // Lo pone la base de datos (columna con valor por defecto now()); no se envía
}

const iso = (fecha: string) => new Date(fecha).toISOString();

const aRecurso = (f: FilaRecurso): Recurso => ({
  id: f.id,
  numero: f.numero,
  estado: f.estado,
  notas: f.notas ?? undefined,
});

const aFilaRecurso = (r: Recurso): FilaRecurso => ({
  id: r.id,
  numero: r.numero,
  estado: r.estado,
  notas: r.notas ?? null,
});

const aRegistro = (f: FilaRegistro): Registro => ({
  id: f.id,
  recursoId: f.recurso_id,
  nombre: f.nombre,
  solicitadoPor: f.solicitado_por ?? undefined,
  genero: f.genero ?? undefined,
  instituto: f.instituto,
  condicion: f.condicion,
  carrera: f.carrera,
  semestre: f.semestre ?? undefined,
  usuarios: f.usuarios ?? undefined,
  motivo: f.motivo,
  inicio: iso(f.hora_inicio),
  fin: f.hora_fin ? iso(f.hora_fin) : undefined,
  finReal: f.fin_real ? iso(f.fin_real) : undefined,
  serieId: f.serie_id ?? undefined,
  fechaRegistro: f.fecha_registro ?? undefined,
  creado: f.creado ? iso(f.creado) : undefined,
});

const aFilaRegistro = (r: Registro): FilaRegistro => ({
  id: r.id,
  recurso_id: r.recursoId,
  nombre: r.nombre,
  ...(r.solicitadoPor !== undefined ? { solicitado_por: r.solicitadoPor } : {}),
  genero: r.genero ?? null,
  instituto: r.instituto,
  condicion: r.condicion,
  carrera: r.carrera,
  semestre: r.semestre ?? null,
  usuarios: r.usuarios ?? null,
  motivo: r.motivo,
  hora_inicio: r.inicio,
  hora_fin: r.fin ?? null,
  fin_real: r.finReal ?? null,
  // Se envía solo si hay serie, para no pedir esa columna a la tabla de préstamos de laptops.
  ...(r.serieId ? { serie_id: r.serieId } : {}),
  ...(r.fechaRegistro ? { fecha_registro: r.fechaRegistro } : {}),
});

interface FilaReservaSala {
  id: string;
  sala_id: string;
  instituto: string;
  carrera: string;
  semestre: string;
  actividad: string;
  usuarios: number;
  solicitante: string;
  profesor: string;
  hora_inicio: string;
  hora_fin: string;
  creada: string;
  fecha_solicitud: string | null;
  serie_id: string | null;
  fin_real?: string | null; // Salida registrada; columna agregada después (ver supabase/salas-especiales.sql)
}

const aReservaSala = (f: FilaReservaSala): ReservaSala => ({
  id: f.id,
  salaId: f.sala_id,
  instituto: f.instituto,
  carrera: f.carrera,
  semestre: f.semestre,
  actividad: f.actividad,
  usuarios: f.usuarios,
  solicitante: f.solicitante,
  profesor: f.profesor,
  inicio: iso(f.hora_inicio),
  fin: iso(f.hora_fin),
  creada: iso(f.creada),
  fechaSolicitud: f.fecha_solicitud ?? undefined,
  serieId: f.serie_id ?? undefined,
  finReal: f.fin_real ? iso(f.fin_real) : undefined,
});

const aFilaReservaSala = (r: ReservaSala): FilaReservaSala => ({
  id: r.id,
  sala_id: r.salaId,
  instituto: r.instituto,
  carrera: r.carrera,
  semestre: r.semestre,
  actividad: r.actividad,
  usuarios: r.usuarios,
  solicitante: r.solicitante,
  profesor: r.profesor,
  hora_inicio: r.inicio,
  hora_fin: r.fin,
  creada: r.creada,
  fecha_solicitud: r.fechaSolicitud || null,
  serie_id: r.serieId ?? null,
  // Se envía solo si hay salida registrada, para no exigir la columna a quien aún no corrió el script.
  ...(r.finReal ? { fin_real: r.finReal } : {}),
});

interface FilaMantenimientoSala {
  id: string;
  sala_id: string;
  inicio: string;
  fin: string | null;
  nota: string | null;
  creado?: string; // Lo pone la base de datos; no se envía
}

const aMantenimientoSala = (f: FilaMantenimientoSala): MantenimientoSala => ({
  id: f.id,
  salaId: f.sala_id,
  inicio: iso(f.inicio),
  fin: f.fin ? iso(f.fin) : undefined,
  nota: f.nota ?? undefined,
  creado: f.creado ? iso(f.creado) : iso(f.inicio),
});

const aFilaMantenimientoSala = (m: MantenimientoSala): FilaMantenimientoSala => ({
  id: m.id,
  sala_id: m.salaId,
  inicio: m.inicio,
  fin: m.fin ?? null,
  nota: m.nota || null,
});

function revisar(error: { message: string } | null): void {
  if (error) throw new Error(`Error de la base de datos: ${error.message}`);
}

/** Implementación que guarda los datos en Supabase (base de datos en línea). */
export class SupabaseRepositorio implements Repositorio {
  private readonly db: SupabaseClient;

  constructor(db: SupabaseClient) {
    this.db = db;
  }

  async listarRecursos(tabla: string) {
    const { data, error } = await this.db.from(tabla).select('*');
    revisar(error);
    return (data as FilaRecurso[]).map(aRecurso);
  }

  async guardarRecurso(tabla: string, recurso: Recurso) {
    const { error } = await this.db.from(tabla).upsert(aFilaRecurso(recurso));
    revisar(error);
  }

  async listarRegistros(tabla: string) {
    const { data, error } = await this.db.from(tabla).select('*');
    revisar(error);
    return (data as FilaRegistro[]).map(aRegistro);
  }

  async guardarRegistro(tabla: string, registro: Registro) {
    const { error } = await this.db.from(tabla).upsert(aFilaRegistro(registro));
    if (error?.code === 'PGRST204' && error.message.includes('solicitado_por')) {
      const modulo = tabla === 'reservas' ? 'cubiculos' : 'laptops';
      throw new Error(`Para guardar el solicitante, aplique la actualización solicitado-por-${modulo}.sql en Supabase.`);
    }
    revisar(error);
  }

  async borrarRegistro(tabla: string, id: string) {
    const { error } = await this.db.from(tabla).delete().eq('id', id);
    revisar(error);
  }

  async borrarRegistros(tabla: string) {
    // Supabase exige un filtro para borrar; este incluye todas las filas.
    const { error } = await this.db.from(tabla).delete().not('id', 'is', null);
    revisar(error);
  }

  async listarReservasSalas() {
    const { data, error } = await this.db.from(TABLA_RESERVAS_SALAS).select('*');
    revisar(error);
    return (data as FilaReservaSala[]).map(aReservaSala);
  }

  async guardarReservaSala(reserva: ReservaSala) {
    const { error } = await this.db.from(TABLA_RESERVAS_SALAS).upsert(aFilaReservaSala(reserva));
    revisar(error);
  }

  async borrarReservaSala(id: string) {
    const { error } = await this.db.from(TABLA_RESERVAS_SALAS).delete().eq('id', id);
    revisar(error);
  }

  async listarMantenimientosSalas() {
    const { data, error } = await this.db.from(TABLA_MANTENIMIENTO_SALAS).select('*');
    revisar(error);
    return (data as FilaMantenimientoSala[]).map(aMantenimientoSala);
  }

  async guardarMantenimientoSala(mantenimiento: MantenimientoSala) {
    const { error } = await this.db.from(TABLA_MANTENIMIENTO_SALAS).upsert(aFilaMantenimientoSala(mantenimiento));
    revisar(error);
  }

  async borrarMantenimientoSala(id: string) {
    const { error } = await this.db.from(TABLA_MANTENIMIENTO_SALAS).delete().eq('id', id);
    revisar(error);
  }

  async listarMantenimientosCubiculos() {
    const { data, error } = await this.db.from('mantenimiento_cubiculos').select('*');
    // Instalaciones anteriores siguen funcionando mientras se ejecuta el script nuevo.
    if (error?.code === 'PGRST205' || error?.code === '42P01') return [];
    revisar(error);
    return (data as (Omit<FilaMantenimientoSala, 'sala_id'> & { recurso_id: string })[]).map((f): MantenimientoCubiculo => ({
      id: f.id, recursoId: f.recurso_id, inicio: iso(f.inicio),
      fin: f.fin ? iso(f.fin) : undefined, nota: f.nota ?? undefined,
      creado: f.creado ? iso(f.creado) : iso(f.inicio),
    }));
  }

  async guardarMantenimientoCubiculo(m: MantenimientoCubiculo) {
    const { error } = await this.db.from('mantenimiento_cubiculos').upsert({
      id: m.id, recurso_id: m.recursoId, inicio: m.inicio, fin: m.fin ?? null, nota: m.nota ?? null,
    });
    if (error?.code === 'PGRST205' || error?.code === '42P01') {
      throw new Error('Para programar mantenimiento de cubículos, ejecute primero supabase/mantenimiento-cubiculos.sql en el SQL Editor de Supabase.');
    }
    revisar(error);
  }

  async borrarMantenimientoCubiculo(id: string) {
    const { error } = await this.db.from('mantenimiento_cubiculos').delete().eq('id', id);
    revisar(error);
  }

  escucharCambios(tablas: string[], alCambiar: () => void) {
    // Supabase Realtime: avisa al momento de cada alta, cambio o borrado en estas tablas.
    // Requiere que las tablas estén en la publicación "supabase_realtime" (supabase/tiempo-real.sql).
    const canal = this.db.channel(`cambios:${tablas.join(',')}:${crypto.randomUUID()}`);
    for (const table of tablas) {
      canal.on('postgres_changes', { event: '*', schema: 'public', table }, () => alCambiar());
    }
    canal.subscribe();
    return () => { void this.db.removeChannel(canal); };
  }
}
