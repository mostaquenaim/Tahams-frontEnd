import axios from 'axios';

// POST /api/revalidate-home: rebuilds the cached (ISR) home page right away,
// so an admin's change to the home slider shows on the next visit instead
// of minutes later.
//
// Only for staff who may manage the slider: the caller's own backend token
// is checked by asking the backend for the admin slide list (needs
// content:manage). No shared secret to keep.
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ message: 'Use POST.' });
  }
  const auth = String(req.headers.authorization || '');
  if (!/^Bearer [\w.-]+$/.test(auth)) return res.status(401).json({ message: 'Not signed in.' });

  try {
    await axios.get(`${process.env.NEXT_PUBLIC_API}/admin/hero-slides`, {
      headers: { Authorization: auth },
      timeout: 5000,
    });
  } catch (err) {
    const status = err?.response?.status;
    if (status === 401 || status === 403) return res.status(status).json({ message: 'Not allowed.' });
    return res.status(502).json({ message: 'Could not check your access. The home page will update within a few minutes.' });
  }

  try {
    await res.revalidate('/');
    return res.json({ revalidated: true });
  } catch {
    return res.status(500).json({ message: 'Could not refresh the home page now. It will update within a few minutes.' });
  }
}
