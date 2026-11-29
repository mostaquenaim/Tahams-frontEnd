import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Modal from 'react-modal';
import { useLivePopUp } from '../../Hooks/usePopUps';
import { classifyLink, popUpImageUrl } from '../../utils/popUpRules';

// The promotional pop-up on the home page.
//
// Which pop-up is live is decided by the server's clock (GET
// /admin/pop-ups/live), fetched in the browser rather than baked into the
// cached page, so it appears and disappears on time even if this computer's
// clock is wrong. Once closed it stays closed for that pop-up; editing the
// pop-up (new version) shows it again.

const MAX_TIMEOUT = 2 ** 31 - 1; // setTimeout's limit (~24.8 days)
const dismissKey = (p) => `tahams:popup-dismissed:${p.id}:v${p.version}`;

const wasDismissed = (p) => {
  try {
    return window.localStorage.getItem(dismissKey(p)) === '1';
  } catch {
    return false; // storage blocked: show it, can't remember
  }
};
const rememberDismissed = (p) => {
  try {
    window.localStorage.setItem(dismissKey(p), '1');
  } catch {
    /* storage blocked or full: nothing to do */
  }
};

// The card itself (no modal, no data). Also used as the preview in the admin
// form, so admins see exactly what customers see.
export function StorePopUpCard({ title, imageSrc, url, onClose, onFollow, preview = false }) {
  const link = classifyLink(url);
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => setImageFailed(false), [imageSrc]);

  const image = imageSrc && !imageFailed ? (
    <img
      src={imageSrc}
      alt={title || 'Offer'}
      onError={() => setImageFailed(true)}
      className="block max-h-[70vh] w-full rounded-md object-contain"
    />
  ) : (
    <div className="flex aspect-square w-full items-center justify-center rounded-md bg-gray-100 text-sm text-gray-400">
      {preview ? 'Image preview' : title}
    </div>
  );

  const follow = (content, className) => {
    if (!link || preview) return <span className={className}>{content}</span>;
    if (link.internal) {
      return (
        <Link href={link.href} onClick={onFollow} className={className}>
          {content}
        </Link>
      );
    }
    return (
      <a href={link.href} target="_blank" rel="noopener noreferrer" onClick={onFollow} className={className}>
        {content}
      </a>
    );
  };

  return (
    <div className="relative mx-auto w-full max-w-sm rounded-lg bg-white p-5 text-center shadow-lg">
      {follow(image, 'block')}
      <div className="mt-5 flex justify-center">
        {link ? (
          follow(
            'Let’s Go',
            'inline-block rounded-lg bg-black px-6 py-2 font-semibold text-white shadow-lg transition-colors hover:bg-gray-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-gray-400',
          )
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-black px-6 py-2 font-semibold text-white shadow-lg transition-colors hover:bg-gray-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-gray-400"
          >
            Let’s Go
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-xl leading-none text-gray-500 shadow transition-colors hover:text-black focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-400"
      >
        ×
      </button>
    </div>
  );
}

export default function StorePopUp() {
  const { data } = useLivePopUp();
  const popUp = data?.popUp || null;
  const [open, setOpen] = useState(false);
  const shownFor = useRef(null);

  useEffect(() => {
    if (!popUp) {
      setOpen(false);
      return undefined;
    }
    const key = dismissKey(popUp);
    if (shownFor.current !== key) {
      shownFor.current = key;
      setOpen(!wasDismissed(popUp));
    }

    // Close it exactly when it ends, by the server's clock, if the page is
    // still open then.
    const endsInMs = Date.parse(popUp.endsAt) - (Date.now() + (data?.clockOffset || 0));
    if (!Number.isFinite(endsInMs)) return undefined;
    if (endsInMs <= 0) {
      setOpen(false);
      return undefined;
    }
    if (endsInMs > MAX_TIMEOUT) return undefined;
    const id = setTimeout(() => setOpen(false), endsInMs);
    return () => clearTimeout(id);
  }, [popUp, data?.clockOffset]);

  const close = () => {
    if (popUp) rememberDismissed(popUp);
    setOpen(false);
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  // react-modal only hears Escape while focus is inside the dialog, which a
  // click elsewhere (or a slow image) can prevent. Listen on the window too.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!popUp) return null;

  return (
    <Modal
      isOpen={open}
      onRequestClose={close}
      contentLabel={popUp.title || 'Offer'}
      ariaHideApp={false}
      overlayClassName="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      className="w-full max-w-sm outline-none"
    >
      <StorePopUpCard
        title={popUp.title}
        imageSrc={popUpImageUrl(popUp.filename)}
        url={popUp.url}
        onClose={close}
        onFollow={close}
      />
    </Modal>
  );
}
