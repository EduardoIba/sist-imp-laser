import { RouterProvider } from 'react-router';
import { createRoot } from 'react-dom/client';
import React from 'react';
import { router } from './router.jsx';
import '../styles/base.css';
import '../styles/style.css';

createRoot(document.getElementById('root')).render(<RouterProvider router={router} />);
