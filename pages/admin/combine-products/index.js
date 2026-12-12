import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  FiAlertTriangle,
  FiArchive,
  FiCheckCircle,
  FiClock,
  FiDownload,
  FiExternalLink,
  FiGitMerge,
  FiSearch,
  FiX,
  FiZap,
} from 'react-icons/fi';
import useAxiosSecure from '../../../Hooks/useAxiosSecure';
import { useAdminAccess } from '../../../Contexts/AdminAccessContext';
import { P } from '../../../utils/adminAccess';
import {
  AdminPage,
  Badge,
  Button,
  Checkbox,
  CheckboxField,
  EmptyState,
  Modal,
  PageHeader,
  SearchInput,
  Section,
  Spinner,
  Tabs,
  cx,
} from '../../../components/Admin';
import useConfirm from '../../../components/Admin/useConfirm';

// "Combine products": old designs were uploaded as separate products (one per
// colour, or one per Men/Women line). Combining folds them into ONE product
// with several colours. Rules (backend docs/COMBINE_PRODUCTS.md):
//   - a new colour moves over with its sizes, stock and photos;
//   - the same colour is the same garment: each size keeps the HIGHEST
//     number, and the sizes that differed are listed for a recount;
//   - every product type lists every size (Adult + Big Boss: both sell all);
//   - the admin ticks which photos to keep (the main card photo always stays);
//   - each size gets one price; changes need the admin's consent;
//   - the other products are hidden and their links go to the main one;
//   - there is NO undo.

const imageUrl = (file) => (file ? `${process.env.NEXT_PUBLIC_API}/admin/getimage/${file}` : null);
const taka = (n) => `৳${Number(n || 0).toLocaleString('en-US')}`;
const errorText = (err, fallback) => {
  const m = err?.response?.data?.message;
  return (Array.isArray(m) ? m.join(' ') : m) || fallback;
};

function ProductThumb({ product, size = 'h-14 w-11' }) {
  const src = imageUrl(product.thumbImage || product.filename);
  return src ? (
    <img src={src} alt="" className={cx('shrink-0 rounded-md border border-gray-100 object-cover', size)} />
  ) : (
    <span className={cx('shrink-0 rounded-md bg-gray-100', size)} />
  );
}

function ProductLine({ product, children }) {
  const price =
    product.priceFrom != null && product.priceFrom !== product.priceTo
      ? `${taka(product.priceFrom)}–${taka(product.priceTo)}`
      : taka(product.sellingPrice);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <ProductThumb product={product} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-gray-900">
          {product.name} <span className="font-normal text-gray-400">#{product.id}</span>
        </p>
        <p className="mt-0.5 truncate text-xs text-gray-500">
          {product.colours.join(', ') || 'No colour'} · {product.sizes.length ? product.sizes.join(' ') : 'no sizes'} ·{' '}
          {product.stock} in stock · {price}
          {product.discountPercentage ? ` (−${product.discountPercentage}%)` : ''}
        </p>
        <div className="mt-1 flex flex-wrap gap-1">
          {!product.publishable && <Badge tone="warning">Unpublished</Badge>}
          {product.types.map((t) => (
            <Badge key={t}>{t}</Badge>
          ))}
          {product.salesCount > 0 && <Badge tone="info">{product.salesCount} sold</Badge>}
        </div>
      </div>
      {children}
    </div>
  );
}

/**
 * A list of products to combine: pick the main one (radio) and which others
 * to include (checkbox). Controlled by the parent.
 */
function GroupPicker({ products, mainId, included, onMain, onToggle, onRemove }) {
  return (
    <ul className="divide-y divide-gray-100">
      {products.map((p) => {
        const isMain = p.id === mainId;
        const on = isMain || included.has(p.id);
        return (
          <li key={p.id} className={cx('flex items-center gap-3 py-3', !on && 'opacity-50')}>
            <ProductLine product={p}>
              <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-gray-700">
                  <input
                    type="radio"
                    className="h-4 w-4 accent-gray-900"
                    checked={isMain}
                    onChange={() => onMain(p.id)}
                  />
                  Main
                </label>
                {!isMain &&
                  (onRemove ? (
                    <Button size="sm" variant="ghost" icon={<FiX />} onClick={() => onRemove(p.id)}>
                      Remove
                    </Button>
                  ) : (
                    <label className="flex cursor-pointer items-center gap-1.5 text-xs text-gray-600">
                      <Checkbox checked={included.has(p.id)} onChange={() => onToggle(p.id)} />
                      Combine
                    </label>
                  ))}
              </div>
            </ProductLine>
          </li>
        );
      })}
    </ul>
  );
}

function SuggestionCard({ group, showColour, onReview, onDismiss }) {
  // "Same colour only": every product in the group has the same colours
  const colour = showColour ? (group.products[0]?.colours || []).join(', ') : '';
  const [mainId, setMainId] = useState(group.suggestedMainId ?? group.products[0]?.id);
  const [included, setIncluded] = useState(() => new Set(group.products.map((p) => p.id)));
  const others = group.products.filter((p) => p.id !== mainId && included.has(p.id)).map((p) => p.id);
  const toggle = (id) =>
    setIncluded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  const chooseMain = (id) => {
    setMainId(id);
    setIncluded((prev) => new Set(prev).add(id));
  };
  return (
    <Section
      title={colour ? `${group.design} · ${colour}` : group.design}
      icon={<FiZap />}
      actions={
        <>
          <Button size="sm" variant="ghost" onClick={() => onDismiss(group)}>
            Not the same design
          </Button>
          <Button
            size="sm"
            variant="primary"
            icon={<FiGitMerge />}
            disabled={others.length === 0}
            onClick={() => onReview({ mainId, otherIds: others })}
          >
            Review
          </Button>
        </>
      }
      bodyClassName="px-5 py-1"
    >
      <GroupPicker
        products={group.products}
        mainId={mainId}
        included={included}
        onMain={chooseMain}
        onToggle={toggle}
      />
    </Section>
  );
}

function ManualPicker({ onReview }) {
  const axiosSecure = useAxiosSecure();
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState([]);
  const [mainId, setMainId] = useState(null);

  const search = async (e) => {
    e?.preventDefault();
    if (q.trim().length < 2) return;
    setSearching(true);
    try {
      const res = await axiosSecure.get('/admin/combine-products/search', { params: { q: q.trim() } });
      setResults(res.data || []);
    } catch (err) {
      toast.error(errorText(err, 'Search failed.'));
    } finally {
      setSearching(false);
    }
  };
  const add = (p) => {
    if (picked.some((x) => x.id === p.id)) return;
    setPicked((prev) => [...prev, p]);
    if (mainId === null) setMainId(p.id);
  };
  const remove = (id) => {
    const next = picked.filter((p) => p.id !== id);
    setPicked(next);
    if (mainId === id) setMainId(next[0]?.id ?? null);
  };
  const others = picked.filter((p) => p.id !== mainId).map((p) => p.id);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Section title="Find products" icon={<FiSearch />}>
        <form onSubmit={search} className="flex gap-2">
          <div className="flex-1">
            <SearchInput value={q} onValueChange={setQ} placeholder="Name or product id" />
          </div>
          <Button type="submit" loading={searching}>
            Search
          </Button>
        </form>
        <ul className="mt-3 divide-y divide-gray-100">
          {results.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-3">
              <ProductLine product={p}>
                <Button size="sm" disabled={picked.some((x) => x.id === p.id)} onClick={() => add(p)}>
                  {picked.some((x) => x.id === p.id) ? 'Added' : 'Add'}
                </Button>
              </ProductLine>
            </li>
          ))}
          {!searching && results.length === 0 && (
            <li className="py-6 text-center text-sm text-gray-400">Search by name (at least 2 letters) or id.</li>
          )}
        </ul>
      </Section>
      <Section
        title={`To combine (${picked.length})`}
        icon={<FiGitMerge />}
        actions={
          <Button
            size="sm"
            variant="primary"
            disabled={!mainId || others.length === 0}
            onClick={() => onReview({ mainId, otherIds: others })}
          >
            Review
          </Button>
        }
        bodyClassName="px-5 py-1"
      >
        {picked.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-400">Add two or more products, then pick the main one.</p>
        ) : (
          <GroupPicker
            products={picked}
            mainId={mainId}
            included={new Set(picked.map((p) => p.id))}
            onMain={setMainId}
            onRemove={remove}
          />
        )}
      </Section>
    </div>
  );
}

const downloadCsv = (name, rows) => {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const blob = new Blob([rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
};

function RecountTable({ differing, nameOf }) {
  return (
    <table className="w-full text-left text-sm">
      <thead className="text-xs text-gray-500">
        <tr>
          <th className="py-1.5 font-medium">Colour · size</th>
          <th className="py-1.5 font-medium">Numbers before</th>
          <th className="py-1.5 text-right font-medium">Keeps</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {differing.map((d, i) => (
          <tr key={i}>
            <td className="py-1.5 text-gray-900">
              {d.colour} · {d.size}
            </td>
            <td className="py-1.5 text-gray-600">
              {d.copies.map((c) => `${nameOf(c.productId)}: ${c.stock}`).join(' · ')}
            </td>
            <td className="py-1.5 text-right font-semibold text-gray-900">{d.result}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PhotoTile({ photo, kept, onToggle }) {
  const [src, setSrc] = useState(imageUrl(photo.thumb || photo.filename));
  return (
    <button
      type="button"
      onClick={photo.locked ? undefined : onToggle}
      aria-pressed={kept}
      title={
        photo.locked
          ? "The main product's featured photo always stays (change it in the product form)"
          : kept
          ? 'Click to leave out'
          : 'Click to keep'
      }
      className={cx(
        'group relative overflow-hidden rounded-lg border-2 text-left transition',
        kept ? 'border-gray-900' : 'border-gray-200 opacity-40 grayscale',
        photo.locked ? 'cursor-default' : 'cursor-pointer hover:opacity-100',
      )}
    >
      {src ? (
        <img
          src={src}
          alt=""
          className="aspect-[3/4] w-full object-cover"
          onError={() => {
            const full = imageUrl(photo.filename);
            if (src !== full) setSrc(full);
          }}
        />
      ) : (
        <span className="block aspect-[3/4] w-full bg-gray-100" />
      )}
      <span
        className={cx(
          'absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded border text-xs',
          kept ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-transparent',
        )}
      >
        ✓
      </span>
      <span className="block truncate bg-white px-1.5 py-1 text-[11px] text-gray-600">
        {photo.locked ? 'Always kept' : photo.colour || 'All colours'}
      </span>
    </button>
  );
}

/** Every photo of the products; untick near-duplicates to leave them out. */
function PhotoPicker({ photos, dropped, setDropped, nameOf }) {
  const toggle = (file) =>
    setDropped((prev) => {
      const next = new Set(prev);
      next.has(file) ? next.delete(file) : next.add(file);
      return next;
    });
  const kept = photos.filter((ph) => !dropped.has(ph.filename));
  // colours that had photos but would end with none
  const colours = [...new Set(photos.map((ph) => ph.colour).filter(Boolean))];
  const bare = colours.filter((c) => !kept.some((ph) => ph.colour === c));
  const byProduct = [...new Set(photos.map((ph) => ph.productId))];
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium text-gray-900">
          Photos <span className="font-normal text-gray-500">({kept.length} of {photos.length} kept)</span>
        </p>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => setDropped(new Set())}>
            Keep all
          </Button>
        </div>
      </div>
      <p className="mb-3 text-xs text-gray-500">
        Click a photo to leave it out (near-duplicates look bad in the gallery). Left-out photos are only removed
        from this product; the files are not deleted.
      </p>
      <div className="space-y-3">
        {byProduct.map((pid) => (
          <div key={pid}>
            <p className="mb-1.5 text-xs font-medium text-gray-600">From {nameOf(pid)}</p>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {photos
                .filter((ph) => ph.productId === pid)
                .map((ph) => (
                  <PhotoTile
                    key={ph.filename}
                    photo={ph}
                    kept={!dropped.has(ph.filename)}
                    onToggle={() => toggle(ph.filename)}
                  />
                ))}
            </div>
          </div>
        ))}
      </div>
      {bare.length > 0 && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-700">
          <FiAlertTriangle /> {bare.join(', ')} will have no photo of its own (the gallery shows the other photos).
        </p>
      )}
    </div>
  );
}

/** Preview, consent, combine. */
function ReviewModal({ request, onClose, onDone }) {
  const axiosSecure = useAxiosSecure();
  const [agreePrices, setAgreePrices] = useState(false);
  const [agreeBackup, setAgreeBackup] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [dropped, setDropped] = useState(() => new Set());

  const preview = useQuery({
    queryKey: ['combine-preview', request?.mainId, ...(request?.otherIds || [])],
    queryFn: async () => (await axiosSecure.post('/admin/combine-products/preview', request)).data,
    enabled: !!request,
    staleTime: 0,
    cacheTime: 0,
    retry: false,
  });
  const p = preview.data;
  const byId = useMemo(() => new Map((p?.products || []).map((x) => [x.id, x])), [p]);
  const nameOf = (id) => (byId.get(id) ? `${byId.get(id).name} #${id}` : `#${id}`);
  const main = byId.get(request?.mainId);
  const blocked = !!p?.blockers?.length;
  const canRun = p && !blocked && agreeBackup && (!p.needsPriceConsent || agreePrices) && !running;

  // only photos this preview offers (a refreshed preview may have fewer)
  const dropPhotos = (p?.photos || [])
    .filter((ph) => !ph.locked && dropped.has(ph.filename))
    .map((ph) => ph.filename);

  const run = async () => {
    setRunning(true);
    try {
      const res = await axiosSecure.post('/admin/combine-products', {
        ...request,
        fingerprint: p.fingerprint,
        acceptPriceChanges: agreePrices,
        dropPhotos,
      });
      setResult(res.data);
      toast.success(`Combined into ${main?.name}.`);
      onDone?.();
    } catch (err) {
      toast.error(errorText(err, 'Combining failed. Nothing was changed.'), { duration: 8000 });
      preview.refetch();
    } finally {
      setRunning(false);
    }
  };

  const recountCsv = (rows) =>
    downloadCsv(`recount-${request.mainId}.csv`, [
      ['product', 'colour', 'size', 'numbers before', 'now'],
      ...rows.map((d) => [
        nameOf(request.mainId),
        d.colour,
        d.size,
        d.copies.map((c) => `${nameOf(c.productId)}: ${c.stock}`).join('; '),
        d.result,
      ]),
    ]);

  return (
    <Modal
      open={!!request}
      onClose={running ? undefined : onClose}
      size="xl"
      icon={result ? <FiCheckCircle /> : <FiGitMerge />}
      tone={result ? 'success' : 'neutral'}
      title={result ? 'Combined' : 'Review combining'}
      description={main ? `Into ${main.name} #${main.id}` : undefined}
      footer={
        result ? (
          <>
            {main?.slug && (
              <Button href={`/products/details/${main.slug}`} target="_blank" icon={<FiExternalLink />}>
                View product
              </Button>
            )}
            {/* the edit page finds a product by its slug, not its number */}
            {main?.slug && (
              <Button href={`/admin/edit/product/${encodeURIComponent(main.slug)}`} icon={<FiExternalLink />}>
                Edit product
              </Button>
            )}
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </>
        ) : (
          <>
            <Button onClick={onClose} disabled={running}>
              Cancel
            </Button>
            <Button variant="danger" icon={<FiGitMerge />} disabled={!canRun} loading={running} onClick={run}>
              Combine {(request?.otherIds?.length || 0) + 1} products
            </Button>
          </>
        )
      }
    >
      {result ? (
        <div className="space-y-4 text-sm">
          <p className="text-gray-700">
            {result.combined.length} product{result.combined.length > 1 ? 's' : ''} combined. Their pages now go to{' '}
            <strong>{main?.name}</strong>. Moved: {result.applied.orderLines} order lines,{' '}
            {result.applied.openCartLines} cart items, {result.applied.wishes} wishlist entries. Stock{' '}
            {result.applied.stockBefore} → {result.applied.stockAfter}.
            {result.addedSizes?.length > 0 &&
              ` Sizes added: ${result.addedSizes.map((a) => `${a.type} ${a.sizes.join(' ')}`).join('; ')}.`}
          </p>
          {result.differing.length > 0 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="font-medium text-amber-900">
                  Recount these {result.differing.length} sizes and fix them in the stock modal.
                </p>
                <Button size="sm" icon={<FiDownload />} onClick={() => recountCsv(result.differing)}>
                  CSV
                </Button>
              </div>
              <RecountTable differing={result.differing} nameOf={nameOf} />
            </div>
          ) : (
            <p className="text-gray-500">No sizes to recount.</p>
          )}
        </div>
      ) : preview.isLoading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-gray-500">
          <Spinner /> Working out what changes…
        </div>
      ) : preview.isError ? (
        <p className="py-6 text-sm text-red-600">{errorText(preview.error, 'Could not load the preview.')}</p>
      ) : p ? (
        <div className="space-y-5 text-sm">
          {blocked && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-800">
              <p className="mb-1 flex items-center gap-2 font-medium">
                <FiAlertTriangle /> These can't be combined yet
              </p>
              <ul className="list-disc space-y-0.5 pl-5">
                {p.blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </div>
          )}

          {!blocked && (
            <>
              <div>
                <p className="mb-1 font-medium text-gray-900">Products</p>
                <ul className="space-y-1 text-gray-700">
                  {p.products.map((x) => (
                    <li key={x.id}>
                      {x.id === request.mainId ? <Badge tone="success">Main</Badge> : <Badge>Goes into main</Badge>}{' '}
                      {x.name} #{x.id} · {x.colours.join(', ') || 'No colour'} · {x.stock} in stock
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="mb-1 font-medium text-gray-900">Colours</p>
                <ul className="list-disc space-y-0.5 pl-5 text-gray-700">
                  {p.newColours.map((c, i) => (
                    <li key={`n${i}`}>
                      <strong>{c.colour}</strong> is added, from {nameOf(c.fromProductId)}, with its sizes, stock and
                      photos.
                    </li>
                  ))}
                  {p.sharedColours.map((c, i) => (
                    <li key={`s${i}`}>
                      <strong>{c.colour}</strong> is in {c.productIds.map(nameOf).join(' and ')}: the same garment, so
                      each size keeps the <strong>highest</strong> number.
                    </li>
                  ))}
                </ul>
              </div>

              {p.differing.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <p className="mb-2 font-medium text-amber-900">
                    {p.differing.length} size{p.differing.length > 1 ? 's' : ''} have different numbers; the highest
                    is kept (exact numbers are taken at the moment you combine). You'll get a recount list.
                  </p>
                  <RecountTable differing={p.differing} nameOf={nameOf} />
                </div>
              )}

              {p.addedSizes?.length > 0 && (
                <div>
                  <p className="mb-1 font-medium text-gray-900">Sizes</p>
                  <p className="mb-1 text-gray-600">Every product type will sell every size:</p>
                  <ul className="list-disc space-y-0.5 pl-5 text-gray-700">
                    {p.addedSizes.map((a) => (
                      <li key={a.type}>
                        <strong>{a.type}</strong> gets {a.sizes.join(', ')}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {p.photos?.length > 0 && (
                <PhotoPicker photos={p.photos} dropped={dropped} setDropped={setDropped} nameOf={nameOf} />
              )}

              {p.needsPriceConsent && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <p className="mb-2 font-medium text-amber-900">Prices change</p>
                  <ul className="list-disc space-y-0.5 pl-5 text-amber-900">
                    {p.priceChanges.map((c, i) => (
                      <li key={`p${i}`}>
                        {nameOf(c.productId)} size {c.size}: {taka(c.from)} → <strong>{taka(c.to)}</strong>
                      </li>
                    ))}
                    {p.productChanges.map((c, i) => (
                      <li key={`d${i}`}>
                        {nameOf(c.productId)} {c.field === 'discountPercentage' ? 'discount' : 'VAT'}: {c.from}% →{' '}
                        <strong>{c.to}%</strong> (the main product's)
                      </li>
                    ))}
                  </ul>
                  <label className="mt-3 flex cursor-pointer items-start gap-2 text-amber-900">
                    <Checkbox checked={agreePrices} onChange={(e) => setAgreePrices(e.target.checked)} />
                    <span>I agree to these prices. I can change them later in the product form.</span>
                  </label>
                </div>
              )}

              <div>
                <p className="mb-1 font-medium text-gray-900">Also</p>
                <ul className="list-disc space-y-0.5 pl-5 text-gray-700">
                  <li>
                    {p.moves.listings} product-type listing{p.moves.listings === 1 ? '' : 's'} move to the main
                    product{p.moves.addedListings ? `, and ${p.moves.addedListings} are added (sizes above)` : ''}.
                  </li>
                  <li>Order lines, cart items, wishlists and home-page rows move to the main product.</li>
                  <li>The other products are hidden; their links open the main product.</li>
                </ul>
              </div>

              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-red-900">
                <Checkbox checked={agreeBackup} onChange={(e) => setAgreeBackup(e.target.checked)} />
                <span>
                  <strong>This can't be undone.</strong> I have a recent database backup (take one before combining
                  many products).
                </span>
              </label>
            </>
          )}
        </div>
      ) : null}
    </Modal>
  );
}

export default function CombineProducts() {
  const axiosSecure = useAxiosSecure();
  const { can } = useAdminAccess();
  const canCombine = can(P.PRODUCTS_EDIT) && can(P.PRODUCTS_DELETE) && can(P.INVENTORY_UPDATE);
  const [tab, setTab] = useState('suggestions');
  const [request, setRequest] = useState(null);
  // bumped after a combine: the hand-picked list starts empty again (its
  // products are combined now)
  const [manualKey, setManualKey] = useState(0);
  const [confirm, confirmDialog] = useConfirm();

  // on: only products with exactly the same colours (they differ by size or
  // Men / Women only)
  const [sameColour, setSameColour] = useState(false);
  const suggestions = useQuery({
    queryKey: ['combine-suggestions', sameColour],
    queryFn: async () =>
      (
        await axiosSecure.get('/admin/combine-products/suggestions', {
          params: sameColour ? { sameColour: 1 } : {},
        })
      ).data,
    placeholderData: keepPreviousData,
  });
  const history = useQuery({
    queryKey: ['combine-history'],
    queryFn: async () => (await axiosSecure.get('/admin/combine-products/history')).data,
    enabled: tab === 'history',
  });

  const review = (req) => {
    if (!canCombine) {
      toast.error('Combining needs the edit, delete and inventory permissions.');
      return;
    }
    setRequest(req);
  };

  const dismiss = async (group) => {
    const ok = await confirm({
      title: 'Not the same design?',
      description: `"${group.design}" won't be suggested again (unless another product with this name is added).`,
      confirmLabel: 'Hide suggestion',
      tone: 'neutral',
    });
    if (!ok) return;
    try {
      await axiosSecure.post('/admin/combine-products/dismiss', { productIds: group.products.map((p) => p.id) });
      suggestions.refetch();
    } catch (err) {
      toast.error(errorText(err, 'Could not hide the suggestion.'));
    }
  };

  const groups = suggestions.data || [];

  return (
    <AdminPage title="Combine products" width="narrow">
      <PageHeader
        title="Combine products"
        description="Fold one design uploaded as separate products (per colour, or Men / Women) into one product with several colours."
      />

      <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <FiAlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="font-medium">There is no undo.</p>
          <p className="mt-0.5">
            Take a database backup before combining many products. Where two products sell the same colour, each size
            keeps the higher number, and you get a list of sizes to recount.
          </p>
        </div>
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'suggestions', label: 'Suggestions', icon: <FiZap />, count: groups.length },
          { value: 'manual', label: 'Choose by hand', icon: <FiSearch /> },
          { value: 'history', label: 'Combined', icon: <FiClock /> },
        ]}
      />

      {tab === 'suggestions' && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <CheckboxField
            label="Same colour only"
            checked={sameColour}
            onChange={(e) => setSameColour(e.target.checked)}
          />
          <span className="text-xs text-gray-500">
            {sameColour
              ? 'Showing products that differ only by size or Men / Women.'
              : 'Showing every colour of a design together.'}
          </span>
          {suggestions.isFetching && !suggestions.isLoading && <Spinner />}
        </div>
      )}

      {tab === 'suggestions' &&
        (suggestions.isLoading ? (
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <Spinner /> Looking for products that are one design…
          </div>
        ) : suggestions.isError ? (
          <p className="text-sm text-red-600">{errorText(suggestions.error, 'Could not load suggestions.')}</p>
        ) : groups.length === 0 ? (
          <EmptyState
            icon={<FiCheckCircle />}
            title="No suggestions"
            description={
              sameColour
                ? 'No products share a design name and a colour. Untick “Same colour only” to see every colour, or use “Choose by hand”.'
                : 'No products share a design name (ignoring colour and Men / Women). Use “Choose by hand” for others.'
            }
          />
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-gray-500">
              Products whose names match once colour and Men / Women words are removed. Check each group: untick
              anything that isn't the same design, pick the main product (its link and details stay), then review.
            </p>
            {groups.map((g) => (
              <SuggestionCard key={g.key} group={g} showColour={sameColour} onReview={review} onDismiss={dismiss} />
            ))}
          </div>
        ))}

      {tab === 'manual' && <ManualPicker key={manualKey} onReview={review} />}

      {tab === 'history' && (
        <Section title="Combined products" icon={<FiArchive />} bodyClassName="px-5 py-1">
          {history.isLoading ? (
            <div className="py-6">
              <Spinner />
            </div>
          ) : (history.data || []).length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-400">Nothing combined yet.</p>
          ) : (
            <ul className="divide-y divide-gray-100 text-sm">
              {history.data.map((h) => (
                <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span className="text-gray-700">
                    {h.name} <span className="text-gray-400">#{h.id}</span> →{' '}
                    {h.mergedIntoSlug ? (
                      <a
                        className="font-medium text-gray-900 underline-offset-2 hover:underline"
                        href={`/products/details/${h.mergedIntoSlug}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {h.mergedIntoName} #{h.mergedIntoId}
                      </a>
                    ) : (
                      `#${h.mergedIntoId}`
                    )}
                  </span>
                  <span className="text-xs text-gray-400">
                    {h.mergedAt ? new Date(h.mergedAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' }) : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      {/* Mounted only while a request is open, and fresh for each one: the
          result, ticks and preview of one combine never carry over to the
          next, and nothing renders with a cleared request. */}
      {request && (
        <ReviewModal
          key={[request.mainId, ...request.otherIds].join('-')}
          request={request}
          onClose={() => setRequest(null)}
          onDone={() => {
            suggestions.refetch();
            history.refetch();
            setManualKey((k) => k + 1);
          }}
        />
      )}
      {confirmDialog}
    </AdminPage>
  );
}
