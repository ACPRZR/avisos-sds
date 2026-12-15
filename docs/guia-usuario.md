# Indicadores — guía de uso (1 página)

App de escritorio del equipo SDS: muestra **solo las FCP con casos fuera de zona**, de la más urgente a la menos urgente, y te ayuda a avisarles por WhatsApp.

## 1. Instalar y empezar
1. Ejecuta `Indicadores-Setup-<versión>.exe` (no pide permisos de administrador).
2. La primera vez, elige la **carpeta compartida del equipo** (OneDrive). Márcala en OneDrive como *"Mantener siempre en este dispositivo"*.
3. Escribe **tu nombre** y elige **Mi área** (tus FCP) o "todas".

## 2. Uso diario
| Para… | Haz esto |
|---|---|
| Ver lo urgente | Al abrir, toca la burbuja con tu nombre. La pila muestra adelante la FCP más urgente; cuanto más intenso el rojo, más urgente. Navega con la rueda, ← → o las flechas. |
| Ver el detalle de una FCP | Haz clic en su código: se abre el **Foco**, con un pétalo por indicador. Clic en un pétalo → lista de participantes, ordenada por atraso. |
| **Avisar por WhatsApp** | Botón **Avisar** (en la pila) o **Enviar aviso** (en el Foco) → revisa el mensaje → **Abrir WhatsApp**. El aviso queda registrado para todo el equipo; el envío final lo haces tú en WhatsApp. |
| Incluir participantes en el aviso | En el detalle del Foco, marca a los participantes → **Agregar al aviso**. |
| Contacto y notas | En el Foco, el lápiz de la ficha *Contacto* o el botón **Notas**. El número se normaliza solo (987 654 321 → +51 987 654 321). |
| Buscar | **Ctrl+K** en cualquier pantalla: código de FCP, PF, SDS, Zona o ID de participante. |
| Ver el avance | Menú → **Avance**: cuánto se resolvió desde el reporte anterior y qué FCP siguen sin mejora después del aviso. |
| Historial de avisos | Menú → **Avisos**. Si un aviso no se llegó a enviar, **anúlalo** con un motivo (solo quien lo envió o un admin). |
| Llevar los datos a Excel | En Casos urgentes, **Exportar a Excel**: exporta lo que estás viendo (tu área y el filtro activo). |

## 3. Solo admin
- **Cargar reporte**: suelta el Excel *Reporte_Indicadores* o elige **Base de datos** (si tu PC tiene la base `avisos_sds`). Revisa la vista previa y **Publicar**: todo el equipo lo ve en segundos.
- **Configuración**: plantillas del mensaje (con vista previa real), usuarios (quién es admin), reglas de zona, pesos del puntaje y días de advertencia.

## 4. Si algo no anda
| Mensaje o síntoma | Qué hacer |
|---|---|
| "Modo solo lectura" | Tu versión es antigua: instala la última de la carpeta compartida. |
| "Ya hay un aviso reciente" | Alguien avisó hace poco: revisa antes de mandar otro. |
| "Otra persona cambió esta configuración" | Alguien guardó antes que tú: revisa la versión nueva y vuelve a guardar. |
| WhatsApp no se abrió | El aviso quedó registrado: envíalo a mano o anúlalo en **Avisos**. |
| La app va lenta | Configuración → Esta PC → **Reducir efectos visuales**. |

Los registros técnicos (sin nombres, teléfonos ni ID) están en `%APPDATA%\Indicadores\logs`.
