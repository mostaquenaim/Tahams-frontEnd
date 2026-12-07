import React from 'react';

const sizeButtonClass = (active, soldOut) =>
  `min-w-[3rem] rounded-xl border px-4 py-2.5 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 ${
    soldOut
      ? 'cursor-not-allowed border-gray-100 bg-gray-50 text-gray-300 line-through'
      : active
      ? 'border-black bg-black text-white'
      : 'border-gray-200 bg-white text-gray-800 hover:border-gray-500'
  }`;

const SizeGroup = ({ label, options, selected, onSelect }) => (
  <div role="radiogroup" aria-label={label || 'Size'}>
    {label && (
      <p className="mb-2 text-sm font-medium text-gray-700">{label}</p>
    )}
    <div className="flex flex-wrap gap-2">
      {options.map(({ key, name, stock }) => {
        const soldOut = !(stock > 0);
        const active = selected === name;
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={soldOut}
            title={soldOut ? 'Sold out' : undefined}
            className={sizeButtonClass(active, soldOut)}
            onClick={() => !soldOut && onSelect(name)}
          >
            {name}
          </button>
        );
      })}
    </div>
  </div>
);

// `options`: the sizes of the chosen colour that the chosen product type
// sells (utils/variants.js sizeOptions). Nothing to pick for a product
// without sizes.
const ProductSize = ({
  options,
  isCouples,
  selectedSize,
  handleSizeChange,
  selectedFemaleSize,
  handleFemaleSizeChange,
}) => {
  const sized = (options || []).filter((o) => o.name !== null);
  if (sized.length === 0) return null;

  return (
    <div className="space-y-4">
      <SizeGroup
        label={isCouples ? 'Select size - Male' : 'Select size'}
        options={sized}
        selected={selectedSize}
        onSelect={handleSizeChange}
      />
      {isCouples && (
        <SizeGroup
          label="Select size - Female"
          options={sized}
          selected={selectedFemaleSize}
          onSelect={handleFemaleSizeChange}
        />
      )}
    </div>
  );
};

export default ProductSize;
