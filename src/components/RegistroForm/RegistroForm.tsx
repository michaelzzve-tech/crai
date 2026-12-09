import { useEffect, useState, type FormEvent } from 'react';
import {
  CARRERA_POR_INSTITUTO, campoCarreraDe, CONDICIONES_SIN_CARRERA, type CampoCarrera, GENEROS, INSTITUTOS, MOTIVOS_LAPTOPS,
  NO_APLICA, OTRO_MOTIVO, semestresDe,
} from '../../config/opciones';
import { LAPTOPS, nombreRecurso, type Modulo } from '../../config/modulos';
import { repositorio } from '../../data';
import { useAhora } from '../../hooks/useAhora';
import { fechasDeSerie, nombresDeDias, recurrenciaInicial, type Recurrencia } from '../../services/recurrencia';
import { asegurarRecursos, modificarEnMasa, modificarRegistro, registrar, registrarConLaptop, registrarEnMasa, registrarSerie } from '../../services/registroService';
import type { NuevoRegistro, Recurso, Registro } from '../../types';
import { diaALas, diaDe, duracionEntreHoras, formatearDia, horaActual } from '../../utils/fechas';
import { CampoRecurrencia } from '../Planner';
import type { EjecutarAccion } from '../tipos';
import { CampoNombre } from './CampoNombre';

const vacio = (): NuevoRegistro => ({
  nombre: '',
  genero: '',
  instituto: '',
  condicion: '',
  carrera: '',
  semestre: '',
  usuarios: '',
  recursoId: '',
  motivo: '',
  fecha: diaDe(),
  horaInicio: horaActual(),
  horaFin: '',
  fechaFin: '',
  fechaRegistro: diaDe(),
});

interface Props {
  modulo: Modulo;
  recursos: Recurso[];
  ejecutar: EjecutarAccion;
  // En la ventana del calendario de cubículos:
  inicial?: Partial<NuevoRegistro>; // Cubículo, fecha y hora elegidos en el calendario
  conRecurrencia?: boolean; // Muestra la casilla "Reserva recurrente"
  error?: string; // Error que se muestra dentro del formulario
  onListo?: () => void; // Tras registrar
  onCerrar?: () => void; // Botón Cancelar (cierra la ventana)
  anterior?: Registro; // Reserva que se modifica: el formulario se abre con todos sus datos
  grupo?: Registro[]; // Préstamo en masa que se modifica completo: cada préstamo conserva su recurso
}

/** Todos los datos de una reserva guardada, para modificarla en el formulario. */
function datosParaModificar(r: Registro): NuevoRegistro {
  return {
    nombre: r.nombre,
    solicitadoPor: r.solicitadoPor,
    genero: r.genero ?? '',
    instituto: r.instituto,
    condicion: r.condicion,
    carrera: r.carrera,
    semestre: r.semestre ?? '',
    usuarios: r.usuarios ? String(r.usuarios) : '',
    recursoId: r.recursoId,
    motivo: r.motivo,
    fecha: diaDe(r.inicio),
    horaInicio: horaActual(new Date(r.inicio)),
    horaFin: r.fin ? horaActual(new Date(r.fin)) : '',
    fechaFin: r.fin ? diaDe(r.fin) : '',
    fechaRegistro: r.fechaRegistro ?? (r.creado ? diaDe(r.creado) : ''), // Las reservas viejas sin fecha de registro usan cuándo se crearon
  };
}

/** Menú desplegable con una opción vacía inicial. */
export function Desplegable({ id, titulo, valor, opciones, onCambiar }: {
  id: string;
  titulo: string;
  valor: string;
  opciones: string[];
  onCambiar: (valor: string) => void;
}) {
  return (
    <label htmlFor={id}>
      {titulo}
      <select id={id} required value={valor} onChange={(e) => onCambiar(e.target.value)}>
        <option value="">Seleccione…</option>
        {opciones.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}

/** Valor de "Carrera o año" al elegir instituto: si su menú tiene una sola opción (Otro → "No aplica"), ya queda elegida. */
function carreraInicial(instituto: string): string {
  const campo = CARRERA_POR_INSTITUTO[instituto];
  return campo?.tipo === 'menu' && campo.opciones.length === 1 ? campo.opciones[0] : '';
}

/** "Carrera o año": su forma depende del instituto y la condición (ver campoCarreraDe), o solo "No aplica". */
export function CampoCarreraOAnio({ instituto, condicion, sinCarrera, noAplica, valor, onCambiar }: {
  instituto: string;
  condicion: string;
  sinCarrera: boolean;
  noAplica?: boolean; // Ofrecer siempre "No aplica" (salas especiales)
  valor: string;
  onCambiar: (valor: string) => void;
}) {
  const campo: CampoCarrera | undefined = sinCarrera ? { tipo: 'menu', opciones: [NO_APLICA] } : campoCarreraDe(instituto, condicion, noAplica);
  if (campo?.tipo === 'menu') {
    return <Desplegable id="registro-carrera" titulo="Carrera o año" valor={valor} opciones={campo.opciones} onCambiar={onCambiar} />;
  }
  return (
    <label htmlFor="registro-carrera">
      Carrera o año
      <input
        id="registro-carrera"
        type="number"
        min={1}
        step={1}
        required
        disabled={!campo}
        placeholder={campo ? 'Escriba un número' : 'Primero elija un instituto'}
        value={valor}
        onChange={(e) => onCambiar(e.target.value)}
      />
    </label>
  );
}

/** Un motivo escrito a mano (con "Otro") es cualquiera que no esté en los menús. */
const esMotivoPropio = (motivo: string) => motivo !== '' && !MOTIVOS_LAPTOPS.includes(motivo);

/**
 * "Motivo de uso": menú y, si se elige "Otro", una casilla para escribir el motivo.
 * Se guarda lo escrito (por ejemplo, "Impresión"), no la palabra "Otro".
 */
function CampoMotivo({ opciones, valor, otro, onCambiar }: {
  opciones: string[];
  valor: string;
  otro: boolean;
  onCambiar: (valor: string, otro: boolean) => void;
}) {
  return (
    <>
      <Desplegable
        id="registro-motivo"
        titulo="Motivo de uso"
        valor={otro ? OTRO_MOTIVO : valor}
        opciones={opciones}
        onCambiar={(v) => (v === OTRO_MOTIVO ? onCambiar('', true) : onCambiar(v, false))}
      />
      {otro && (
        <label htmlFor="registro-motivo-otro">
          Otro motivo
          <input
            id="registro-motivo-otro"
            required
            autoFocus
            maxLength={60}
            placeholder="Escriba el motivo"
            value={valor}
            onChange={(e) => onCambiar(e.target.value, true)}
          />
        </label>
      )}
    </>
  );
}

/**
 * Datos personales del último registro de una persona, para rellenar el formulario.
 * Lo que no exista en este módulo (por ejemplo, DTI en cubículos) queda vacío para elegirlo.
 */
function datosDe(r: Registro, modulo: Modulo): Partial<NuevoRegistro> {
  const valido = (valor: string | undefined, opciones: string[]) => (valor && opciones.includes(valor) ? valor : '');
  const instituto = valido(r.instituto, INSTITUTOS);
  const condicion = valido(r.condicion, modulo.condiciones);
  const sinCarrera = CONDICIONES_SIN_CARRERA.includes(condicion);
  const campo = campoCarreraDe(instituto, condicion);
  const carrera = sinCarrera ? NO_APLICA
    : campo?.tipo === 'menu' ? valido(r.carrera, campo.opciones) || carreraInicial(instituto)
    : campo && /^\d+$/.test(r.carrera) ? r.carrera : '';
  return {
    nombre: r.nombre,
    genero: valido(r.genero, GENEROS),
    instituto,
    condicion,
    carrera,
    semestre: sinCarrera ? NO_APLICA : valido(r.semestre, semestresDe(instituto, condicion)),
    motivo: esMotivoPropio(r.motivo) ? r.motivo : valido(r.motivo, modulo.motivos),
    ...(modulo.conUsuarios && r.usuarios ? { usuarios: String(r.usuarios) } : {}),
  };
}

/** Formulario de préstamo o reserva; el campo del recurso cambia según el módulo. */
export function RegistroForm({ modulo, recursos, ejecutar, inicial, conRecurrencia, error, onListo, onCerrar, anterior: unico, grupo }: Props) {
  const anterior = grupo?.[0] ?? unico;
  const [datos, setDatos] = useState<NuevoRegistro>(() => (anterior ? datosParaModificar(anterior) : { ...vacio(), ...inicial }));
  const [otroMotivo, setOtroMotivo] = useState(() => !!anterior && !modulo.motivos.includes(anterior.motivo)); // "Otro" elegido en Motivo de uso
  // Reserva recurrente: se repite en los días elegidos, de "Válida desde" a "Válida hasta".
  const [recurrencia, setRecurrencia] = useState<Recurrencia | null>(null);
  // Préstamo de laptop: null = casilla apagada; '' = encendida sin laptop elegida.
  const [laptop, setLaptop] = useState<string | null>(null);
  const laptops = useLaptops(modulo.conLaptop && laptop !== null);
  // Préstamo en masa: null = casilla apagada; si no, los recursos elegidos (varias laptops a la vez).
  const [enMasa, setEnMasa] = useState<string[] | null>(null);
  const [devolucionAutomatica, setDevolucionAutomatica] = useState(() => !!anterior?.fin);
  const limpiar = () => { setDatos({ ...vacio(), ...inicial }); setOtroMotivo(false); setRecurrencia(null); setLaptop(null); setEnMasa(null); setDevolucionAutomatica(false); };
  const cambiar = (campo: keyof NuevoRegistro) => (valor: string) =>
    setDatos({ ...datos, [campo]: valor });
  // Con Psicólogo o DTI, carrera y semestre quedan en "No aplica"; con Docente se eligen, y "No aplica" es una opción más.
  const sinCarrera = CONDICIONES_SIN_CARRERA.includes(datos.condicion);
  const cambiarCondicion = (condicion: string) => {
    if (CONDICIONES_SIN_CARRERA.includes(condicion)) {
      setDatos({ ...datos, condicion, carrera: NO_APLICA, semestre: NO_APLICA });
      return;
    }
    // Lo ya elegido se mantiene si sigue en los menús de la nueva condición (por ejemplo, "No aplica" al pasar a Estudiante en ITJO, no).
    const campo = campoCarreraDe(datos.instituto, condicion);
    const carrera = campo?.tipo === 'menu' && !campo.opciones.includes(datos.carrera) ? carreraInicial(datos.instituto)
      : !campo || (campo.tipo === 'numero' && !/^\d+$/.test(datos.carrera)) ? '' : datos.carrera;
    const semestre = semestresDe(datos.instituto, condicion).includes(datos.semestre) ? datos.semestre : '';
    setDatos({ ...datos, condicion, carrera, semestre });
  };

  const ahora = useAhora(30_000);
  // Para más tarde u otro día se puede elegir un recurso que hoy está en uso;
  // al registrar se revisa que no choque con otra reserva.
  const programado = !!datos.fecha && !!datos.horaInicio
    && diaALas(datos.fecha, datos.horaInicio) > ahora;
  // Con hora de fin (cubículos) también se puede elegir uno en uso: solo se impide si el horario choca.
  const elegible = (r: Recurso) => modulo.id === 'cubiculos' || r.id === anterior?.recursoId || r.estado === 'disponible' || ((programado || modulo.conHoraFin) && r.estado === 'ocupado');
  // Una laptop (sin hora de fin) en uso solo se ofrece para más tarde.
  const laptopElegible = (r: Recurso) => r.estado === 'disponible' || (programado && r.estado === 'ocupado');

  const textoEstado = (r: Recurso) =>
    r.estado === 'ocupado' ? ` (${modulo.ocupado.toLowerCase()})`
      : r.estado === 'mantenimiento' ? ' (en mantenimiento)' : '';

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const recurso = nombreRecurso(datos.recursoId);
    if (grupo) {
      const mensaje = `Se ${grupo.length === 1 ? 'actualizó 1 préstamo' : `actualizaron los ${grupo.length} préstamos`} en masa de ${datos.nombre}.`;
      if (await ejecutar(() => modificarEnMasa(modulo, grupo, { ...datos, solicitadoPor: datos.solicitadoPor === anterior?.solicitadoPor ? undefined : datos.solicitadoPor }), mensaje)) onListo?.();
      return;
    }
    if (anterior) {
      const mensaje = `${modulo.conCalendario ? 'Reserva' : 'Préstamo'} de ${datos.nombre} (${modulo.recurso.toLowerCase()} ${recurso}) ${modulo.conCalendario ? 'actualizada' : 'actualizado'}.`;
      if (await ejecutar(() => modificarRegistro(modulo, anterior, datos), mensaje)) onListo?.();
      return;
    }
    if (enMasa) {
      // Un préstamo por cada recurso elegido, con los mismos datos de la persona.
      const nombres = enMasa.map(nombreRecurso).join(', ');
      const mensaje = enMasa.length === 1
        ? `Se creó 1 ${programado ? 'reserva' : 'préstamo'} para ${datos.nombre}: ${modulo.recurso.toLowerCase()} ${nombres}.`
        : `Se crearon ${enMasa.length} ${programado ? 'reservas' : 'préstamos'} para ${datos.nombre}: ${modulo.recursos.toLowerCase()} ${nombres}.`;
      if (await ejecutar(() => registrarEnMasa(modulo, datos, enMasa), mensaje)) { limpiar(); onListo?.(); }
      return;
    }
    if (recurrencia) {
      const total = fechasDeSerie(datos.fecha, recurrencia.hasta, recurrencia.dias).length;
      const mensaje = `Se ${total === 1 ? 'creó 1 reserva' : `crearon ${total} reservas`} del ${modulo.recurso.toLowerCase()} ${recurso} para ${datos.nombre}: `
        + `los ${nombresDeDias(recurrencia.dias)}, del ${formatearDia(datos.fecha)} al ${formatearDia(recurrencia.hasta)}.`;
      if (await ejecutar(() => registrarSerie(modulo, datos, recurrencia), mensaje)) { limpiar(); onListo?.(); }
      return;
    }
    // Una laptop para más tarde no se presta todavía: se avisa que quedó reservada.
    const mensaje = programado && !modulo.conHoraFin
      ? `${modulo.recurso} ${recurso} reservada para ${datos.nombre}.`
      : modulo.mensajeRegistrado(recurso, datos.nombre);
    if (laptop !== null) {
      const conLaptop = `${mensaje.replace(/\.$/, '')}, con la laptop ${laptop} ${programado ? 'reservada' : 'prestada'} (ya aparece en Laptops).`;
      if (await ejecutar(() => registrarConLaptop(modulo, datos, laptop), conLaptop)) { limpiar(); onListo?.(); }
      return;
    }
    const ok = await ejecutar(() => registrar(modulo, datos), mensaje);
    if (ok) { limpiar(); onListo?.(); }
  }

  return (
    <form className={onCerrar ? 'formulario formulario-ventana' : 'formulario'} onSubmit={enviar}>
      <div className="panel-encabezado">
        <h2 id="titulo-registro">{grupo ? `Modificar préstamo en masa (${grupo.length} ${modulo.recursos.toLowerCase()})` : anterior ? `Modificar ${modulo.conCalendario ? 'reserva' : 'préstamo'}` : modulo.nuevo}</h2>
        {onCerrar && <button type="button" className="boton-cerrar" onClick={onCerrar} aria-label="Cerrar">×</button>}
      </div>
      <div className="campos">
        <CampoNombre valor={datos.nombre} onCambiar={cambiar('nombre')} onElegir={(r) => { setDatos({ ...datos, ...datosDe(r, modulo) }); setOtroMotivo(esMotivoPropio(r.motivo)); }} />
        {modulo.id === 'laptops' && (
          <>
            <label className="casilla">
              <input type="checkbox" checked={datos.solicitadoPor != null}
                onChange={(e) => setDatos({ ...datos, solicitadoPor: e.target.checked ? '' : null })} />
              Solicitado por
            </label>
            {datos.solicitadoPor != null && (
              <label>
                Nombre del solicitante
                <input required value={datos.solicitadoPor} onChange={(e) => cambiar('solicitadoPor')(e.target.value)} />
              </label>
            )}
          </>
        )}
        <Desplegable id="registro-genero" titulo="Género" valor={datos.genero} opciones={GENEROS} onCambiar={cambiar('genero')} />
        <Desplegable
          id="registro-instituto"
          titulo="Instituto"
          valor={datos.instituto}
          opciones={INSTITUTOS}
          onCambiar={(instituto) => setDatos(sinCarrera ? { ...datos, instituto } : { ...datos, instituto, carrera: carreraInicial(instituto), semestre: '' })}
        />
        <Desplegable id="registro-condicion" titulo="Condición" valor={datos.condicion} opciones={modulo.condiciones} onCambiar={cambiarCondicion} />
        <CampoCarreraOAnio instituto={datos.instituto} condicion={datos.condicion} sinCarrera={sinCarrera} valor={datos.carrera} onCambiar={cambiar('carrera')} />
        <Desplegable
          id="registro-semestre"
          titulo="Semestre, nivel o sección"
          valor={datos.semestre}
          opciones={sinCarrera ? [NO_APLICA] : semestresDe(datos.instituto, datos.condicion)}
          onCambiar={cambiar('semestre')}
        />
        {grupo && (
          <p className="ancho secundario">
            {modulo.recursos}: {grupo.map((r) => nombreRecurso(r.recursoId)).join(', ')}. Los cambios se aplican a todos.
          </p>
        )}
        {!enMasa && !grupo && (
          <label htmlFor="registro-recurso">
            {modulo.recurso}
            <select id="registro-recurso" required value={datos.recursoId} onChange={(e) => cambiar('recursoId')(e.target.value)}>
              <option value="">Seleccione…</option>
              {recursos.map((r) => (
                <option key={r.id} value={r.id} disabled={!elegible(r)}>
                  {nombreRecurso(r.id)}{textoEstado(r)}
                </option>
              ))}
            </select>
          </label>
        )}
        {modulo.conUsuarios && (
          <label htmlFor="registro-usuarios">
            Cantidad de usuarios
            <input
              id="registro-usuarios"
              type="number"
              min={1}
              step={1}
              required
              placeholder="Escriba un número"
              value={datos.usuarios}
              onChange={(e) => cambiar('usuarios')(e.target.value)}
            />
          </label>
        )}
        <CampoMotivo
          opciones={modulo.motivos}
          valor={datos.motivo}
          otro={otroMotivo}
          onCambiar={(motivo, otro) => { setDatos({ ...datos, motivo }); setOtroMotivo(otro); }}
        />
        {modulo.conFechaRegistro && (
          <label htmlFor="registro-fecha-registro">
            Fecha de registro
            <input id="registro-fecha-registro" type="date" required max={diaDe()} value={datos.fechaRegistro}
              onChange={(e) => cambiar('fechaRegistro')(e.target.value)} />
          </label>
        )}
        {!recurrencia && (
          <label htmlFor="registro-fecha">
            Fecha de la reserva
            <input id="registro-fecha" type="date" required min={anterior ? undefined : diaDe()} value={datos.fecha} onChange={(e) => cambiar('fecha')(e.target.value)} />
          </label>
        )}
        <label htmlFor="registro-inicio">
          Hora de inicio
          <input id="registro-inicio" type="time" required value={datos.horaInicio} onChange={(e) => cambiar('horaInicio')(e.target.value)} />
        </label>
        {modulo.conHoraFin && (
          <>
            <label htmlFor="registro-fin">
              Hora de fin
              <input id="registro-fin" type="time" required value={datos.horaFin} onChange={(e) => cambiar('horaFin')(e.target.value)} />
            </label>
            <label htmlFor="registro-duracion">
              Duración
              <input
                id="registro-duracion"
                readOnly
                tabIndex={-1}
                className="calculado"
                placeholder="Se calcula con las horas"
                value={duracionEntreHoras(datos.horaInicio, datos.horaFin)}
              />
            </label>
          </>
        )}
        {modulo.conPrestamoEnMasa && (
          <label className="ancho casilla">
            <input type="checkbox" checked={devolucionAutomatica} onChange={(e) => {
              setDevolucionAutomatica(e.target.checked);
              if (!e.target.checked) setDatos({ ...datos, fechaFin: '', horaFin: '' });
            }} />
            Devolución automática
          </label>
        )}
        {modulo.conPrestamoEnMasa && devolucionAutomatica && (
          <>
            <label htmlFor="registro-fecha-fin">
              Fecha de finalización
              <input id="registro-fecha-fin" type="date" min={datos.fecha} required
                value={datos.fechaFin ?? ''} onChange={(e) => cambiar('fechaFin')(e.target.value)} />
            </label>
            <label htmlFor="registro-hora-fin-masa">
              Hora de finalización
              <input id="registro-hora-fin-masa" type="time" required
                value={datos.horaFin} onChange={(e) => cambiar('horaFin')(e.target.value)} />
            </label>
            <p className="ancho secundario">La devolución se registrará automáticamente en la fecha y hora indicadas (hora de Caracas). Desactive Devolución automática para devolver manualmente.</p>
          </>
        )}
        {conRecurrencia && !anterior && (
          <label className="ancho casilla">
            <input type="checkbox" checked={!!recurrencia} onChange={(e) => { setRecurrencia(e.target.checked ? recurrenciaInicial(datos.fecha) : null); if (e.target.checked) setLaptop(null); }} />
            Reserva recurrente
          </label>
        )}
        {/* El préstamo de laptop es para una sola fecha: no se ofrece con la reserva recurrente. */}
        {modulo.conLaptop && !recurrencia && !anterior && (
          <label className="ancho casilla">
            <input type="checkbox" checked={laptop !== null} onChange={(e) => setLaptop(e.target.checked ? '' : null)} />
            Préstamo de laptop
          </label>
        )}
        {laptop !== null && (
          <label htmlFor="registro-laptop">
            Laptop
            <select id="registro-laptop" required value={laptop} onChange={(e) => setLaptop(e.target.value)}>
              <option value="">{laptops ? (laptops.some(laptopElegible) ? 'Seleccione…' : 'No hay laptops disponibles') : 'Cargando…'}</option>
              {laptops?.filter(laptopElegible).map((r) => (
                <option key={r.id} value={r.id}>{nombreRecurso(r.id)}{textoLaptop(r)}</option>
              ))}
            </select>
          </label>
        )}
        {modulo.conPrestamoEnMasa && !anterior && (
          <label className="ancho casilla">
            <input type="checkbox" checked={enMasa !== null} onChange={(e) => setEnMasa(e.target.checked ? (datos.recursoId ? [datos.recursoId] : []) : null)} />
            Préstamo en masa
          </label>
        )}
        {enMasa && (
          <SeleccionMultiple
            titulo={modulo.recursos}
            recursos={recursos.filter(elegible)}
            elegidos={enMasa}
            onCambiar={setEnMasa}
            textoEstado={textoEstado}
          />
        )}
        {recurrencia && (
          <CampoRecurrencia prefijo="registro" desde={datos.fecha} onDesde={cambiar('fecha')} recurrencia={recurrencia} onRecurrencia={setRecurrencia} />
        )}
      </div>
      {error && <div className="aviso aviso-error" role="alert">{error}</div>}
      <div className="botones-formulario">
        <button type="submit" className="primario">{anterior ? 'Guardar cambios' : modulo.registrar}</button>
        {/* Vacía los campos y vuelve a poner la hora de inicio en la hora actual. */}
        {!anterior && <button type="button" onClick={limpiar}>Limpiar</button>}
        {onCerrar && <button type="button" onClick={onCerrar}>Cancelar</button>}
      </div>
    </form>
  );
}

/** Laptops para el "Préstamo de laptop" del formulario de cubículos; se cargan al encender la casilla. */
function useLaptops(activo: boolean): Recurso[] | null {
  const [laptops, setLaptops] = useState<Recurso[] | null>(null);
  useEffect(() => {
    if (!activo) return;
    let vigente = true;
    asegurarRecursos(LAPTOPS)
      .then(() => repositorio.listarRecursos(LAPTOPS.tablaRecursos))
      .then((l) => { if (vigente) setLaptops([...l].sort((a, b) => a.numero - b.numero)); })
      .catch(() => { if (vigente) setLaptops([]); });
    return () => { vigente = false; };
  }, [activo]);
  return laptops;
}

/** Para más tarde se ofrece también una laptop que hoy está prestada; se aclara en el menú. */
const textoLaptop = (r: Recurso) => (r.estado === 'ocupado' ? ' (prestada ahora)' : '');

/**
 * "Préstamo en masa": casillas con los recursos que se pueden prestar (por ejemplo, las laptops
 * disponibles), para elegir varios a la vez. Al registrar se crea un préstamo por cada uno.
 */
function SeleccionMultiple({ titulo, recursos, elegidos, onCambiar, textoEstado }: {
  titulo: string;
  recursos: Recurso[];
  elegidos: string[];
  onCambiar: (ids: string[]) => void;
  textoEstado: (r: Recurso) => string;
}) {
  const alternar = (id: string) =>
    onCambiar(elegidos.includes(id) ? elegidos.filter((x) => x !== id) : recursos.map((r) => r.id).filter((x) => x === id || elegidos.includes(x)));
  return (
    <fieldset className="ancho seleccion-multiple">
      <legend>
        {titulo} a prestar: <strong>{elegidos.length}</strong> {elegidos.length === 1 ? 'elegida' : 'elegidas'}
        <button type="button" onClick={() => onCambiar(recursos.map((r) => r.id))}>Todas</button>
        <button type="button" onClick={() => onCambiar([])}>Ninguna</button>
      </legend>
      {recursos.length === 0 ? (
        <p className="vacio">No hay {titulo.toLowerCase()} disponibles.</p>
      ) : (
        <div className="opciones-multiples">
          {recursos.map((r) => (
            <label key={r.id} className={`opcion-multiple${elegidos.includes(r.id) ? ' elegida' : ''}`} title={textoEstado(r).trim() || undefined}>
              <input type="checkbox" checked={elegidos.includes(r.id)} onChange={() => alternar(r.id)} />
              {nombreRecurso(r.id)}{r.estado === 'ocupado' ? '*' : ''}
            </label>
          ))}
        </div>
      )}
      {recursos.some((r) => r.estado === 'ocupado') && <p className="secundario">* Prestada ahora: solo se puede reservar para más tarde.</p>}
    </fieldset>
  );
}
