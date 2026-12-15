import { FaFacebookMessenger, FaWhatsapp } from 'react-icons/fa';
import useSiteSettings from '../../Hooks/useSiteSettings';
import { chatOrderMessage, messengerOrderUrl, whatsappOrderUrl } from '../../utils/chatOrder';

const BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-[0.98]';

// "Prefer to order by chat?" under Add to cart / Buy now. Each button opens
// the chat with the order already written (product, colour, size, quantity,
// price, link): the customer just presses send. A button is left out when
// its contact isn't set on the admin "Site info" page; with neither, nothing
// shows.
//
// `order`: what chatOrderMessage takes. `onChat(method)`: called on a click
// (analytics), never blocks the link.
const ChatToOrder = ({ order, onChat }) => {
  const { contact, social } = useSiteSettings();
  const message = chatOrderMessage(order);
  const whatsapp = whatsappOrderUrl(contact?.whatsapp, message);
  const messenger = messengerOrderUrl(social?.messenger, message);
  if (!whatsapp && !messenger) return null;

  const clicked = (method) => () => {
    try {
      onChat?.(method);
    } catch {
      // analytics must never stop the chat from opening
    }
  };

  return (
    <div className="mt-4 rounded-2xl border border-gray-100 bg-gray-50 p-4">
      <p className="text-sm font-medium text-gray-800">Prefer to order by chat?</p>
      <p className="mt-0.5 text-xs text-gray-500">
        We&apos;ll confirm your size and delivery in the chat. Cash on delivery available.
      </p>
      <div className={`mt-3 grid gap-2 ${whatsapp && messenger ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {whatsapp && (
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            onClick={clicked('whatsapp')}
            className={`${BUTTON} bg-[#1DA851] hover:bg-[#178a43] focus-visible:ring-[#1DA851]`}
          >
            <FaWhatsapp className="h-5 w-5 shrink-0" aria-hidden="true" />
            WhatsApp
          </a>
        )}
        {messenger && (
          <a
            href={messenger}
            target="_blank"
            rel="noopener noreferrer"
            onClick={clicked('messenger')}
            className={`${BUTTON} bg-[#0866FF] hover:bg-[#0756d6] focus-visible:ring-[#0866FF]`}
          >
            <FaFacebookMessenger className="h-5 w-5 shrink-0" aria-hidden="true" />
            Messenger
          </a>
        )}
      </div>
    </div>
  );
};

export default ChatToOrder;
