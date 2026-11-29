import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { createServices } from './ui/services';
import './ui/styles.css';

const root = createRoot(document.getElementById('root')!);
root.render(<main><p role="status">Starting Rightful…</p></main>);
try { const services=await createServices();root.render(<StrictMode><App services={services}/></StrictMode>); }
catch { root.render(<main><h1>Rightful could not start</h1><p>Check the configuration or reload in manual screening mode. No eligibility conclusion has been issued.</p><button onClick={()=>location.reload()}>Reload</button></main>); }
