import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  'http://localhost:8080'
).replace(/\/$/, '')

const originalFetch = window.fetch.bind(window)

window.fetch = (input, init = {}) => {
  const url = typeof input === 'string' ? input : input?.url || ''
  const isBackendApi = API_BASE_URL && url.startsWith(API_BASE_URL)
  const isPublicOrLogin =
    url.includes('/api/v1/public/') ||
    url.includes('/api/v1/auth/login')

  if (isBackendApi && !isPublicOrLogin) {
    const token =
      localStorage.getItem('auth_token') ||
      sessionStorage.getItem('auth_token')

    if (token) {
      const headers = new Headers(
        init.headers || (input instanceof Request ? input.headers : undefined)
      )
      if (!headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${token}`)
      }
      return originalFetch(input, { ...init, headers })
    }
  }

  return originalFetch(input, init)
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
