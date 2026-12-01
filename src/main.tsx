import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './os/App';
import { ErrorBoundary } from './ui/ErrorBoundary';
import './styles/jotos.css';

createRoot(document.getElementById('root')!).render(<StrictMode><ErrorBoundary label="JotOS"><App /></ErrorBoundary></StrictMode>);
