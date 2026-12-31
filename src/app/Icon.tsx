import { LINES, type IconName } from '../lib/icons';

/** One set of small drawn lines, for buttons that do something. Buttons that lead back into the garden wear a flower instead. */
export const Icon = ({ name }: { name: IconName }) => <svg className="icon" data-icon={name} viewBox="0 0 24 24" aria-hidden="true"><path d={LINES[name]} /></svg>;
