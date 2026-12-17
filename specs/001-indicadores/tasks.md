# Tareas — Indicadores

| Campo | Valor |
|---|---|
| Basado en | `spec.md` v0.4 · `plan.md` v0.4 |
| Fecha | 2026-12-14 |
| Ejecuta | Claude Code (una fase a la vez, con revisión humana en cada checkpoint) |

## Cómo leer este archivo

- Formato: `- [ ] T001 [P] [US1] Descripción — ruta`
  - **`[P]`** = se puede hacer en paralelo con otras `[P]` de la misma fase (tocan archivos distintos).
  - **`[USn]`** = historia de usuario de `spec.md` que cubre la tarea.
- **Definición de terminado (cada tarea):** `npm run typecheck`, `npm run lint` y `npm test` pasan, y la tarea queda marcada `[x]`.
- **Checkpoint** = punto en que Claude Code se detiene y una persona revisa antes de seguir.
- Las fases 1 y 2 bloquean todo lo demás. Desde la fase 3, cada historia se puede probar por separado.

## Cómo usarlo con Claude Code

1. Crea la carpeta `indicadores/` y copia estos 3 archivos en `indicadores/specs/001-indicadores/`.
2. Abre Claude Code en `indicadores/` y escribe:
   > Lee `specs/001-indicadores/spec.md`, `plan.md` y `tasks.md`. Ejecuta **solo la Fase 1**. Marca cada tarea con `[x]` al terminarla. Detente en el checkpoint y dime qué debo revisar.
3. Revisa, corrige si hace falta y pide la fase siguiente.
4. Si algo de la spec cambia, actualiza **primero** `spec.md` y luego pide a Claude Code que ajuste `plan.md` y `tasks.md`.

---

## Fase 0 — Preparación (la hace una persona, antes de programar)

- [x] H01 Excel Reporte_Indicadores analizado (14-dic): reglas de zona y columnas en spec §6.1. Quedan abiertas Q14 y Q15.
- [ ] H02 Resolver el criterio de **Act. no patrocinados** (spec Q1). Mientras tanto se implementa la regla "No Patrocinado + sin estado" y se marca con `TODO(Q1)`.
- [ ] H03 Conseguir un archivo de respaldo JSON de la v1 (spec Q9). *Bloquea T058.*
- [ ] H04 Crear la carpeta en OneDrive, compartirla con el equipo y marcarla como "Mantener siempre en este dispositivo".
- [ ] H05 En la PC de desarrollo: instalar Node.js LTS, Git y Claude Code.
- [ ] H06 Confirmar con la persona responsable que los datos de participantes pueden guardarse en esa carpeta (spec Q6).
- [ ] H07 Conseguir la foto de bienvenida definitiva en alta resolución (≥ 2560 px) y con licencia (spec Q12).

---

## Fase 1 — Configuración inicial del proyecto

- [x] T001 Crear el proyecto con `npm create @quick-start/electron@latest indicadores` (plantilla React + TypeScript) y quitar el contenido de demostración — `indicadores/`
- [x] T002 Configurar TypeScript `strict`, alias `@shared` y `@renderer`, ESLint + Prettier y los scripts `dev`, `build`, `typecheck`, `lint`, `test` y `dist` — `package.json`, `tsconfig*.json`, `electron.vite.config.ts`
  - *Nota:* se activó `noImplicitAny` (la base de la plantilla lo traía apagado). Las dependencias que usa solo el renderer quedaron en `devDependencies` (Vite las empaqueta) para no inflar el instalador.
- [x] T003 Copiar los 3 archivos de especificación — `specs/001-indicadores/`
- [x] T004 Crear `CLAUDE.md` con estas reglas: leer las specs antes de cada fase; seguir los principios de `plan.md` §2; no agregar dependencias sin anotarlas en `plan.md` §1; no usar colores ni tamaños fuera de `tokens.css`; no guardar Excel ni datos reales en el repositorio; marcar las tareas en `tasks.md` — `CLAUDE.md`
- [x] T005 [P] Descargar el tarball de SheetJS desde `cdn.sheetjs.com`, guardarlo en `vendor/` e instalarlo con `npm i ./vendor/xlsx-<versión>.tgz` — `vendor/`
  - *Nota:* versión 0.20.3 → `vendor/xlsx-0.20.3.tgz`.
- [x] T006 [P] Instalar dependencias: `zod`, `zustand`, `react-router-dom`, `lucide-react`, `chokidar`, `geist`, `@fontsource/michroma`, `@fontsource/orbitron`, `@fontsource/oxanium`; y en desarrollo `vitest` — `package.json`
- [x] T007 [P] Cargar Geist y Geist Mono en local con `@font-face`, y las 3 candidatas de display; registrar el alias `Indicadores Display` y dejar una página de prueba para compararlas (plan §9.5) — `src/renderer/src/styles/fonts.css`
  - *Nota:* alias provisional = Michroma. Página de prueba: `features/dev/FontSpecimen` (temporal).
- [x] T008 [P] Crear `tokens.css` (exacto según `plan.md` §9.3, incluida la clase `.urgent-code`) y `global.css` (fondo negro, barras de desplazamiento oscuras, selección, `box-sizing`) — `src/renderer/src/styles/`
  - *Nota:* además de §9.3 se agregaron los tokens de §9.12 y un bloque **PROPUESTA** con tamaños (`--fs-*`, `--space-*`, `--titlebar-h`, `--border-w`, `--focus-w`) que el plan usa pero no define como tokens. Pendiente de aprobar y copiar a plan §9.3.
- [ ] T008a [P] Fondos (plan §9.11): copiar la foto provisional de bienvenida a `assets/welcome/bienvenida.jpg`, y la textura geotérmica + su generador a `assets/bg/` y `tools/bg/` como respaldo — `src/renderer/src/assets/`, `tools/bg/`
  - *Parcial (14-dic):* ✅ foto provisional nueva (lago nevado, 2000×1500) en `assets/welcome/bienvenida.jpg`, ya usada en la bienvenida. ❌ Falta la textura geotérmica de respaldo (`fondo-geotermico.webp`, `terrain.c`, `colorize.py`): no está en el equipo.
  - *Adelantado de la Fase 4 (pedido por el usuario el 14-dic):* rediseño del vidrio y de las letras rojas inspirado en Glassy Music (spec/plan v0.5). La bienvenida (T038) ya tiene foto, velo, burbuja de vidrio, respiración y foco; falta la expansión circular (T039).
- [x] T009 Seguridad base: `webPreferences` (`contextIsolation`, `sandbox`, sin `nodeIntegration`), CSP en `index.html`, `setWindowOpenHandler` → `deny`, bloquear `will-navigate`, `titleBarOverlay`, `backgroundColor`, tamaño mínimo 1280×800 — `src/main/index.ts`, `src/main/security.ts`, `src/renderer/index.html`
  - *Nota:* también se bloquean `<webview>` y los permisos del navegador (salvo copiar al portapapeles).
- [x] T010 Crear `electron-builder.yml` (plan §14) con un icono provisional y verificar que `npm run dist` genere el instalador — `electron-builder.yml`, `resources/icon.ico`
  - *Nota:* genera `dist/Indicadores-Setup-0.1.0.exe` (sin firma digital → aviso de SmartScreen). Icono generado con `npm run icon`.
- [x] T011 `git init` + `.gitignore` (`node_modules`, `out`, `dist`, `*.xlsx`, `*.jsonl`) — `.gitignore`

**✅ Checkpoint 1:** `npm run dev` abre una ventana negra, sin destello blanco, con la barra de título oscura y las fuentes cargadas (Geist, Geist Mono y la página de prueba de las display). Typecheck y lint pasan. El instalador se genera.

---

## Fase 2 — Base compartida (bloquea todas las historias)

- [x] T012 [P] Tipos y esquemas zod de manifest, settings, users, templates, reportes, snapshot y eventos (plan §6.1–6.2) — `src/shared/domain/types.ts`, `schemas.ts`
  - *Nota:* `zones` y los conteos por indicador son registros **parciales**, para que una configuración vieja siga siendo válida si se agrega un indicador (FR-011). También se agregó el esquema de `local-settings.json`.
- [x] T013 [P] Utilidades: UUID, id de reporte con hora válida en Windows (`2026-12-10T15-30-00Z_xxxxxx`) y normalización de texto (minúsculas, sin tildes, sin espacios extra) — `src/shared/domain/ids.ts`, `normalize.ts`
- [x] T014 [P] Pruebas de T012 y T013 — `tests/domain/schemas.test.ts`, `ids.test.ts`, `normalize.test.ts`
- [x] T015 `shared-store`: rutas del espacio de datos, `readJson(ruta, schema)`, `writeJsonAtomic` (escribe `.tmp` y renombra), listar reportes y detectar copias en conflicto — `src/main/services/shared-store.ts`
- [x] T016 `event-log`: `append(evento)` en `events/<usuario>@<pc>/<AAAA-MM>.jsonl` (crea la carpeta si falta), `readAll()` que salta líneas dañadas y quita `id` duplicados — `src/main/services/event-log.ts`
  - *Nota:* además rechaza escribir eventos de otra persona, ignora al leer los eventos cuyo autor no coincide con su carpeta, y si la última línea quedó a medias, el siguiente evento empieza en línea nueva.
- [x] T017 [P] Pruebas sobre una carpeta temporal: escritura atómica, lectura con esquema inválido, dos escritores agregando a la vez, una línea dañada — `tests/services/shared-store.test.ts`, `event-log.test.ts`
- [x] T018 `identity` y `local-settings`: usuario y PC limpios, rol según `users.json`, `assertAdmin()`. **Solo en desarrollo:** variables `INDICADORES_USER`, `INDICADORES_MACHINE` e `INDICADORES_USERDATA` para simular varios usuarios en la misma PC — `src/main/services/identity.ts`, `local-settings.ts`
  - *Nota:* se agregó una 4.ª variable de desarrollo, `INDICADORES_PICK_FOLDER`, que reemplaza el diálogo nativo de "Elegir carpeta" para poder automatizar la prueba del Checkpoint 2. **Pendiente de anotar en plan §5.** Ninguna funciona en la app empaquetada.
- [x] T019 `buildState` inicial (`me`, `sync`, `reports`, `current`, `previous`, `settings`, `templates`, `users`) + pruebas — `src/shared/domain/build-state.ts`, `tests/domain/build-state.test.ts`
  - *Nota:* también arma `profile` (último `profile_updated`, FR-102) y `fcpDirectory` (FCP del reporte actual, para "Mi área").
- [x] T020 `state-service` (carga todo, guarda en caché los snapshots porque no cambian, reconstruye y envía `state:changed`) + `watcher` (chokidar con `awaitWriteFinish`, ignora `*.tmp`, revisión cada 60 s y espera de 1 s antes de reconstruir) — `src/main/services/state-service.ts`, `watcher.ts`
  - *Nota:* si `settings`, `users` o `templates` llegan dañados o a medio sincronizar, sigue con la última versión válida. Solo envía `state:changed` si el estado cambió.
- [x] T021 Contrato IPC (plan §8) + helper `handle(canal, schema, fn)` que valida con zod y convierte errores en mensajes claros + preload con `window.api` + cliente tipado en el renderer — `src/shared/ipc-contract.ts`, `src/main/ipc/index.ts`, `src/preload/index.ts`, `src/renderer/src/lib/api.ts`
  - *Nota:* el helper es `createHandler` en `src/main/ipc/handler.ts` (sin Electron, para poder probarlo; `tests/main/ipc-handler.test.ts`). También rechaza pedidos que no vengan de la propia app. Cambios al contrato de plan §8, **pendientes de anotar en el plan:** `chooseFolder()` devuelve `{ folder, hasSpace }` en vez de solo la ruta, y `createSpace`/`joinSpace` solo aceptan la carpeta elegida con el diálogo (el renderer no puede mandar rutas libres).
- [x] T022 Handlers `setup.*` y `state.*`. `createSpace` escribe el manifest, settings por defecto (spec §7), la plantilla por defecto (spec §8) y `users.json` con el creador como admin — `src/main/ipc/setup.ts`, `state.ts`
  - *Nota:* el manifest se escribe al final, para que un espacio a medio crear no parezca válido.
- [x] T023 Store Zustand suscrito a `state:changed`, router con las rutas de plan §9.7 y la capa común (iniciales del usuario, botón del menú radial y estado de sincronización) — `src/renderer/src/store/`, `router.tsx`, `components/`
  - *Nota:* las rutas de fases futuras muestran un aviso provisional. La prueba de fuentes quedó en `#/dev/fuentes` (enlace desde Configuración).
- [x] T024 [P] Componentes base: `GlassBubble`, `CircleButton`, `Pill`, `ProgressLine`, `Counter`, `FilterList`, `RadialMenu`, `Ring`, `EmptyState`, `Toast`, `Dialog`, `SidePanel` (plan §9.8) — `src/renderer/src/components/`
  - *Nota:* se agregó `PillButton` (botón píldora con texto). Sus tamaños quedaron en el bloque PROPUESTA de `tokens.css`.
- [x] T025 [US0] Configuración inicial: elegir carpeta → crear o unirse → nombre → **Mi área** (buscador de FCP con selección múltiple; "todas" o "elegir después" si aún no hay reporte) → consejo de "Mantener siempre en este dispositivo". Guarda el perfil como evento `profile_updated` + handler `profile.*` — `features/setup/`, `src/main/ipc/profile.ts`
  - *Nota:* "Elegir después" se guarda como `areaFcpCodes: []`. Los atajos por SDS, PF y Zona del buscador quedan para la Fase 3 (T030), cuando el reporte traiga `Lista (no borrar)`. La bienvenida es provisional (sin foto ni expansión, que son T038–T039).
- [x] T026 Si la versión de la app es menor que `minAppVersion` → `sync.readOnly = true`, aviso visible y acciones de escritura bloqueadas en el main — `state-service.ts`, `ipc/index.ts`, `TopBar`
  - *Nota:* el bloqueo está en `ipc/handler.ts` (opción `write`) y el aviso en `components/layout/ReadOnlyBanner.tsx`, visible en todas las pantallas.

**✅ Checkpoint 2:** con dos instancias en modo desarrollo (usuarios distintos por variables de entorno), una crea el espacio y la otra se une. Ambas pasan por la configuración inicial y llegan a la bienvenida con su nombre. En `events/` aparecen dos carpetas distintas.

---

## Fase 3 — US1 Cargar un reporte (P1) 🎯

- [x] T027 [US1] Generador de Excel **sintético** con las 6 hojas, los encabezados reales de spec §6.1 (`columns.ts`), casos borde (filas sin ID, estados vacíos, encabezado en la fila 3, FCP fuera del maestro) y conteos esperados conocidos — `tests/fixtures/generate-fixture.ts`
- [x] T028 [P] [US1] Mapeo de columnas y una definición por indicador (spec §6, plan §7) + registro — `src/shared/domain/indicators/columns.ts`, `no-escriben.ts`, `cartas-relacionales.ts`, `cartas-presentacion.ts`, `act-patrocinados.ts`, `act-no-patrocinados.ts`, `regalos.ts`, `index.ts`
- [x] T029 [P] [US1] Pruebas por indicador con el fixture: conteos, filas descartadas, Regalos a nivel FCP y la regla de Act. no patrocinados (`TODO(Q1)`) — `tests/domain/indicators/*.test.ts`
  - *Nota:* además `tests/domain/import.test.ts` (errores bloqueantes), `dates-zones.test.ts` y una prueba **opcional con el Excel real** (`tests/real/real-report.test.ts`, solo corre con `INDICADORES_REAL_XLSX`). Con el Excel del 14-dic da exactamente spec §6.1: **14 563** fuera de zona y **0** diferencias con la columna `Indicador` (SC-005 ✅).
- [x] T030 [US1] Lectura de `Lista (no borrar)` como maestro de FCP; advertir FCP desconocidos — `src/shared/domain/indicators/master-list.ts`
  - *Nota:* el snapshot ahora guarda PF, SDS, Zona y Manager PF de cada FCP (campos opcionales nuevos en el esquema) para los atajos de "Mi área".
- [x] T031 [US1] `report-importer` detrás de la interfaz `ReportSource` (plan §3.2; hoy `ExcelReportSource`, después base de datos): leer el Excel, detectar encabezados, ejecutar los indicadores, evaluar las zonas con la fecha de corte, comparar contra la columna `Indicador` del Excel, armar la `ImportPreview` (con diferencias y fecha de corte editable) (en memoria con `previewId`) y `publish` (verifica admin, escribe `snapshot.json` y `meta.json` de forma atómica) — `src/main/services/report-importer.ts`
  - *Nota:* las fechas se leen como número de serie de Excel (no dependen de la zona horaria de la PC). La columna correcta para "ya regresó" es *Fecha de Regreso en la Oficina de Campo* (100 % de coincidencia; *Recibido…* no coincide). "Sin estado" en Act. no patrocinados incluye celdas vacías **y** el texto `None`. `zones.ts` (de T035) ya existe y está probado. `meta.json` suma `cutoffDate`, `outOfZoneByIndicator` y `source` (opcionales). Se rechaza un archivo que no sea ZIP (un .xlsx real) aunque tenga la extensión.
- [x] T032 [US1] Handlers `reports.pickAndPreview` y `reports.publish` — `src/main/ipc/reports.ts`
  - *Nota:* además `reports.previewPath` (archivo soltado), `reports.recompute` (cambiar la fecha de corte sin releer) y `reports.discard`. **Pendiente de anotar en plan §8.** Variable de desarrollo nueva: `INDICADORES_PICK_FILE`.
- [x] T033 [US1] Pantalla "Cargar reporte": zona para soltar archivos (ruta con `webUtils.getPathForFile` expuesto en el preload) o botón para elegir, vista previa (conteos, hojas faltantes, descartados), errores bloqueantes y botón **Publicar**. Ruta protegida para admin — `src/renderer/src/features/import/`
  - *Nota:* la app ahora fuerza el idioma `es-PE` en Chromium (fechas día/mes/año). `npm run fixture -- <ruta.xlsx>` genera el Excel sintético para probar a mano.
- [x] T034 [US1] Estado vacío de Casos urgentes: admin → "Cargar reporte"; gestor → "Esperando reporte" — `features/urgent/`

**✅ Checkpoint 3:** el admin publica el fixture y los conteos coinciden con los esperados. Un gestor no ve la ruta `#/cargar`, y si llama al IPC directamente recibe un error de permisos.

---

## Fase 4 — US0 + US2 Bienvenida y casos urgentes (P1) 🎯

- [x] T035 [P] [US2] `markOutOfZone` con las 4 reglas de spec §6.1 (meses sin escribir > 7; vencimiento de cartas con 15/30 días; revisión > 18 / > 23 meses; regalo abierto > 74 días) evaluadas con la fecha de corte + pruebas por regla y casos límite (exactamente 7 meses, 0 días, 74 días) — `src/shared/domain/zones.ts`, `tests/domain/zones.test.ts`
  - *Nota:* Las reglas viven en `src/shared/domain/zones.ts` (una función por tipo de regla) y se probaron en `tests/domain/dates-zones.test.ts` con los límites exactos (7 meses, 0 días, 18/23 meses, 74 días).
- [x] T036 [P] [US2] `computeUrgency` (A; V por porción de cada indicador; U; intensidad normalizada; orden de la pila) + pruebas sintéticas (empates, un solo indicador, conjunto de una FCP, todo en cero) y una prueba que verifique que un indicador muy grande no domina el orden — `src/shared/domain/urgency.ts`
- [x] T037 [US2] `buildState`: pendientes fuera de zona por FCP e indicador, perfil y área; la vista filtra por área e indicador y calcula la urgencia solo sobre lo visible + pruebas — `build-state.ts`
  - *Nota:* El estado trae `fcps` (casos fuera de zona por FCP e indicador). Los pendientes completos NO viajan en el estado: el Foco los pide por IPC (`focus.get`).
- [x] T038 [US0] Pantalla de bienvenida (plan §9.4): foto + velo, `GlassBubble` con "Bienvenido, {nombre}", respiración sutil, foco por defecto; entrar con clic, tap, Enter o Espacio — `features/welcome/`
- [x] T039 [US0] `circularReveal` (WAAPI sobre `clip-path: circle()`, `--dur-reveal`, `--ease-out-expo`) desde el centro de la burbuja hasta la esquina más lejana; con "Reducir efectos" → fundido de 150 ms — `src/renderer/src/motion/circularReveal.ts`
  - *Nota:* Además el texto de la burbuja se desvanece en 150 ms y la pila entra desde el fondo al terminar la expansión (T043a).
- [x] T040 [US2] `UrgentStack` (plan §9.6): perspectiva, posiciones `k`, opacidad por profundidad, código en display con color e intensidad por `color-mix` y brillo proporcional; solo ~12 posiciones montadas; `listbox` accesible — `features/urgent/UrgentStack`
  - *Nota:* Paso entre posiciones ajustado a 9vw · 10vh · 200px y opacidad −0,14 por posición (plan §9.6 decía 7,5vw · 5vh · 160px y −0,07): con códigos de 6 letras anchas se encimaban. Desenfoque leve por profundidad (`--depth-blur`). **Pendiente de anotar en plan §9.6.**
- [x] T041 [US2] `useStackNavigation`: rueda (un paso por muesca, mínimo 120 ms), flechas circulares, ← → del teclado, deslizar en táctil; `ProgressLine` + `Counter`; transiciones interrumpibles con retraso `k × --stagger` — `src/renderer/src/motion/`, `features/urgent/`
- [x] T042 [US2] Encabezado "CASOS / URGENTES" + subtítulo; `FilterList` (Todos + indicadores con casos y su cantidad); selector "Mi área / Todas" — `features/urgent/`
- [x] T043 [US2] Estados: sin casos (anillo verde + "SIN CASOS URGENTES") y sin reporte (según el rol) — `features/urgent/`
- [x] T043a [US2] Entrada de la pantalla: los códigos llegan desde el fondo uno tras otro, sincronizados con el final del `circularReveal` — `features/urgent/`
- [x] T043b Navegación secundaria (plan §9.7): `RadialMenu` con Avisos, Avance, FCP, Configuración y Cargar reporte (solo admin); `CommandPalette` con `Ctrl+K` — `components/RadialMenu`, `components/CommandPalette`
  - *Nota:* `Ctrl+K` busca FCP (código, PF, SDS, Zona) y participantes por ID (`focus.search`, en el main). Enter abre el Foco y al cerrarlo se vuelve a la pantalla de origen.
- [x] T043c [P] Lista de FCP como pantalla secundaria, con el lenguaje circular; elegir una FCP abre el Foco (US10) — `features/fcps/`
- [x] T043d [US10] `buildState`/selectores del Foco: por FCP, pétalos (casos fuera de zona, peor atraso, porción del área), cruce por participante ("También en") y "N participantes en 2+ indicadores" + pruebas — `src/shared/domain/focus.ts`
- [x] T043e [US10] Foco (plan §9.12): `FocusLens` con anillo de urgencia, `IndicatorPetal` (1–6, distribución radial superpuesta, tinte por porción), `SeverityStar`, manchas rojas difuminadas detrás del vidrio — `features/focus/`, `components/`
- [x] T043f [US10] Movimiento de apertura y cierre según la tabla de plan §9.12 (centro → nace de un punto → líneas guía → pétalos con máscara y retraso de 60 ms → números que suben → fichas); cierre inverso en 400 ms; ← → cambia de FCP; "Reducir efectos" → fundidos — `features/focus/`, `src/renderer/src/motion/`
- [x] T043g [US10] Fichas de contexto (`InfoChip`): contacto + WhatsApp, último aviso, avance, PF/SDS/Zona; botón "Enviar aviso" — `features/focus/`
  - *Nota:* Contacto, último aviso y avance muestran "sin datos" hasta las Fases 5, 7 y 8. "Enviar aviso" está desactivado hasta la Fase 5.
- [x] T043h [US10] Nivel 2 (`DetailPanel`): el pétalo se expande como máscara; tabla de spec §6.2 ordenada por atraso, lista virtualizada, chips "También en", selección, copiar ID y "Agregar al aviso"; los demás pétalos pasan a una columna de círculos — `features/focus/DetailPanel`
  - *Nota:* "Agregar al aviso" guarda la selección solo en pantalla; se conecta al diálogo de aviso en la Fase 5 (T048).
- [x] T043i [US10] Accesibilidad del Foco: `dialog` modal, orden de `Tab`, `Enter` abre el detalle, `Esc` retrocede un nivel; ruta `#/foco/:codigo` — `features/focus/`, `router.tsx`

**✅ Checkpoint 4 (revisión visual y de movimiento):** abrir la app → bienvenida con el nombre → clic → la burbuja se expande → aparece la pila. Revisar:
- solo aparecen FCP fuera de zona, y la más urgente va adelante en rojo pleno;
- cada paso dura ~0,9 s y frena suave, y los clics seguidos se encadenan sin saltos;
- filtros y "Mi área / Todas" recalculan la intensidad;
- el rojo mínimo cumple 3:1 sobre negro;
- clic en un código → el Foco se abre en ~1,4 s siguiendo la tabla de plan §9.12, sin saltos; solo aparecen pétalos de indicadores fuera de zona;
- clic en un pétalo → detalle con "También en"; Esc vuelve un nivel y regresa a la misma posición de la pila;
- elegir la fuente display entre Michroma, Orbitron y Oxanium. → **Elegida: Michroma (14-dic).**

---

## Fase 5 — US3 Enviar avisos por WhatsApp (P1) 🎯 = MVP

- [x] T044 [P] [US3] `normalizePhone` + `buildWhatsAppUrl` + pruebas (`987654321` → `51987654321`, con espacios, con `+51`, inválidos) — `src/shared/domain/phone.ts`
- [x] T045 [P] [US3] `renderTemplate` + pruebas (`{detalle}` omite indicadores en 0, variables desconocidas quedan como están) — `src/shared/domain/template.ts`
- [x] T046 [US3] `buildState`: vista de avisos (anulación válida solo si es del autor o de un admin), último aviso sin contar anulados + pruebas — `build-state.ts`
  - *Nota:* la lógica vive en `domain/notices.ts` (vista de avisos, contactos: gana el más reciente). `buildState` recibe `now` para los días desde el último aviso; un aviso con hora "del futuro" (reloj de otra PC) cuenta como de hoy.
- [x] T047 [US3] `whatsapp.ts` (solo acepta `https://wa.me/`) + handlers `notices.preview`, `send` (agrega `notice_sent` con la foto **antes** de abrir WhatsApp) y `void` — `src/main/services/whatsapp.ts`, `src/main/ipc/notices.ts`
  - *Nota:* el armado del mensaje es puro (`domain/notice-compose.ts`: plantilla, participantes elegidos, foto, advertencia con ±5 min). `whatsapp.ts` valida protocolo, host `wa.me`, ruta con 8–15 dígitos y solo el parámetro `text`. Si WhatsApp no abre, el aviso queda registrado y se avisa para anularlo. Solo desarrollo: `INDICADORES_NO_WHATSAPP=1`.
- [x] T048 [US3] Diálogo "Enviar aviso" (desde el Foco o el historial): número, mensaje editable que incluye los participantes seleccionados en el detalle, advertencia de aviso reciente, confirmar → abre WhatsApp + toast "Aviso registrado" — `features/notices/SendNoticeDialog`
  - *Nota:* también se abre desde la pila (botón **Avisar** de la FCP del frente) para cumplir SC-002. "Agregar al aviso" en el detalle abre el diálogo con los participantes debajo de `{detalle}`.
- [x] T049 [US3] Sin contacto válido → formulario breve dentro del diálogo + handler `contacts.update` — `src/main/ipc/contacts.ts`, `SendNoticeDialog`
- [x] T050 [US3] Pantalla de historial de avisos: filtros por usuario, fecha y FCP; anular con motivo; los anulados se ven tachados — `features/notices/`
  - *Nota:* filtros: persona, 7/30 días/todo y FCP. Desde cada fila: "Avisar otra vez" y "Ver el Foco".

**✅ Checkpoint 5 — MVP:** medir SC-002 (≤ 3 clics desde abrir la app hasta WhatsApp con el mensaje). Con dos instancias, cada una ve los avisos de la otra en segundos. Se puede instalar y usar en el equipo.

> **Resultado (14-dic):** SC-002 = **3 clics** (bienvenida → Avisar → Abrir WhatsApp), con el contacto ya guardado; la primera vez se agrega el formulario de contacto dentro del mismo diálogo. Dos instancias (ana admin, luis gestor): luis ve el aviso de ana y su anulación en segundos; luis no puede anular avisos ajenos. Advertencia de aviso reciente, fichas del Foco (contacto, último aviso) y participantes en el mensaje verificados en la app.

---

## Fase 6 — US6 Robustez con varios usuarios (P1)

- [x] T051 [US6] Detección de copias en conflicto → `sync.conflicts` + Configuración → Diagnóstico (lista y explicación) — `shared-store.ts`, `features/settings/`
  - *Nota:* textos de "qué es / qué hacer" en `shared/domain/conflicts.ts` (probado). La barra superior dice "N copias en conflicto" y abre el Diagnóstico. Las copias de eventos se leen sin duplicar (no se pierde nada) y una carpeta de reporte duplicada se salta (plan §4.2). Verificado con 2 instancias y copias simuladas (`qa.md`).
- [x] T052 [US6] Ajuste local "Modo carpeta de red" (`usePolling`) — `watcher.ts`, `local-settings.ts`
  - *Nota:* casilla en Configuración → Esta PC (`networkFolderMode`); al cambiarla, el vigilante se vuelve a crear sin reiniciar. Medido: el cambio de la otra instancia aparece en ~2 s.
- [x] T053 [US6] Reintentos de lectura ante `EBUSY`/`EPERM`/archivo solo en la nube (3 intentos con espera creciente) — `shared-store.ts`, `event-log.ts`
  - *Nota:* `withRetry` (0, 150 y 450 ms) en lecturas y también en escrituras (`appendFile` y el renombrado de la escritura atómica, que OneDrive puede bloquear mientras sube). El log guarda solo el número de reintentos (`fs_retries`).
- [x] T054 [P] [US6] Prueba de estrés: 2 escritores × 500 eventos simultáneos → sin pérdidas ni duplicados — `tests/services/concurrency.test.ts`
  - *Nota:* con otra "PC" leyendo mientras tanto: lo leído solo crece y nunca hay `id` repetidos.
- [ ] T055 [US6] Lista de verificación manual con 2 PCs reales y OneDrive (avisos simultáneos, contacto editado en ambas, publicación de reporte, PC sin conexión que vuelve) — `specs/001-indicadores/qa.md`
  - *Nota:* la lista está escrita en `qa.md` (7 pasos) y los escenarios pasaron con 2 instancias en la misma PC. **Falta hacerla en 2 PCs reales con OneDrive**; la hace una persona del equipo.

**✅ Checkpoint 6:** completar `qa.md` en 2 PCs reales sin copias en conflicto.

---

## Fase 7 — US5 Contactos y notas (P2)

- [x] T056 [P] [US5] `resolveContacts` (gana el más reciente; desempate por `id`) + historial + pruebas — `build-state.ts`
  - *Nota:* la lógica está en `domain/notices.ts` (Fase 5); `buildState` ahora entrega también el historial (máx. 10 por FCP).
- [x] T057 [US5] Editor de contacto en la ficha de contacto del Foco: validación, número normalizado en vivo e historial de cambios — `features/focus/`
  - *Nota:* panel lateral "contacto y notas" en el Foco (lápiz de la ficha de contacto o botón Notas). Verificado en la app.
- [ ] T058 [US5] Importar el respaldo JSON de la v1 (mapeo según H03), sin repetir gracias a `legacy_imported.sourceHash` — `src/main/ipc/legacy.ts`, `features/settings/`
  - *Bloqueada por H03:* falta un archivo de respaldo de la v1 para conocer su formato.
- [x] T059 [US5] Notas: handler `notes.add` + interfaz en el Foco — `src/main/ipc/notes.ts`, `features/focus/`

---

## Fase 8 — US4 Avance (P2)

- [x] T060 [P] [US4] `computeNoticeProgress` + pruebas (resueltos por clave, pendientes a nivel FCP por cantidad, anulados excluidos, "esperando próximo reporte") — `src/shared/domain/progress.ts`
  - *Nota:* `domain/progress.ts`; pruebas en `tests/domain/progress.test.ts`.
- [x] T061 [US4] `buildState`: avance por FCP y por cada par de reportes — `build-state.ts`
  - *Nota:* el estado carga también el snapshot del reporte anterior para el avance entre reportes.
- [x] T062 [US4] Pantalla de avance: % global, por indicador y lista "sin mejora después del aviso" — `features/progress/`
  - *Nota:* verificado con un 2.º reporte sintético: "Reporte 14 DIC → 21 DIC", por indicador y lista "sin mejora". Corregido de paso: las fechas de corte sin hora se mostraban un día antes (zona horaria).
- [x] T063 [US4] Avance en la ficha de avance del Foco, con anillos (`Ring`) — `features/focus/`

---

## Fase 9 — US8 Configuración (P2)

- [x] T064 [US8] Handlers `config.*` con control de `rev` (si cambió, no sobrescribe y pide recargar) + pruebas — `src/main/ipc/config.ts`
  - *Nota:* pruebas en `tests/main/config-ipc.test.ts` (rev distinta → no sobrescribe; siempre un admin activo; una sola plantilla por defecto).
- [x] T065 [US8] Editor de plantillas con vista previa usando un FCP real y la lista de variables — `features/settings/templates`
- [x] T066 [US8] Editor de usuarios: usuarios detectados en `events/`, promover o quitar admin (no se puede quitar el último admin) — `features/settings/users`
- [x] T067 [US8] Zonas por indicador, pesos del puntaje de urgencia y días de advertencia; ajustes locales ("Reducir efectos", "Modo carpeta de red"); Mi perfil (nombre y Mi área); Acerca de (versión) — `features/settings/`
  - *Nota:* "Reducir efectos" ya funciona (antes no estaba conectado). "Modo carpeta de red" llegó en la Fase 6 (T052).

---

## Fase 10 — (retirada en v0.3)

La US7 (mapa y matriz) se retiró porque la app no es un BI.

---

## Fase 11 — US9 Exportar y pulido final (P3)

- [x] T070 [US9] Exportar pendientes filtrados y avance a `.xlsx` (diálogo para guardar) — `src/main/ipc/exports.ts`
  - *Nota:* botón "Exportar a Excel" en Casos urgentes: exporta lo que se ve (área + filtro). Hojas "Pendientes" (sin nombres) y "Avance". Filas puras en `domain/export-rows.ts` con pruebas.
- [x] T071 Revisión de accesibilidad: foco, contraste AA, navegación completa con teclado — todo el renderer
  - *Nota:* 0 controles sin nombre en 8 pantallas; `--text-3` subió a #7c817e por contraste AA. Ver `qa.md`.
- [x] T072 Rendimiento: fixture de 10 000 filas publicado en < 10 s (SC-001), límite de superficies con desenfoque, memorizar listas grandes — `report-importer.ts`, componentes
  - *Nota:* reporte real de 32.822 filas: 1,5 s desde Excel, 0,6 s desde la base (SC-001 < 10 s). La animación de entrada ya es compuesta (solo transform/opacity).
- [x] T073 Manejo de errores: mensajes amables en español y log técnico en `userData/logs` sin datos personales — `src/main/`
  - *Nota:* `services/logger.ts`: un archivo por mes en `userData/logs`, 6 meses; filtro que omite textos con espacios o 7+ dígitos. También errores no previstos del main (solo el tipo).
- [ ] T074 [P] Prueba de humo con Playwright `_electron` (opcional) — `tests/e2e/`
  - *No se hizo (opcional):* agregaría Playwright como dependencia. Las verificaciones de cada fase se hicieron con scripts por DevTools Protocol sobre la app real.
- [ ] T075 Generar el instalador, probarlo en un Windows limpio y escribir una guía de uso de 1 página — `docs/guia-usuario.md`
  - *Parcial:* instalador generado y guía en `docs/guia-usuario.md`. Falta probar la instalación en un Windows limpio.
- [x] T076 Verificar SC-001 a SC-007 y anotar los resultados — `specs/001-indicadores/qa.md`
  - *Nota:* resultados en `specs/001-indicadores/qa.md` (SC-003, SC-004 y SC-006 necesitan uso real o la Fase 6).

---

## Fase 12 — US11 Reporte desde la base de datos (P1)

- [x] T077 Spec v0.6 (US11, FR-007–FR-010, SC-009, Q18 resuelta), plan §1, §3.2, §4.4 y §8, y esta fase
- [x] T078 [P] [US11] `rawReportFromDatabase` (puro): filas de la base → `RawReport` con las hojas y encabezados del Excel; fechas → serie de Excel; "Días Abierto" = corte − `opened_on` + pruebas (incluida la paridad con el fixture) — `src/shared/domain/indicators/database-sheets.ts`
  - *Nota:* la prueba de paridad pasa el Excel sintético por las dos rutas (Excel y "como si viniera de la base") y exige los mismos pendientes.
- [x] T079 [US11] `DatabaseReportSource` + conexión con `pg` (contraseña por `pgpass.conf`, errores en español) — `src/main/services/database.ts`
  - *Nota:* una transacción de solo lectura por corte; errores en español (contraseña de pgpass vencida, servidor apagado, base o tablas inexistentes, permisos).
- [x] T080 [US11] `ReportImporter.previewRaw` + handlers `reports.dbStatus`, `dbConfigure`, `previewDatabase` (solo admin) + ajuste local `database` — `report-importer.ts`, `ipc/reports.ts`, `schemas.ts`
- [x] T081 [US11] Cargar reporte → "Archivo Excel / Base de datos": conexión, lista de cortes, vista previa y publicar — `features/import/`
  - *Nota:* verificado en la app: selector, formulario con valores por defecto y mensaje de error de contraseña. Falta verlo con la conexión funcionando (necesita pgpass.conf al día).
- [x] T082 [US11] Prueba opcional con la base real (`INDICADORES_DB=1`): el corte del 14-dic da 14.563 y los mismos conteos por indicador que el Excel — `tests/real/database-parity.test.ts`
  - *Nota (15-dic):* pasa contra la base real: mismos conteos por indicador que el Excel, 14.563 en total. `pg` avisa que su soporte de pgpass se retira en pg@9: cuando se actualice, pasar la contraseña con una función que lea pgpass (sigue sin guardarse en la app).
- [x] T083 [US11] Documentar en `CLAUDE.md` las herramientas de la base: `npm run db:csv`, `db/crear_base.sql`, `db/reglas_indicadores.sql`, `db/cargar_corte.sql`

**✅ Checkpoint 12:** el admin publica desde la base el corte del 14-dic y la pila muestra lo mismo que con el Excel (14.563 fuera de zona).

> **Resultado (15-dic):** en la app (admin), Cargar reporte → Base de datos → corte del 14-dic → vista previa: **14.563 casos fuera de zona en 272 FCP**, 293 FCP, los 6 indicadores iguales al Excel, 0 descartes. Publicar queda para el espacio de datos real del usuario.

---

## Fase 13 — Vista por participante en el Foco (US10, v0.7)

- [x] T084 Spec v0.7 (US10 escenarios 10–15, FR-120–FR-123), plan §9.12.1 y esta fase
- [x] T085 [P] Dominio: `buildParticipantView` (late/due/clear por indicador; exclusión mutua de Act. patrocinados/no patrocinados), `matchBySuffix` y `FocusData.roster` + pruebas — `src/shared/domain/participant.ts`, `focus.ts`
  - *Nota:* `domain/participant.ts` con pruebas. Datos reales del 14-dic: el ID es siempre FCP + 5 dígitos; 4 dígitos nunca se repiten en una FCP, 3 se repiten en 12 FCP, 2 casi siempre.
- [x] T086 IPC `focus.participant` — `src/main/ipc/focus.ts`, contrato, preload
- [x] T087 Búsqueda "Vista por participante": botón que se abre en campo con prefijo fijo, coincidencias en vivo — `features/focus/ParticipantSearch`
  - *Nota:* casillas con el prefijo fijo; con varias coincidencias no elige sola (se elige con clic o Enter).
- [x] T088 Giro del centro (cara de atrás: ID + completitud), tema verde por variables, pétalos del participante, Esc / "Ver la FCP" — `features/focus/`
  - *Nota:* el tema verde redefine `--urgent-max/min/glow` con los tokens nuevos `--complete-*` en la raíz del Foco. Al volver, los pétalos de la FCP aparecen sin la espera inicial.
- [x] T089 Atajos: ID en el detalle, Ctrl+K y "Enviar aviso" con el participante incluido
- [x] T090 Verificación en la app: cuadros del giro, fluidez y datos de un participante real del espacio de prueba
  - *Nota (15-dic):* verificado en la app (espacio de prueba): búsqueda con "001" → 2 coincidencias → Enter → giro a verde "5 de 6 al día"; Esc vuelve a "Urgencia 92"; atajos del detalle y de Ctrl+K; giro a 60 fps (mediana 16,7 ms, un cuadro de 33 ms en el cambio de pétalos).

**✅ Checkpoint 13:** buscar con 2–3 dígitos, elegir, ver el giro a verde con "al día" en los demás indicadores, volver con Esc.

> **Pendiente de revisión del usuario (visual):** el giro y el verde en su pantalla real.

---

## Fase 14 — Pruebas de seguridad y de datos, filtro por zona y carga diaria (v0.3.0, 15-dic)

- [x] T091 Selector de FCP (configuración inicial y Mi perfil): filtro "Filtrar por zona" (Todas + cada zona de `Lista (no borrar)`); "Marcar las visibles" marca solo esa zona; el buscador también busca por PF, SDS y zona (FR-100, atajo por Zona) — `features/setup/FcpPicker`
  - *Nota:* los atajos por SDS y PF se cubren con el buscador (escribir el nombre y "Marcar las visibles").
- [x] T092 Seguridad: reglas estrictas para lo que llega de la pantalla al main (código de FCP, ID de participante, lista de FCP) en todos los handlers + pruebas — `src/main/ipc/inputs.ts`
  - *Nota:* prueba como gestor: `notes.add('../../evil')` se aceptaba y `exports.pendings({ fcpCodes: ['<script>'] })` abría el diálogo de guardar; ahora ambos dan `invalid_input`. Lo demás ya estaba bien: sin `require` ni `process` en la pantalla, la CSP bloquea scripts en línea y fetch externo, `window.open` bloqueado, IPC de admin → `forbidden`, `npm audit` sin vulnerabilidades.
- [x] T093 Datos: prueba real opcional que compara cada campo de las tablas del detalle con su celda del Excel — `tests/real/detail-vs-excel.test.ts`
  - *Nota:* Excel del 14-dic: 14.563 casos fuera de zona, 28 campos, 0 diferencias (cartas 7.570, no escriben 1.175, actualizaciones 5.203, regalos 615).
- [x] T094 Aviso desde la vista por participante: si el participante solo tiene casos por vencer, el aviso igual lo incluye, marcado "por vencer" — `src/shared/domain/notice-compose.ts`
- [x] T095 Revisión visual a la ventana mínima (1280×800) de todas las pantallas: el teléfono del contacto ya no se parte; el pie del Foco ya no parte los botones — `features/focus/`
- [x] T096 Carga diaria del Excel a la base en un paso: `db/cargar_excel_del_dia.ps1` (CSV en una carpeta temporal, reglas + corte en una transacción, borra los CSV siempre) — `db/`
  - *Nota:* probado en una base desechable con el Excel del 14-dic: 14.563 fuera de zona, 0 rechazadas; fecha mala, fecha futura, archivo inexistente y base apagada terminan sin cargar nada; repetir la fecha reemplaza el corte.
- [x] T097 Versión 0.3.0: instalador `dist/Indicadores-Setup-0.3.0.exe`

- [x] T098 Texto nuevo del aviso (spec §8, 16-dic): "¡Hola, prójimo!…" con `{usuario}`, `{zona}` y `{fcp}`; `{detalle}` con los nombres del aviso; la plantilla inicial anterior sin editar pasa sola al texto nuevo (`upgradeTemplates`, solo al leer) + pruebas — `defaults.ts`, `template.ts`, `indicator-ids.ts`, `TemplatesEditor`
- [x] T099 Aviso por participante (FR-124): plantilla propia, líneas con el dato clave por indicador, registro como aviso por participante — `notice-compose.ts`, `defaults.ts`, `collect.ts`, `notices.ts`, `SendNoticeDialog`, `TemplatesEditor`
  - *Nota (16-dic):* con el Excel real del 14-dic se armó el aviso de los 24.675 participantes: 0 con errores, todas las cartas con su ID completo, el más largo de 542 caracteres; 102 regalos no traen tipo en el Excel (la línea sale sin paréntesis). Verificado en la app: título "Aviso por <ID>", no cambia el "Último aviso" de la FCP, la advertencia al reabrir es por participante y en Avisos se lee "Aviso por el participante <ID>". Los reportes publicados antes de este cambio no traen el ID de las cartas por vencer (sale "Carta: vence el …" hasta el próximo reporte).
- [x] T099a Diálogos y paneles (16-dic): el panel lateral empieza debajo de los botones de Windows (su ✕ ya no queda junto a la de la ventana); los diálogos no pasan del alto de la ventana, con título y botones fijos y el desplazamiento solo en el contenido; los botones de Windows se atenúan mientras hay un diálogo o panel abierto (`ui:dimWindowControls`, solo visual) — `components/Dialog`, `src/main/window-controls.ts`
  - *Nota:* verificado a 1280×800 con una FCP sin contacto: el diálogo va de 48 a 752 px, no se desplaza entero, el cuerpo sí, y "Cancelar / Abrir WhatsApp" se ven siempre; el panel empieza en 48 px y su ✕ queda a 95 px del borde superior. El canal de atenuar responde bien y rechaza entradas inválidas. El color de los botones de Windows no se puede capturar con las herramientas de prueba: revisarlo a ojo.

**✅ Checkpoint 14:** en Mi perfil, elegir una zona y "Marcar las visibles"; correr el script con el Excel del día.

---

## Fase 15 — Vistas, Foco sobre su pantalla, escala de urgencia y movimiento (v0.8, 16-dic)

- [x] T100 Spec v0.8: FR-023 (escala en prueba), FR-029 (vistas Pila/Círculos), FR-030 (Foco sobre la pantalla de origen) y esta fase
- [x] T101 El Foco como ruta hija de cada pantalla que lo abre (`/fcps/foco/…`, `/avance/foco/…`, `/avisos/foco/…`): fondo correcto, atenuado, scroll bloqueado y "Volver a …" con el nombre de la pantalla — `router.tsx`, `FocusOverlay`, `lib/focus-route.ts`
  - *Nota:* verificado: desde Círculos el Foco abre en `#/fcps/foco/…` con los círculos atenuados detrás y "Volver a FCP"; el código viaja desde su círculo. Pruebas en `tests/domain/focus-route.test.ts`.
- [x] T102 Selector "Pila | Círculos" en las dos vistas; conserva área y filtro; recuerda la última vista por PC — `view-store`, `UrgentPage`, `FcpListPage`, `WelcomePage`
  - *Nota:* verificado: con "Regalos" activo, Círculos muestra solo las FCP con regalos (etiqueta "Solo Regalos") y la Pila sigue filtrada al volver; la bienvenida entra a la última vista. La vista se guarda en esta PC (localStorage).
- [x] T103 Escala de urgencia rojo → naranja → ámbar en códigos, círculos y Foco, con la opción "Colores de urgencia" (calor / solo rojo) en Esta PC — `tokens.css`, `local-settings`, `SettingsPage`
  - *Nota:* tokens `--heat-mid` (naranja) y `--heat-low` (ámbar); `.urgent-code` y `.urgency-tint` calculan `--urgent-c` según `--i`. La opción vive en la interfaz (localStorage, `data-urgency-scale`), sin tocar el IPC. Por defecto "calor" mientras se evalúa.
- [x] T104 Revisión de todos los movimientos con trazas de rendimiento (cuadros perdidos, pintado y rasterizado) y corrección de los que fallen — `motion/`, módulos CSS
  - *Nota (trazas de Chromium):* abrir y cerrar el Foco perdía ~40 cuadros con picos de rasterizado de 59 ms; la causa era el desenfoque (blur) animado de la pila y su escala al abrir el Foco. Quitados: ~10 cuadros perdidos y picos ≤ 9 ms; la pila pasó de 4 a 1–2. También: al abrir el Foco sobre Círculos ya no salta la barra de scroll.
- [x] T105 Verificación en la app, pruebas y versión 0.4.0
  - *Nota:* versión 0.4.0 e instalador `dist/Indicadores-Setup-0.4.0.exe` (ejecutable 0.4.0.0). Con los cambios de todas las sesiones juntos (incluido T099a): typecheck y lint limpios, 237 pruebas en verde. El commit lo hace otra sesión en una rama aparte, a pedido del usuario.

**✅ Checkpoint 15:** abrir una FCP desde Círculos (fondo de círculos), cambiar de vista sin perder filtros y comparar las dos escalas de color.

---

## Dependencias

```
Fase 0 (personas) ─┐
Fase 1 ─► Fase 2 ─►├─► Fase 3 (US1) ─► Fase 4 (US2) ─► Fase 5 (US3) = MVP
                   │                                        │
                   │                                        ├─► Fase 6 (US6)
                   │                                        ├─► Fase 7 (US5)
                   │                                        ├─► Fase 8 (US4)  (necesita 2 reportes)
                   │                                        ├─► Fase 9 (US8)
                   │                                        └─► (Fase 10 retirada en v0.3)
                   └──────────────────────────────────────────► Fase 11
```

- T028 y T035 usan las columnas y reglas de spec §6.1 (H01 resuelta). Q14 (peso del "Atraso Excesivo") y Q15 (corte de urgencia) se dejan como ajustes configurables.
- T058 necesita H03.
- Las fases 6 a 9 son independientes entre sí después del MVP; se pueden hacer en el orden que prefiera el equipo.
