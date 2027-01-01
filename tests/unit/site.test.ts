import { expect, test } from 'vitest';
import { FAQ } from '../../src/lib/faq';
import { CONTACT } from '../../server/feedback';
import { dataBlock } from '../../src/lib/site';

test('the contact address is a real one', () => {
  expect(CONTACT).toMatch(/^[^\s@]+@[^\s@]+\.[a-z]+$/);
  expect(CONTACT).not.toMatch(/example\.(com|org|net)$/);
});
test('no question is asked twice', () => {
  const all = FAQ.flatMap((t) => t.questions.map((q) => q.q));
  expect(new Set(all).size).toBe(all.length);
});
test('a data block cannot be ended early by its own text', () => {
  const block = dataBlock({ a: '</script><script>' });
  expect(block).not.toContain('<');
  expect(JSON.parse(block)).toEqual({ a: '</script><script>' });
});
