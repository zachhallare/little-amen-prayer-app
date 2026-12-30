/** The pages without the journal: only the garden moves. Butterflies visit the front page. */
import { gust, startBreeze } from '../lib/breeze';
import { startButterflies } from '../lib/butterfly';

startBreeze();
setTimeout(gust, 700);
const garden = document.querySelector<SVGSVGElement>('.front .garden');
if (garden) startButterflies(garden);
