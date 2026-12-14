import { Libros } from './components/Libros';
import { useEffect, useState } from 'react';
import { CalendarioReservas } from './components/CalendarioReservas';
import { Encabezado, type Pestana, type Vista } from './components/Encabezado';
import { ErrorPantalla } from './components/ErrorPantalla';
import { Historial } from './components/Historial';
import { Informes } from './components/Informes';
import { Login } from './components/Login';
import { AvisosDestacados, CentroNotificaciones } from './components/Notificaciones';
import { RecursoList } from './components/RecursoList';
import { RegistroForm } from './components/RegistroForm';
import { RegistrosActivos } from './components/RegistrosActivos';
import { Salas } from './components/Salas';
import { SinConexion } from './components/SinConexion';
import { Resumen } from './components/Resumen';
import type { EjecutarAccion } from './components/tipos';
import { MODULOS, type Modulo } from './config/modulos';
import { useBiblioteca } from './hooks/useBiblioteca';
import { errorConfiguracion } from './data/supabaseClient';
import { useNotificaciones } from './hooks/useNotificaciones';
import { useSesion } from './hooks/useSesion';
import { finalizarLaptopsProgramadas } from './services/registroService';
import type { Notificacion } from './services/notificacionService';

interface Aviso {
  texto: string;
  tipo: 'exito' | 'error';
}

export default function App() {
  return (
    <>
      <SinConexion />
      <Pantalla />
    </>
  );
}

function Pantalla() {
  const { requiereLogin, cargando, correo, cerrarSesion } = useSesion();

  if (errorConfiguracion) return <ErrorPantalla titulo="Falta configurar la base de datos" mensaje={errorConfiguracion} />;
  if (cargando) return <p className="cargando">Cargando…</p>;
  if (requiereLogin) return <Login />;
  return <Principal correo={correo} cerrarSesion={cerrarSesion} />;
}

/** Pantalla tras iniciar sesión: encabezado, notificaciones y el módulo elegido. */
function Principal({ correo, cerrarSesion }: { correo?: string; cerrarSesion?: () => void }) {
  useEffect(() => {
    const revisar = () => { finalizarLaptopsProgramadas().catch(() => {}); };
    revisar();
    const intervalo = setInterval(revisar, 10_000);
    window.addEventListener('focus', revisar);
    return () => { clearInterval(intervalo); window.removeEventListener('focus', revisar); };
  }, []);
  const [modulo, setModulo] = useState<Modulo>(MODULOS[0]);
  const [pestana, setPestana] = useState<Pestana>('registro');
  const [vista, setVista] = useState<Vista>('modulo');
  const [pestanaSalas, setPestanaSalas] = useState<Pestana>('registro'); // Reservas o Espacios
  const { notificaciones, sinLeer, leidas, marcarLeidas, permiso, pedirPermiso } = useNotificaciones();

  const abrirNotificacion = (n: Notificacion) => {
    marcarLeidas([n.clave]);
    if (n.tipo === 'llaves') return;
    setModulo(n.modulo);
    setVista('modulo');
    setPestana('registro');
  };

  return (
    <div className="app">
      <Encabezado
        modulos={MODULOS}
        modulo={modulo}
        onCambiarModulo={(m) => { setModulo(m); setVista('modulo'); }}
        vista={vista}
        onVista={setVista}
        activa={vista === 'salas' ? pestanaSalas : pestana}
        onCambiar={vista === 'salas' ? setPestanaSalas : setPestana}
        correo={correo}
        onCerrarSesion={cerrarSesion}
        notificaciones={
          <CentroNotificaciones
            notificaciones={notificaciones}
            leidas={leidas}
            onAbrir={abrirNotificacion}
            onMarcarLeidas={marcarLeidas}
            permiso={permiso}
            onPedirPermiso={pedirPermiso}
          />
        }
      />
      <AvisosDestacados notificaciones={sinLeer} onAbrir={abrirNotificacion} onCerrar={(n) => marcarLeidas([n.clave])} />
      {/* `key` hace que cada módulo empiece con su propio estado. */}
      {vista === 'libros' ? <Libros /> : vista === 'informes' ? <Informes />
        : vista === 'salas' ? <Salas pestana={pestanaSalas === 'recursos' ? 'espacios' : 'reservas'} />
        : <VistaModulo key={modulo.id} modulo={modulo} pestana={pestana} />}
    </div>
  );
}

/** Contenido de un módulo: resumen y la pestaña elegida. */
function VistaModulo({ modulo, pestana }: { modulo: Modulo; pestana: Pestana }) {
  const { recursos, registros, mantenimientos, recargar, error } = useBiblioteca(modulo);
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const ejecutar: EjecutarAccion = async (accion, mensajeExito) => {
    try {
      await accion();
      setAviso({ texto: mensajeExito, tipo: 'exito' });
      return true;
    } catch (e) {
      setAviso({ texto: e instanceof Error ? e.message : String(e), tipo: 'error' });
      return false;
    } finally {
      await recargar();
    }
  };

  return (
    <main>
      {error && <div className="aviso aviso-error" role="alert">No se pudieron cargar los datos. {error}</div>}
      {aviso && (
        <div className={`aviso aviso-${aviso.tipo}`} role="status">
          {aviso.texto}
          <button onClick={() => setAviso(null)} aria-label="Cerrar">×</button>
        </div>
      )}
      <Resumen modulo={modulo} recursos={recursos} registros={registros} />

      {pestana === 'registro' && (
        <>
          {modulo.conCalendario
            ? <CalendarioReservas mantenimientos={mantenimientos} modulo={modulo} recursos={recursos} registros={registros} ejecutar={ejecutar} />
            : <RegistroForm modulo={modulo} recursos={recursos} ejecutar={ejecutar} />}
          <RegistrosActivos modulo={modulo} recursos={recursos} registros={registros} ejecutar={ejecutar} />
        </>
      )}
      {pestana === 'recursos' && <RecursoList mantenimientos={mantenimientos} modulo={modulo} recursos={recursos} registros={registros} ejecutar={ejecutar} />}
      {pestana === 'historial' && <Historial modulo={modulo} registros={registros} />}
    </main>
  );
}
