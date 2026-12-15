import { z } from 'zod'

/**
 * Reglas ESTRICTAS para lo que llega de la pantalla al main (prueba de seguridad del 15-dic).
 * Los esquemas de `@shared/domain/schemas` son más permisivos a propósito: con ellos se LEEN los
 * archivos guardados, y una celda rara de un Excel no debe dejar ilegible todo un reporte.
 * Aquí, en cambio, solo pasa lo que la app misma puede mandar.
 * Datos reales del 14-dic: los 293 códigos de FCP son 2 letras + 4 dígitos y cada ID de
 * participante es el código de su FCP + 5 dígitos.
 */

export const FcpCodeInputSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}\d{3,6}$/, 'Código de FCP no válido.')

export const ParticipantIdInputSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}\d{5,12}$/, 'ID de participante no válido.')

export const FcpCodesInputSchema = z.union([
  z.array(FcpCodeInputSchema).max(2000),
  z.literal('all')
])
