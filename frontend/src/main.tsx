import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import App from './App'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: '#FFFDFE',
            color: '#382A34',
            border: '1px solid #F2D2E1',
            borderRadius: '1rem',
            padding: '1rem',
            boxShadow: '0 8px 24px rgba(166, 56, 112, 0.12)',
          },
          success: {
            iconTheme: {
              primary: '#A63870',
              secondary: '#FFFDFE',
            },
          },
          error: {
            iconTheme: {
              primary: '#C0392B',
              secondary: '#FFFDFE',
            },
          },
        }}
      />
    </BrowserRouter>
  </React.StrictMode>
)