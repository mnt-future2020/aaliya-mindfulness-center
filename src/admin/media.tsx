"use client";

/**
 * Pictures in the admin panel: uploading, the library, the picker that every
 * image field opens, and the Media library page.
 *
 * Only pictures are uploaded. A video is a YouTube, Instagram or Facebook link (Gallery, Videos).
 */
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { cn } from "@/lib/utils";
import type { ImageAsset } from "@/types/content";
import { api, ApiError, messageOf } from "./api";
import { Icon } from "./icons";
import { Badge, Button, Card, EmptyState, Field, IconButton, Input, Loading, Modal, Notice, PageHeader, Pagination, Spinner, formatDate, useFeedback } from "./ui";

export type MediaItem = {
  id: string;
  url: string;
  /** "video" only for a file left from when videos could be uploaded; it can be deleted, nothing more. */
  kind: "image" | "video";
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  alt: string;
  originalName: string;
  createdAt: string;
};

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif", "image/heic", "image/heif"];

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const toAsset = (item: MediaItem): ImageAsset => ({ src: item.url, alt: item.alt, width: item.width ?? 1600, height: item.height ?? 1000 });

/* ------------------------------------------------------------------ uploading */

/**
 * Shrinks a picture in the browser when it is too big to send. Phone photos are
 * often 5 to 12 MB; the server keeps at most 2400px anyway, so nothing is lost.
 */
async function shrink(file: File, limit: number): Promise<File> {
  if (file.size <= limit || !/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    // a PNG may be see-through, which JPEG would paint black: those go to WebP, which keeps it
    const target = file.type === "image/png" ? "image/webp" : "image/jpeg";
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, target, 0.88));
    // a browser that cannot write WebP answers with a PNG; send that only if it really is smaller
    if (!blob || blob.size >= file.size) return file;
    const extension = blob.type === "image/webp" ? ".webp" : blob.type === "image/png" ? ".png" : ".jpg";
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + extension, { type: blob.type });
  } catch {
    return file;
  }
}

export async function uploadImage(file: File, alt = "", limit = 4 * 1024 * 1024): Promise<MediaItem> {
  if (file.type.startsWith("video/")) throw new ApiError(422, "invalid", "Videos are not uploaded here. Add the video's YouTube, Instagram or Facebook link under Gallery, Videos.");
  if (!IMAGE_TYPES.includes(file.type)) throw new ApiError(422, "invalid", "Upload a JPG, PNG or WebP image.");
  const ready = await shrink(file, limit);
  const form = new FormData();
  form.append("file", ready);
  form.append("alt", alt);
  return (await api.upload<MediaItem>("/api/admin/media", form)).data;
}

/** A drop area with a "choose files" button. Calls back with the files picked. */
export function DropZone({ accept, multiple, busy, onFiles, hint }: { accept: string; multiple?: boolean; busy?: boolean; onFiles: (files: File[]) => void; hint: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setOver(false);
    if (!busy) onFiles([...event.dataTransfer.files]);
  };
  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    onFiles([...(event.target.files ?? [])]);
    event.target.value = "";
  };

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors",
        over ? "border-emerald-600 bg-emerald-50" : "border-ink/15 bg-mist/50",
      )}
    >
      <span className="grid size-11 place-items-center rounded-full bg-white text-emerald-700 shadow-sm">{busy ? <Spinner /> : <Icon name="upload" />}</span>
      <p className="mt-3 text-[0.92rem] font-medium text-ink">{busy ? "Uploading" : "Drag files here, or"}</p>
      {!busy ? (
        <Button size="sm" className="mt-2.5" onClick={() => input.current?.click()}>
          Choose from your computer
        </Button>
      ) : null}
      <p className="mt-3 text-[0.8rem] text-ink-mute">{hint}</p>
      <input ref={input} type="file" accept={accept} multiple={multiple} onChange={choose} className="sr-only" tabIndex={-1} aria-label="Choose files" />
    </div>
  );
}

/* ------------------------------------------------------------------ library data */

/** `kind` "image" for the picture picker; "all" for the library page, which also lists any old video file. */
function useLibrary(kind: "image" | "all", pageSize: number, enabled = true) {
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [limit, setLimit] = useState(4 * 1024 * 1024);
  /** Pictures stored before Cloudinary was set up, still waiting to be moved there. */
  const [toMove, setToMove] = useState(0);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      api
        .get<MediaItem[]>(`/api/admin/media?${kind === "image" ? "kind=image&" : ""}page=${page}&pageSize=${pageSize}&q=${encodeURIComponent(search)}`, controller.signal)
        .then((result) => {
          const count = Number(result.meta.total ?? 0);
          // the last picture on the last page was deleted: step back to the page that is now last
          if (!result.data.length && count > 0 && page > 1) {
            setPage(Math.ceil(count / pageSize));
            return;
          }
          setItems(result.data);
          setTotal(count);
          if (typeof result.meta.imageLimit === "number") setLimit(result.meta.imageLimit);
          setToMove(Number(result.meta.toMove ?? 0));
          setError("");
        })
        .catch((failure) => {
          if (!(failure instanceof DOMException)) setError(messageOf(failure));
        });
    }, search ? 250 : 0);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [kind, page, pageSize, search, enabled, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return { items, total, page, setPage, search, setSearch: (value: string) => (setPage(1), setSearch(value)), error, limit, toMove, reload };
}

/* ------------------------------------------------------------------ picker */

type PickerProps = { open: boolean; onClose: () => void; onPick: (asset: ImageAsset) => void };

/** The dialog every picture field opens: choose from the library or upload a new one. */
export function MediaPicker({ open, onClose, onPick }: PickerProps) {
  const feedback = useFeedback();
  const library = useLibrary("image", 18, open);
  const [busy, setBusy] = useState(false);

  async function add(files: File[]) {
    const file = files[0];
    if (!file) return;
    setBusy(true);
    try {
      const item = await uploadImage(file, "", library.limit);
      onPick(toAsset(item));
      onClose();
    } catch (failure) {
      feedback.error(messageOf(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Choose a picture" size="xl">
      <DropZone accept={IMAGE_TYPES.join(",")} busy={busy} onFiles={add} hint={`JPG, PNG or WebP, up to ${formatBytes(library.limit)}. Large photos are resized for the web.`} />
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="font-display text-[0.98rem] font-semibold text-ink">From the library</p>
        <Input type="search" placeholder="Search pictures" value={library.search} onChange={(event) => library.setSearch(event.target.value)} className="h-9 w-56" aria-label="Search pictures" />
      </div>
      {library.error ? (
        <div className="mt-4">
          <Notice tone="error">{library.error}</Notice>
        </div>
      ) : library.items === null ? (
        <Loading />
      ) : library.items.length === 0 ? (
        <EmptyState icon="image" title={library.search ? "No pictures match" : "No pictures yet"} body={library.search ? "Try a different word." : "Upload one above and it will be kept here for next time."} />
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {library.items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(toAsset(item));
                  onClose();
                }}
                className="group block w-full cursor-pointer overflow-hidden rounded-lg border border-ink/10 bg-mist text-left transition-shadow hover:border-emerald-600 hover:shadow-md"
              >
                <span className="relative block aspect-square">
                  <Image src={item.url} alt={item.alt} fill sizes="160px" className="object-cover" />
                </span>
                <span className="block truncate px-2 py-1.5 text-[0.72rem] text-ink-mute">{item.originalName || "Picture"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="-mx-5 mt-4 sm:-mx-6">
        <Pagination page={library.page} pageSize={18} total={library.total} onPage={library.setPage} />
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ fields */

/** One picture: preview, description for screen readers, replace and remove. */
export function ImageField({ value, onChange, aspect = "aspect-[16/10]" }: { value: ImageAsset | null; onChange: (value: ImageAsset | null) => void; aspect?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      {value ? (
        <div className="overflow-hidden rounded-xl border border-ink/10 bg-mist">
          <div className={cn("relative", aspect)}>
            <Image src={value.src} alt={value.alt} fill sizes="(min-width: 1024px) 420px, 92vw" className="object-cover" />
          </div>
          <div className="space-y-3 border-t border-ink/8 bg-white p-3">
            <Input
              value={value.alt}
              onChange={(event) => onChange({ ...value, alt: event.target.value })}
              placeholder="Describe the picture for people who cannot see it"
              aria-label="Picture description"
              maxLength={300}
            />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" icon="refresh" onClick={() => setOpen(true)}>
                Replace
              </Button>
              <Button size="sm" variant="ghost" icon="trash" onClick={() => onChange(null)}>
                Remove
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn("flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-ink/15 bg-mist/50 text-ink-soft transition-colors hover:border-emerald-600 hover:bg-emerald-50 hover:text-emerald-800", aspect)}
        >
          <Icon name="image" className="size-7" />
          <span className="text-[0.88rem] font-medium">Choose a picture</span>
        </button>
      )}
      <MediaPicker open={open} onClose={() => setOpen(false)} onPick={onChange} />
    </div>
  );
}

/** Several pictures, in an order the administrator sets. */
export function GalleryField({ value, onChange, max = 24, whole = false }: { value: ImageAsset[]; onChange: (value: ImageAsset[]) => void; max?: number; /** Preview each picture whole, as the website will show it. */ whole?: boolean }) {
  const [open, setOpen] = useState(false);
  const move = (index: number, by: number) => {
    const next = [...value];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item);
    onChange(next);
  };
  return (
    <div>
      {value.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {value.map((image, index) => (
            <li key={`${image.src}-${index}`} className="overflow-hidden rounded-xl border border-ink/10 bg-white">
              <div className="relative aspect-[4/3] bg-mist">
                <Image src={image.src} alt={image.alt} fill sizes="220px" className={whole ? "object-contain" : "object-cover"} />
              </div>
              <div className="p-2">
                <Input
                  value={image.alt}
                  onChange={(event) => onChange(value.map((item, position) => (position === index ? { ...item, alt: event.target.value } : item)))}
                  placeholder="Description"
                  aria-label={`Description of picture ${index + 1}`}
                  className="h-9 text-[0.84rem]"
                  maxLength={300}
                />
                <div className="mt-1 flex items-center justify-between">
                  <span className="flex">
                    <IconButton icon="chevronLeft" label="Move earlier" disabled={index === 0} onClick={() => move(index, -1)} />
                    <IconButton icon="chevronRight" label="Move later" disabled={index === value.length - 1} onClick={() => move(index, 1)} />
                  </span>
                  <IconButton icon="trash" label="Remove picture" tone="danger" onClick={() => onChange(value.filter((_, position) => position !== index))} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {value.length < max ? (
        <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1.5", value.length ? "mt-3" : undefined)}>
          <Button size="sm" icon="plus" onClick={() => setOpen(true)}>
            Add a picture
          </Button>
          {max <= 6 ? (
            <span className="text-[0.8rem] text-ink-mute">
              {value.length} of {max} added
            </span>
          ) : null}
        </div>
      ) : max <= 6 ? (
        <p className="mt-3 text-[0.8rem] text-ink-mute">
          {max} of {max} added. Remove one to add another.
        </p>
      ) : null}
      {/* a picture only joins while there is room: the limit holds even if the dialog is left open */}
      <MediaPicker open={open} onClose={() => setOpen(false)} onPick={(asset) => (value.length < max ? onChange([...value, asset]) : undefined)} />
    </div>
  );
}

/* ------------------------------------------------------------------ library page */

export function MediaLibraryPage() {
  const feedback = useFeedback();
  const library = useLibrary("all", 20);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<MediaItem | null>(null);
  const [alt, setAlt] = useState("");
  /** The move to Cloudinary: how far it has got, and what could not be moved. */
  const [moving, setMoving] = useState<{ done: number; of: number } | null>(null);
  const [unmoved, setUnmoved] = useState<{ id: string; name: string; reason: string }[]>([]);

  /** Moves the pictures kept in the older storage into Cloudinary, a few per request, until none are left. */
  async function moveAll() {
    const of = library.toMove;
    const failed: { id: string; name: string; reason: string }[] = [];
    let done = 0;
    setUnmoved([]);
    setMoving({ done, of });
    try {
      for (;;) {
        const result = await api.post<{ moved: { id: string }[]; failed: { id: string; name: string; reason: string }[]; remaining: number }>("/api/admin/media/migrate", { skip: failed.map((item) => item.id) });
        done += result.data.moved.length;
        failed.push(...result.data.failed);
        setMoving({ done, of });
        // finished, or nothing but the ones that cannot be moved is left
        if (result.data.remaining <= failed.length || (!result.data.moved.length && !result.data.failed.length)) break;
      }
      if (done) feedback.success(done === 1 ? "1 picture moved to Cloudinary." : `${done} pictures moved to Cloudinary.`);
    } catch (failure) {
      feedback.error(messageOf(failure));
    } finally {
      setUnmoved(failed);
      setMoving(null);
      library.reload();
    }
  }

  async function add(files: File[]) {
    if (!files.length) return;
    setBusy(true);
    let done = 0;
    for (const file of files.slice(0, 12)) {
      try {
        await uploadImage(file, "", library.limit);
        done++;
      } catch (failure) {
        feedback.error(`${file.name}: ${messageOf(failure)}`);
      }
    }
    setBusy(false);
    if (done) {
      feedback.success(done === 1 ? "Picture uploaded." : `${done} pictures uploaded.`);
      library.reload();
    }
  }

  async function saveAlt() {
    if (!editing) return;
    try {
      await api.patch(`/api/admin/media/${editing.id}`, { alt });
      feedback.success("Description saved.");
      setEditing(null);
      library.reload();
    } catch (failure) {
      feedback.error(messageOf(failure));
    }
  }

  async function remove(item: MediaItem) {
    if (!(await feedback.confirm({ title: "Delete this file?", body: "It is removed from storage and cannot be brought back.", confirmLabel: "Delete", danger: true }))) return;
    try {
      await api.delete(`/api/admin/media/${item.id}`);
    } catch (failure) {
      // still in use somewhere: say where, and let the administrator decide
      if (failure instanceof ApiError && failure.status === 409) {
        if (!(await feedback.confirm({ title: "This file is still in use", body: `${failure.message} The page using it will show a gap until you choose another picture there.`, confirmLabel: "Delete anyway", danger: true }))) return;
        try {
          await api.delete(`/api/admin/media/${item.id}?force=1`);
        } catch (second) {
          feedback.error(messageOf(second));
          return;
        }
      } else {
        feedback.error(messageOf(failure));
        return;
      }
    }
    feedback.success("File deleted.");
    setEditing(null);
    library.reload();
  }

  return (
    <>
      <PageHeader title="Media library" description="Every picture uploaded to the website. Pictures added here can be chosen from any picture field. Videos are not uploaded: they are added as YouTube, Instagram or Facebook links under Gallery." crumbs={[{ label: "Media library" }]} />
      {moving || library.toMove > 0 ? (
        <div className="mb-5">
          <Notice
            tone="warning"
            title={
              moving
                ? `Moving pictures to Cloudinary: ${moving.done} of ${moving.of}`
                : library.toMove === 1
                  ? "1 picture is not in Cloudinary yet"
                  : `${library.toMove} pictures are not in Cloudinary yet`
            }
            action={
              <Button size="sm" variant="primary" loading={Boolean(moving)} onClick={moveAll}>
                Move to Cloudinary
              </Button>
            }
          >
            {moving
              ? "Keep this page open until it has finished."
              : "Uploaded before Cloudinary was connected, and still kept in the earlier storage. Moving keeps them safe when the website is deployed again. Nothing changes on the website, and the originals are not deleted."}
          </Notice>
        </div>
      ) : null}
      {unmoved.length ? (
        <div className="mb-5">
          <Notice tone="error" title={unmoved.length === 1 ? "1 picture could not be moved" : `${unmoved.length} pictures could not be moved`}>
            <p>Nothing was changed for {unmoved.length === 1 ? "it" : "them"}: the website still shows the original.</p>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
              {unmoved.map((item) => (
                <li key={item.id}>
                  <span className="font-medium">{item.name}</span>: {item.reason}
                </li>
              ))}
            </ul>
          </Notice>
        </div>
      ) : null}
      <DropZone
        accept={IMAGE_TYPES.join(",")}
        multiple
        busy={busy}
        onFiles={add}
        hint={`JPG, PNG or WebP, up to ${formatBytes(library.limit)} each. Large photos are resized for the web.`}
      />

      <Card className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/8 px-5 py-3.5">
          <p className="font-display text-[0.98rem] font-semibold text-ink">Pictures</p>
          <Input type="search" placeholder="Search by file name or description" value={library.search} onChange={(event) => library.setSearch(event.target.value)} className="h-9 w-full sm:w-72" aria-label="Search the library" />
        </div>

        {library.error ? (
          <div className="p-5">
            <Notice tone="error">{library.error}</Notice>
          </div>
        ) : library.items === null ? (
          <Loading />
        ) : library.items.length === 0 ? (
          <EmptyState icon="image" title={library.search ? "Nothing matches" : "No pictures yet"} body={library.search ? "Try a different word." : "Upload pictures above and they will appear here."} />
        ) : (
          <ul className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-4 xl:grid-cols-5">
            {library.items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(item);
                    setAlt(item.alt);
                  }}
                  className="block w-full cursor-pointer overflow-hidden rounded-xl border border-ink/10 bg-white text-left transition-shadow hover:border-emerald-600 hover:shadow-md"
                >
                  <span className="relative grid aspect-square place-items-center bg-mist">
                    {item.kind === "image" ? <Image src={item.url} alt={item.alt} fill sizes="220px" className="object-cover" /> : <Icon name="video" className="size-9 text-emerald-700" />}
                  </span>
                  <span className="block px-3 py-2">
                    <span className="block truncate text-[0.8rem] font-medium text-ink">{item.originalName || (item.kind === "image" ? "Picture" : "Old video file")}</span>
                    <span className="mt-0.5 block text-[0.72rem] text-ink-mute">
                      {formatBytes(item.size)}
                      {item.width && item.height ? ` · ${item.width}×${item.height}` : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <Pagination page={library.page} pageSize={20} total={library.total} onPage={library.setPage} />
      </Card>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="File details"
        size="lg"
        footer={
          editing ? (
            <>
              <Button variant="ghost" icon="trash" onClick={() => remove(editing)} className="mr-auto text-alert hover:bg-alert-soft hover:text-alert">
                Delete
              </Button>
              <Button onClick={() => setEditing(null)}>Close</Button>
              {editing.kind === "image" ? (
                <Button variant="primary" onClick={saveAlt}>
                  Save description
                </Button>
              ) : null}
            </>
          ) : null
        }
      >
        {editing ? (
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="overflow-hidden rounded-xl border border-ink/10 bg-mist">
              {editing.kind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element -- shown whole, at its own proportions
                <img src={editing.url} alt={editing.alt} className="h-auto w-full" />
              ) : (
                // a file from when videos could be uploaded: the website no longer plays it
                <div className="grid aspect-video place-items-center p-5 text-center">
                  <div>
                    <Icon name="video" className="mx-auto size-9 text-emerald-700" />
                    <p className="mt-3 text-[0.86rem] leading-relaxed text-ink-soft">An uploaded video file. Videos are links to YouTube, Instagram or Facebook now, so the website does not use this file. You can delete it.</p>
                  </div>
                </div>
              )}
            </div>
            <div className="space-y-4">
              <dl className="space-y-2 text-[0.86rem]">
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-mute">File</dt>
                  <dd className="truncate text-ink">{editing.originalName || "Unnamed"}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-mute">Type</dt>
                  <dd>
                    <Badge>{editing.mime}</Badge>
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-mute">Size</dt>
                  <dd className="text-ink">
                    {formatBytes(editing.size)}
                    {editing.width && editing.height ? ` · ${editing.width}×${editing.height}px` : ""}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-mute">Uploaded</dt>
                  <dd className="text-ink">{formatDate(editing.createdAt)}</dd>
                </div>
              </dl>
              {editing.kind === "image" ? (
                <Field label="Description" htmlFor="media-alt" hint="Read aloud by screen readers. Used when the picture is next chosen for a page.">
                  <Input id="media-alt" value={alt} onChange={(event) => setAlt(event.target.value)} maxLength={300} />
                </Field>
              ) : null}
              <Field label="Address" htmlFor="media-url">
                <Input id="media-url" readOnly value={editing.url} onFocus={(event) => event.target.select()} />
              </Field>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
