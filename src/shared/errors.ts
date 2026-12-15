/**
 * Errores con código estable y mensaje en español para la persona usuaria.
 * Los mensajes NO deben incluir datos personales (nombres, teléfonos, ID, rutas con el usuario).
 */
export type AppErrorCode =
  | 'invalid_input'
  | 'untrusted_sender'
  | 'forbidden'
  | 'read_only'
  | 'not_configured'
  | 'folder_not_chosen'
  | 'space_exists'
  | 'space_not_found'
  | 'space_invalid'
  | 'not_found'
  | 'invalid_json'
  | 'invalid_schema'
  | 'database'
  | 'conflict'
  | 'unexpected'

export class AppError extends Error {
  readonly code: AppErrorCode

  constructor(code: AppErrorCode, message: string) {
    super(message)
    this.name = 'AppError'
    this.code = code
  }
}

export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError
}
