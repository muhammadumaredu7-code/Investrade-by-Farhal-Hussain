import { createRoot } from 'react-dom/client'
import 'react-phone-number-input/style.css'
import './index.css'
import App from './App.jsx'
import { BrowserRouter } from 'react-router-dom'
import { AppContextProvider } from './context/AppContext.jsx'
import AuthProvider from './context/AuthContext.jsx'
import { GoogleOAuthProvider } from '@react-oauth/google'

const root = createRoot(document.getElementById('root'))
const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault()
  const reloadKey = 'investrade-vite-preload-reload'
  const lastReloadAt = Number(sessionStorage.getItem(reloadKey) || 0)
  if (Date.now() - lastReloadAt < 30_000) return
  sessionStorage.setItem(reloadKey, String(Date.now()))
  window.location.reload()
})

const application = (
  <AuthProvider>
    <AppContextProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </AppContextProvider>
  </AuthProvider>
)

root.render(
  googleClientId
    ? <GoogleOAuthProvider clientId={googleClientId}>{application}</GoogleOAuthProvider>
    : application,
)
