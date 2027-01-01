import './errors'; // First, so it also hears about trouble in the rest.
import { createRoot } from 'react-dom/client';
import { startBreeze } from '../lib/breeze';
import { SAMPLES_ON } from '../lib/db';
import { Journal } from './Journal';

if (import.meta.env.DEV && SAMPLES_ON) await (await import('./Samples')).showSamples();
createRoot(document.getElementById('journal')!).render(<Journal />);
startBreeze();
