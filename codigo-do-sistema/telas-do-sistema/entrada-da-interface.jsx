import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './estilos/cores-e-fontes.css';
import './estilos/layout-geral.css';
import './estilos/painel-e-backup.css';
import './estilos/impressao-folha-a4.css';
import { App } from './aplicativo.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);