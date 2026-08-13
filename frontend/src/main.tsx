import React from 'react'
import ReactDOM from 'react-dom/client'
import { loader } from '@monaco-editor/react'
import App from './App.tsx'
import './styles/design-tokens.css'

// Use local Monaco files copied to public/monaco-editor to avoid CDN issues
loader.config({
  paths: {
    vs: '/monaco-editor/min/vs',
  },
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
