/** What the feedback form and the server agree on. */
export const LIMITS = { message: 2000, email: 254, attempts: 5, minutes: 15 };
/** Too many attempts, the bot check, the fields, or not sent. */
export type Problem = 'limit' | 'check' | 'fields' | 'send';

const PART = '[^\\s@<>()[\\]\\\\,;:"]', EMAIL = new RegExp(`^${PART}+@${PART}+\\.[^\\s@<>()[\\]\\\\,;:".]{2,}$`);
/** One plain address: no name around it, no second address, no line breaks. */
export const isEmail = (value: string) => value.length <= LIMITS.email && EMAIL.test(value);
