/** The pages without the journal: only the garden moves. A butterfly and a bee visit the front page. */
import { gust, startBreeze } from '../lib/breeze';
import { startVisitors } from '../lib/butterfly';

startBreeze();
setTimeout(gust, 700);
const garden = document.querySelector<SVGSVGElement>('.front .garden');
if (garden) startVisitors(garden, 2);
