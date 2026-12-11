import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { FiArrowDown, FiArrowLeft, FiArrowUp, FiEdit2, FiImage, FiMenu, FiPlus, FiTrash2 } from 'react-icons/fi';
import useAxiosSecure from '../../../Hooks/useAxiosSecure';
import { HERO_SLIDES_KEY, refreshHomePage, useHeroSlidesAdmin } from '../../../Hooks/useHeroSlides';
import { MAX_LIVE_SLIDES, heroImageUrl } from '../../../utils/heroSlideRules';
import HeroSlideForm from '../../../components/Admin/HeroSlideForm';
import useConfirm from '../../../components/Admin/useConfirm';
import {
  AdminPage,
  Badge,
  Button,
  EmptyState,
  IconButton,
  PageHeader,
  Section,
  getErrorMessage,
} from '../../../components/Admin';

// The big photo slider at the top of the home page: add, edit, turn on/off,
// reorder (drag, or the arrows) and delete slides. The home page picks up
// changes at once: every change asks Next to rebuild the cached home page
// (refreshHomePage); if that fails it still updates within a few minutes.
// ?slide=new opens the new-slide form, ?slide=<id> edits one.

const move = (list, from, to) => {
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

function SlideRow({ slide, index, count, liveNumber, busy, dragging, onToggle, onDelete, onMove, dragProps }) {
  return (
    <li
      {...dragProps}
      className={`flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center ${dragging ? 'bg-gray-50 opacity-60' : 'bg-white'}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="hidden cursor-grab text-gray-400 sm:block" title="Drag to reorder" aria-hidden="true">
          <FiMenu className="h-4 w-4" />
        </span>
        <div className="relative h-14 w-32 shrink-0 overflow-hidden rounded-md border border-gray-200 bg-gray-100">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={heroImageUrl(slide.desktopImage)} alt="" className="h-full w-full object-cover" />
          {slide.mobileImage && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={heroImageUrl(slide.mobileImage)}
              alt=""
              title="Phone photo"
              className="absolute bottom-1 right-1 h-10 w-8 rounded-sm border border-white object-cover shadow"
            />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-sm font-medium text-gray-900">{slide.heading || slide.alt}</span>
            {slide.enabled ? (
              <Badge tone="success" dot>
                On · slide {liveNumber}
              </Badge>
            ) : (
              <Badge tone="warning" dot>
                Off
              </Badge>
            )}
          </div>
          <p className="mt-0.5 truncate text-xs text-gray-500">
            {slide.buttons?.length
              ? slide.buttons.map((b) => `${b.text} → ${b.url}`).join(' · ')
              : slide.slideUrl
                ? `Whole slide → ${slide.slideUrl}`
                : 'No link'}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1 sm:justify-end">
        <IconButton label="Move up" icon={<FiArrowUp />} disabled={busy || index === 0} onClick={() => onMove(index, index - 1)} />
        <IconButton label="Move down" icon={<FiArrowDown />} disabled={busy || index === count - 1} onClick={() => onMove(index, index + 1)} />
        {slide.enabled ? (
          <Button size="sm" loading={busy} onClick={() => onToggle(slide, false)}>
            Turn off
          </Button>
        ) : (
          <Button size="sm" variant="success" loading={busy} onClick={() => onToggle(slide, true)}>
            Turn on
          </Button>
        )}
        <Button size="sm" href={`/admin/settings/home-slider?slide=${slide.id}`} icon={<FiEdit2 />}>
          Edit
        </Button>
        <IconButton label="Delete slide" variant="ghost-danger" icon={<FiTrash2 />} onClick={() => onDelete(slide)} disabled={busy} />
      </div>
    </li>
  );
}

export default function HomeSlider() {
  const router = useRouter();
  const axiosSecure = useAxiosSecure();
  const queryClient = useQueryClient();
  const { data, isPending, isError, error, refetch } = useHeroSlidesAdmin();
  const [confirm, confirmDialog] = useConfirm();
  const [busyId, setBusyId] = useState(null);
  const [order, setOrder] = useState(null); // optimistic order while saving
  const [dragIndex, setDragIndex] = useState(null);
  const [savingOrder, setSavingOrder] = useState(false);

  const serverSlides = data?.slides || [];
  const slides = order || serverSlides;
  const onCount = slides.filter((s) => s.enabled).length;
  const maxLive = data?.maxLive || MAX_LIVE_SLIDES;
  const editing = router.query.slide;
  const editingSlide = editing && editing !== 'new' ? serverSlides.find((s) => String(s.id) === String(editing)) : null;

  useEffect(() => {
    if (!savingOrder) setOrder(null);
  }, [data, savingOrder]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: HERO_SLIDES_KEY });
  // Rebuild the cached home page now, and say whether it worked.
  const published = async (done) => {
    if (await refreshHomePage()) toast.success(`${done}. The home page is updated.`);
    else toast.success(`${done}. The home page updates within a few minutes.`, { duration: 6000 });
  };
  const backToList = () => router.push('/admin/settings/home-slider', undefined, { shallow: true });

  const toggle = async (slide, enabled) => {
    setBusyId(slide.id);
    try {
      await axiosSecure.patch(`/admin/hero-slides/${slide.id}/enabled`, { enabled, version: slide.version });
      await published(enabled ? 'Slide is on' : 'Slide is off');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not change the slide.'), { duration: 8000 });
    } finally {
      await refresh();
      setBusyId(null);
    }
  };

  const remove = async (slide) => {
    const ok = await confirm({
      title: 'Delete this slide?',
      description: `"${slide.heading || slide.alt}" and its photos are deleted.${slide.enabled ? ' It disappears from the home page.' : ''} This can't be undone.`,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    setBusyId(slide.id);
    try {
      await axiosSecure.delete(`/admin/hero-slides/${slide.id}`);
      await published('Slide deleted');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not delete the slide.'));
    } finally {
      await refresh();
      setBusyId(null);
    }
  };

  const saveOrder = async (next) => {
    setOrder(next);
    setSavingOrder(true);
    try {
      const res = await axiosSecure.put('/admin/hero-slides/order', { ids: next.map((s) => s.id) });
      queryClient.setQueryData(HERO_SLIDES_KEY, (old) => ({ ...(old || {}), slides: res.data.slides }));
      await published('Order saved');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not save the order.'), { duration: 8000 });
      await refresh();
    } finally {
      setSavingOrder(false);
    }
  };

  const onMove = (from, to) => {
    if (to < 0 || to >= slides.length || savingOrder) return;
    saveOrder(move(slides, from, to));
  };

  // Numbers customers see ("slide 2"): position among the slides that are on.
  let liveCounter = 0;
  const liveNumbers = slides.map((s) => (s.enabled ? ++liveCounter : null));

  if (editing) {
    const notFound = editing !== 'new' && !isPending && !editingSlide;
    return (
      <AdminPage title="Home slider" width="default">
        <PageHeader
          eyebrow={
            <Button variant="ghost" size="sm" icon={<FiArrowLeft />} onClick={backToList}>
              All slides
            </Button>
          }
          title={editing === 'new' ? 'New slide' : 'Edit slide'}
          description="The big photo at the top of the home page."
        />
        {isPending ? (
          <div className="h-96 animate-pulse rounded-xl border border-gray-200 bg-white" />
        ) : notFound ? (
          <Section bodyClassName="p-0">
            <EmptyState
              icon={<FiImage />}
              title="This slide no longer exists"
              description="It may have been deleted in another tab."
              action={<Button onClick={backToList}>All slides</Button>}
            />
          </Section>
        ) : (
          <HeroSlideForm
            key={editingSlide ? `${editingSlide.id}-${editingSlide.version}` : 'new'}
            slide={editingSlide}
            onCancel={backToList}
            onReload={() => refetch()}
            onSaved={async () => {
              await published(editing === 'new' ? 'Slide created' : 'Slide saved');
              await refresh();
              backToList();
            }}
          />
        )}
        {confirmDialog}
      </AdminPage>
    );
  }

  return (
    <AdminPage title="Home slider" width="narrow">
      <PageHeader
        title="Home slider"
        description={`The big photos at the top of the home page, shown in this order. Up to ${maxLive} can be on. Changes show on the home page as soon as you save (refresh it to see them).`}
        actions={
          <Button href="/admin/settings/home-slider?slide=new" variant="primary" icon={<FiPlus />}>
            New slide
          </Button>
        }
      />

      {isPending ? (
        <div className="h-64 animate-pulse rounded-xl border border-gray-200 bg-white" aria-busy="true" />
      ) : isError ? (
        <Section bodyClassName="p-0">
          <EmptyState
            icon={<FiImage />}
            title="Could not load the slides"
            description={getErrorMessage(error, 'Please check your connection and try again.')}
            action={<Button onClick={() => refetch()}>Try again</Button>}
          />
        </Section>
      ) : slides.length === 0 ? (
        <Section bodyClassName="p-0">
          <EmptyState
            icon={<FiImage />}
            title="No slides"
            description="The home page shows the built-in winter cover until you add one."
            action={
              <Button href="/admin/settings/home-slider?slide=new" variant="primary">
                New slide
              </Button>
            }
          />
        </Section>
      ) : (
        <Section
          title="Slides"
          bodyClassName="p-0"
          actions={
            <span className="pr-1 text-xs text-gray-500">
              {onCount} of {maxLive} on{savingOrder ? ' · saving order…' : ''}
            </span>
          }
        >
          {onCount === 0 && (
            <p className="border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-900">
              Every slide is off, so the home page shows the built-in winter cover.
            </p>
          )}
          <ul className="divide-y divide-gray-100">
            {slides.map((slide, index) => (
              <SlideRow
                key={slide.id}
                slide={slide}
                index={index}
                count={slides.length}
                liveNumber={liveNumbers[index]}
                busy={busyId === slide.id || savingOrder}
                dragging={dragIndex === index}
                onToggle={toggle}
                onDelete={remove}
                onMove={onMove}
                dragProps={{
                  draggable: !savingOrder,
                  onDragStart: (e) => {
                    setDragIndex(index);
                    e.dataTransfer.effectAllowed = 'move';
                  },
                  onDragOver: (e) => {
                    if (dragIndex === null) return;
                    e.preventDefault();
                    if (dragIndex !== index) {
                      setOrder(move(slides, dragIndex, index));
                      setDragIndex(index);
                    }
                  },
                  onDrop: (e) => {
                    e.preventDefault();
                  },
                  onDragEnd: () => {
                    const changed = slides.some((s, i) => s.id !== serverSlides[i]?.id);
                    setDragIndex(null);
                    if (changed) saveOrder(slides);
                    else setOrder(null);
                  },
                }}
              />
            ))}
          </ul>
        </Section>
      )}
      {confirmDialog}
    </AdminPage>
  );
}
