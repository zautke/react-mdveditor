import React from 'react'
import ReactDOM from 'react-dom/client'
import { releaseNoTransition } from '@abmex/ui/theme-toggle'
// Switch between Apps:
import App from './components/markdown/EditorWithProview'
// import App from './components/ui/DesignTokenDemo'  // Design token testing
import { TooltipProvider } from '@/components/ui/tooltip'
import { UserSettingsProvider } from '@/lib/user-settings'
import { ThemedToaster } from '@/components/ui/themed-toaster'
import { SidecarStatusProvider } from '@/lib/sidecar-status'
import './styles/index.css'


ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SidecarStatusProvider>
      <UserSettingsProvider>
        <TooltipProvider delayDuration={300}>
          <App />
          <ThemedToaster />
        </TooltipProvider>
      </UserSettingsProvider>
    </SidecarStatusProvider>
  </React.StrictMode>,
)

// The pre-paint snippet adds html.no-transition; drop it once the first frames are painted.
releaseNoTransition()
