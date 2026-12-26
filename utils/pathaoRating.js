// How a Pathao delivery history (GET/POST /admin/customer-delivery-history)
// is shown to staff. Pathao doesn't document its rating names, so an unknown
// one is shown as it is, in a neutral colour.

// "excellent_customer" -> "Excellent"
const ratingName = (rating) => {
  const words = rating
    .replace(/_/g, ' ')
    .replace(/\s*customer$/i, '')
    .trim();
  const text = words || rating;
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export const ratioTone = (ratio) =>
  ratio >= 80 ? 'success' : ratio >= 50 ? 'warning' : 'danger';

const ratingTone = (rating) => {
  if (/excellent|good/i.test(rating)) return 'success';
  if (/moderate|average/i.test(rating)) return 'warning';
  if (/risk|bad|poor|fraud/i.test(rating)) return 'danger';
  return 'neutral';
};

// { label, tone, counts } for the badge; counts is "15/15" or null
export const getPathaoRating = (history) => {
  if (!history?.found) return { label: 'No record', tone: 'neutral', counts: null };
  const { rating, total, delivered, successRatio } = history;
  const hasCounts = total > 0;
  return {
    label: rating ? ratingName(rating) : `${successRatio}%`,
    tone: hasCounts ? ratioTone(successRatio) : ratingTone(rating || ''),
    counts: hasCounts ? `${delivered}/${total}` : null,
  };
};
