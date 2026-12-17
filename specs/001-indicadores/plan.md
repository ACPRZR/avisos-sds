# Plan técnico — Indicadores

| Campo | Valor |
|---|---|
| Versión | 0.8 (vistas Pila/Círculos, Foco sobre la pantalla de origen, escala de urgencia rojo→ámbar en prueba) |
| Fecha | 2026-12-14 |
| Basado en | `spec.md` v0.7 |
| Lo ejecuta | Claude Code, siguiendo `tasks.md` |

> **Cómo leer este documento.** `spec.md` dice **qué** se construye; este archivo dice **cómo**: tecnología, arquitectura, formato de los datos y sistema de diseño. Cada decisión trae su **por qué** y las alternativas descartadas, para que se pueda revisar más adelante.

---

## 1. Contexto técnico

| Tema | Decisión |
|---|---|
| Lenguaje | TypeScript en modo `strict` |
| Plataforma | Electron (última versión estable) · Windows 10/11 x64 |
| Proyecto base | **electron-vite** (`npm create @quick-start/electron@latest`, plantilla React + TypeScript) |
| Interfaz | React + React Router (`HashRouter`) |
| Estado en la interfaz | Zustand |
| Estilos | CSS Modules + **tokens de diseño en variables CSS** (`tokens.css`) |
| Animación y gráficos | Sin librería de gráficos: la pila 3D usa CSS (`perspective`, `transition`), la burbuja usa `clip-path: circle()` con Web Animations API y los anillos de avance son SVG propio |
| Lectura de Excel | **SheetJS**, instalado desde el tarball oficial de `cdn.sheetjs.com` y guardado en `vendor/` |
| Lectura de la base | **pg** (node-postgres), solo en el proceso main y solo en la PC del admin. Sin contraseña en la app: `pg` la toma de `pgpass.conf` (`%APPDATA%\postgresql\pgpass.conf`). Conexiones cortas, una por operación |
| Validación de datos | zod (archivos compartidos y mensajes IPC) |
| Vigilancia de la carpeta | chokidar + revisión periódica cada 60 s |
| Iconos | lucide-react |
| Fuentes | Geist Sans y Geist Mono (paquete npm `geist`, licencia SIL OFL) + la display **Michroma** (OFL, `@fontsource/michroma`; elegida en el Checkpoint 4), todas cargadas en local |
| Pruebas | Vitest (dominio y servicios) · Playwright `_electron` para una prueba de humo (opcional) |
| Empaquetado | electron-builder → instalador NSIS por usuario (no pide permisos de administrador) |
| Calidad | ESLint + Prettier · `tsc --noEmit` en CI local |

---

## 2. Principios del proyecto (no negociables)

1. **Un archivo, un escritor.** En la carpeta compartida, ningún archivo lo escriben dos personas. Esto evita las copias en conflicto de OneDrive.
2. **Dominio puro y probado.** Cálculos de indicadores, zonas, urgencia, avance, plantillas y teléfonos viven en `src/shared/domain`, sin importar Electron ni `fs`, y con pruebas unitarias.
3. **Electron seguro por defecto.** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, un preload mínimo y tipado, IPC validado con zod, CSP estricta, sin ventanas nuevas y `openExternal` solo para `https://wa.me/`.
4. **Primero sin conexión.** La app trabaja con lo que hay en disco; OneDrive sincroniza por detrás.
5. **Datos personales mínimos.** Solo se guardan las columnas necesarias. Los logs no llevan nombres, teléfonos ni ID.
6. **Todo el diseño sale de los tokens.** No se escriben colores, tamaños ni radios fuera de `tokens.css`.
7. **Idioma.** Interfaz en español; código en inglés (ver glosario en la sección 6.4).
8. **No es un BI.** Si algo no necesita atención, no se muestra (spec §1.3).

---

## 3. Arquitectura

```
┌──────────────────────────── Proceso renderer (React) ────────────────────────────┐
│  Pantallas (features/*) ── store Zustand ── lib/api.ts (tipado)                  │
└───────────────────────────────────────┬──────────────────────────────────────────┘
                                        │ window.api  (contextBridge, preload)
┌───────────────────────────────────────┴──────────── Proceso main (Node) ─────────┐
│  ipc/*  (valida con zod, verifica rol)                                           │
│    │                                                                             │
│    ├─ services/report-importer  ── SheetJS ─► domain/indicators (parsers)        │
│    ├─ services/shared-store     ── lectura/escritura atómica en la carpeta       │
│    ├─ services/event-log        ── append JSONL en la carpeta propia             │
│    ├─ services/watcher          ── chokidar + revisión cada 60 s                 │
│    ├─ services/state-service    ── domain/build-state ─► AppState                │
│    ├─ services/whatsapp         ── shell.openExternal (solo wa.me)               │
│    └─ services/identity / local-settings                                         │
└───────────────────────────────────────┬──────────────────────────────────────────┘
                                        │ fs
                          Carpeta compartida (OneDrive)
```

**Por qué el proceso main tiene el estado.** El main es el único que toca el disco. Cuando algo cambia (un archivo nuevo, un aviso), reconstruye el `AppState` con funciones puras del dominio y lo envía al renderer con el evento `state:changed`. El renderer solo dibuja y pide acciones. Así hay una sola fuente de verdad y el renderer no necesita permisos de Node.

### 3.1 Flujos principales

**Publicar reporte (admin)**
1. Renderer → `reports.pickAndPreview()` → el main abre el diálogo nativo para elegir el archivo.
2. El main lee el `.xlsx` con SheetJS → cada definición de indicador extrae sus pendientes → arma una `ImportPreview` (conteos, filas descartadas, hojas faltantes) y la guarda en memoria con un `previewId`.
3. Renderer muestra la vista previa → `reports.publish(previewId)`.
4. El main verifica el rol admin → escribe `reports/<id>/snapshot.json` y `meta.json` (escritura atómica) → el watcher detecta el cambio → reconstruye el estado → `state:changed`.

**Enviar aviso**
1. Renderer → `notices.preview(fcpCode, templateId)` → el main devuelve el mensaje y el número normalizado, más una advertencia si hubo un aviso reciente.
2. El usuario edita el texto (opcional) y confirma → `notices.send({...})`.
3. El main agrega un evento `notice_sent` (con la foto de atrasos) a su propio JSONL → abre `https://wa.me/...` → reconstruye el estado.

### 3.2 Fuente de datos intercambiable

Hoy los datos llegan del Excel; más adelante vendrán de una base de datos propia (spec Q18). Para que ese cambio no toque el dominio ni las pantallas, el importador trabaja detrás de una interfaz:

```ts
interface ReportSource {
  id: 'excel' | 'database';
  load(input: unknown): Promise<RawReport>;  // filas crudas por hoja/tabla, ya con encabezados normalizados
}
```

- v1: `ExcelReportSource` (SheetJS, §7).
- v0.6: `DatabaseReportSource` (US11), que devuelve el mismo `RawReport`:
  - Un `SELECT` por hoja sobre el corte elegido; la función pura `rawReportFromDatabase` (`domain/indicators/database-sheets.ts`) arma las hojas con **los mismos nombres y encabezados del Excel** (`SHEETS`, `COL`). Así el dominio no cambia.
  - `Lista (no borrar)` ← `org.fcp` + `pf_assignment` + `staff_member` (PF, Manager PF, SDS) + zona.
  - Hechos ← `not_writing`, `letter` (por `category`: `presentacion` / `relacional`) + `letter_type` (tipos unidos con `;`), `update_review`, `gift`; la FCP de cada fila sale de `participant.fcp_code` (en regalos, de `gift.fcp_code`).
  - Fechas → número de serie de Excel (como las lee el dominio). "Días Abierto" = fecha de corte − `opened_on` (la inversa de la carga).
  - No hay columna `Indicador` (fórmula del Excel): la comparación con el Excel se omite. Tampoco hay nombres (no están en el esquema).
  - Errores de conexión con mensaje en español (servidor apagado, contraseña de `pgpass.conf` vencida, base o tabla inexistente).
- Todo lo que viene después (reglas de zona, snapshot, urgencia, pantallas) no sabe de dónde salieron los datos.

---

## 4. Espacio de datos (carpeta compartida)

### 4.1 Estructura

```
<carpeta elegida>/Indicadores-datos/
├── manifest.json                 # admin · versión de esquema y versión mínima de la app
├── config/
│   ├── settings.json             # admin · código de país, umbrales, días de advertencia
│   ├── users.json                # admin · usuarios y roles
│   └── templates.json            # admin · plantillas de mensaje
├── reports/
│   └── 2026-12-10T15-30-00Z_k3f9qa/   # un folder por reporte (nunca se modifica)
│       ├── meta.json
│       └── snapshot.json
├── events/
│   ├── maria.lopez@PC-SDS-01/    # una carpeta por usuario + PC (único escritor)
│   │   └── 2026-12.jsonl         # un archivo por mes, solo se agregan líneas
│   └── juan.perez@LAPTOP-07/
│       └── 2026-12.jsonl
└── instalador/                   # opcional · aquí se deja el .exe para el equipo
```

> Los nombres de archivo **no llevan `:`** (Windows no lo permite), por eso la hora usa `T15-30-00Z`.

### 4.2 Reglas de escritura

| Regla | Detalle |
|---|---|
| Único escritor | `config/*` y `reports/*` solo los escribe un admin; `events/<usuario>@<pc>/` solo esa persona en esa PC. |
| Escritura atómica | Se escribe `archivo.json.tmp` en la misma carpeta y luego se renombra a `archivo.json`. Los lectores ignoran `*.tmp`. |
| Solo agregar | Los eventos se agregan como una línea JSON terminada en `\n`. Nada se borra; las correcciones son eventos nuevos (`notice_voided`). |
| Tolerancia | Al leer un JSONL, una línea que no se puede leer (incompleta o dañada) se salta y se registra una advertencia sin datos personales. |
| Sin duplicados | Cada evento tiene un `id` (UUID); al reconstruir el estado se ignoran los `id` repetidos. |
| Versionado | Cada registro lleva `v: 1`. `manifest.json` tiene `schemaVersion` y `minAppVersion`. |
| Concurrencia en la configuración | `config/*.json` llevan `rev` y `updatedBy`. Al guardar, el main vuelve a leer: si el `rev` cambió, no sobrescribe y pide recargar. |
| Copias en conflicto | Se detectan archivos con el nombre de la PC agregado por OneDrive (p. ej. `settings-PC-SDS-01.json`) y se listan en Configuración → Diagnóstico, con qué es cada una y qué hacer (la barra superior lleva ahí). La app sigue usando el original. Excepción: la copia de un archivo de eventos (`AAAA-MM-<PC>.jsonl`) **también se lee**, porque los eventos solo se agregan y tienen `id` único: así no se pierde ningún aviso. Una carpeta de reporte duplicada (su nombre no coincide con el `id` de su `meta.json`) se salta para no contar el reporte dos veces. |
| Reintentos | Lecturas y escrituras se reintentan si fallan con un error pasajero (`EBUSY`, `EPERM`, `EACCES`, `EAGAIN`, `EIO`, `ETIMEDOUT` o desconocido: OneDrive tiene el archivo bloqueado o lo está bajando de la nube): 3 intentos, a los 0, 150 y 450 ms. Si sigue fallando, la recarga se cancela y la app se queda con el último estado bueno. El registro técnico guarda solo cuántos reintentos hubo. |

**Por qué no SQLite en la carpeta compartida.** SQLite depende de bloqueos de archivo que no funcionan de forma confiable en carpetas sincronizadas o de red: OneDrive puede subir la base a mitad de una escritura y generar copias en conflicto o archivos dañados. Con muchos archivos pequeños y un solo escritor por archivo, la sincronización nunca tiene que "mezclar" cambios. *Alternativas descartadas:* SQLite compartido (dañado o en conflicto), un único `data.json` compartido (sobrescrituras), un servidor (descartado en la spec).

### 4.3 Detección de cambios
- chokidar vigila `Indicadores-datos/` con `awaitWriteFinish` (estabilidad 500 ms) e ignora `*.tmp`.
- Además se hace una revisión completa cada 60 s, porque OneDrive no siempre dispara eventos.
- Los cambios se agrupan (espera de 1 s) antes de reconstruir el estado.
- La barra superior muestra "Datos actualizados hace X min", usando la fecha de modificación más reciente.
- Ajuste local "Modo carpeta de red" (Configuración → Esta PC): usa sondeo (`usePolling`, cada 2 s) para carpetas SMB o cuando Windows no avisa los cambios. Al cambiarlo, el vigilante se vuelve a crear sin reiniciar la app.

### 4.4 Datos locales de cada PC
`app.getPath('userData')/local-settings.json` (no se comparte):
`{ dataFolder, displayName, reduceEffects, networkFolderMode, lastSeenReportId, windowBounds, database }` — `networkFolderMode` = "Modo carpeta de red" (§4.3); `database` = `{ host, port, database, user } | null` (sin contraseña; solo en la PC del admin, US11).

---

## 5. Identidad y roles

- **Identidad:** `os.userInfo().username` + `os.hostname()`, limpiados para usarse como nombre de carpeta (`[a-z0-9._-]`), más `displayName` elegido la primera vez.
- **Primer uso:**
  - Si la carpeta elegida **no** tiene `Indicadores-datos/manifest.json` → asistente "Crear espacio de datos". Quien lo crea queda como **admin** en `users.json`, y se escriben `settings.json` y `templates.json` con valores por defecto.
  - Si ya existe → "Unirse": se registra la carpeta y el nombre visible. Un usuario que no aparece en `users.json` es **gestor** automáticamente. El admin ve en Configuración a los usuarios detectados (según las carpetas de `events/`) y puede promoverlos.
- **Perfil (nombre + Mi área):** se guarda como evento `profile_updated` en la carpeta de eventos del propio usuario (único escritor). Gana el más reciente, así el perfil sigue a la persona si usa otra PC. "Mi área" es solo un filtro: no limita lo que se puede ver.
- **Verificación:** cada handler IPC que requiere admin llama `assertAdmin()` en el main. Ocultar el botón en la interfaz es solo una ayuda visual.

---

## 6. Modelo de datos

### 6.1 Archivos compartidos (esquemas zod en `src/shared/domain/schemas.ts`)

```ts
// manifest.json
type Manifest = { v: 1; schemaVersion: 1; minAppVersion: string; createdAt: string; createdBy: string };

// config/settings.json
type Settings = {
  v: 1; rev: number; updatedBy: string; updatedAt: string;
  countryCode: string;                 // "51"
  zones: Record<IndicatorId, ZoneRule>;                     // spec §6.1 (salen del análisis del Excel)
  urgency: { weightBreadth: number; weightVolume: number; minIntensity: number }; // 0.5, 0.5, 0.3
  recentNoticeWarningDays: number;     // 3
  enabledIndicators: IndicatorId[];
};

// Reglas de zona: replican la columna `Indicador` del Excel (spec §6.1). Límites editables por el admin.
type ZoneRule =
  | { kind: 'months_gt'; limit: number }                                      // no_escriben: Meses sin escribir > 7
  | { kind: 'letter_overdue'; graceAllowedDays: number; graceOtherDays: number } // cartas: hoy − Vencimiento > 0 (15 / 30 días)
  | { kind: 'months_since_review'; limit: number; severeLimit: number }       // actualizaciones: > 18 "Atraso", > 23 "Atraso Excesivo"
  | { kind: 'days_open_gt'; limit: number };                                  // regalos: Días Abierto > 74

// config/users.json
type Users = { v: 1; rev: number; updatedBy: string; updatedAt: string;
  users: { username: string; displayName: string; role: 'admin' | 'gestor'; active: boolean }[] };

// config/templates.json
type Templates = { v: 1; rev: number; updatedBy: string; updatedAt: string;
  templates: { id: string; name: string; body: string; isDefault: boolean }[] };

// reports/<id>/meta.json
type ReportMeta = { v: 1; id: string; loadedAt: string; loadedBy: string; sourceFileName: string;
  countsByIndicator: Record<IndicatorId, number>; fcpCount: number; skippedRows: number };

// reports/<id>/snapshot.json
type Snapshot = { v: 1; reportId: string;
  fcps: { code: string; name: string }[];
  pendings: Pending[] };

type Pending = {
  indicatorId: IndicatorId;
  fcpCode: string;
  participantId: string | null;        // null = pendiente a nivel FCP (p. ej. Project Gifts)
  outOfZone: boolean;                  // true si la regla de zona del indicador lo marca
  delay?: { value: number; unit: 'days' | 'months' };  // atraso usado para ordenar el detalle
  severe?: boolean;                    // actualizaciones: "Atraso Excesivo"
  extra?: Record<string, string>;      // solo las columnas del detalle (spec §6.2)
};
```

### 6.2 Eventos (una línea JSON por evento en `events/<usuario>@<pc>/<AAAA-MM>.jsonl`)

```ts
type EventBase = { v: 1; id: string; at: string /* ISO con ms */; by: string /* username */; machine: string };

type NoticeSent = EventBase & { type: 'notice_sent';
  fcpCode: string; phone: string; templateId: string; message: string;
  photo: { reportId: string;
           keys: string[];                          // `${indicatorId}|${participantId}`
           fcpLevel: Record<IndicatorId, number> }  // pendientes sin ID por indicador
};
type NoticeVoided   = EventBase & { type: 'notice_voided'; noticeId: string; reason: string };
type ContactUpdated = EventBase & { type: 'contact_updated'; fcpCode: string; contactName: string; phone: string };
type NoteAdded      = EventBase & { type: 'note_added'; fcpCode: string; text: string };
type LegacyImported = EventBase & { type: 'legacy_imported'; sourceHash: string }; // evita importar dos veces la v1
type ProfileUpdated = EventBase & { type: 'profile_updated'; displayName: string; areaFcpCodes: string[] | 'all' };

type AppEvent = NoticeSent | NoticeVoided | ContactUpdated | NoteAdded | LegacyImported | ProfileUpdated;
```

> Solo un usuario puede anular **sus propios** avisos; un admin puede anular cualquiera. Esto se valida al reconstruir el estado: si un evento de anulación no cumple la regla, se ignora.

### 6.3 Estado derivado (`domain/build-state.ts`, función pura)

```ts
type AppState = {
  me: { username: string; displayName: string; role: 'admin' | 'gestor' };
  sync: { lastDataChangeAt: string | null; conflicts: string[]; readOnly: boolean };
  reports: ReportMeta[];                         // ordenados por loadedAt desc
  current: ReportMeta | null;
  previous: ReportMeta | null;
  profile: { displayName: string; areaFcpCodes: string[] | 'all' } | null;
  fcps: FcpSummary[];                            // todas; la vista filtra por área/indicador y calcula la urgencia de lo visible
  notices: NoticeView[];                         // incluye anulados, marcados
  progress: { byReportPair: ProgressRow[] };
  settings: Settings; templates: Templates['templates']; users: Users['users'];
};

type FcpSummary = {
  code: string; name: string;
  contact: { name: string; phone: string; updatedAt: string; updatedBy: string } | null;
  counts: Record<IndicatorId, number>; total: number;
  lastNotice: { at: string; by: string } | null; daysSinceNotice: number | null;
  outOfZone: Record<IndicatorId, number>;      // pendientes fuera de zona por indicador
  urgency: { breadth: number; volume: number; score: number; intensity: number } | null; // null = sin casos
  progress: { resolved: number; base: number; pct: number } | 'waiting' | null;
};
```

Funciones de dominio (todas con pruebas):

| Función | Archivo | Regla |
|---|---|---|
| `markOutOfZone(pending, rule)` | `zones.ts` | Spec §6.1: aplica la regla de zona del indicador (sale del análisis del Excel) |
| `computeUrgency(fcps, settings)` | `urgency.ts` | Spec §7: A; V por **porción de cada indicador** (todos pesan igual); U; intensidad normalizada en el conjunto visible; orden de la pila |
| `computeNoticeProgress(notice, reports, snapshots)` | `progress.ts` | Primer reporte con `loadedAt > notice.at`; resueltos = claves de la foto que ya no están; los pendientes a nivel FCP se comparan por cantidad: `max(0, foto − actual)` |
| `normalizePhone(raw, countryCode)` | `phone.ts` | Solo dígitos; 9 dígitos que empiezan con 9 → anteponer código; válido si tiene entre 11 y 15 dígitos |
| `renderTemplate(body, vars)` | `template.ts` | Reemplaza `{var}`; `{detalle}` = `• <Indicador>: <n>` por cada indicador con n > 0, con el nombre del aviso (`INDICATOR_LABELS[id].notice`); `{zona}` = zona de la FCP |
| `buildWhatsAppUrl(phone, text)` | `phone.ts` | `https://wa.me/${phone}?text=${encodeURIComponent(text)}` |
| `resolveContacts(events)` | `build-state.ts` | Último `contact_updated` por `at` (desempate por `id`) |
| `buildState(input)` | `build-state.ts` | Une todo lo anterior y ordena los FCP |

### 6.4 Glosario de código

| Español (interfaz) | Código |
|---|---|
| FCP | `fcp`, `fcpCode` |
| Participante | `participant`, `participantId` |
| Indicador | `indicator`, `IndicatorId` |
| Pendiente | `pending` |
| Aviso | `notice` |
| Foto de atrasos | `photo` |
| Avance | `progress` |
| Fuera de zona | `outOfZone` |
| Puntaje de urgencia | `urgency` |
| Mi área | `area` |
| Espacio de datos | `dataSpace` |

---

## 7. Importación del Excel

- En el main: `fs.readFile` → `XLSX.read(buffer, { cellDates: true })` → `XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })`.
- **Detección de encabezados:** se busca, en las primeras 15 filas, la que contiene todas las columnas requeridas del indicador. Los nombres se comparan normalizados (minúsculas, sin tildes, sin espacios extra).
- **Cada indicador es un módulo** en `src/shared/domain/indicators/<id>.ts` que cumple:

```ts
interface IndicatorDefinition {
  id: IndicatorId;
  label: string;            // "Cartas relacionales"
  shortLabel: string;       // "Relacionales"
  sheet: string;            // nombre de la hoja
  level: 'participant' | 'fcp' | 'mixed';
  requiredColumns: string[];  // nombres normalizados
  extraColumns?: string[];    // columnas que se guardan en `extra` (mínimas)
  parse(rows: Row[], ctx: ParseContext): { pendings: Pending[]; skipped: SkippedRow[] };
}
```

- `indicators/index.ts` exporta el registro con las definiciones activas. **Agregar un indicador = agregar un archivo y registrarlo** (FR-011).
- El mapeo de columnas queda centralizado en `indicators/columns.ts`, con los encabezados confirmados en el Excel del 14-dic (spec §6.1). Las columnas `Indicador`, `Vencimiento`, `Días en atraso`, `Meses atraso`, `FCP`, `Zona`, `SDS` y `PF` del Excel son **fórmulas**: la app no depende de ellas; recalcula a partir de las columnas base (fechas, meses, días, estado IBL, estado de patrocinio).
- **Fecha de corte:** las reglas se evalúan con la fecha de corte del reporte (por defecto, el día de publicación; editable en la vista previa). La vista previa compara el resultado con la columna `Indicador` que trae el Excel y lista las diferencias.
- El FCP de `NoEscriben` se obtiene de los 6 primeros caracteres del ID Participante (igual que la fórmula del Excel).
- `Lista (no borrar)` se procesa primero para obtener el maestro de FCP (código → Manager PF, PF, Zona, SDS Associate; no trae nombre). Si un pendiente trae un FCP que no está en el maestro, se acepta igual y se advierte en la vista previa.
- **Por qué SheetJS desde su CDN:** desde la versión 0.18.6, SheetJS publica sus versiones en `cdn.sheetjs.com` y no en el registro de npm, donde `xlsx` quedó desactualizado. Se descarga el `.tgz` a `vendor/` y se instala con `npm i ./vendor/xlsx-<versión>.tgz`. Así la versión queda fija dentro del repositorio.

---

## 8. Contrato IPC (`src/shared/ipc-contract.ts`)

Los canales se nombran `dominio:acción`. El preload expone `window.api` con exactamente estas funciones. Cada entrada se valida con zod en el main.

```ts
interface Api {
  setup: {
    status(): Promise<{ configured: boolean; dataFolder?: string; needsJoin?: boolean }>;
    chooseFolder(): Promise<string | null>;
    createSpace(folder: string, displayName: string): Promise<void>;
    joinSpace(folder: string, displayName: string): Promise<void>;
  };
  state: {
    get(): Promise<AppState>;
    onChange(cb: (s: AppState) => void): () => void;   // devuelve la función para desuscribirse
  };
  reports: {                                            // admin
    pickAndPreview(): Promise<ImportPreview | null>;
    publish(previewId: string): Promise<ReportMeta>;
    // US11 (admin): leer el reporte desde la base avisos_sds
    dbStatus(): Promise<DbStatus>;                       // conexión configurada, ¿responde?, cortes disponibles
    dbConfigure(c: DbConnection): Promise<DbStatus>;     // guarda { host, port, database, user } y prueba
    previewDatabase(cutoffId: number, cutoffDate?: string): Promise<ImportPreview>;
  };
  notices: {
    preview(fcpCode: string, templateId?: string): Promise<NoticePreview>;
    send(input: { fcpCode: string; templateId: string; message: string }): Promise<NoticeView>;
    void(noticeId: string, reason: string): Promise<void>;
  };
  contacts: { update(fcpCode: string, contactName: string, phone: string): Promise<void> };
  notes:    { add(fcpCode: string, text: string): Promise<void> };
  profile:  { get(): Promise<Profile | null>; save(p: { displayName: string; areaFcpCodes: string[] | 'all' }): Promise<void> };
  config: {                                             // admin (excepto local)
    saveSettings(s: Settings): Promise<void>;
    saveTemplates(t: Templates['templates'], rev: number): Promise<void>;
    saveUsers(u: Users['users'], rev: number): Promise<void>;
    setLocal(p: Partial<LocalSettings>): Promise<void>;  // cualquier usuario
  };
  legacy:   { importV1Backup(): Promise<{ contacts: number; notices: number } | null> };
  exports:  { pendingsXlsx(filter: FcpFilter): Promise<string | null>; progressXlsx(): Promise<string | null> };
}
```

---

## 9. Sistema de diseño

### 9.1 Referencias y criterio

| Referencia | Patrón | Uso en Indicadores |
|---|---|---|
| Panel "mission control" oscuro (Orbit) | Base casi negra, un solo color de señal, números grandes y ligeros con etiquetas en mono, acción en un clic | Base de todas las pantallas y tipografía de datos |
| App de pádel (Lunda) | Círculos superpuestos, menús radiales de "pétalos", burbujas y anillos, vidrio esmerilado sobre luz de color | La **forma** de todo: burbuja de bienvenida, botones circulares, menú radial, anillos de avance |
| Galería "Last Night in Frames" (GRAN) | Pila diagonal 3D recorrida paso a paso, título gigante en dos colores, filtros a la derecha, línea de progreso | La pantalla **Casos urgentes** |
| Reproductor Glassy Music (NanKillBro/glassy-music-nankill) | Vidrio con tinte oscuro leve y `backdrop-filter` saturado; línea activa de la letra con relleno en gradiente (`background-clip: text`), halo y destello que cruza la palabra | El **vidrio** de todas las superficies (§9.3) y el **brillo de las letras rojas** (`.urgent-code`) |

No se usan nombres, logos, textos ni pantallas exactas de las referencias. Glassy Music es GPL-3.0: se toma solo la técnica visual y **no se copia su código** (copiarlo obligaría a publicar esta app bajo GPL).

### 9.2 Reglas del lenguaje visual

1. **Círculos.** Todo elemento interactivo es un círculo o una píldora (radio completo). En la pantalla principal no hay tarjetas rectangulares ni gráficos de barras.
2. **Vidrio con luz detrás.** `backdrop-filter` solo se usa donde hay algo detrás que difuminar: la foto de bienvenida o el brillo rojo de los casos. Sobre negro liso se usa un borde fino en su lugar.
3. **Color por contexto.** Rojo (`--urgent-*`) solo en la experiencia de urgencia; verde (`--calm`) para "sin problemas"; lo demás en blanco, grises y negro.
4. **Tres voces tipográficas.** Display ancha para títulos y códigos de FCP, Geist para la interfaz, Geist Mono para etiquetas y datos chicos.
5. **Solo lo urgente.** Si no necesita atención, no ocupa pantalla.

### 9.3 Tokens (`src/renderer/src/styles/tokens.css`)

```css
:root {
  /* Base */
  --bg-0: #000000;                 /* pantalla de casos urgentes */
  --bg-1: #0b0c0d;                 /* superficies sólidas, pantallas secundarias */
  --line: rgba(255,255,255,0.10);
  --line-strong: rgba(255,255,255,0.18);
  --text-1: #f4f5f4;  --text-2: #a9aeab;  --text-3: #7c817e; (AA: 5,3:1 sobre negro; antes #6f7471 daba 4,4:1)

  /* Rojo de urgencia: la intensidad (0–1) mezcla entre mínimo y máximo */
  --urgent-max: #ff2a1f;           /* contraste 5,6:1 sobre negro */
  --urgent-min: #b3261e;           /* contraste 3,2:1 sobre negro: mínimo para texto grande */
  --urgent-glow: 255, 42, 31;      /* RGB para rgba(var(--urgent-glow), alfa) */

  /* Verde de calma ("sin problemas") */
  --calm: #c8f03c;
  --calm-soft: rgba(200,240,60,0.12);

  /* Vidrio (v0.5): tinte oscuro leve + desenfoque saturado que ILUMINA un poco lo de atrás.
     Elegido comparando variantes sobre la foto de bienvenida: con más tinte o más blur
     el vidrio se veía como un disco gris. */
  --glass: rgba(14,16,22,0.10);
  --glass-strong: rgba(14,16,22,0.20);
  --glass-border: rgba(255,255,255,0.16);
  --glass-filter: blur(var(--blur)) saturate(200%) brightness(1.25) contrast(0.9);
  --glass-rim: linear-gradient(160deg, rgba(255,255,255,0.6), rgba(255,255,255,0.08) 35%, rgba(255,255,255,0) 60%, rgba(255,255,255,0.22));  /* borde de luz */
  --glass-sheen: radial-gradient(120% 80% at 30% 0%, rgba(255,255,255,0.16), rgba(255,255,255,0) 55%);  /* brillo especular */
  --glass-highlight: inset 0 1px 0 rgba(255,255,255,0.22), inset 0 -1px 0 rgba(255,255,255,0.06);
  --glass-shadow: 0 30px 80px rgba(0,0,0,0.35), 0 8px 24px rgba(0,0,0,0.25);
  --glass-text-shadow: 0 1px 4px rgba(0,0,0,0.4);
  --glass-text-drop: drop-shadow(0 1px 3px rgba(0,0,0,0.35));   /* texto con gradiente */
  --blur: 12px;

  /* Rellenos sutiles sobre negro (no hay nada que desenfocar): hover, opción activa */
  --fill: rgba(255,255,255,0.06);
  --fill-strong: rgba(255,255,255,0.10);

  /* Velo sobre la foto de bienvenida (§9.4) */
  --veil: linear-gradient(180deg, rgba(0,0,0,0.10), rgba(0,0,0,0.45));

  /* Tipografía */
  --font-display: 'Indicadores Display', 'Geist', sans-serif;  /* alias de la display elegida (§9.5) */
  --font-sans: 'Geist', system-ui, sans-serif;
  --font-mono: 'Geist Mono', ui-monospace, monospace;

  /* Movimiento (medido en las referencias y ajustado a interfaz) */
  --ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
  --dur-step: 900ms;               /* un paso de la pila (medido en GRAN: ~0,9 s) */
  --dur-reveal: 800ms;             /* burbuja → pantalla negra */
  --dur-ui: 200ms;                 /* hover, foco, filtros */
  --stagger: 40ms;                 /* retraso entre códigos de la pila */

  --r-full: 9999px;
  --r-panel: 28px;
}

[data-reduce-effects='true'] { --blur: 0px; --glass-filter: none; --glass: rgba(14,16,22,0.72); --glass-strong: rgba(14,16,22,0.80); --dur-step: 0ms; --dur-reveal: 150ms; --dur-ui: 0ms; --stagger: 0ms; }
@media (prefers-reduced-motion: reduce) { :root { --dur-step: 0ms; --dur-reveal: 150ms; --stagger: 0ms; } }
```

**Letras rojas según su intensidad `i` (0–1)** (v0.5, como la línea activa de una letra de canción):

```css
.urgent-code {
  --urgent-c: color-mix(in oklab, var(--urgent-max) calc(var(--i) * 100%), var(--urgent-min));
  --urgent-hot: color-mix(in oklab, var(--urgent-c) calc(100% - 30% * var(--i)), var(--text-1));
  display: inline-block;
  /* Relleno: gradiente recortado al texto. En reposo la franja de luz queda fuera (relleno parejo). */
  background-image: linear-gradient(110deg, var(--urgent-c) 38%, var(--urgent-hot) 50%, var(--urgent-c) 62%);
  background-size: 250% 100%;
  background-position: -25% 0;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  /* Brillo en dos capas. drop-shadow y NO text-shadow: text-shadow se pintaría encima del gradiente. */
  filter: drop-shadow(0 0 calc(2px + 6px * var(--i)) rgba(var(--urgent-glow), calc(0.25 + 0.45 * var(--i))))
          drop-shadow(0 0 calc(14px + 34px * var(--i)) rgba(var(--urgent-glow), calc(0.08 + 0.32 * var(--i))));
}
/* El código activo (adelante en la pila o seleccionado): un destello cruza la palabra cada 6 s. */
.urgent-code.is-live { animation: urgent-shimmer 6s cubic-bezier(0.45, 0.03, 0.52, 0.96) infinite; }
```

La intensidad se pasa como variable CSS en cada elemento (`style={{ '--i': 0.84 }}`). Más intensidad = rojo más vivo **y** brillo más grande. Así la diferencia no depende solo del tono. La franja de luz solo pasa por el código activo, como la línea que está sonando: si todos la tuvieran fija, la pila se vería manchada. El título "URGENTES" usa la misma clase con `--i: 1`. Con "Reducir efectos" no hay destello.

### 9.4 Pantalla 1 — Bienvenida (US0)

```
┌──────────────────────────────────────────────────────────────┐
│  foto a pantalla completa + velo oscuro suave                │
│                                                              │
│                        .-''''''-.                            │
│                      .'          '.                          │
│                     /  Bienvenido,  \     ← burbuja de vidrio │
│                     |     MARÍA     |       casi transparente │
│                     \  toca para    /                         │
│                      '.  entrar   .'                          │
│                        '-......-'                            │
│                                                              │
│  REPORTE 10 DIC · INDICADORES                    (mono, 11px) │
└──────────────────────────────────────────────────────────────┘
```

| Elemento | Especificación |
|---|---|
| Foto | `assets/welcome/bienvenida.jpg`, `object-fit: cover`. Velo: `var(--veil)` |
| Burbuja | Círculo de `clamp(280px, 32vmin, 420px)`, centrado (queda sobre el horizonte de la foto). `background: var(--glass)`, `backdrop-filter: var(--glass-filter)`, borde de luz `--glass-rim` (anillo con máscara), brillo `--glass-sheen`, `box-shadow: var(--glass-highlight), var(--glass-shadow)`. Foco: aro fino al 70 % de blanco |
| Texto | "Bienvenido," en Geist 18 `--text-2`; nombre en display hasta 56 px en mayúsculas, con el tamaño ajustado a su palabra más larga para no cortarla, relleno en gradiente y un destello cada 6 s; "toca para entrar" en mono 11 `--text-2`. Todo con sombra suave para leerse sobre el vidrio |
| Reposo | La burbuja "respira": escala 1 → 1,015 en 4 s, `--ease-in-out`, en bucle (se apaga con "Reducir efectos") |
| Entrar | Clic, tap, Enter o Espacio. La burbuja tiene el foco al abrir |
| Primera vez | Si no hay perfil, se muestra antes el asistente de configuración inicial (US0-1) |

**Transición burbuja → Casos urgentes (FR-104)**
1. 0–150 ms: el texto de la burbuja se desvanece.
2. 0–800 ms: una capa negra con `clip-path: circle(r at cx cy)` crece desde el radio de la burbuja hasta la distancia a la esquina más lejana de la ventana (`--dur-reveal`, `--ease-out-expo`). Se hace con Web Animations API.
3. Desde ~500 ms: aparece el título y los códigos entran desde el fondo de la pila, uno tras otro (`--stagger`).
4. Con "Reducir efectos": fundido de 150 ms, sin expansión.

### 9.5 Tipografía

| Voz | Fuente | Uso |
|---|---|---|
| Display | **Michroma** (OFL, `@fontsource/michroma`), elegida en el Checkpoint 4 (14-dic) entre Michroma, Orbitron y Oxanium. Se usa con el alias `Indicadores Display` | Título "CASOS URGENTES", códigos de FCP, nombre en la bienvenida. Mayúsculas, peso 300–400 |
| Sans | Geist | Textos de interfaz (13–18 px) |
| Mono | Geist Mono | Etiquetas, fechas, contadores, filtros (11–12 px, mayúsculas, `letter-spacing: 0.04em`) |

### 9.6 Pantalla 2 — Casos urgentes (US2)

```
┌───────────────────────────────────────────────────────────────────────────┐
│ INDICADORES · REPORTE 10 DIC                              ( MP )  ( ≡ )   │
│                                                                           │
│  CASOS                                                   PE0457  ← lejos  │
│  URGENTES  (rojo)                                  PE0219                 │
│  12 FCP FUERA DE ZONA EN TU ÁREA (mono rojo)  PE0388                      │
│                                          PE0102                  ● TODOS 12│
│                                    PE0745                        ○ NO ESC 5│
│                              PE0311                              ○ RELAC  4│
│                       PE0090                                     ○ REGAL  3│
│               PE0466                                                      │
│      PE0123   ← la más urgente: grande, rojo pleno, cerca     ( MI ÁREA | TODAS )
│                                                                           │
│  01 / 12  ━━━━━━━━━━──────────────────────────────────────     ( ← ) ( → ) │
└───────────────────────────────────────────────────────────────────────────┘
                                        (códigos de ejemplo)
```

**Geometría de la pila** (adaptada de la galería de GRAN)
- Contenedor con `perspective: 1400px` y `transform-style: preserve-3d`.
- Cada código tiene una posición `k` (0 = adelante). Su transformación es:
  - `translateX(calc(x0 + k * 7.5vw))`, `translateY(calc(y0 - k * 5vh))`, `translateZ(calc(k * -160px))`, `rotateY(-18deg)`.
  - Opacidad `max(0.15, 1 - k * 0.07)`: los del fondo se apagan como en una niebla.
- Tamaño del código: `clamp(48px, 7vw, 120px)` en la display; color e intensidad según §9.3.
- Solo se montan unas 12 posiciones visibles; el resto entra a medida que se avanza.
- Los códigos ya pasados (`k < 0`) salen hacia adelante y a la izquierda, agrandándose y desvaneciéndose.
- Primera prueba: **solo el código** (FR-022). Mostrar nombre o datos de la FCP adelante es una opción para después (Q10).

**Movimiento**
- Al avanzar o retroceder, cada código cambia de posición en ±1. Se anima con `transition: transform var(--dur-step) var(--ease-out-expo), opacity var(--dur-step), color var(--dur-ui)`, y cada código empieza `k × --stagger` más tarde, así la ola recorre la pila de adelante hacia atrás.
- Las transiciones CSS se pueden interrumpir: si el usuario sigue avanzando, la pila cambia de rumbo sin saltos.
- Rueda: un paso por muesca, con un mínimo de 120 ms entre pasos. Teclado ← →. Táctil: deslizar.
- Línea de progreso: `width = (índice + 1) / total`, con la misma duración y curva.
- Al entrar a la pantalla: los códigos llegan desde el fondo, uno tras otro (`--stagger`), al final del `circularReveal`.

**Elementos alrededor**
| Elemento | Especificación |
|---|---|
| Título | "CASOS" en `--text-1` y "URGENTES" en `--urgent-max`, display, `clamp(56px, 9vw, 160px)`, dos líneas |
| Subtítulo | Mono 11, `--urgent-max`: "{n} FCP FUERA DE ZONA EN {TU ÁREA / TODAS}" + fecha del reporte |
| Filtros | Lista en mono a la derecha: un círculo (● activo / ○ inactivo) + nombre + cantidad. "Todos" + cada indicador con casos |
| Mi área / Todas | Píldora con dos opciones; la activa se rellena con `--glass-strong` |
| Flechas | Dos `CircleButton` de 44 px abajo a la derecha; al pasar el mouse se rellenan de `--urgent-max` |
| Contador | Mono 12: "01 / 12" |
| Sin casos | Anillo verde (`--calm`) de 240 px en el centro + "SIN CASOS URGENTES" en display + "Tu área está en zona · reporte {fecha}" en mono. Es el único lugar de esta pantalla donde aparece el verde |

### 9.7 Navegación secundaria

- Arriba a la derecha: el nombre del usuario (círculo con iniciales) y un `CircleButton` "≡" que abre un **menú radial**: 4–5 círculos de vidrio alrededor del botón, con un fondo atenuado.
- `Ctrl+K` abre la búsqueda global en cualquier pantalla.

| Ruta | Pantalla | Historia | Acceso |
|---|---|---|---|
| `#/setup` | Configuración inicial (carpeta, nombre, Mi área) | US0, US6 | Automático la primera vez |
| `#/bienvenida` | Bienvenida | US0 | Al abrir la app |
| `#/` | **Casos urgentes** | US2 | Desde la bienvenida |
| `#/fcps` | Lista y detalle de FCP | US2 (secundaria) | Menú radial, `Ctrl+K` |
| `#/avisos` | Historial de avisos | US3 | Menú radial |
| `#/avance` | Avance entre reportes (anillos SVG) | US4 | Menú radial |
| `#/cargar` | Cargar reporte (solo admin) | US1 | Menú radial |
| `#/config` | Configuración: Mi perfil, plantillas, usuarios, zonas, pesos, ajustes locales, diagnóstico | US8 | Menú radial |
| `#/foco/:codigo` | **Foco de FCP** (se abre sobre Casos urgentes; §9.12) | US10 | Clic en un código, lista de FCP, `Ctrl+K` |

El diseño detallado de las pantallas secundarias con el lenguaje circular queda `[POR DEFINIR]` (spec Q13).

### 9.8 Componentes base (`src/renderer/src/components/`)

| Componente | Descripción |
|---|---|
| `GlassBubble` | Círculo de vidrio (bienvenida, menú radial) |
| `CircleButton` | Botón circular de 44 px: `ghost`, `urgent` (relleno rojo) y `calm` (relleno verde) |
| `Pill` | Píldora para filtros y selectores |
| `UrgentStack` | Pila 3D de códigos (§9.6) |
| `ProgressLine`, `Counter` | Posición dentro de la pila |
| `FilterList` | Lista de filtros estilo índice, con círculos ●/○ |
| `RadialMenu` | Menú de círculos alrededor de un botón |
| `Ring` | Anillo SVG para avance, urgencia y porcentajes |
| `FocusLens` | Círculo central del Foco: código, anillo de urgencia, cruce |
| `IndicatorPetal` | Pétalo de vidrio de un indicador fuera de zona (§9.12) |
| `SeverityStar` | Estrella tenue de 6 puntas detrás del centro |
| `InfoChip` | Ficha de contexto en vidrio (contacto, último aviso, avance, PF/SDS/Zona) |
| `DetailPanel` | Panel de vidrio con la tabla del indicador (nivel 2) y lista virtualizada |
| `CountUp` | Número que sube de 0 a su valor en `--dur-count` |
| `SidePanel`, `Dialog`, `Toast`, `CommandPalette`, `EmptyState` | Mantienen su función con el nuevo lenguaje: paneles con `--r-panel`, botones con radio completo |

Utilidades de movimiento en `src/renderer/src/motion/`: `circularReveal()` (WAAPI sobre `clip-path`) y `useStackNavigation()` (rueda, teclado, táctil, límite de 120 ms).

### 9.9 Ventana
- `titleBarStyle: 'hidden'` + `titleBarOverlay: { color: '#00000000', symbolColor: '#f4f5f4', height: 40 }`: los botones de Windows no tienen fondo propio, así no tapan la foto de bienvenida con un rectángulo negro.
- `backgroundColor: '#000000'` (evita el destello blanco al abrir). Tamaño mínimo 1280×800; abre maximizada.

### 9.10 Accesibilidad
- El rojo mínimo (`--urgent-min`) tiene un contraste de 3,2:1 sobre negro, el mínimo para texto grande. El código de adelante siempre usa opacidad 1.
- La urgencia también se comunica con el orden (adelante = más urgente) y el brillo, no solo con el tono.
- La pila es un `listbox`; cada opción se anuncia como "PE0123, urgencia 84 %, 4 indicadores fuera de zona".
- Foco visible: anillo blanco de 2 px alrededor del círculo o del código enfocado.
- Teclado: ← → recorre la pila, `Tab` pasa a los filtros, `Esc` cierra menús y paneles.

### 9.11 Fondos

| Pantalla | Fondo |
|---|---|
| Bienvenida | Foto. **Provisional:** lago con bosque nevado y su reflejo, entregada por el usuario el 14-dic (2000×1500, 432 KB). `[POR CONFIRMAR: licencia y archivo final ≥ 2560 px]` (spec Q12). El comprobante de licencia va en `resources/licenses/` |
| Casos urgentes | Negro puro (`--bg-0`) |
| Respaldo sin licencias | Textura geotérmica original de v0.2 (`assets/bg/fondo-geotermico.webp`, generador en `tools/bg/`; uso en el encabezado de `colorize.py`) |

### 9.12 Pantalla 3 — Foco de FCP (US10)

**Idea:** el lugar central de información de una FCP. El código al centro; alrededor, como pétalos de vidrio que se cruzan, solo los indicadores fuera de zona; más afuera, las fichas de contexto. Todo lo necesario para actuar está aquí o a un clic.

```
┌───────────────────────────────────────────────────────────────────────────┐
│ ← VOLVER A CASOS URGENTES                               03 / 12   ( ← )( → ) │
│                                                                           │
│   ╭ CONTACTO ───────╮              ╭───────╮                              │
│   │ Ana R. · 987…   │         ╭────┤ NO ESC├────╮      ╭ ÚLTIMO AVISO ──╮  │
│   │ ( WhatsApp )    │         │    │  21   │    │      │ hace 16 días · MP│ │
│   ╰─────────────────╯   ╭─────┴─╮  ╰───┬───╯ ╭──┴────╮ ╰────────────────╯  │
│                         │ RELAC │  ╭───┴───╮ │ REGAL │                     │
│                         │  48   ├──┤PE0749 ├─┤   6   │  ╭ AVANCE ───────╮  │
│                         │máx 210d│ │ ◯ 92  │ │máx 140d│  │ ◔ 40 %        │  │
│                         ╰─────┬─╯  ╰───┬───╯ ╰──┬────╯ ╰────────────────╯  │
│   ╭ PF · SDS · ZONA ─╮        │   ╭────┴───╮    │                         │
│   │ …                 │        ╰───┤ ACT.P  ├────╯      ( ENVIAR AVISO )   │
│   ╰───────────────────╯            │   8    │                             │
│                                    ╰────────╯                             │
│   7 PARTICIPANTES EN 2+ INDICADORES (mono)                                 │
└───────────────────────────────────────────────────────────────────────────┘
          (valores de ejemplo; los pétalos son círculos de vidrio superpuestos)
```

**Geometría**
- **Centro (`FocusLens`):** círculo de `clamp(200px, 22vmin, 280px)` con el código en display, un anillo SVG con el puntaje de urgencia (0–100) y debajo, en mono, "N participantes en 2+ indicadores".
- **Pétalos (`IndicatorPetal`):** uno por indicador fuera de zona (1–6). Son círculos de `0,9×` el diámetro del centro, ubicados a `0,8×` de su radio y repartidos en ángulos iguales empezando arriba (−90°). Se **superponen** con el centro y entre sí, como los círculos que se cruzan de la referencia. Contenido: nombre (mono 11), casos fuera de zona (display 40–56), peor atraso y porción del área (mono 11).
- **Tinte del pétalo:** vidrio con un rojo de intensidad igual a la porción del área de ese indicador, usando la misma mezcla de §9.3.
- **Estrella de severidad (`SeverityStar`):** detrás del centro, un polígono de 6 puntas muy tenue (`--line`). Cada punta mide la porción del área de su indicador; las puntas en zona quedan casi en el centro. Muestra de un vistazo la "forma" del problema.
- **Fichas de contexto (`InfoChip`):** píldoras de vidrio en las esquinas: contacto con botón circular de WhatsApp, último aviso, avance del último aviso (anillo) y PF / SDS / Zona.
- **Acción principal:** `CircleButton` grande "Enviar aviso" (abre el diálogo de US3 con los participantes seleccionados).
- **Luz para el vidrio:** detrás de los pétalos, 2 o 3 manchas rojas muy difuminadas (`filter: blur(80px)`, alfa 0,25–0,45 según la intensidad). Sin ellas, el vidrio sobre negro no se vería.

**Tokens adicionales**

```css
:root {
  --dur-center: 600ms;     /* el código viaja al centro */
  --dur-grow: 400ms;       /* el centro nace de un punto */
  --dur-line: 300ms;       /* líneas guía hacia cada pétalo */
  --dur-petal: 500ms;      /* cada pétalo se abre */
  --stagger-petal: 60ms;   /* retraso entre pétalos */
  --dur-count: 600ms;      /* los números suben solos */
  --dur-close: 400ms;      /* cierre (más rápido que la apertura) */
}
```

**Movimiento de apertura** (sistema de Airtable adaptado a interfaz)

| Tiempo | Qué pasa | Patrón de Airtable |
|---|---|---|
| 0–200 ms | Los demás códigos retroceden en Z y bajan a opacidad 0,08 | Calma: lo demás se aparta |
| 0–600 ms | El código elegido viaja al centro y crece (`--dur-center`, `--ease-out-expo`) | Moverse desde un ancla, frenado suave |
| 200–600 ms | El círculo central **nace de un punto** detrás del código (escala 0 → 1) y el anillo de urgencia se dibuja | "Todo nace de un punto" |
| 450–750 ms | Líneas finas salen del centro hacia cada pétalo | "Primero la estructura" (keylines) |
| 600 ms en adelante | Cada pétalo se abre como **máscara circular** que crece desde el centro (`clip-path: circle()`), con 60 ms entre uno y otro; su número sube de 0 al valor | "Se mueve el marco, no el contenido" + construcción por tiempos |
| ~1.100–1.400 ms | Aparecen las fichas de contexto y el botón de aviso (fundido + 8 px de desplazamiento) | Último tiempo de la construcción |

- **Cierre:** el mismo orden al revés, en `--dur-close`, y el código vuelve a su lugar en la pila.
- **Cambiar de FCP (← →):** los pétalos se cierran hacia el centro, el código sale hacia el lado de la flecha, entra el siguiente y los pétalos se vuelven a abrir.
- **"Reducir efectos":** fundido de 150 ms sin desplazamientos.

**Nivel 2 — Detalle de un indicador**
- Clic en un pétalo: ese pétalo se expande como máscara (el "marco" crece) hasta ocupar un `DetailPanel` de vidrio a la derecha (≈ 60 % del ancho, esquinas `--r-panel`). El centro y los demás pétalos se encogen a una columna de círculos de 56 px a la izquierda, desde donde se puede saltar a otro indicador.
- Contenido: título del indicador, total fuera de zona, peor atraso y la tabla de spec §6.2, ordenada por atraso. Cada fila tiene un círculo de selección, los datos y los chips "También en".
- Acciones: copiar ID seleccionados, "Agregar al aviso" (pasa a `{detalle}`) y volver (Esc o el círculo del centro).
- Tablas largas: lista virtualizada (solo se dibujan las filas visibles).

**Accesibilidad:** el Foco es un `dialog` modal. El foco del teclado va al centro; `Tab` recorre pétalos → fichas → acción; `Enter` en un pétalo abre el detalle; `Esc` retrocede un nivel.

---

#### 9.12.1 Vista por participante (v0.7, FR-120–FR-124)

**Aviso por participante (FR-124, 16-dic).** `composeNotice({ participantId })` usa la plantilla `kind: "participant"` y `participantNoticeLines` (dominio puro, `notice-compose.ts`). Para poder dar el ID de la carta, la fecha y el tipo de regalo también de lo **por vencer**, el importador guarda en los casos en zona solo `letterId`, `dueDate`, `lastReviewDate`, `giftType` y `giftSubType` (ningún nombre ni estado; plan §2.5). Con un reporte anterior a este cambio, lo por vencer sale sin ID (la fecha se calcula del atraso). `notice_sent.participantId` (opcional): el aviso no cuenta como último aviso de la FCP; la foto lleva solo las claves de ese participante.


- **Datos:** `FocusData.roster` = ID de los participantes de la FCP que aparecen en el reporte (en zona o no). `focus.participant(code, id)` devuelve `ParticipantView` (función pura `buildParticipantView` sobre el snapshot): por indicador activo, estado `late | due | clear`, cantidad y peor atraso.
- **Búsqueda:** `matchBySuffix(roster, dígitos)`: IDs que terminan en lo escrito (o que empiezan, si se escribe el ID completo). Una sola coincidencia → se elige.
- **Giro:** el lente y su contenido quedan dentro de un contenedor con `transform: perspective() rotateY()` y `backface-visibility: hidden`; la cara de atrás (ID + anillo de completitud) está girada 180°. Duración `--dur-flip`, curva `--ease-in-out`. El tema cambia en la mitad del giro (canto de la moneda).
- **Tema verde:** la vista cambia de color redefiniendo `--urgent-max`, `--urgent-min` y `--urgent-glow` con los tokens `--complete-*` en la raíz del Foco: pétalos, brillos y anillos se recolorean sin CSS nuevo para cada uno.
- **Pétalos del participante:** mismos lugares y entrada escalonada que los de la FCP. Atrasado = brillo pleno; por vencer = medio; al día = tenue con "Al día".
- **Reducir efectos:** sin giro 3D; fundido corto.

## 10. Estructura del proyecto

```
indicadores/
├── CLAUDE.md                        # reglas para Claude Code (ver tasks T004)
├── specs/001-indicadores/           # spec.md · plan.md · tasks.md
├── electron.vite.config.ts
├── electron-builder.yml
├── package.json
├── vendor/xlsx-<versión>.tgz
├── tools/bg/                        # generador del fondo: terrain.c + colorize.py
├── resources/icon.ico
├── src/
│   ├── main/
│   │   ├── index.ts                 # ventana, seguridad, ciclo de vida
│   │   ├── security.ts              # CSP, bloqueo de navegación y ventanas
│   │   ├── ipc/
│   │   │   ├── index.ts             # registro + helper handle(canal, schema, fn)
│   │   │   ├── setup.ts  state.ts  reports.ts  notices.ts
│   │   │   ├── contacts.ts  notes.ts  config.ts  legacy.ts  exports.ts
│   │   └── services/
│   │       ├── shared-store.ts      # rutas, lectura con zod, escritura atómica
│   │       ├── event-log.ts         # append JSONL, lectura tolerante
│   │       ├── watcher.ts           # chokidar + revisión cada 60 s + espera
│   │       ├── state-service.ts     # carga, cache de snapshots, buildState, broadcast
│   │       ├── report-importer.ts   # SheetJS → preview → publish
│   │       ├── whatsapp.ts          # allowlist wa.me + openExternal
│   │       ├── identity.ts          # usuario, PC, rol, assertAdmin
│   │       └── local-settings.ts
│   ├── preload/
│   │   └── index.ts                 # contextBridge.exposeInMainWorld('api', …)
│   ├── shared/
│   │   ├── ipc-contract.ts          # tipos Api + nombres de canales
│   │   └── domain/
│   │       ├── types.ts  schemas.ts
│   │       ├── indicators/          # index.ts · columns.ts · un archivo por indicador
│   │       ├── build-state.ts  zones.ts  urgency.ts  progress.ts
│   │       ├── phone.ts  template.ts  normalize.ts  ids.ts
│   └── renderer/
│       ├── index.html               # CSP en <meta>
│       └── src/
│           ├── main.tsx  App.tsx  router.tsx
│           ├── styles/  tokens.css  global.css  fonts.css
│           ├── assets/fonts/        # woff2 de Geist y Geist Mono
│           ├── assets/welcome/      # foto de bienvenida (provisional)
│           ├── assets/bg/           # textura geotérmica (respaldo)
│           ├── components/          # sistema de diseño (§9.8)
│           ├── motion/              # circularReveal.ts · useStackNavigation.ts
│           ├── store/app-store.ts   # Zustand: estado + suscripción a state:changed
│           ├── lib/  api.ts  format.ts  (fechas y números en es-PE)
│           └── features/
│               ├── setup/  welcome/  urgent/  focus/  fcps/
│               ├── progress/  notices/  import/  settings/
└── tests/
    ├── fixtures/generate-fixture.ts # crea un Excel SINTÉTICO con las mismas hojas y columnas
    ├── domain/*.test.ts
    └── services/*.test.ts           # shared-store y event-log sobre una carpeta temporal
```

---

## 11. Decisiones y alternativas

| Decisión | Por qué | Alternativas descartadas |
|---|---|---|
| Electron | Elegido por el usuario; Node en el main facilita archivos y Excel | Tauri (más liviano, pero con backend en Rust) |
| electron-vite | Una sola configuración para main/preload/renderer, recarga rápida | Electron Forge + Vite (también válido) |
| JSON + JSONL con un único escritor | Sin conflictos en OneDrive | SQLite compartido, un JSON único, servidor |
| Sin librería de gráficos | La pantalla principal es tipográfica (pila 3D en CSS); los anillos de avance son SVG simples. Menos dependencias | ECharts o Recharts (sobraban para esta interfaz) |
| CSS Modules + tokens | Tokens explícitos y revisables, sin otro paso de compilación | Tailwind (válido si se prefiere) |
| Estado calculado en el main | Una sola fuente de verdad; el renderer no toca `fs` | Calcular en el renderer |
| `ReportSource` como interfaz | Permite pasar del Excel a la base de datos propia sin tocar dominio ni pantallas | Leer el Excel directo desde el dominio |
| `HashRouter` | Funciona con `file://` en producción | `BrowserRouter` (requiere configuración extra) |

---

## 12. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Copias en conflicto de OneDrive | Único escritor + escritura atómica + detección en Diagnóstico |
| Archivos "solo en la nube" (Files On-Demand) | El asistente pide marcar la carpeta "Mantener siempre en este dispositivo"; si al leer un archivo hay error, se reintenta |
| Retraso de sincronización | `LivePill` con la fecha de los últimos datos; advertencia de "aviso reciente" |
| Cambios en el formato del Excel | Detección de encabezados por nombre y errores claros en la vista previa |
| Instalador sin firma digital → advertencia de SmartScreen | Documentar "Más información → Ejecutar de todas formas" o firmar con un certificado de la organización |
| `backdrop-filter` lento en PCs modestas | Límite de superficies con desenfoque + "Reducir efectos" |
| Texto poco legible sobre la foto de bienvenida | Velo oscuro + burbuja con borde y brillo; verificar contraste en el Checkpoint 4 |
| Pila 3D lenta con muchas FCP | Solo se montan ~12 posiciones visibles; `will-change: transform` solo en ellas |
| Demasiado vidrio en el Foco (6 pétalos + 4 fichas + panel) | Máximo ~10 superficies con `backdrop-filter`; los pétalos encogidos del nivel 2 pasan a borde fino sin desenfoque |
| Foto provisional por debajo de 2560 px (2000×1500) o sin licencia | Reemplazarla por el archivo final con licencia antes de distribuir; respaldo: textura geotérmica original |
| El rojo como único código de urgencia | El orden, el brillo y el texto para lectores de pantalla también comunican la urgencia (spec FR-083) |
| Reloj distinto entre PCs | Ordenar por `at` y desempatar por `id`; tolerancia de ±5 min en la advertencia de aviso reciente |
| Datos personales | Columnas mínimas, sin telemetría, logs sin datos personales, fixtures sintéticos |
| Versiones viejas escribiendo datos incompatibles | `minAppVersion` en el manifest → solo lectura |

---

## 13. Pruebas

| Nivel | Qué | Herramienta |
|---|---|---|
| Unitarias | Indicadores (con el fixture sintético), zonas, puntaje de urgencia e intensidad (con el ejemplo de spec §7), avance, teléfono, plantilla, `buildState` (varios logs, duplicados, anulaciones, contactos LWW) | Vitest |
| Servicios | `shared-store` (escritura atómica, lectura con zod), `event-log` (dos escritores simulados, línea dañada) sobre `os.tmpdir()` | Vitest |
| Humo | La app abre, el asistente crea un espacio en una carpeta temporal, se publica el fixture, se entra por la bienvenida y se ve la pila de casos urgentes | Playwright `_electron` (opcional) |
| Manual | 2 PCs con OneDrive: avisos simultáneos, edición de contacto, publicación de reporte | Lista de verificación en `tasks.md` |

Meta: cobertura ≥ 80% en `src/shared/domain`.

---

## 14. Distribución

- `electron-builder.yml`: `appId: pe.sds.indicadores`, `productName: Indicadores`, destino `nsis` (`oneClick: true`, `perMachine: false`), `artifactName: Indicadores-Setup-${version}.exe`.
- El admin deja el instalador en `Indicadores-datos/instalador/` y sube `minAppVersion` en el manifest cuando haya cambios incompatibles.
- La versión de la app se muestra en Configuración → Acerca de.
