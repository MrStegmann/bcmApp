# Feature Specification: Sincronización en la Nube y Caché Local

**Feature Branch**: `025-cloud-sync-cache`

**Created**: 2026-12-19

**Status**: Draft

**Input**: User description: "Tras realizar login, la aplicación debe comprobar si existen datos en logal y compararlos con las versiones en la base de datos. Si no hay datos en local, simplemente obtiene la información con normalidad. Si hay datos en local no sincronizados con la base de datos en la nube, deberá preguntar bajo un modal al usuario si desea sincronizar los datos locales o descartarlos. Ambas opciones deben preguntar al usuario si está seguro explicando las consecuencias de esa acción. Solo deben existir datos en local si dispositivo movil se ha quedado sin conexion en algún momento. Si antes de que la aplicación se cierre se recupera conexión, la aplicación debe sincronizar automáticamente la información en la nube. La base de datos local del movil pasa a ser una caché. Siempre que se sincronice con éxito con la DB en la nube. Todos los datos, mientras se tenga conexión, ahora deberán enviarse al backend para ser guardadas en la nube. Si el backend es inaccesible incluso con conexión, se guardará en la DB local hasta que se logre conectar con backend."

## Clarifications

### Session 2026-12-19

- Q: Cuando la aplicación recupera conexión durante una sesión activa y ejecuta la sincronización automática, ¿qué debe hacer si detecta que un registro modificado localmente también cambió en la nube? → A: Pausar la sincronización de los conflictos y mostrar el modal de decisión (sincronizar o descartar con doble confirmación).
- Q: Tras sincronizar con éxito los datos pendientes con la nube, ¿qué debe conservar el almacenamiento local del móvil? → A: Conservar una copia sincronizada de solo lectura (caché limpia, sin cambios pendientes) que se actualiza desde la nube.
- Q: Si hay varios cambios locales pendientes y durante la sincronización algunos se guardan en la nube pero otros fallan, ¿cómo debe proceder la aplicación? → A: Confirmar individualmente los cambios aceptados por la nube y mantener únicamente los fallidos como pendientes para reintento.
- Q: Mientras la aplicación guarda cambios localmente (sin conexión o con el servicio inaccesible) o está sincronizando automáticamente en segundo plano, ¿qué aviso visual debe mostrar al usuario? → A: Mostrar un indicador visual discreto y persistente (por ejemplo, banner o icono sutil de "Offline / Pendiente / Sincronizando") sin popups bloqueantes.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Guardado Directo en la Nube con Respaldo Local (Priority: P1)

Como usuario autenticado que gestiona equipos, jugadores, partidos y estadísticas desde la aplicación móvil, necesito que toda la información que cree, modifique o elimine se guarde directamente en la nube cuando haya conexión y el servicio esté disponible, y que únicamente se almacene de forma local como respaldo temporal cuando no haya conexión o el servicio resulte inaccesible.

**Why this priority**: Establece la nube como la fuente única de verdad y evita que los usuarios pierdan trabajo cuando pierden cobertura o el servicio falla temporalmente. Sin este cambio fundamental, la detección y sincronización de datos locales pendientes no tiene sentido.

**Independent Test**: Se puede probar realizando cambios con conexión activa (verificando que se reflejan en la nube sin generar datos pendientes locales) y repitiendo la operación sin conexión o con el servicio inaccesible (verificando que los cambios se conservan localmente como pendientes sin perderse).

**Acceptance Scenarios**:

1. **Given** que el usuario tiene sesión iniciada, el dispositivo tiene conexión y el servicio en la nube está accesible, **When** el usuario crea, edita o elimina un registro, **Then** el cambio se envía y persiste directamente en la nube y no queda ningún registro local pendiente de sincronizar.
2. **Given** que el usuario tiene sesión iniciada y el dispositivo no tiene conexión a internet, **When** el usuario crea, edita o elimina un registro, **Then** el cambio se guarda localmente marcado como pendiente de sincronización y el usuario puede seguir trabajando sin pérdida de datos.
3. **Given** que el dispositivo reporta tener conexión a internet pero el servicio en la nube está inaccesible (caído o no responde), **When** el usuario realiza un cambio, **Then** el sistema guarda el cambio localmente como pendiente de sincronización hasta que el servicio vuelva a estar disponible.
4. **Given** que los datos ya están sincronizados con éxito con la nube, **When** la aplicación consulta la información del usuario, **Then** el almacenamiento local actúa únicamente como caché sincronizada de lectura sin mantener cambios locales pendientes.

---

### User Story 2 - Detección y Decisión Post-Login ante Datos Locales No Sincronizados (Priority: P1)

Como usuario que inicia sesión en la aplicación, necesito que el sistema compruebe automáticamente si existen datos locales pendientes y los compare con las versiones en la nube. Si no existen diferencias pendientes, debo entrar normalmente; si existen datos locales sin sincronizar, debo ver un modal claro donde elegir si deseo sincronizarlos con la nube o descartarlos, confirmando siempre mi decisión tras conocer sus consecuencias.

**Why this priority**: Es la protección principal frente a sobrescrituras accidentales o pérdidas irreversibles de datos al iniciar sesión tras haber trabajado sin conexión.

**Independent Test**: Se puede probar en dos escenarios tras el login: (a) sin datos locales pendientes (la app carga datos de la nube sin mostrar modal), y (b) con datos locales modificados/creados sin sincronizar (aparece el modal con ambas opciones y sus respectivos pasos de doble confirmación con consecuencias explícitas).

**Acceptance Scenarios**:

1. **Given** que el usuario completa el inicio de sesión y no existen datos locales pendientes de sincronización, **When** la aplicación realiza la comprobación inicial, **Then** no se muestra ningún modal de conflicto y la aplicación obtiene y muestra la información actual desde la nube con normalidad.
2. **Given** que el usuario completa el inicio de sesión y existen datos locales no sincronizados respecto a la versión en la nube, **When** la aplicación compara los datos locales con los de la nube, **Then** se muestra un modal bloqueante preguntando si desea **Sincronizar los datos locales** o **Descartar los datos locales**, impidiendo continuar hasta que el usuario tome una decisión confirmada.
3. **Given** que el modal de decisión está visible, **When** el usuario selecciona **Sincronizar los datos locales**, **Then** se muestra un paso de confirmación preguntando si está seguro y explicando claramente las consecuencias (que los cambios locales se subirán a la nube y actualizarán o sobrescribirán las versiones existentes en la nube para los registros afectados), ofreciendo confirmar o volver atrás.
4. **Given** que el modal de decisión está visible, **When** el usuario selecciona **Descartar los datos locales**, **Then** se muestra un paso de confirmación preguntando si está seguro y explicando claramente las consecuencias (que los cambios locales no sincronizados se eliminarán de forma permanente e irreversible y se reemplazarán por los datos de la nube), ofreciendo confirmar o volver atrás.
5. **Given** que el usuario está en la pantalla de confirmación de cualquiera de las dos opciones, **When** decide cancelar/volver atrás, **Then** no se ejecuta ninguna acción destructiva ni de subida y regresa al modal inicial de selección conservando los datos locales intactos.
6. **Given** que el usuario confirma **Sincronizar los datos locales** y la sincronización finaliza con éxito, **When** el proceso concluye, **Then** los datos quedan actualizados en la nube, el almacenamiento local queda actualizado como caché sincronizada sin datos pendientes y el usuario accede normalmente a la aplicación.
7. **Given** que el usuario confirma **Descartar los datos locales**, **When** el proceso concluye, **Then** todos los cambios locales no sincronizados se eliminan, la caché local se refresca con los datos de la nube y el usuario accede normalmente a la aplicación.

---

### User Story 3 - Sincronización Automática al Recuperar Conexión en la Sesión Activa (Priority: P2)

Como usuario que perdió conexión temporalmente o no pudo contactar con el servicio mientras usaba la aplicación, necesito que si la conexión y el acceso al servicio se recuperan antes de cerrar la aplicación, los datos guardados localmente se sincronicen automáticamente con la nube sin que yo tenga que intervenir manualmente.

**Why this priority**: Minimiza la aparición de conflictos en futuros inicios de sesión y garantiza que los cambios hechos durante cortes breves de red lleguen a la nube cuanto antes y de forma transparente.

**Independent Test**: Se puede probar realizando uno o más cambios sin conexión (o con el servicio inaccesible), restableciendo la conexión antes de cerrar la aplicación, y verificando que los cambios se envían automáticamente a la nube y la caché local queda limpia de datos pendientes.

**Acceptance Scenarios**:

1. **Given** que el usuario tiene cambios pendientes guardados localmente porque perdió conexión durante la sesión actual, **When** el dispositivo recupera la conexión a internet y el servicio en la nube está accesible antes de cerrar la aplicación, **Then** la aplicación inicia automáticamente la sincronización de los cambios pendientes hacia la nube.
2. **Given** que el usuario tiene cambios pendientes porque el servicio en la nube estuvo inaccesible a pesar de tener internet, **When** el servicio vuelve a responder durante la misma sesión, **Then** la aplicación sincroniza automáticamente los cambios pendientes hacia la nube.
3. **Given** que la sincronización automática finaliza con éxito, **When** se completa la operación, **Then** no quedan datos pendientes de sincronizar en el dispositivo y el almacenamiento local refleja la versión sincronizada de la nube.
4. **Given** que durante la sincronización automática la conexión vuelve a fallar o el servicio deja de responder, **When** la operación se interrumpe, **Then** los datos pendientes no sincronizados permanecen seguros en el almacenamiento local para reintentarse en la próxima recuperación de conexión o detectarse en el siguiente inicio de sesión.
5. **Given** que durante la sincronización automática se detecta que un registro modificado localmente también cambió en la nube, **When** ocurre el conflicto de versión, **Then** la aplicación pausa la sincronización de los registros en conflicto y muestra el modal de decisión (sincronizar o descartar con doble confirmación y explicación de consecuencias) sin sobrescribir silenciosamente la nube.

---

### Edge Cases

- **Pérdida de conexión durante la sincronización post-login**: Si el usuario confirma "Sincronizar" en el modal y la conexión se pierde a mitad del proceso, los datos no sincronizados deben mantenerse intactos localmente, informar claramente al usuario que la sincronización no pudo completarse y permitir reintentar o continuar según corresponda sin pérdida de datos.
- **Comparación tras login cuando hay datos locales de solo caché (sin cambios pendientes)**: Si el dispositivo contiene datos locales que coinciden con la versión de la nube (caché limpia sin modificaciones pendientes), el sistema NO debe mostrar el modal de decisión; simplemente debe obtener/refrescar la información de la nube con normalidad.
- **Múltiples cambios sobre el mismo registro sin conexión**: Si el usuario edita un mismo registro varias veces sin conexión (o lo crea y luego lo elimina antes de reconectarse), el sistema debe sincronizar el estado final coherente del registro en la nube.
- **Inicio de sesión con una cuenta distinta en el mismo dispositivo**: Si quedaron datos locales sin sincronizar de un usuario anterior, los datos pendientes deben estar asociados al usuario que los generó para evitar que otro usuario suba o descarte inadvertidamente cambios ajenos.
- **Reconexión sin servicio disponible**: El dispositivo indica conexión de red activa (por ejemplo, Wi-Fi o datos móviles), pero el servicio en la nube sigue inaccesible. La sincronización automática no debe considerarse exitosa ni borrar los datos pendientes hasta confirmar que el servicio recibió y persistió los cambios.
- **Cierre inesperado de la aplicación con datos pendientes**: Si la aplicación se cierra o se queda sin batería mientras había cambios pendientes sin sincronizar, dichos cambios deben permanecer persistidos localmente para ser detectados y gestionados en el siguiente inicio de sesión.
- **Respuesta de conflicto de versión desde la nube**: Si un registro local pendiente corresponde a una versión anterior a la que actualmente existe en la nube (por ejemplo, fue modificado desde otro dispositivo), debe considerarse una diferencia no sincronizada y activar el flujo de decisión del modal tras el login.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema MUST enviar directamente al servicio en la nube todas las operaciones de creación, modificación y eliminación realizadas por el usuario mientras el dispositivo tenga conexión y el servicio sea accesible.
- **FR-002**: El sistema MUST almacenar los cambios localmente como datos pendientes de sincronización únicamente cuando el dispositivo carezca de conexión a internet o cuando, teniendo conexión, el servicio en la nube sea inaccesible.
- **FR-003**: El almacenamiento local del dispositivo MUST funcionar como una caché sincronizada de solo lectura que se actualiza desde la nube cuando no existan operaciones pendientes; tras cada sincronización exitosa con la nube, se conserva la copia limpia actualizada para lectura y comparación de versiones, sin mantener ningún dato marcado como pendiente local.
- **FR-004**: Tras completar un inicio de sesión exitoso, el sistema MUST comprobar si existen datos locales no sincronizados y compararlos con las versiones actuales existentes en la base de datos en la nube antes de presentar el contenido principal.
- **FR-005**: Si tras el inicio de sesión no existen datos locales pendientes ni diferencias respecto a la nube, el sistema MUST obtener la información de la nube y continuar con el flujo normal sin mostrar ningún modal de sincronización.
- **FR-006**: Si tras el inicio de sesión existen datos locales no sincronizados respecto a la nube, el sistema MUST mostrar un modal que impida avanzar hasta que el usuario elija entre **Sincronizar datos locales** o **Descartar datos locales**.
- **FR-007**: Al elegir **Sincronizar datos locales**, el sistema MUST mostrar una confirmación explícita preguntando si el usuario está seguro y explicando las consecuencias (los datos locales pendientes se subirán a la nube y actualizarán o sobrescribirán las versiones correspondientes en la nube).
- **FR-008**: Al elegir **Descartar datos locales**, el sistema MUST mostrar una confirmación explícita preguntando si el usuario está seguro y explicando las consecuencias (los datos locales pendientes se eliminarán de forma permanente e irreversible y se reemplazarán por la información de la nube).
- **FR-009**: En ambos pasos de confirmación, el usuario MUST poder cancelar/volver atrás para regresar al modal de elección inicial sin que se modifique ni elimine ningún dato local ni en la nube.
- **FR-010**: Al confirmar la opción **Sincronizar datos locales**, el sistema MUST enviar los cambios pendientes a la nube, confirmar individualmente cada cambio aceptado actualizándolo en la caché limpia, y mantener pendientes únicamente los cambios que hayan fallado.
- **FR-011**: Al confirmar la opción **Descartar datos locales**, el sistema MUST eliminar todos los datos locales pendientes y refrescar la caché local con los datos obtenidos de la nube.
- **FR-012**: Si durante la sesión activa se recupera la conexión a internet y el servicio en la nube vuelve a estar accesible antes de cerrar la aplicación, el sistema MUST iniciar automáticamente la sincronización de los datos locales pendientes hacia la nube; si detecta que un registro modificado localmente también cambió en la nube, MUST pausar la sincronización de los registros en conflicto y mostrar el modal de decisión con doble confirmación.
- **FR-013**: Si la sincronización automática o manual falla parcial o totalmente por pérdida de conexión o indisponibilidad del servicio, el sistema MUST conservar íntegros únicamente los cambios pendientes que no fueron confirmados por la nube para que puedan reintentarse posteriormente.
- **FR-014**: Los datos locales pendientes de sincronización MUST estar asociados al usuario que los originó para evitar mezclar, sobrescribir o descartar datos entre distintas cuentas.
- **FR-015**: Mientras existan cambios locales pendientes, ausencia de conexión, indisponibilidad del servicio o una sincronización automática en curso, el sistema MUST mostrar un indicador visual discreto y persistente de estado sin lanzar popups bloqueantes.

### Key Entities *(include if feature involves data)*

- **Dato de Dominio Sincronizable**: Cualquier entidad gestionada por la aplicación que requiere persistencia en la nube (por ejemplo, clubes, equipos, jugadores, partidos, estadísticas de jugadores) junto con su información de versión o estado de actualización que permite compararla con la nube.
- **Registro Local Pendiente (Cola de Cambios Offline)**: Cambio creado, modificado o eliminado en el dispositivo durante ausencia de conexión o indisponibilidad del servicio, que incluye el identificador del usuario propietario, el tipo de operación, el contenido del cambio y la marca temporal/versión necesaria para compararlo y sincronizarlo con la nube.
- **Caché Local Sincronizada**: Copia local temporal de los datos de la nube utilizada para lectura rápida y continuidad visual, que no contiene cambios pendientes ni diverge del estado confirmado en la nube tras una sincronización exitosa.
- **Estado de Conectividad y Accesibilidad**: Distinción entre (a) dispositivo sin red, (b) dispositivo con red pero servicio en la nube inaccesible, y (c) dispositivo con red y servicio en la nube disponible.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: El 100% de las operaciones de escritura realizadas con conexión y servicio disponible se reflejan en la nube sin generar registros locales pendientes de sincronización.
- **SC-002**: El 100% de las operaciones de escritura realizadas sin conexión o con el servicio inaccesible se conservan localmente sin pérdida de datos y quedan listas para sincronizarse.
- **SC-003**: En el 100% de los inicios de sesión sin datos locales pendientes, el usuario accede a la información de la nube sin que aparezca ningún modal de sincronización o conflicto.
- **SC-004**: En el 100% de los inicios de sesión con datos locales pendientes, el usuario visualiza el modal de decisión y debe completar obligatoriamente el paso de confirmación con explicación de consecuencias antes de sincronizar o descartar.
- **SC-005**: Cuando la conexión y el acceso al servicio se recuperan antes de cerrar la aplicación, la sincronización automática se inicia en menos de 10 segundos y deja cero datos pendientes en el dispositivo una vez confirmada por la nube.
- **SC-006**: Ningún fallo de red o caída del servicio durante un intento de sincronización (automático o manual) provoca la eliminación o corrupción de los datos locales pendientes.
- **SC-007**: Al menos el 90% de los usuarios pueden entender sin ayuda adicional la diferencia y consecuencias entre sincronizar y descartar datos locales en el primer intento.

## Assumptions

- La aplicación móvil ya cuenta con un flujo de autenticación/login funcional y conectividad con un servicio backend respaldado por una base de datos en la nube.
- Cuando el usuario confirma **Sincronizar los datos locales** en el modal post-login, los cambios locales prevalecen sobre las versiones previas de los mismos registros en la nube (política predeterminada de sobrescritura controlada por confirmación explícita del usuario).
- La caché local puede conservar una copia de lectura de los datos ya sincronizados para agilizar la experiencia de usuario y detectar comparaciones de versión, pero ningún cambio local sin sincronizar debe persistir una vez confirmada la sincronización con la nube.
- La detección de accesibilidad del servicio en la nube se basa en intentar/verificar la comunicación efectiva con el servicio, no únicamente en el indicador de red del sistema operativo del dispositivo.
- La sincronización automática mientras la aplicación está abierta ocurre en segundo plano sin bloquear innecesariamente el uso de la app (mostrando únicamente un indicador discreto de estado), salvo cuando exista un conflicto o durante la decisión obligatoria del modal tras el login.
- El formato visual y diseño exacto del modal (colores, iconos, tipografía) seguirá los lineamientos de diseño ya establecidos en la aplicación móvil.
