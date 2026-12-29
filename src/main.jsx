import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import ExtensionUpdate from './ExtensionUpdate.jsx'
import App from './App.jsx'
import Toasts from './Toast.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    <Toasts />
    <ExtensionUpdate />
  </StrictMode>,
)
