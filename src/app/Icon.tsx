/** One set of small drawn lines, for buttons that do something. Buttons that lead back into the garden wear a flower instead. */
const LINES = {
  edit: 'M4.5 19.5l1-4.2L15.9 4.9a2.1 2.1 0 0 1 3 0l.2.2a2.1 2.1 0 0 1 0 3L8.7 18.5zM13.8 7l3.2 3.2',
  bin: 'M4.5 7h15M9.25 7V5.75A1.75 1.75 0 0 1 11 4h2a1.75 1.75 0 0 1 1.75 1.75V7M6.5 7l.75 11.1A2 2 0 0 0 9.25 20h5.5a2 2 0 0 0 2-1.9L17.5 7M10.25 11v5M13.75 11v5',
  settings: 'M4 8h8M17.5 8H20M4 16h2.5M12 16h8M12 8a2.75 2.75 0 1 0 5.5 0a2.75 2.75 0 1 0-5.5 0M6.5 16a2.75 2.75 0 1 0 5.5 0a2.75 2.75 0 1 0-5.5 0',
  bell: 'M5.75 16.5c1.2-1.3 1.6-2.7 1.6-5.6a4.65 4.65 0 0 1 9.3 0c0 2.9.4 4.3 1.6 5.6zM10 19.5a2.2 2.2 0 0 0 4 0M12 4v2',
  restore: 'M8.5 5L4.5 9l4 4M4.5 9H14a5.25 5.25 0 0 1 0 10.5H9.5',
  again: 'M19 12a7 7 0 1 1-2.1-5L19.25 9.2M19.25 4.75V9.2H14.8',
  leave: 'M13 4.5H7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h6M10.5 12H20M16.5 8.5L20 12l-3.5 3.5',
  copy: 'M10.5 8.5h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2',
  done: 'M5 12.5l4.5 4.5L19 7.5',
  lock: 'M7.5 10.5h9a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5',
  talk: 'M6.5 5h11a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H12l-4 3.5V16H6.5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM8.5 9h7M8.5 12h4',
  down: 'M7 10l5 5l5-5',
  back: 'M14.5 5.5L8 12l6.5 6.5',
};
export type IconName = keyof typeof LINES;

export const Icon = ({ name }: { name: IconName }) => <svg className="icon" data-icon={name} viewBox="0 0 24 24" aria-hidden="true"><path d={LINES[name]} /></svg>;
