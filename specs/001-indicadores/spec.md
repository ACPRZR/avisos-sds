# Spec — Indicadores (app de escritorio para seguimiento SDS)

| Campo | Valor |
|---|---|
| Versión | 0.8 (vistas Pila/Círculos, el Foco sobre la pantalla de origen y escala de color de urgencia en prueba) |
| Fecha | 2026-12-14 |
| Estado | Borrador: hay preguntas abiertas marcadas con `[POR CONFIRMAR]` |
| Reemplaza a | App HTML offline v1 (archivo único con SheetJS) |
| Documentos relacionados | `plan.md` (cómo se construye) · `tasks.md` (tareas en orden) |

> **Cómo leer este documento.** Este archivo describe **qué** hace la app y **por qué**. No dice cómo se programa: eso está en `plan.md`. Si algo de aquí cambia, se actualiza primero este archivo y después el plan y las tareas.

---

## 1. Resumen

### 1.1 Problema
El equipo SDS recibe cada cierto tiempo el Excel **Reporte_Indicadores**, que lista pendientes por participante: niños que no escriben, cartas relacionales, cartas de presentación, actualizaciones y regalos. Con ese reporte el equipo tiene que:

1. Saber qué **FCP** acumulan más atrasos.
2. **Avisar** al personal de cada FCP por WhatsApp.
3. **Medir** si los avisos sirvieron (si los atrasos bajan en el siguiente reporte).

La v1 (un HTML offline) cubría lo básico, pero era difícil de usar, se veía mal y **no compartía datos** entre personas: cada uno tenía sus propios contactos e historial.

### 1.2 Objetivo
Una app de escritorio para Windows (Electron), llamada **Indicadores**, para **responder rápido a lo urgente**. No es otro BI con indicadores: cruza la información del reporte y muestra **solo las FCP que necesitan atención**, ordenadas por urgencia. **Varias personas** la usan a la vez sobre una **carpeta compartida de OneDrive**, de modo que todos ven el mismo reporte, los mismos contactos y el mismo historial de avisos.

### 1.3 Principios de producto
- **No es un BI.** Solo aparece lo que necesita atención; lo que está en zona no ocupa pantalla.
- **Lo urgente primero.** Al abrir la app se ve de inmediato qué FCP necesita atención y por qué.
- **Una acción en un clic.** Cada alerta trae su acción principal ("Enviar aviso") sin navegar a otra pantalla.
- **La persona decide.** La app prepara el mensaje; el usuario revisa y presiona enviar en WhatsApp. Nada se envía solo.
- **Medir, no suponer.** Cada aviso guarda una "foto" de los atrasos de ese momento para comparar después.

---

## 2. Usuarios y roles

| Rol | Quién | Puede |
|---|---|---|
| **Admin** | 1 o más personas definidas en la configuración | Todo lo del gestor + **cargar el reporte Excel**, editar plantillas de mensaje, usuarios, umbrales y ajustes |
| **Gestor** | Cualquier persona con acceso a la carpeta compartida | Ver todo, enviar avisos, anular avisos propios, editar contactos de FCP, agregar notas, exportar |

- **Mi área:** la primera vez que abre la app, cada persona escribe su nombre y elige sus FCP. Es un **filtro personal, no una restricción**: por defecto ve sus FCP, pero puede cambiar a "Todas las FCP" en cualquier momento.
- El control de acceso real son los **permisos de la carpeta de OneDrive**. Los roles dentro de la app evitan errores, pero no son un mecanismo de seguridad fuerte.

---

## 3. Glosario

| Término | Significado |
|---|---|
| **FCP** | Socio local (iglesia/centro). Tiene un contacto de personal y **un número de celular**. |
| **Participante** | Niño/a registrado, identificado por **ID Participante** (llave de unión entre hojas). |
| **Indicador** | Tipo de pendiente que se mide (p. ej. "Cartas relacionales"). |
| **Pendiente / atraso** | Una fila del reporte que indica que algo falta para un participante (o para un FCP si no hay ID). |
| **Reporte** | Una carga del Excel Reporte_Indicadores publicada por un admin. Se conservan todos. |
| **Aviso** | Un mensaje de WhatsApp preparado por la app y enviado manualmente por un usuario a un FCP. |
| **Foto de atrasos** | Copia de los pendientes del FCP en el momento del aviso (qué participantes, en qué indicador). |
| **Avance** | Porcentaje de pendientes de una foto que ya no aparecen en un reporte posterior. |
| **Fuera de zona** | Pendiente que el propio Excel ya considera fuera de rango (§6.1). Solo esos cuentan como "problema". |
| **Puntaje de urgencia** | Mezcla de cuántos indicadores tiene fuera de zona una FCP y cuántos pendientes fuera de zona acumula (§7). |
| **Mi área** | Las FCP que una persona eligió para ver por defecto. No limita lo que puede ver. |
| **Casos urgentes** | Pantalla principal: solo las FCP con algo fuera de zona, ordenadas por puntaje de urgencia. |
| **Foco de FCP** | Vista que se abre al elegir una FCP: el código al centro y, alrededor, sus indicadores fuera de zona y todo lo necesario para actuar. |
| **Cruce por participante** | Para cada participante, en qué otros indicadores también está fuera de zona. |
| **Espacio de datos** | La carpeta compartida donde viven reportes, configuración y eventos. |

---

## 4. Historias de usuario

Prioridades: **P1** = necesario para el MVP · **P2** = segunda entrega · **P3** = mejora.
Cada historia se puede probar sola, sin depender de las siguientes.

### US1 — Cargar un reporte (P1, admin)
*Como admin, quiero cargar el Excel Reporte_Indicadores y revisar lo que la app entendió antes de publicarlo, para que todo el equipo trabaje con datos correctos.*

**Escenarios de aceptación**
1. **Dado** que soy admin, **cuando** arrastro o elijo un `.xlsx`, **entonces** veo una vista previa con el conteo de pendientes por indicador, las hojas encontradas, las hojas faltantes y las filas descartadas con su motivo.
2. **Dado** que la vista previa es correcta, **cuando** presiono "Publicar reporte", **entonces** el reporte queda guardado en el espacio de datos y todos los usuarios lo ven como reporte actual.
3. **Dado** que falta una hoja obligatoria o una columna clave, **cuando** cargo el archivo, **entonces** la app explica qué falta y no permite publicar.
4. **Dado** que soy gestor, **entonces** no veo la opción de cargar reportes.

### US11 — Cargar el reporte desde la base de datos (P1, admin)
*Como admin, quiero publicar el reporte desde la base de datos `avisos_sds` en vez del Excel, para trabajar con tablas relacionales y dejar de depender del archivo.*

**Escenarios de aceptación**
1. **Dado** que soy admin y la base tiene cortes cargados, **cuando** elijo "Desde la base de datos" en Cargar reporte, **entonces** veo la lista de cortes con su fecha, la hora de carga y las filas cargadas y rechazadas.
2. **Dado** que elijo un corte, **entonces** veo la misma vista previa que con el Excel y lo publico igual (US1-2).
3. **Dado** el corte del 14-dic-2026, **entonces** los conteos fuera de zona son los mismos que con el Excel de ese día (14.563).
4. **Dado** que la base no responde o la contraseña no es válida, **entonces** la app explica qué pasa y cómo arreglarlo, y la carga desde Excel sigue disponible.
5. **Dado** que soy gestor, **entonces** no veo esta opción y mi PC nunca se conecta a la base.

### US0 — Bienvenida y configuración personal (P1)
*Como usuario, quiero que la app me reciba por mi nombre y me lleve directo a lo urgente de mi área.*

**Escenarios de aceptación**
1. **Dado** que es la primera vez en esta PC, **cuando** abro la app, **entonces** la configuración inicial me pide la carpeta de datos (si falta), mi nombre y mis FCP (buscador con selección múltiple, con atajos para marcar de una vez todas las FCP de un SDS, un PF o una Zona según `Lista (no borrar)`). Puedo elegir "todas" o dejarlo para después si aún no hay reporte.
2. **Dado** que ya configuré, **cuando** abro la app, **entonces** veo la pantalla de bienvenida: la foto de fondo, una burbuja de vidrio casi transparente y dentro "Bienvenido, {nombre}".
3. **Cuando** hago clic, tap o presiono Enter/Espacio en la burbuja, **entonces** la burbuja se expande en círculo hasta cubrir la pantalla y revela la pantalla negra de Casos urgentes.
4. **Entonces** puedo cambiar mi nombre y mis FCP más adelante, desde Configuración → Mi perfil.
5. **Dado** que activé "Reducir efectos", **entonces** la expansión se reemplaza por un fundido corto.

### US2 — Ver los casos urgentes (P1)
*Como usuario, quiero ver solo las FCP de mi área con indicadores fuera de zona, ordenadas por urgencia, para atender primero las más graves.*

**Escenarios de aceptación**
1. **Dado** un reporte publicado, **entonces** la pantalla negra muestra el título **CASOS URGENTES** y una pila en diagonal 3D con el **código** de cada FCP que tiene algo fuera de zona. La más urgente va adelante.
2. **Entonces** el rojo de cada código es más intenso cuanto mayor es su puntaje de urgencia, comparado con las demás FCP visibles (§7).
3. **Entonces** las FCP sin indicadores fuera de zona **no aparecen**.
4. **Cuando** uso la rueda del mouse, las flechas de la pantalla, las flechas del teclado o deslizo en una pantalla táctil, **entonces** la pila avanza o retrocede una posición con el movimiento descrito en `plan.md` §9.6. Una línea roja y un contador ("03 / 12") indican dónde estoy.
5. **Entonces** puedo filtrar por indicador (Todos + cada indicador que tenga casos) y cambiar entre "Mi área" y "Todas las FCP".
6. **Dado** que no hay casos urgentes, **entonces** veo un estado en **verde**: "Sin casos urgentes".
7. **Dado** que no hay ningún reporte publicado, **entonces** veo un estado vacío que explica qué hacer (admin: "Cargar reporte"; gestor: "Esperando que un admin publique un reporte").
8. **Cuando** hago clic o tap en un código, **entonces** se abre el Foco de esa FCP (US10).

### US10 — Foco de una FCP (P1)
*Como usuario, quiero hacer clic en una FCP urgente y ver en un solo lugar todo lo que necesito para actuar: qué indicadores están mal, cuánto, a quién contactar y qué se hizo antes.*

**Escenarios de aceptación**
1. **Cuando** hago clic o tap en un código de la pila, **entonces** los demás códigos retroceden y se apagan, el elegido viaja al centro y crece, y alrededor se abren, uno tras otro, los indicadores en los que está fuera de zona (movimiento de `plan.md` §9.12).
2. **Entonces** cada indicador abierto muestra su nombre, la cantidad de casos fuera de zona, el peor atraso y qué parte del área representa.
3. **Entonces** en el centro veo el código, su puntaje de urgencia y cuántos de sus participantes están fuera de zona en 2 o más indicadores.
4. **Entonces** alrededor veo fichas con: el contacto de la FCP y un botón de WhatsApp, el último aviso (cuándo y quién lo envió), el avance de ese aviso, y su PF, SDS y Zona.
5. **Cuando** hago clic en un indicador, **entonces** se expande en un panel de vidrio con el detalle (§6.2): la lista de participantes ordenada por atraso y, para cada uno, en qué otros indicadores también está fuera de zona.
6. **Entonces** en el detalle puedo copiar los ID y marcar participantes para incluirlos en el aviso.
7. **Cuando** presiono Esc, hago clic fuera o en "volver", **entonces** el Foco se cierra con el movimiento inverso y regreso a la pila en la misma posición.
8. **Cuando** uso ← → o deslizo, **entonces** paso a la FCP anterior o siguiente de la pila sin cerrar el Foco.
9. **Dado** que activé "Reducir efectos", **entonces** las transiciones son fundidos cortos.

**Vista por participante (v0.7)**

10. **Cuando** toco "Vista por participante", **entonces** el botón se abre en un campo que ya muestra el prefijo de la FCP (p. ej. `PE0001 0`) y solo escribo los últimos dígitos del ID.
11. **Mientras** escribo, **entonces** veo los participantes de esa FCP cuyo ID termina así; si queda uno solo, se elige sin más clics. (Datos del 14-dic: con 4 dígitos nunca hay dos iguales en una FCP; con 3 se repiten en 12 FCP; con 2, casi siempre.)
12. **Cuando** elijo un participante, **entonces** el círculo central gira 180° como una moneda: atrás aparecen su ID y un anillo de **completitud** ("4 de 6 al día"), sin urgencia, y el rojo de la vista pasa a verde.
13. **Entonces** cada indicador muestra lo que le falta a ese participante (cuántos casos y el peor atraso, o "por vencer") o "Al día" con un verde tenue; el atraso se dice con texto, no con rojo.
14. **Cuando** presiono Esc o "Ver la FCP", **entonces** el círculo gira de vuelta y regresa la vista de la FCP; ← → (otra FCP) también la cierra.
15. **Atajos:** el ID de una fila del detalle y un resultado de participante en Ctrl+K abren directamente esta vista; "Enviar aviso" desde ella envía un **aviso por participante** (escenario 16).
16. **Cuando** envío un aviso desde la vista por participante, **entonces** el mensaje habla solo de ese participante: su ID completo y una línea por indicador con su dato clave (cartas con su ID completo y vencimiento, meses sin escribir, última revisión, tipo de regalo), primero lo atrasado y luego lo por vencer. No repite el resumen de la FCP. Queda registrado como aviso por ese participante: no cuenta como "último aviso" de la FCP ni dispara su advertencia.

### US3 — Enviar un aviso por WhatsApp (P1)
*Como usuario, quiero preparar y enviar un aviso a un FCP en un clic, con el mensaje ya armado, para ahorrar tiempo y no equivocarme.*

**Escenarios de aceptación**
1. **Dado** un FCP con contacto válido, **cuando** presiono "Enviar aviso", **entonces** veo el mensaje generado con la plantilla (editable antes de enviar) y el número de destino.
2. **Cuando** confirmo, **entonces** se abre WhatsApp (app o web) con el mensaje listo y el aviso queda **registrado** con fecha, usuario y foto de atrasos.
3. **Dado** que el FCP no tiene número o el número no es válido, **entonces** el botón lleva a completar el contacto en lugar de enviar.
4. **Dado** que registré un aviso por error (p. ej. no llegué a enviarlo), **cuando** lo anulo indicando un motivo, **entonces** deja de contar para el avance, pero sigue visible en el historial como anulado.
5. **Dado** que otro usuario avisó a ese FCP hace menos de N días (configurable), **entonces** veo una advertencia antes de enviar ("María avisó hace 2 días").

### US4 — Medir el avance (P2)
*Como usuario, quiero ver si los avisos sirvieron, comparando la foto de atrasos de cada aviso con el reporte siguiente.*

**Escenarios de aceptación**
1. **Dado** un aviso con foto y un reporte publicado después, **entonces** el FCP muestra su avance: pendientes resueltos / pendientes de la foto.
2. **Entonces** hay una vista de avance global por reporte y por indicador, y una lista de FCP sin mejora después de recibir un aviso.
3. **Dado** que todavía no hay un reporte posterior al aviso, **entonces** el avance aparece como "esperando próximo reporte".

### US5 — Gestionar contactos de FCP (P2)
*Como usuario, quiero registrar y corregir el nombre y el celular del contacto de cada FCP, para que todos usen el número correcto.*

**Escenarios de aceptación**
1. **Cuando** edito el contacto de un FCP, **entonces** el cambio se ve en las demás PCs cuando OneDrive sincroniza.
2. **Dado** que dos personas editaron el mismo contacto, **entonces** gana el cambio más reciente y el historial muestra ambos.
3. **Cuando** escribo un número, **entonces** la app lo normaliza (solo dígitos y código de país) y avisa si no parece válido.
4. **Dado** que tengo el respaldo JSON de la v1, **cuando** lo importo, **entonces** se cargan sus contactos e historial (una sola vez, sin duplicar). `[POR CONFIRMAR: estructura real del respaldo]`

### US6 — Trabajar varias personas a la vez sin conflictos (P1, base técnica)
*Como equipo, queremos usar la app desde varias PCs sobre la misma carpeta de OneDrive sin perder datos ni generar copias en conflicto.*

**Escenarios de aceptación**
1. **Dado** que dos usuarios registran avisos al mismo tiempo, **entonces** ambos avisos se conservan y nadie sobrescribe el trabajo del otro.
2. **Cuando** llega un cambio de otro usuario a la carpeta, **entonces** la app lo muestra sin reiniciar.
3. **Entonces** la barra superior indica cuándo se actualizaron los datos por última vez.
4. **Dado** que OneDrive creó una copia en conflicto, **entonces** la app lo detecta y lo muestra en Configuración, sin romperse.
5. **Dado** que una PC tiene una versión de la app más antigua que la mínima requerida, **entonces** esa PC funciona en solo lectura y pide actualizar.

### US7 — Mapa de FCP y matriz (retirada en v0.3)
Se retira porque la app no es un BI. La pantalla de Casos urgentes (US2) cumple el objetivo de detectar rápido dónde actuar.

### US8 — Configuración (P2, admin)
*Como admin, quiero editar plantillas de mensaje, usuarios, zonas por indicador, pesos del puntaje de urgencia y ajustes, sin tocar código.*

**Escenarios de aceptación**
1. **Cuando** edito una plantilla, **entonces** veo una vista previa con datos de un FCP real.
2. **Cuando** cambio las zonas o los pesos del puntaje de urgencia, **entonces** los casos urgentes se recalculan.
3. **Entonces** cualquier usuario puede activar "Reducir efectos visuales" en su PC (sin desenfoques ni animaciones).

### US9 — Exportar (P3)
*Como usuario, quiero exportar a Excel la lista de pendientes filtrada o el avance, para compartirlo con quien no usa la app.*

---

## 5. Requisitos funcionales

### Carga de reporte
- **FR-001** Solo un admin puede cargar y publicar reportes.
- **FR-002** La app lee las hojas: `NoEscriben`, `Relacionales`, `Presentación`, `Actualizaciones`, `Regalos`, `Lista (no borrar)`.
- **FR-003** La fila de encabezados se detecta por nombre de columna (sin distinguir mayúsculas, tildes ni espacios extra), no por posición fija.
- **FR-004** Antes de publicar se muestra una vista previa con conteos por indicador, filas descartadas y su motivo.
- **FR-005** Cada reporte publicado se conserva (no se sobrescribe); el más reciente es el "reporte actual".
- **FR-006** Al publicar se guarda quién lo cargó, cuándo y el nombre del archivo de origen.
- **FR-007** Además del Excel, el admin puede cargar el reporte desde la base PostgreSQL `avisos_sds` (esquemas `org` e `indicators`, diseñados por el usuario; `db/crear_base.sql`), eligiendo un corte de `indicators.cutoff`.
- **FR-008** Solo la app del admin se conecta a la base. Lo que se publica es el mismo reporte de siempre en la carpeta compartida: los gestores no necesitan acceso a la base y la app sigue funcionando sin conexión.
- **FR-009** La app no guarda la contraseña de la base: usa el archivo estándar de PostgreSQL `pgpass.conf` de esa PC. En la app solo se configuran servidor, puerto, base y usuario, por PC.
- **FR-010** Las reglas de zona son las mismas para las dos fuentes (las de la app, §6.1), evaluadas con la fecha del corte. La base no guarda nombres de participantes: se identifican por su ID.

### Indicadores
- **FR-010** La v1 calcula los 6 indicadores de la sección 6.
- **FR-011** Agregar un indicador nuevo (p. ej. los 3 de inscripción) solo debe requerir agregar su definición, sin cambiar las pantallas.
- **FR-012** Los pendientes sin ID Participante (Project Gifts) se cuentan **a nivel FCP**.

### Bienvenida y área personal
- **FR-100** La primera vez en una PC, un asistente pide la carpeta de datos, el nombre visible y las FCP de "Mi área", con atajos por SDS Associate, PF o Zona (columnas de `Lista (no borrar)`).
- **FR-101** "Mi área" es un filtro, no un permiso: cualquier usuario puede ver todas las FCP.
- **FR-102** El nombre y "Mi área" se guardan como un evento del propio usuario (único escritor), para que lo acompañen en otra PC. Gana el más reciente.
- **FR-103** Pantalla de bienvenida: imagen de fondo, burbuja circular de vidrio casi transparente y dentro "Bienvenido, {nombre}". Se entra con clic, tap, Enter o Espacio.
- **FR-104** Transición: la burbuja se expande en círculo desde su centro hasta cubrir la pantalla y revela la pantalla negra.
- **FR-105** La imagen de bienvenida se puede reemplazar. Provisional: lago con bosque nevado y su reflejo, entregada por el usuario el 14-dic (2000×1500). `[POR CONFIRMAR: licencia y archivo final en alta resolución]` (Q12).

### Casos urgentes
- **FR-020** La pantalla principal es **Casos urgentes**: fondo negro, título "CASOS" (blanco) / "URGENTES" (rojo) y un subtítulo con la fecha del reporte y la cantidad de FCP con casos.
- **FR-021** Solo aparecen las FCP con al menos un indicador fuera de zona (§6.1).
- **FR-022** Cada FCP se representa **solo con su código**, en tipografía display grande, dentro de una pila diagonal 3D (cerca abajo a la izquierda → lejos arriba a la derecha), ordenada por puntaje de urgencia (§7).
- **FR-023** El color de cada código es proporcional a su puntaje de urgencia, normalizado dentro del conjunto visible ("Mi área" o "Todas", con el filtro activo). **Escala en prueba (16-dic):** de **rojo intenso** (lo más urgente) a **naranja** y **ámbar** (lo menos urgente); nunca llega al amarillo puro, para no confundirse con el verde lima de "sin problemas" (FR-085). Una opción por PC (*Configuración → Esta PC → Colores de urgencia*) permite volver a la escala de solo rojos.
- **FR-024** Navegación: rueda, flechas en pantalla, ← → del teclado y deslizamiento táctil. Contador ("03 / 12") y línea de progreso roja.
- **FR-025** Filtros: "Todos" + uno por cada indicador con casos (con su cantidad), y un selector "Mi área / Todas las FCP".
- **FR-026** Sin casos → estado verde "Sin casos urgentes". Sin reporte → estado vacío según el rol.
- **FR-027** Búsqueda global con `Ctrl+K` (FCP por nombre o código, participante por ID).
- **FR-028** Al seleccionar un código se abre el **Foco de FCP** (FR-110 a FR-119). La lista de FCP queda como pantalla secundaria y también abre el Foco.
- **FR-029** Casos urgentes (**Pila**) y FCP (**Círculos**) son dos vistas de la misma lista: un selector "Pila | Círculos", en el mismo lugar de ambas pantallas, cambia de una a otra **sin perder** "Mi área / Todas" ni el filtro de indicador. Cada PC recuerda la última vista elegida y entra a ella después de la bienvenida.
- **FR-030** El Foco se abre **encima de la pantalla desde donde se abrió** (Pila, Círculos, Avance o Avisos): esa pantalla queda atenuada detrás y al cerrar el Foco se vuelve a ella, en la misma posición.

### Foco de FCP
- **FR-110** Seleccionar un código abre el Foco: el código se centra y crece; los demás retroceden y se apagan.
- **FR-111** Alrededor del centro aparece un **pétalo de vidrio** por cada indicador fuera de zona de esa FCP (entre 1 y 6), distribuidos en círculo. Los indicadores en zona no aparecen.
- **FR-112** Cada pétalo muestra el nombre del indicador, los casos fuera de zona (número grande), el peor atraso (p. ej. "35 meses") y su porción del área (p. ej. "18 % del área").
- **FR-113** Centro: código, puntaje de urgencia como anillo (0–100) y "N participantes con 2 o más indicadores fuera de zona".
- **FR-114** Fichas de contexto (vidrio): contacto con acción de WhatsApp (abre US3), último aviso, avance del último aviso, y PF / SDS / Zona.
- **FR-115** Clic en un pétalo → panel de detalle de ese indicador (§6.2), ordenado de mayor a menor atraso, con la columna "También en" (cruce por participante).
- **FR-116** En el detalle se pueden copiar los ID y seleccionar participantes para el aviso: se agregan a la variable `{detalle}` del mensaje.
- **FR-117** Se cierra con Esc, clic fuera o "volver", y se regresa a la misma posición de la pila. ← → cambia de FCP sin cerrar el Foco.
- **FR-118** El movimiento sigue el sistema analizado en Airtable (`plan.md` §9.12): todo nace de un punto, primero la estructura (líneas guía) y luego el contenido, construcción por tiempos con retraso escalonado, arranque rápido y frenado suave.
- **FR-119** El Foco es el **lugar central de información** de una FCP: todo lo necesario para actuar sobre ella está ahí o a un clic.
- **FR-120** Vista por participante dentro del Foco: búsqueda por los últimos dígitos del ID (el prefijo de la FCP ya está puesto), con coincidencias en vivo y selección automática si queda una sola.
- **FR-121** Al elegir un participante, el centro gira 180° y la vista cambia del tono de urgencia (rojo) al de completitud (verde). El centro muestra el ID y el anillo "N de M al día"; no muestra urgencia.
- **FR-122** Cada indicador muestra el estado del participante: **atrasado** (fuera de zona: casos y peor atraso), **por vencer** (pendiente aún en zona) o **al día**. Si el participante tiene "Act. patrocinados" no se muestra "Act. no patrocinados", y al revés.
- **FR-124** Aviso por participante (16-dic): plantilla propia (`{participante}`, `{pendientes_participante}`), editable en Configuración → Plantillas, una sola y no se borra. Líneas: cartas "N en atraso" (+ "M por vencer") con hasta 5 cartas "– Carta <ID completo>: venció el <fecha> (<n> días de atraso)" o "vence el <fecha>", y "y N más"; "No escribe hace N meses"; "Actualización: última revisión el <fecha> (N meses[, atraso excesivo])"; "Regalo: abierto hace N días (<subtipo o tipo>)". Lo por vencer lleva "por vencer". Fechas con año solo si no es el del reporte. Sin nombres ni montos. El evento `notice_sent` guarda `participantId` y la foto solo de ese participante; la advertencia de aviso reciente es por participante.
- **FR-123** Un participante que no aparece en el reporte no tiene pendientes en ninguna hoja: la app lo dice ("no aparece en el reporte de esta FCP") en vez de mostrar una vista vacía.

### Avisos
- **FR-030** El aviso se arma con una plantilla y variables (sección 8). El mensaje es editable antes de enviar.
- **FR-031** Al confirmar, la app abre `https://wa.me/<número>?text=<mensaje>` y registra el aviso con fecha, usuario, PC, FCP, número, plantilla, mensaje final y foto de atrasos.
- **FR-032** Un aviso no se borra: se **anula** con motivo; los anulados no cuentan para el avance.
- **FR-033** Advertencia si el FCP recibió otro aviso hace menos de N días (por defecto 3).

### Avance
- **FR-040** Avance de un aviso = pendientes de la foto que ya no aparecen en el primer reporte publicado **después** del aviso ÷ total de pendientes de la foto.
- **FR-041** Avance por FCP, por indicador y global, por cada par de reportes.

### Contactos y notas
- **FR-050** Cualquier usuario puede editar el contacto de un FCP; gana el cambio más reciente; se guarda el historial.
- **FR-051** Normalización de número: solo dígitos; si tiene 9 dígitos y empieza con 9, se antepone el código de país configurado (por defecto 51).
- **FR-052** Notas libres por FCP, con autor y fecha.
- **FR-053** Importación única del respaldo JSON de la v1. `[POR CONFIRMAR]`

### Datos compartidos
- **FR-060** Todos los datos viven en el **espacio de datos** (carpeta compartida elegida al configurar).
- **FR-061** Ningún archivo es escrito por más de una persona: cada usuario y PC escribe solo en su propia carpeta de eventos. La configuración y los reportes solo los escribe un admin.
- **FR-062** La app detecta cambios en la carpeta y se actualiza sola (y revisa cada 60 s por si OneDrive no avisa).
- **FR-063** La app detecta copias en conflicto de OneDrive y las informa.
- **FR-064** El espacio de datos declara una versión mínima de la app; las versiones anteriores quedan en solo lectura.

### Usuarios
- **FR-070** La identidad del usuario es su usuario de Windows y el nombre de la PC, más un nombre visible elegido la primera vez.
- **FR-071** Quien crea el espacio de datos queda como primer admin. Los admins pueden nombrar a otros admins.
- **FR-072** Los permisos se verifican en el proceso principal de la app, no solo ocultando botones.

### Diseño y experiencia
- **FR-080** Interfaz en español, tema oscuro, siguiendo el sistema de diseño de `plan.md`.
- **FR-081** Opción "Reducir efectos visuales" por PC.
- **FR-082** Uso completo con teclado y foco visible.
- **FR-083** La urgencia nunca se comunica solo con color: también con el orden (adelante = más urgente), el brillo y un texto para lectores de pantalla.
- **FR-084** Fondos: la bienvenida usa una foto (FR-105) y Casos urgentes es negro puro. La textura geotérmica original (v0.2) queda como respaldo sin licencias para la bienvenida.
- **FR-085** Color por contexto: el **rojo** se usa solo en la experiencia de urgencia; el **verde** indica "sin problemas"; el resto de la interfaz es neutro (blanco, grises y negro).

### Privacidad
- **FR-090** No hay telemetría ni envío de datos a servicios externos (salvo abrir WhatsApp a pedido del usuario).
- **FR-091** Los registros técnicos (logs) no incluyen nombres, teléfonos ni ID de participantes.

---

## 6. Indicadores v1

| ID | Nombre visible | Hoja | Nivel | Regla de "pendiente" | Estado |
|---|---|---|---|---|---|
| `no_escriben` | No escriben | `NoEscriben` | Participante | Cada fila con ID = 1 pendiente | Confirmado (Excel 14-dic) |
| `cartas_relacionales` | Cartas relacionales | `Relacionales` | Participante | Cada fila con ID = 1 pendiente | Confirmado (Excel 14-dic) |
| `cartas_presentacion` | Cartas de presentación | `Presentación` | Participante | Cada fila con ID = 1 pendiente | Confirmado (Excel 14-dic) |
| `act_patrocinados` | Act. patrocinados | `Actualizaciones` | Participante | Estado de patrocinio = "Patrocinado" | Confirmado (Excel 14-dic) |
| `act_no_patrocinados` | Act. no patrocinados | `Actualizaciones` | Participante | Estado = "No Patrocinado" **+ filas sin estado** (944 en el reporte de referencia) | **`[POR CONFIRMAR]`**: la tabla dinámica del Resumen muestra 726 |
| `regalos` | Regalos | `Regalos` | Participante / FCP | Con ID → participante; Project Gifts sin ID → pendiente del FCP | Confirmado (Excel 14-dic) |

- `Lista (no borrar)`: **maestro de FCP** con código, Manager PF, PF, Zona y SDS Associate (293 FCP). No trae el nombre de la FCP.
- **Pendientes de definir:** 3 indicadores de inscripción (nombre, hoja, regla).

### 6.1 Zona aceptable ("fuera de zona")

**Criterio acordado:** un pendiente está fuera de zona cuando **el propio Excel ya lo considera fuera de rango**. Cada hoja de datos tiene una columna **`Indicador`** calculada con una fórmula, que vale "Por vencer" (en zona) o "Atraso" / "Atraso Excesivo" (fuera de zona). La app usa exactamente esas reglas.

Análisis del reporte del **14-dic-2026** (`Reporte_Indicadores_v2`, valores calculados ese día):

| Indicador | Hoja y columna base | Regla del Excel (columna `Indicador`) | Fuera de zona | Filas |
|---|---|---|---|---|
| No escriben | `NoEscriben` · Meses sin escribir | Meses sin escribir **> 7** → "Atraso" | **1.175** | 1.838 |
| Cartas de presentación | `Presentación` · Días en atraso = hoy − Vencimiento | Días en atraso **> 0** → "Atraso" (Vencimiento abajo) | **206** | 453 |
| Cartas relacionales | `Relacionales` · Días en atraso = hoy − Vencimiento | Días en atraso **> 0** → "Atraso" (misma regla) | **7.364** | 10.939 |
| Act. patrocinados | `Actualizaciones` · Meses atraso = meses desde la Fecha de la Última Revisión; Estado = "Patrocinado" | **> 18** meses → "Atraso"; **> 23** → "Atraso Excesivo" | **4.910** (4.330 + 580) | 10.881 |
| Act. no patrocinados | `Actualizaciones` · misma columna; Estado = "No Patrocinado" o vacío | Mismas reglas | **293** (279 + 14) | 836 |
| Regalos | `Regalos` · Días Abierto | Días abierto **> 74** → "Atraso" (46 son Project Gifts sin ID → nivel FCP) | **615** | 7.582 |
| **Total** | | | **14.563** | |

**Vencimiento de una carta** (Presentación y Relacionales):
- Sin imprimir y sin regresar → fecha en que se permite la impresión + **15 días** si el Estado de Carta IBL es "Permitido", o + **30 días** si no.
- Impresa pero sin regresar → fecha de impresión + 15 / 30 días (misma condición).
- Ya regresó a la oficina de campo → la fecha de regreso.

**Cómo lo aplica la app**
1. **Recalcula las reglas** con la **fecha de corte** del reporte (por defecto, el día en que se publica; el admin puede cambiarla en la vista previa). No depende de `TODAY()` del Excel, que cambia cada vez que alguien abre el archivo.
2. En la vista previa **compara** su resultado contra la columna `Indicador` del Excel y muestra las diferencias, si las hay.
3. Las reglas quedan en Configuración → Zonas (límites editables por el admin: 7 meses, 0 días, 15/30 días, 18/23 meses, 74 días).

**Hallazgos importantes**
- **272 de 293 FCP (93 %) tienen al menos un indicador fuera de zona.** Distribución por cantidad de indicadores fuera de zona: 0 → 21 FCP · 1 → 42 · 2 → 41 · 3 → 60 · 4 → 61 · 5 → 53 · 6 → 15. Con la regla "solo las que tienen problemas", en un área de 70 FCP aparecerían ~60 códigos. Ver Q15.
- **Cartas relacionales pesa la mitad del total** (7.364 de 14.563). Si el volumen se midiera con el total bruto, este indicador decidiría casi todo el orden. Por eso el volumen se reparte por indicador (§7).
- `Lista (no borrar)` trae, por FCP: **código, Manager PF, PF, Zona y SDS Associate** (293 FCP, 6 SDS, 23 PF, 5 zonas). Sirve para elegir "Mi área" en un clic (FR-100). **No trae el nombre de la FCP**, así que la app identifica a cada FCP por su código.

### 6.2 Detalle por indicador (Foco de FCP)

Columnas que muestra el panel de detalle de cada indicador. Son también las únicas columnas, además del ID y el FCP, que se guardan en el snapshot (principio de datos mínimos).

| Indicador | Columnas del detalle | Orden |
|---|---|---|
| No escriben | ID, nombre, estado, meses sin escribir, carta relacional pendiente, carta de presentación pendiente | Meses sin escribir ↓ |
| Cartas de presentación | ID, nombre de la cuenta, ID de carta, estatus, tipo de comunicación, estado IBL, vencimiento, días de atraso | Días de atraso ↓ |
| Cartas relacionales | Las mismas que presentación | Días de atraso ↓ |
| Act. patrocinados / no patrocinados | ID, nombre, estado de patrocinio, edad, fecha de la última revisión, estatus de la revisión, meses de atraso, nivel ("Atraso" / "Atraso Excesivo") | Meses de atraso ↓ |
| Regalos | ID del participante (o "Project Gift"), ID del regalo, tipo de registro, tipo y subtipo, estatus, monto, días abierto | Días abierto ↓ |

En todos se agrega la columna **"También en"**: los otros indicadores donde ese participante está fuera de zona. En el reporte del 14-dic, **2.332 de 11.268 participantes fuera de zona (21 %) lo están en 2 o más indicadores**, y 413 en 3 o más. Ese cruce es lo que más ayuda a priorizar a quién llamar.

El nombre del participante se muestra por defecto. `[POR CONFIRMAR: Q16]`

---

## 7. Puntaje de urgencia

Se calcula para cada FCP del **conjunto visible** ("Mi área" o "Todas", con el filtro activo). Así, el rojo compara a cada FCP contra las demás FCP de esa persona.

| Paso | Fórmula | Qué mide |
|---|---|---|
| Amplitud **A** | indicadores fuera de zona ÷ indicadores activos (0–1) | En cuántos frentes tiene problemas |
| Porción por indicador | casos fuera de zona de la FCP en el indicador ÷ total de casos fuera de zona de ese indicador en el conjunto | Qué parte del problema de cada indicador le toca ("sacar el total y repartir desde ahí") |
| Volumen **V** | suma de sus porciones ÷ la mayor suma del conjunto (0–1) | Cuánto carga, con todos los indicadores pesando igual |
| Puntaje **U** | 0,5·A + 0,5·V (pesos editables por el admin) | La mezcla de ambos |
| Intensidad | U normalizado en el conjunto: la de mayor U = rojo pleno (100 %), la de menor U con casos = rojo mínimo (30 %) | Cuánto rojo lleva su código |

- Orden de la pila: U de mayor a menor → total de casos fuera de zona → días sin aviso.
- U = 0 (nada fuera de zona) → la FCP **no aparece**.

**Ejemplo con datos reales** (un área de 70 FCP, 60 con casos, reporte del 14-dic):

| Posición | FCP | A | V | U | Intensidad | Casos fuera de zona |
|---|---|---|---|---|---|---|
| 1 | PE0749 | 0,83 | 1,00 | 0,92 | 100 % | 83 |
| 2 | PE0655 | 1,00 | 0,52 | 0,76 | 87 % | 63 |
| 3 | PE0537 | 0,83 | 0,50 | 0,67 | 79 % | 117 |
| 4 | PE0757 | 0,83 | 0,39 | 0,61 | 74 % | 45 |
| 5 | PE0631 | 0,83 | 0,33 | 0,58 | 72 % | 70 |
| 6 | PE0674 | 0,67 | 0,43 | 0,55 | 69 % | 92 |

PE0695 tiene 132 casos (el número más alto del área), pero casi todos son cartas relacionales: queda 7.ª. La mezcla premia que los problemas estén en varios frentes y no solo en el indicador más grande.

---

## 8. Plantillas de mensaje

- El admin define una o más plantillas; una queda como predeterminada.
- Variables: `{contacto}`, `{fcp}`, `{zona}` (zona de la FCP en `Lista (no borrar)`), `{fecha_reporte}`, `{total}`, `{detalle}` (una línea por indicador con pendientes > 0), `{participantes}`, `{usuario}`.
- `{detalle}` usa los nombres del aviso: Participantes que no escriben · Cartas relacionales pendientes · Cartas de presentación pendientes · Actualización de patrocinados · Actualización de no patrocinados · Regalos.
- Plantilla inicial (texto del equipo SDS, 16-dic; editable):

```
¡Hola, prójimo! Le saluda {usuario}, asociado de apoyo de la zona {zona} 😊
Revisando los pendientes de cada FCP, notamos que a la fecha, la {fcp} tiene los siguientes:

{detalle}

Le pido su apoyo para avanzar con los pendientes y hacerme saber si necesita soporte en algún proceso, estoy para servirle 🙌
```

- **Aviso por participante** (FR-124; desde la vista por participante del Foco). Plantilla inicial (texto del equipo SDS, 16-dic; editable):

```
¡Hola, prójimo! Estamos revisando los atrasos de la FCP y notamos lo siguiente sobre el participante {participante}:

{pendientes_participante}

¿Podría comentarnos si el participante se encuentra asistiendo con regularidad al programa? En caso requiera usted de apoyo para regularizar algún pendiente, no dude en contactarme
```

- Si un espacio de datos aún tiene la plantilla inicial anterior **sin editar**, la app la muestra y la usa ya con el texto nuevo (solo al leer; queda guardada cuando el admin guarde). Una plantilla editada por el admin se respeta.

- ¿Un mensaje por FCP con todos los indicadores, o uno por indicador? Se asume **uno por FCP**. `[POR CONFIRMAR]`

---

## 9. Entidades clave

| Entidad | Atributos principales |
|---|---|
| Reporte | id, fecha de carga, cargado por, archivo origen, conteos por indicador |
| FCP | código, nombre |
| Participante | ID Participante, código de FCP |
| Pendiente | indicador, ID Participante (o vacío si es a nivel FCP), código de FCP, fuera de zona (sí/no), datos extra de la fila |
| Contacto FCP | código de FCP, nombre del contacto, celular, actualizado por / cuándo |
| Aviso | id, fecha, usuario, PC, FCP, número, plantilla, mensaje, foto de atrasos, anulado (sí/no, motivo) |
| Nota | FCP, texto, autor, fecha |
| Usuario | usuario de Windows, nombre visible, rol |
| Perfil | usuario, nombre visible, FCP de "Mi área" (o todas), fecha de actualización |
| Plantilla | id, nombre, texto, predeterminada |
| Ajustes | código de país, zonas por indicador, pesos del puntaje de urgencia, días de advertencia, versión mínima de la app |

---

## 10. Criterios de éxito

- **SC-001** Publicar un reporte real toma menos de 10 s en una PC de oficina típica.
- **SC-002** Desde abrir la app hasta tener WhatsApp abierto con el aviso para el FCP más urgente: **3 clics o menos**.
- **SC-003** Un aviso registrado en una PC aparece en las demás menos de 10 s después de que OneDrive sincroniza el archivo.
- **SC-004** Cero pérdidas de datos y cero copias en conflicto generadas por la app tras 2 semanas de uso con 3 o más usuarios.
- **SC-005** Los conteos por indicador coinciden al 100% con el Excel de referencia (excepto `act_no_patrocinados` hasta resolver su criterio).
- **SC-006** Un usuario nuevo envía su primer aviso sin capacitación, en menos de 5 minutos.
- **SC-007** Tras publicar el segundo reporte, el avance por FCP está visible sin pasos extra.
- **SC-008** Desde abrir la app, la FCP más urgente del área está a la vista en menos de 2 s, incluida la transición de la burbuja.
- **SC-009** Publicar desde la base el corte del 14-dic-2026 da los mismos conteos por indicador que el Excel de ese día (14.563 fuera de zona).

---

## 11. Fuera de alcance (v1)

- Tableros tipo BI: mapas, matrices o gráficos de barras en la pantalla principal.
- **Base de datos (parte que sigue fuera):** que los gestores se conecten a la base, guardar los avisos y contactos en la base y automatizar la carga diaria desde Salesforce y Tableau. La lectura de la base por el admin sí está en alcance (US11).
- Envío automático de WhatsApp (API Business o automatizar WhatsApp Web).
- Versión móvil, macOS o Linux.
- Inicio de sesión con contraseña o servidor propio.
- Editar el Excel original o integrarse con sistemas de la organización.
- Actualización automática de la app (se distribuye el instalador en la carpeta compartida).

---

## 12. Supuestos

- PCs con Windows 10/11 y OneDrive para empresas (o una carpeta de red) sincronizando la misma carpeta.
- La carpeta compartida está marcada como **"Mantener siempre en este dispositivo"** para evitar archivos solo en la nube.
- Un celular por FCP; código de país por defecto **51** (Perú).
- Volumen: hasta ~10 000 filas por reporte y ~300 FCP. `[POR CONFIRMAR]`
- WhatsApp Desktop o WhatsApp Web disponible en cada PC.
- La fuente de datos es el Excel Reporte_Indicadores o la base `avisos_sds` (PostgreSQL 18 en la PC del admin), que el admin alimenta con `npm run db:csv` y `db/cargar_corte.sql` (Q18).

---

## 13. Preguntas abiertas

| # | Pregunta | Impacto | Quién responde |
|---|---|---|---|
| Q1 | Criterio de **Act. no patrocinados**: ¿944 (incluye sin estado) o 726 (tabla dinámica)? | Conteo de un indicador | Responsable SDS |
| Q2 | Definición de los **3 indicadores de inscripción** | Alcance de la v1 | Responsable SDS |
| Q3 | ~~Nombres exactos de columnas~~ **Resuelta** con el Excel del 14-dic (§6.1) | — | — |
| Q4 | ~~¿Todos ven todos los FCP?~~ **Resuelta:** sí; "Mi área" es solo un filtro personal | — | — |
| Q5 | ¿Cualquier usuario puede editar contactos? (asumido: sí, con historial) | Permisos | Usuario |
| Q6 | ¿La organización permite guardar datos de participantes en esta carpeta de OneDrive? | Privacidad | Responsable / TI |
| Q7 | ¿Cuántos usuarios y cada cuánto llega un reporte nuevo? | Supuestos de volumen | Usuario |
| Q8 | ¿Un mensaje por FCP o uno por indicador? (asumido: por FCP) | Plantillas | Usuario |
| Q9 | Estructura del respaldo JSON de la v1 (adjuntar un respaldo) | Migración | Usuario |
| Q10 | ~~¿Qué hace una FCP al seleccionarla?~~ **Resuelta:** abre el Foco de FCP (US10) | — | — |
| Q11 | ~~¿Dónde marca el Excel "fuera de rango"?~~ **Resuelta:** columna `Indicador` de cada hoja (§6.1) | — | — |
| Q12 | Licencia y archivo en alta resolución (≥ 2560 px) de la foto de bienvenida; hoy es provisional (2000×1500) | Distribución de la app | Usuario |
| Q13 | Diseño detallado de las pantallas secundarias (avisos, avance, FCP, configuración) con el lenguaje circular | Alcance visual | Usuario (próximas instrucciones) |
| Q14 | En actualizaciones, ¿"Atraso" (> 18 meses) y "Atraso Excesivo" (> 23) cuentan igual, o el excesivo pesa el doble en el volumen? Hoy cuentan igual | Orden de la pila | Usuario |
| Q15 | El 93 % de las FCP tiene algo fuera de zona. ¿Se muestran todas las que tienen al menos uno (regla actual) o solo las de mayor urgencia (por ejemplo U ≥ 0,5, que deja entre 3 y 18 por área, o las 12 primeras)? | Cuántos códigos aparecen | Usuario |
| Q16 | En el detalle, ¿se muestra el nombre del participante o solo su ID? (asumido: nombre + ID) | Datos personales en el snapshot | Usuario |
| Q17 | ¿Qué fichas de contexto van alrededor del Foco además de los indicadores? (asumido: contacto + WhatsApp, último aviso, avance, PF/SDS/Zona) | Contenido del Foco | Usuario |
| Q18 | ~~Base de datos propia: motor, dónde vive y quién la alimenta~~ | **Resuelta (14-dic):** PostgreSQL 18 en la PC del admin, base `avisos_sds` con el esquema del usuario; la alimenta el admin (`db:csv` + `db/cargar_corte.sql`) y la app la lee (US11) | Usuario |

---

## 14. Dirección visual (resumen)

Cuatro referencias, usadas como **lenguaje** (no se copian marcas, logos, textos, pantallas exactas ni código). El detalle está en `plan.md` §9.

| Referencia | Qué se toma |
|---|---|
| Panel "mission control" oscuro (Orbit) | Base negra, un color de señal por contexto, números grandes y ligeros con etiquetas en monoespaciada, acción en un clic |
| App de pádel con círculos (Lunda) | **Todo se organiza en círculos**: burbujas, botones y menús circulares, anillos; vidrio esmerilado sobre luz de color |
| Galería "Last Night in Frames" de un sitio de rave (GRAN) | **Pila diagonal 3D** que se recorre paso a paso, título gigante en dos colores, filtros a la derecha, línea de progreso |
| Reproductor Glassy Music (GitHub NanKillBro/glassy-music-nankill) | **Vidrio** con tinte oscuro leve y desenfoque saturado que ilumina lo de atrás; **brillo de la letra activa** de la canción: relleno con gradiente, halo y un destello que cruza la palabra. Licencia GPL-3.0: se toma solo la técnica, **no se copia código** |

**Reglas**
- **Glassmorphism con luz detrás:** el vidrio solo se nota si hay luz o imagen detrás. En la bienvenida es la foto; en la pantalla negra, el brillo rojo de los casos. El vidrio ilumina un poco lo que tiene detrás y su borde atrapa la luz; no debe verse como un disco gris.
- **Letras rojas:** se ven como la línea que está sonando en una letra de canción: brillo propio en dos capas y, solo en el código activo, un destello que lo cruza cada pocos segundos.
- **Color por contexto (FR-085):** rojo solo en la experiencia de urgencia, verde para "sin problemas", neutro en lo demás.
- **Tipografía:** una display ancha y geométrica para títulos y códigos de FCP, Geist para la interfaz y Geist Mono para etiquetas.
- **Movimiento:** cada paso de la pila dura ~0,9 s (arranque rápido, frenado suave); la burbuja de bienvenida se expande en ~0,8 s.
- **Fondos:** bienvenida = foto (provisional: lago nevado); Casos urgentes = negro; textura geotérmica original = respaldo sin licencias.
- **Foco de FCP:** pétalos de vidrio superpuestos alrededor del código, como los círculos que se cruzan en Lunda, y una estrella de severidad tenue detrás, como su radar. Detrás del vidrio va un brillo rojo difuminado que le da algo que difuminar. Al abrirse sigue el sistema de movimiento de Airtable.
