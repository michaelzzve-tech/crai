# Préstamos y reservas · Biblioteca universitaria

Aplicación web con tres módulos:

- **Laptops**: préstamo de las laptops 1 a 25 y 59 a 80.
- **Cubículos**: reserva de los cubículos 1 a 6 y el Podcast en un calendario semanal, como el de Salas especiales.
- **Salas especiales**: reserva de la Sala Javier (24 personas), Loyola (32), Basabe (50),
  Piedra (50) y CRAI (50) en un calendario semanal.

Laptops y Cubículos usan los mismos campos de registro, la lista de préstamos o reservas en curso
(con alerta de vencidos), el estado de cada laptop o cubículo y el historial. En Laptops el formulario
está siempre a la vista; en Cubículos se abre desde el calendario.

![Pantalla de préstamos](docs/captura.png)

Hecha con **React + TypeScript + Vite**. Los datos se guardan en una base de datos en línea
(**Supabase**, gratuita) o, si no se configura, en el navegador (localStorage).

## Cómo usarla

Requiere [Node.js](https://nodejs.org) 20 o superior.

```bash
npm install
npm run dev      # abre http://localhost:5173
npm run build    # genera la versión final en dist/
```

## Verla en línea

La app se publica sola en GitHub Pages cada vez que se actualiza la rama `main`:
https://michaelzzve-tech.github.io/crai/

Con Supabase configurado, todos los bibliotecarios ven los mismos datos después de iniciar sesión.
Sin Supabase, cada persona que la abre tiene sus propios datos, guardados en su navegador.

## Base de datos (Supabase)

1. Cree una cuenta gratis en https://supabase.com y un proyecto nuevo.
2. En el proyecto, abra **SQL Editor → New query**, pegue el contenido de
   [`supabase/esquema.sql`](supabase/esquema.sql) y pulse **Run**. Esto crea las tablas.
   Si ya había creado las tablas antes del cambio de devolución automática, en vez de
   eso basta con ejecutar esta línea (no borra datos):
   `alter table prestamos alter column hora_fin drop not null;`
   Y para el campo Género (tampoco borra datos):
   `alter table prestamos add column if not exists genero text; alter table reservas add column if not exists genero text;`
   Y para el campo Semestre o nivel (tampoco borra datos):
   `alter table prestamos add column if not exists semestre text; alter table reservas add column if not exists semestre text;`
   Para el módulo Salas especiales ejecute [`supabase/salas-especiales.sql`](supabase/salas-especiales.sql),
   que crea su tabla sin borrar datos. Si la tabla ya existía, para las reservas recurrentes y la
   fecha de solicitud basta (tampoco borra datos):
   `alter table reservas_salas add column if not exists serie_id text; alter table reservas_salas add column if not exists fecha_solicitud date;`
   Y para el campo Cantidad de usuarios de los cubículos (tampoco borra datos):
   `alter table prestamos add column if not exists usuarios integer; alter table reservas add column if not exists usuarios integer;`
   Y para las reservas recurrentes de cubículos (tampoco borra datos):
   `alter table reservas add column if not exists serie_id text;`
   Y para la fecha de registro de los cubículos (tampoco borra datos):
   `alter table reservas add column if not exists fecha_registro date;`
   Para que los planners se actualicen al momento en todas las cuentas conectadas, ejecute
   [`supabase/tiempo-real.sql`](supabase/tiempo-real.sql) (activa Supabase Realtime en las tablas; no borra datos).
   Sin ese paso la app funciona igual, pero los cambios de otra cuenta solo se ven al volver a la pestaña o al recargar la página.
3. En **Authentication → Users → Add user → Create new user**, cree una cuenta (correo y
   contraseña) para cada bibliotecario. Marque "Auto Confirm User".
4. En **Authentication → Sign In / Providers**, desactive **Allow new users to sign up**
   para que nadie más pueda crearse una cuenta.
5. En **Project Settings → API** copie el **Project URL** y la clave **anon public**.
6. En GitHub, en el repositorio, abra **Settings → Secrets and variables → Actions →
   New repository secret** y cree dos secretos con esos valores:
   `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
7. Vuelva a publicar la web: **Actions → Publicar en GitHub Pages → Run workflow**.

Para usar la base de datos en su computadora, copie `.env.example` como `.env.local`
y pegue los mismos dos valores.

## Funciones

- **Sugerencias de nombre**: al escribir en Nombre aparecen hasta 3 nombres ya registrados (en laptops o
  cubículos) que coinciden, los más recientes primero, sin importar mayúsculas ni acentos. Al elegir uno
  (con el mouse o con las flechas y Enter) se rellenan género, instituto, condición, carrera, semestre,
  motivo y, en cubículos, la cantidad de usuarios con los datos de su último registro. La laptop o el
  cubículo, la fecha y las horas se eligen cada vez. Si un dato no existe en el módulo (por ejemplo DTI
  en cubículos), queda vacío para elegirlo.
- **Formulario**, en este orden: nombre, género (masculino, femenino, no aplica), instituto (ITJO, IUJO, CFJO u Otro),
  condición (estudiante, docente, psicólogo, otro; en laptops también DTI; con psicólogo o DTI, carrera y semestre quedan en "No aplica"; con docente se eligen según el instituto y sus menús también ofrecen "No aplica"), carrera o año (ITJO: año del 1 al 6; IUJO: carrera;
  CFJO: secretariado administrativo, asistente administrativo o analista contable;
  Otro: queda en "No aplica"),
  semestre, nivel o sección (1 a 10 o "No aplica"; con ITJO, sección A a E), cantidad de usuarios (solo cubículos; se escribe el número), fecha de registro (solo cubículos: cuándo se pidió la reserva; viene con la fecha de hoy, no puede ser posterior a hoy y es solo informativa; también aparece en el Historial y el respaldo),
  laptop (1 a 25 y 59 a 80) o cubículo (1 a 6 o Podcast), motivo de uso
  (estudio, tarea, entretenimiento, TEG, didáctico; en laptops también soporte; con **Otro** aparece una casilla
  para escribir el motivo, y se guarda lo escrito), **fecha de la reserva** (un calendario; por
  defecto hoy) y hora de inicio. Los cubículos piden además hora de fin y muestran la duración
  (se calcula sola). Una reserva para más tarde u otro día sale como "Programada" en la lista de en curso,
  no ocupa la laptop o el cubículo hasta su hora de inicio y se puede cancelar; si choca con otra reserva
  del mismo recurso, no se guarda (una laptop sin devolver cuenta como ocupada hasta el final de su día). El botón **Limpiar** vacía los campos y pone
  la hora de inicio en la hora actual.
- **Calendario de cubículos**: la pestaña Reservas de Cubículos muestra la semana (lunes a domingo, de
  7 a. m. a 9 p. m., o más si alguna reserva de la semana queda fuera de ese horario) igual que Salas especiales: flechas, **Hoy**, menús de año, mes y día, y un botón de
  color por cubículo para mostrarlo u ocultarlo. Con **+ Nueva reserva** o un clic en un espacio libre se
  abre el formulario de siempre en una ventana (con el día, la hora y una hora de duración ya puestos).
  La casilla **Préstamo de laptop** muestra un menú con las laptops disponibles; al registrar, se crea también
  el préstamo de esa laptop en Laptops con los mismos datos, fecha y hora de inicio (si la laptop o el cubículo no
  se pueden, no se guarda ninguno). No se ofrece junto con la reserva recurrente.
  La casilla **Reserva recurrente** repite la reserva los días elegidos (lunes a sábado) entre
  **Válida desde** y **Válida hasta**; si alguna fecha choca, no se crea ninguna. Con un clic en una
  reserva se ven sus datos y se puede **Modificar reserva** (todos sus datos: persona, cubículo, fecha,
  horario, motivo…), **Registrar salida** o **Cancelar reserva** en cualquier momento (se borra y no cuenta
  en las estadísticas; en una serie programada: **Solo esta fecha** o **Esta y las siguientes**). Una reserva se
  puede **arrastrar** a otro día u hora. Las ya terminadas se ven más claras y no se mueven. Al pasar el
  mouse sobre una reserva se ven todos sus datos (menos la fecha de registro).
- **En curso**: préstamos o reservas activos; desde ahí se registra la devolución de la
  laptop o la salida del cubículo. Tanto en Laptops como en Cubículos, cada registro tiene el botón
  **Cancelar reserva**: pide confirmación y, al aceptar, borra el registro, actualiza la disponibilidad
  del recurso y lo excluye de las estadísticas. También permite cancelar reservas programadas.
  En los cubículos, el botón del **lápiz** cambia la fecha, el
  horario y la cantidad de usuarios de una reserva (se revisa que no choque con otra; si queda para más tarde, el cubículo
  se libera mientras tanto). En las laptops, la hora de devolución
  se toma sola en el momento y se muestra el **tiempo transcurrido** desde la hora de inicio. En los
  cubículos, al confirmar la salida se guarda la hora exacta de ese momento, aunque sea antes o
  después de la hora de fin, y se indica cuántos minutos se adelantó o se atrasó.
- **Navidad 2026**. El encabezado muestra un pequeño banner navideño desde el 7 de diciembre hasta la medianoche que inicia el 1 de enero de 2027, hora de Caracas.
- **Recordatorio de llaves**. Los viernes, desde las 5:30 p. m. hasta las 7:00 p. m. de Caracas, la aplicación abierta muestra en azul el aviso de entregar las llaves de las salas especiales en vigilancia.
- **Centro de notificaciones** (campana del encabezado): avisa cuando a una reserva de
  cubículo le faltan 10 minutos o menos para su hora de fin, y cuando ya se venció. Los
  avisos nuevos aparecen destacados en la esquina inferior (en rojo los vencidos) y la fila
  se marca en amarillo (por vencer) o en rojo (vencida). Desde la campana se pueden activar
  los avisos del sistema para verlos aunque la página esté en segundo plano. Los minutos se
  cambian en `MINUTOS_AVISO` (`src/services/registroService.ts`).
- **Reservas activas, últimas primero**: en Cubículos y en Salas especiales (debajo del calendario) la lista de
  reservas que aún no terminan muestra primero las últimas en registrarse. En Salas, **Ver** abre sus datos.
  Con base de datos, las de cubículos necesitan la columna `creado` (ver `supabase/esquema.sql`); las
  registradas antes de agregarla quedan después, por su fecha de registro.
- **Sin conexión a internet**: si el navegador pierde la conexión, aparece arriba una franja roja que lo
  dice (en cualquier pantalla); al volver la conexión cambia a **Conexión restablecida** por unos segundos.
- **Hora libre**: en Salas especiales y Cubículos la hora de inicio y de fin se escribe libremente (cualquier
  minuto, también antes de las 7 a. m. o después de las 9 p. m.). Solo se impide si choca con otra reserva del
  mismo cubículo o sala (o si la hora de fin no es posterior a la de inicio). Un cubículo en uso ahora se puede
  reservar para otro horario del mismo día que no se cruce.
- **Salas especiales**: calendario de la semana (lunes a domingo, de 7 a. m. a 9 p. m., o más si hace falta) con las
  reservas de cada sala en su color, lado a lado si coinciden en horario. Las flechas cambian de
  semana, **Hoy** vuelve a la actual y los menús de **año, mes y día** llevan a cualquier fecha (el día
  elegido queda marcado; también se elige con un clic en el nombre del día); los botones de cada sala la muestran u ocultan y dicen cuántas
  reservas tiene esa semana. Se reserva con **+ Nueva reserva** o con un clic en un espacio libre
  (queda elegido ese día y esa hora). El formulario pide sala, institución, carrera o año, semestre,
  hora de inicio y de fin, actividad (con sugerencias o escrita), total de usuarios (libre; la
  capacidad de la sala es solo de referencia), fecha de la reserva (el día en que se usará la sala, la que cuenta para el
  calendario y los choques), fecha de solicitud (cuándo se pidió la sala; solo informativa, no puede ser
  posterior a hoy), solicitado por y profesor(a). No deja reservar una sala ya ocupada a esa hora ni un día pasado. Con un clic en una
  reserva se ven todos sus datos y se puede **Modificar** o **Cancelar reserva**; con solo pasar el mouse
  aparece una vista previa con todos los datos (menos la fecha de solicitud). Una reserva también se
  puede **arrastrar** (con el mouse o el dedo) a otro día u hora, de 15 en 15 minutos y con la misma
  duración; si la sala ya está ocupada a esa hora o el día ya pasó, vuelve a su lugar y se explica por qué.
  Al crear una reserva, la casilla **Reserva recurrente** la repite los días de la semana elegidos (de
  lunes a sábado) entre **Válida desde** y **Válida hasta**; el formulario dice cuántas se crearán. Si
  alguna de esas fechas choca con otra reserva no se crea ninguna y se indica qué fechas chocan. Cada
  fecha de la serie se modifica o se mueve por separado, y al cancelar se elige **Solo esta fecha** o
  **Esta y las siguientes**.
- **Actividad del período** reúne los préstamos de laptops y las reservas de cubículos, Podcast y salas especiales en cuatro tarjetas. La primera página del PDF muestra las mismas cifras para el período y los filtros elegidos.
- **Informes** (ícono de gráfica en el extremo derecho del encabezado): informe de actividades con el formato
  del reporte mensual del CRAI, para un mes (campo **Mes**) o un rango de fechas (por defecto, el mes actual):
  - **Sala Podcast separada de los cubículos**: tiene sus propios totales de reservas, usuarios y horas de uso, detalle por institución y condición, y cuadros y gráficas por género e institución. La separación se aplica también al PDF y a su detalle de reservas, incluidos los registros históricos. Los filtros se aplican a ambos servicios; Podcast no suma en las métricas de cubículos.
  - **Beneficiarios alcanzados por servicio prestado**: para cubículos y laptops, los totales (reservas o
    solicitudes, por estudiantes, docentes y otros, usuarias, usuarios, usuarios en cubículos y tiempo total)
    y el detalle por institución (ITJO, IUJO, CFJO, Otros y Otros (DTI)) y por condición: cantidad, cursantes
    de cada carrera o año, motivos de uso, usuarios en cubículos y horas de uso. Para **salas especiales**
    (que no piden género ni condición): total de reservas, usuarios en salas, reservas de cada sala y tiempo
    total, y por institución el detalle de cada sala: cantidad, cursantes, actividades, usuarios y horas de uso.
  - **Cuadros comparativos progresivos**: los últimos 13 meses hasta el mes del informe, por género, por
    institución, usuarios de cubículos y horas de uso de cubículos y de laptops, y para salas especiales: reservas
    por institución, reservas de cada sala, usuarios y horas de uso; cada cuadro con su gráfica.
  En pantalla el informe empieza como **vista previa** (portada y totales de cada servicio); cada botón
  **Ver más** agrega una parte: primero el detalle por institución y luego cada grupo de cuadros comparativos.
  Al cambiar el mes o las fechas se vuelve a la vista previa.
  Las horas de laptops van de la hora de inicio a la devolución; las de cubículos, hasta la salida real (si
  sigue activa, hasta la hora de fin); las de salas, de la hora de inicio a la de fin. El botón **Descargar PDF** guarda siempre el informe completo con membrete y, al
  final, el **detalle** de cada préstamo y cada reserva del período (también las de salas especiales). Los textos de logros, metas y
  conclusiones del reporte se escriben a mano; el sistema no los genera.
- **Espacios de Cubículos**: un cubículo con una reserva a futuro muestra **Programada**. Si está libre, dice cuánto
  tiempo seguirá libre hasta esa reserva (por ejemplo, "Libre por 1 h 34 min, hasta su reserva hoy a las 6:08 p. m.");
  si está en uso, cuándo es la próxima.
- **Horas de préstamo de laptops por mes**: en Informes, debajo de los servicios, una tabla con cada mes del año
  del informe (de enero al mes elegido): préstamos, horas del mes y horas acumuladas en el año, con la fila TOTAL.
  Debajo, **Horas por laptop**: cada laptop prestada en el año, con sus horas de cada mes, su total y sus
  préstamos. Las dos van también en el PDF. Las horas van de la salida a la devolución; un préstamo sin devolver aún no suma.
- **Respaldo**: en Informes, el botón **Descargar respaldo (Excel)** guarda un archivo con
  los préstamos de laptops, las reservas de cubículos y las de salas especiales (una hoja para cada uno, una fila
  por registro con su fecha; en salas, también la duración y si es recurrente): todos, los de un año
  o los de un mes (se cuentan por la fecha de inicio, en hora de Caracas). Si la devolución o salida fue otro día,
  su columna muestra también la fecha.
- **Copia completa del sistema**: en Informes, **Exportar copia completa** descarga un archivo `.json` con
  toda la información cargada (laptops y cubículos con su estado, préstamos, reservas de cubículos y de salas
  especiales). **Importar copia…** lee ese archivo, muestra qué trae y, tras confirmar (contraseña del usuario;
  sin base de datos, escribir REEMPLAZAR), deja el sistema exactamente como estaba en la copia: lo que no esté en
  ella se borra. Primero guarda lo de la copia y después borra lo sobrante, así que un corte a mitad no pierde datos.
  Sirve también para pasar la información de una computadora a otra, o del navegador a la base de datos.
- **Borrar todos los registros**: al final de Informes. Deja en 0 préstamos y reservas (y libera
  laptops y cubículos en uso). Pide la contraseña del usuario para confirmar (sin base de datos,
  escribir BORRAR) y ofrece descargar el respaldo antes. No se puede deshacer.
- **Páginas de 30**: cada tabla muestra como máximo 30 registros; si hay más, aparecen flechas
  (« ‹ › ») para pasar de página. El número se cambia en `REGISTROS_POR_PAGINA`
  (`src/hooks/usePaginacion.ts`).
- **Hora de Caracas**: todas las horas se muestran y se registran en hora de Caracas,
  Venezuela, aunque la computadora tenga otra zona horaria, y en formato de 12 horas ("3:47 p. m.") en pantallas,
  avisos, Excel y PDF. Los campos donde se escribe la hora usan el formato que tenga configurado el navegador.
- **Equipos / Espacios** (pestaña de laptops / cubículos): estado de cada uno y opción de enviarlo a mantenimiento.
  En **Salas especiales → Espacios**, el botón «A mantenimiento» pide la fecha y hora en que comienza (y, si se
  quiere, el fin y el motivo); desde ese momento la sala no se puede reservar hasta pulsar «Marcar disponible».
  Necesita la tabla `mantenimiento_salas` (ver `supabase/salas-especiales.sql`).
  En **Cubículos → Espacios**, incluido **Podcast**, se usa el mismo formulario: inicio, fin opcional y motivo.
  El mantenimiento futuro puede cancelarse; uno activo se termina con «Marcar disponible».
  El calendario muestra los períodos de mantenimiento y avisa de reservas existentes que coinciden, sin borrarlas.
  Las reservas nuevas, modificadas, recurrentes o arrastradas no pueden cruzarse con esos períodos.
  Fuera del período se permite reservar; al llegar el fin indicado deja de mostrarse en mantenimiento.
  La copia completa incluye estos mantenimientos; las copias antiguas siguen siendo compatibles.

  **Configuración en Supabase (una sola vez):** abra **SQL Editor**, copie el contenido de
  `supabase/mantenimiento-cubiculos.sql` y pulse **Run**. El script crea la tabla con permisos para
  bibliotecarios y activa las actualizaciones en vivo; no borra datos. Sin ejecutar el script,
  el resto de la aplicación sigue funcionando y el formulario indica qué falta al intentar guardar.
  En modo local no hace falta ejecutar SQL.
- **Historial** (ícono de reloj): todos los registros, con búsqueda. En los cubículos muestra la hora real de
  salida, cuánto antes o después de lo previsto fue y el tiempo real de uso (también en el Excel y el PDF).
- **Resumen**: disponibles, en uso, en mantenimiento y (en cubículos) reservas vencidas. Al pasar el mouse por
  **Disponibles** se ven los números de las laptops o cubículos disponibles; si no queda ninguno, la tarjeta se pone roja.

Reglas incluidas: solo se usan laptops o cubículos disponibles (los ocupados o en
mantenimiento aparecen desactivados en el menú) y, en los cubículos, la hora de fin debe ser posterior a la de inicio.

## Estructura (por componentes)

```
src/
├── config/
│   ├── modulos.ts        Módulos (laptops, cubículos): cantidad, tablas y textos
│   ├── opciones.ts       Opciones de los menús desplegables
│   └── salas.ts          Salas especiales: nombres, capacidad y colores
├── types/            Tipos de datos (Recurso, Registro…)
├── data/             Acceso a datos
│   ├── repository.ts             Interfaz `Repositorio`
│   ├── supabaseRepository.ts     Implementación con Supabase
│   ├── localStorageRepository.ts Implementación en el navegador
│   └── index.ts                  Aquí se elige qué implementación usar
├── services/
│   └── registroService.ts        Reglas del negocio (registrar, finalizar, validar)
├── hooks/
│   ├── useBiblioteca.ts          Carga y refresca los datos
│   └── useSesion.ts              Inicio de sesión de bibliotecarios
├── utils/            Fechas e IDs
├── components/       Una carpeta por componente
│   ├── Encabezado/        Título, módulos, pestañas y cerrar sesión
│   ├── Login/             Pantalla de inicio de sesión
│   ├── Resumen/           Tarjetas con totales
│   ├── EstadoBadge/       Etiqueta de color para estados
│   ├── RecursoList/       Estado de las laptops o cubículos
│   ├── RegistroForm/      Formulario de préstamo o reserva
│   ├── RegistrosActivos/  Registros en curso y devolución o salida
│   ├── Historial/         Historial de préstamos o reservas
│   └── Salas/             Salas especiales: calendario semanal y formulario
├── styles/global.css  Estilos y colores (variables al inicio)
└── App.tsx            Une los componentes
```

## Cambios comunes

> Si trabaja con un asistente de código como Codex, este lee las instrucciones del proyecto en
> [`AGENTS.md`](AGENTS.md).

| Quiero… | Archivo |
|---|---|
| Agregar o cambiar una sala especial (nombre, capacidad, color) | `SALAS` en `src/config/salas.ts` |
| Cambiar las opciones de un menú (institutos, carreras, años, motivos…) | `src/config/opciones.ts` |
| Cambiar las laptops o cubículos del menú (cantidad, o nombres como Podcast) | `opciones` y `NOMBRES_RECURSOS` en `src/config/modulos.ts` |
| Agregar otro módulo (por ejemplo, salas) | una entrada en `src/config/modulos.ts` y sus tablas en `supabase/esquema.sql` |
| Cambiar o agregar reglas | `src/services/registroService.ts` |
| Agregar un campo al formulario | `src/types/index.ts`, `src/components/RegistroForm/RegistroForm.tsx` y la base de datos |
| Cambiar colores | variables al inicio de `src/styles/global.css` |
| Cambiar las tablas de la base de datos | `supabase/esquema.sql` y `src/data/supabaseRepository.ts` |
| Usar otra base de datos | crear una clase que implemente `Repositorio` y usarla en `src/data/index.ts` |

> Sin Supabase los datos viven solo en ese navegador y esa computadora.


### Devolución automática de laptops

En Laptops, la casilla **Devolución automática** está disponible al crear o editar un préstamo,
tanto individual como en masa. Al activarla aparecen **Fecha de finalización** y **Hora de
finalización**, ambas obligatorias y en hora de Caracas. Pueden ser de otro día, siempre después
del inicio y del momento actual. Al desactivarla se ocultan los campos y se quita la programación
al guardar. **Limpiar** también desactiva la casilla.

En préstamos existentes use el lápiz individual o **Préstamo en masa → Editar** para activar,
cambiar o desactivar la programación; si ya tienen un fin guardado, la casilla aparece activada.
Al editar el grupo, los cambios se aplican a todas sus laptops. La programación se mantiene al
alternar entre préstamo individual y en masa. El cintillo y cada fila muestran el fin programado.

Al vencer, el préstamo pasa al historial con la hora fijada como devolución, actualiza la disponibilidad
de la laptop y suma las horas de uso hasta ese momento. Puede registrar una devolución antes de
esa fecha; el cierre automático respeta las devoluciones ya guardadas. No modifica cubículos ni salas.

**Activar el cierre con la web cerrada (una sola vez):**

1. Abra su proyecto en Supabase → **SQL Editor** → **New query**.
2. Copie todo el archivo `supabase/finalizacion-laptops.sql` y pulse **Run**. No borra datos:
   programa el cierre de los préstamos con fecha de fin, incluidos los que ya hayan vencido.
3. El resultado debe mostrar `crai-finalizar-laptops` con `active = true`. La tarea revisa cada
   minuto; la devolución se guarda con la hora exacta fijada, aunque se procese segundos después.

Se reutiliza la columna existente `prestamos.hora_fin`, sin agregar columnas. Antes de ejecutar el
script puede guardar y editar las fechas, pero Supabase no hará el cierre automático. En modo local
(sin Supabase), se revisa cada diez segundos mientras la app esté abierta, desde cualquier módulo,
y al volver a abrirla se procesan los vencidos con su hora fijada.

Referencia de configuración: [Supabase Cron](https://supabase.com/docs/guides/cron/quickstart).

Pruebas de la programación de laptops: `npm test` (datos en memoria, sin conexión a Supabase).


### Solicitado por en laptops

Al crear o editar un préstamo individual o en masa, active **Solicitado por** para anotar el nombre de quien pide la reserva. El nombre del registro formal sigue en **Nombre**. Desactive la casilla al editar para retirar el solicitante.

En una instalación existente de Supabase, abra **SQL Editor**, ejecute el contenido de [solicitado-por-laptops.sql](supabase/solicitado-por-laptops.sql) y publique la actualización. El script agrega una columna opcional y conserva los registros existentes. En modo local el campo funciona directamente.

En **Cubículos**, la misma casilla aparece al crear o modificar una reserva. En una serie recurrente se guarda el solicitante en cada fecha. Para habilitar su almacenamiento en Supabase, ejecute [solicitado-por-cubiculos.sql](supabase/solicitado-por-cubiculos.sql) en **SQL Editor** antes de publicar.

### Préstamos de libros

En **Libros**, complete los datos personales, académicos y del ejemplar. El instituto determina las carreras o años y secciones disponibles. Con instituto **No aplica**, ambos campos se completan automáticamente. **Modificar o devolver** permite corregir los datos, consultar el vencimiento y los días de retraso y registrar la devolución. Consulte los libros devueltos en **Ver historial**.

Antes de publicar, ejecute [libros.sql](supabase/libros.sql) en el editor SQL de Supabase. Crea la tabla de libros para los usuarios autenticados. En modo local se usa el navegador. Los informes y respaldos generales aún no incluyen Libros.

El plazo de Libros es de 15 días de lunes a viernes a partir del día siguiente al préstamo, según la fecha de Caracas. El retraso cuenta solo días hábiles posteriores al vencimiento y se fija al registrar la devolución.

Al día siguiente de la fecha límite, cada préstamo activo vencido muestra **Preparar correo**. Se abre la aplicación de correo configurada con el destinatario, el asunto y el recordatorio del libro. Revise el mensaje y pulse **Enviar** allí. El botón desaparece al registrar la devolución.
