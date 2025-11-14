
import React from 'react'
import ReactDOM from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import App from './App'
import './styles.css'

const router = createBrowserRouter([
  { path: '/', element: <App /> },
  { path: '/my-drive', element: <App /> },
  { path: '/shared', element: <App initialTab="shared" /> },
])

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>
)
