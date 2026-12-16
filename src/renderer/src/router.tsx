import { Navigate, createHashRouter } from 'react-router-dom'
import { AdminOnly } from '@renderer/components/layout/AdminOnly'
import { FocusHost } from '@renderer/components/layout/FocusHost'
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
          // El Foco (US10) se abre ENCIMA de la pantalla desde donde se abrió (FR-030): Pila, Círculos,
          // Avance o Avisos. Al cerrarlo se vuelve a esa pantalla, en la misma posición.
          {
            path: '',
            element: <UrgentPage />,
            children: [{ path: 'foco/:codigo', element: <FocusOverlay /> }]
          },
          {
            path: 'fcps',
            element: (
              <FocusHost>
                <FcpListPage />
              </FocusHost>
            ),
            children: [{ path: 'foco/:codigo', element: <FocusOverlay /> }]
          },
          {
            path: 'avisos',
            element: (
              <FocusHost>
                <NoticesPage />
              </FocusHost>
            ),
            children: [{ path: 'foco/:codigo', element: <FocusOverlay /> }]
          },
          {
            path: 'avance',
            element: (
              <FocusHost>
                <ProgressPage />
              </FocusHost>
            ),
            children: [{ path: 'foco/:codigo', element: <FocusOverlay /> }]
          },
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
