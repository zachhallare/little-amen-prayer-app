import { PAGES, REPLY, type Link } from './site';

export interface Question { q: string; a: string[]; link?: Link }
export interface Topic { title: string; questions: Question[] }

/** Shown on the page and given to search engines word for word, so both always match. */
export const FAQ: Topic[] = [
  {
    title: 'Getting started',
    questions: [
      { q: 'Do I need an account?', a: ['No. Open Little Amen and start writing. Signing in with Google is optional, and it only saves a copy of your pages to your own Google Drive.'] },
      { q: 'Is it free?', a: ['Yes. There are no ads and nothing to buy.'] },
      { q: 'What does it run on?', a: ['Your phone\'s browser, or the one on your laptop. It is made for phones first, and you can put it on your home screen like any other app.'], link: PAGES.start },
      { q: 'Does it work offline?', a: ['Yes, once you have opened it online. Only signing in with Google and saving to Google Drive need a connection.'] },
      { q: 'Can it remind me to pray?', a: ['Yes, through your own calendar. Pick a time in the app and add it to Google, Apple or Outlook Calendar. I never send you anything.'] },
    ],
  },
  {
    title: 'Your garden',
    questions: [
      { q: 'What happens if I miss a day?', a: ['It rains a little in your garden. Every flower stays, and you can still fill in yesterday. On the 1st of each month a fresh garden starts, and the older ones stay in the month view with every line you wrote.'] },
      { q: 'Can I change or delete a line?', a: ['Yes. Open that day from the month of flowers. Deleted pages stay in the trash for 30 days in case you change your mind.'] },
      { q: 'Why only one line?', a: ['Because one line is easy to keep up, even on a day when you are worn out. You get up to 200 characters.'] },
    ],
  },
  {
    title: 'Privacy',
    questions: [
      { q: 'Who can read what I write?', a: ['You, and anyone who can open your device. If you save a copy to Google Drive, so can anyone who can get into your Google account. I can\'t read it, because it is never sent to me.'], link: PAGES.privacy },
      { q: 'What if I lose my phone?', a: ['Your pages come back if you signed in with Google before it happened. Without that copy they are gone, and I have no way to recover them.'] },
      { q: 'Does it use AI?', a: ['There is no AI in the app, and nothing you write is sent to one. AI tools did help me find and check the prayers. They did not write any of them, and I read every one myself.'] },
    ],
  },
  {
    title: 'The prayers',
    questions: [
      { q: 'Where do the prayers come from?', a: ['From the Bible and from old Catholic prayer books. They are copied word for word, though long ones are cut down to a few verses. The source is shown with each prayer.'], link: PAGES.prayers },
      { q: 'Why do the Psalms have two numbers?', a: ['The Bible used here, the Douay-Rheims, often counts them one lower than newer Bibles do. Psalm 22 there is Psalm 23 in most others, so you see both.'] },
      { q: 'I found a mistake. Who do I tell?', a: [`Me. Use the form on the Contact page. If you leave your email address, I will answer ${REPLY}.`], link: PAGES.contact },
    ],
  },
];
