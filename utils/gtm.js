import TagManager from 'react-gtm-module';

let started = false;

// Loads GTM once per visit, whichever page the visitor lands on. Calling
// TagManager.initialize twice would inject the container (and count) twice.
export const initGtm = () => {
  const gtmId = process.env.NEXT_PUBLIC_GTM_ID;
  if (started || !gtmId) return;
  started = true;
  TagManager.initialize({ gtmId });
};
