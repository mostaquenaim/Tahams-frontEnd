import { useState } from 'react';
import { FiX } from 'react-icons/fi';

// Chips input for product tags. `tags` is an array of strings (controlled).
export default function TagInput({ id, tags, onChange }) {
  const [draft, setDraft] = useState('');

  const addTag = (raw) => {
    const tag = raw.trim();
    if (!tag) return;
    if (!tags.some((existing) => existing.toLowerCase() === tag.toLowerCase())) {
      onChange([...tags, tag]);
    }
    setDraft('');
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addTag(draft);
    } else if (event.key === 'Backspace' && !draft && tags.length) {
      onChange(tags.slice(0, -1));
    }
  };

  return (
    <div className="flex min-h-[2.25rem] flex-wrap items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2 py-1.5 shadow-sm transition-colors focus-within:border-gray-400 focus-within:ring-2 focus-within:ring-gray-900/10">
      {tags.map((tag) => (
        <span
          key={tag}
          className="inline-flex items-center gap-1 rounded-full bg-gray-100 py-0.5 pl-2.5 pr-1 text-xs font-medium text-gray-700"
        >
          {tag}
          <button
            type="button"
            onClick={() => onChange(tags.filter((item) => item !== tag))}
            aria-label={`Remove tag ${tag}`}
            className="flex h-4 w-4 items-center justify-center rounded-full text-gray-500 hover:bg-gray-200 hover:text-gray-900"
          >
            <FiX className="h-3 w-3" />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => addTag(draft)}
        placeholder={tags.length ? '' : 'Add tags...'}
        className="min-w-[8rem] flex-1 border-0 bg-transparent p-0.5 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-0"
      />
    </div>
  );
}

export const splitTags = (value, fallback = []) =>
  value
    ? String(value)
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean)
    : fallback;
