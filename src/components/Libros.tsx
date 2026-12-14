import { correoLibro } from '../utils/correoLibro';
import { useEffect, useState, type FormEvent } from 'react';
import { campoCarreraDe, semestresDe, GENEROS, NO_APLICA, CONDICIONES_LIBROS, INSTITUTOS_LIBROS, GENEROS_LIBROS } from '../config/opciones';
import { guardarLibro, listarLibros, type PrestamoLibro } from '../data/libros';
import { generarId } from '../utils/id';
import { useAhora } from '../hooks/useAhora';
import { vencimientoLibro, retrasoLibro } from '../utils/plazoLibro';
import { diaDe, formatearDia, formatearFecha } from '../utils/fechas';
import { Desplegable } from './RegistroForm/RegistroForm';

const vacio: PrestamoLibro = {
  id: '', inicio: '', devolucion: null, nombre: '', condicion: '', instituto: '', carrera: '', semestre: '',
  sexo: '', telefono: '', correo: '', titulo: '', autor: '', genero: '', retraso: 0,
};

export function Libros() {
  const [lista, setLista] = useState<PrestamoLibro[]>([]);
  const [datos, setDatos] = useState(vacio);
  const [historial, setHistorial] = useState(false);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const hoy = diaDe(useAhora(60_000));
  const vence = vencimientoLibro(datos.inicio ? diaDe(datos.inicio) : hoy);

  useEffect(() => {
    let vigente = true;
    async function cargar() {
      try {
        const libros = await listarLibros();
        if (vigente) setLista(libros);
      } catch (e) {
        if (vigente) setError(String(e));
      }
    }
    void cargar();
    window.addEventListener('focus', cargar);
    return () => { vigente = false; window.removeEventListener('focus', cargar); };
  }, []);

  function editar(libro: PrestamoLibro) {
    setDatos(libro);
    setError('');
  }

  function cambiarPerfil(campo: 'condicion' | 'instituto', valor: string) {
    const perfil = { ...datos, [campo]: valor };
    const defecto = perfil.instituto === NO_APLICA ? NO_APLICA : '';
    setDatos({ ...perfil, carrera: defecto, semestre: defecto });
  }

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (ocupado) return;
    const devolver = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'devolver';
    const ahora = new Date().toISOString();
    const libro = { ...datos, id: datos.id || generarId(), inicio: datos.inicio || ahora,
      devolucion: devolver ? ahora : null, retraso: datos.inicio ? retrasoLibro(vence, diaDe(ahora)) : 0 };
    setOcupado(true);
    setError('');
    try {
      await guardarLibro(libro, !datos.id);
      editar(vacio);
      setLista(actual => [libro, ...actual.filter(r => r.id !== libro.id)]);
      setHistorial(devolver);
    } catch (err) {
      setError(String(err));
    } finally {
      setOcupado(false);
    }
  }

  const carrera = campoCarreraDe(datos.instituto, datos.condicion);
  const sinInstituto = datos.instituto === NO_APLICA;
  function texto(campo: 'nombre' | 'telefono' | 'correo' | 'titulo' | 'autor', etiqueta: string, tipo = 'text') {
    return <label>{etiqueta}
      <input required type={tipo} pattern=".*\S.*" value={datos[campo]}
        onChange={e => setDatos({ ...datos, [campo]: e.target.value })} />
    </label>;
  }
  const visibles = lista.filter(r => Boolean(r.devolucion) === historial);
  return (
    <main>
      <form className="formulario" onSubmit={guardar}>
        <h2>{datos.id ? 'Modificar préstamo de libro' : 'Nuevo préstamo de libro'}</h2>
        <fieldset disabled={ocupado} className="campos campos-libros">
          {texto('nombre', 'Nombre y apellido')}
          <Desplegable id="libro-condicion" titulo="Condición" opciones={CONDICIONES_LIBROS} valor={datos.condicion} onCambiar={v => cambiarPerfil('condicion', v)} />
          <Desplegable id="libro-instituto" titulo="Instituto" opciones={INSTITUTOS_LIBROS} valor={datos.instituto} onCambiar={v => cambiarPerfil('instituto', v)} />
          <Desplegable id="libro-carrera" titulo="Año o carrera" opciones={sinInstituto ? [NO_APLICA] : carrera?.tipo === 'menu' ? carrera.opciones : []}
            valor={datos.carrera} onCambiar={carrera => setDatos({ ...datos, carrera })} />
          <Desplegable id="libro-semestre" titulo="Sección o semestre" opciones={sinInstituto ? [NO_APLICA] : semestresDe(datos.instituto, datos.condicion)}
            valor={datos.semestre} onCambiar={semestre => setDatos({ ...datos, semestre })} />
          <Desplegable id="libro-sexo" titulo="Sexo" opciones={GENEROS} valor={datos.sexo} onCambiar={sexo => setDatos({ ...datos, sexo })} />
          {texto('telefono', 'Teléfono', 'tel')}
          {texto('correo', 'Correo electrónico', 'email')}
          {texto('titulo', 'Nombre del libro')}
          {texto('autor', 'Autor')}
          <Desplegable id="libro-genero" titulo="Género del libro" opciones={GENEROS_LIBROS} valor={datos.genero} onCambiar={genero => setDatos({ ...datos, genero })} />
          <label>Devolución prevista (15 días hábiles)<input readOnly value={formatearDia(vence)} /></label>
          <label>Días de retraso<input readOnly value={retrasoLibro(vence, hoy)} /></label>
        </fieldset>
        {error && <p role="alert" className="texto-alerta">{error}</p>}
        <div className="botones">
          <button disabled={ocupado} className="primario">{datos.id ? 'Guardar cambios' : 'Registrar préstamo'}</button>
          {datos.id && <button disabled={ocupado} value="devolver">Registrar devolución</button>}
          <button type="button" disabled={ocupado} onClick={() => editar(vacio)}>{datos.id ? 'Cancelar edición' : 'Limpiar'}</button>
        </div>
      </form>
      <section className="panel">
        <div className="panel-encabezado">
          <h2>{historial ? 'Historial de libros' : 'Préstamos activos'} ({visibles.length})</h2>
          <button onClick={() => setHistorial(!historial)}>{historial ? 'Ver activos' : 'Ver historial'}</button>
        </div>
        {!visibles.length && <p className="vacio">{historial ? 'Sin devoluciones.' : 'Sin préstamos activos.'}</p>}
        {visibles.map(r => {
          const limite = vencimientoLibro(diaDe(r.inicio));
          const enlace = correoLibro(r, limite, hoy);
          return (
          <article className="fila-libro" key={r.id}>
            <div><strong>{r.titulo}</strong> · {r.autor} · {r.genero}
              <div>{r.nombre} · {r.condicion} · {r.instituto} · {r.carrera} · {r.semestre} · {r.sexo}</div>
              <div>{r.telefono} · {r.correo}</div>
              <div className="secundario">Préstamo {formatearFecha(r.inicio)} {r.devolucion && ' · Devolución ' + formatearFecha(r.devolucion)}</div>
              <div>Devolución prevista {formatearDia(limite)} · Días de retraso {r.devolucion ? r.retraso : retrasoLibro(limite, hoy)}</div>
            </div>
            {enlace && (
              <div className="aviso-libro">
                <strong className="texto-alerta">Préstamo vencido</strong>
                <a href={enlace} aria-label={`Preparar correo para ${r.nombre} por ${r.titulo}`}>Preparar correo</a>
              </div>
            )}
            {!historial && <button disabled={ocupado} onClick={() => { editar(r); window.scrollTo(0, 0); }}>Modificar o devolver</button>}
          </article>
          );
        })}
      </section>
    </main>
  );
}
