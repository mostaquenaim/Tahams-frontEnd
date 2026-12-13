// https://tahamsbd.com/sitemap.xml - the list of public pages for search
// engines. Built in utils/sitemap.js (cached for an hour per process).
import { getSitemapXml } from '../utils/sitemap';

export default function Sitemap() {
  return null; // the response is written in getServerSideProps
}

export async function getServerSideProps({ res }) {
  try {
    const xml = await getSitemapXml();
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    // Browsers and proxies may keep it for an hour, like the server does.
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.end(xml);
  } catch (error) {
    // No good copy yet (API down right after a deploy): "try again later",
    // never an empty or partial list.
    console.error('sitemap.xml: could not be built:', error.message);
    res.statusCode = 503;
    res.setHeader('Retry-After', '600');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end('The sitemap is temporarily unavailable. Please try again later.');
  }
  return { props: {} };
}
