import { Navigate, createHashRouter } from 'react-router-dom'
import { AdminOnly } from '@renderer/components/layout/AdminOnly'
import { MainLayout } from '@renderer/components/layout/MainLayout'
import { RootLayout } from '@renderer/components/layout/RootLayout'
import { FcpListPage } from '@renderer/features/fcps/FcpListPage'
import { FocusOverlay } from '@renderer/features/focus/FocusOverlay'
import { NoticesPage } from '@renderer/features/notices/NoticesPage'
import { ImportPage } from '@renderer/features/import/ImportPage'
import { UrgentPage } from '@renderer/features/urgent/UrgentPage'
import { ProgressPage } from '@renderer/features/progress/ProgressPage'
import { SettingsPage } from '@renderer/features/settings/SettingsPage'
import { SetupPage } from '@renderer/features/setup/SetupPage'
import { WelcomePage } from '@renderer/features/welcome/WelcomePage'

/**
 * Rutas de plan §9.7 (T023). `HashRouter` funciona con `file://` en producción.
 * Las pantallas de fases futuras muestran un aviso provisional.
 */
export const router = createHashRouter([
  {
    element: <RootLayout />,
    children: [
      { path: 'setup', element: <SetupPage /> },
      { path: 'bienvenida', element: <WelcomePage /> },
      {
        element: <MainLayout />,
        children: [
          // El Foco (US10) se abre ENCIMA de la pila: al cerrarlo se vuelve a la misma posición.
          {
            path: '',
            element: <UrgentPage />,
            children: [{ path: 'foco/:codigo', element: <FocusOverlay /> }]
          },
          { path: 'fcps', element: <FcpListPage /> },
          { path: 'avisos', element: <NoticesPage /> },
          { path: 'avance', element: <ProgressPage /> },
          {
            path: 'cargar',
            element: (
              <AdminOnly>
                <ImportPage />
              </AdminOnly>
            )
          },
          {
            path: 'config',
            element: <SettingsPage />
          }
        ]
      },
      { path: '*', element: <Navigate to="/" replace /> }
    ]
  }
])
