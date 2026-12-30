import { createRoot } from 'react-dom/client';
import { startBreeze } from '../lib/breeze';
import { Journal } from './Journal';

createRoot(document.getElementById('journal')!).render(<Journal />);
startBreeze();
