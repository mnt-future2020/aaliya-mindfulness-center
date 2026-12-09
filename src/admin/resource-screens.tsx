"use client";

/**
 * The two screens every content module shares:
 *
 *   <ResourceList>    search, filters, paging, publish / feature / reorder / delete
 *   <ResourceEditor>  the add and edit form, with validation messages from the server
 *
 * Both are drawn from a module's description in resource-config.tsx. Modules that
 * belong to one page of the website (the Gallery's photos and videos) share a
 * heading and are reached by tabs.
 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { cn } from "@/lib/utils";
import { api, ApiError, messageOf } from "./api";
import { DropZone, GalleryField, IMAGE_TYPES, ImageField, toAsset, uploadImage } from "./media";
import { RESOURCES, StatusBadge, type FieldDef, type Filter, type Option, type ResourceConfig, type ResourceKey, type Row } from "./resource-config";
import { RichTextEditor } from "./rich-text-editor";
import { ActionBar, Badge, Button, Card, CardSection, EmptyState, Field, IconButton, Input, Loading, Notice, PageHeader, Pagination, Select, Switch, Textarea, useFeedback } from "./ui";

/* ------------------------------------------------------------------ shared data */

/** Lists loaded from the server that selects and filters need (the article categories). */
function useOptionLists(needed: boolean) {
  const [categories, setCategories] = useState<Option[]>([]);
  useEffect(() => {
    if (!needed) return;
    let active = true;
    api
      .get<Array<{ id: string; name: string }>>("/api/admin/post-categories?pageSize=100")
      .then((result) => active && setCategories(result.data.map((category) => ({ value: category.id, label: category.name }))))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [needed]);
  return { "post-categories": categories } as Record<string, Option[]>;
}

const usesCategories = (config: ResourceConfig) =>
  config.filters.some((filter) => filter.options === "post-categories") || config.sections.some((section) => section.fields.some((field) => field.options === "post-categories"));

const optionsOf = (source: Option[] | "post-categories" | undefined, lists: Record<string, Option[]>): Option[] => (Array.isArray(source) ? source : source ? (lists[source] ?? []) : []);

/** The values other items already hold in one field (album and topic names), offered again so one name is not spelled two ways. */
function useSuggestions(resource: string, field: string, needed: boolean, version = 0): Option[] {
  const [values, setValues] = useState<Option[]>([]);
  useEffect(() => {
    if (!needed) return;
    let active = true;
    api
      .get<Row[]>(`/api/admin/${resource}?pageSize=100`)
      .then((result) => {
        if (!active) return;
        const names = [...new Set(result.data.map((row) => String(row[field] ?? "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
        setValues(names.map((name) => ({ value: name, label: name })));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [resource, field, needed, version]);
  return values;
}

const suggestKey = (field: string) => `suggest:${field}`;

/* ------------------------------------------------------------------ grouped modules */

/** The tabs between the modules of one group: Photos and Videos for the Gallery. */
function GroupTabs({ config }: { config: ResourceConfig }) {
  if (!config.group) return null;
  return (
    <nav aria-label={`${config.group.label} sections`} className="mb-5 flex gap-1 border-b border-ink/10">
      {config.group.tabs.map((tab) => {
        const current = tab.path === config.path;
        return (
          <Link
            key={tab.path}
            href={tab.path}
            aria-current={current ? "page" : undefined}
            className={cn(
              "-mb-px rounded-t-lg border-b-2 px-4 py-2.5 text-[0.92rem] font-medium transition-colors duration-200",
              current ? "border-emerald-700 text-emerald-800" : "border-transparent text-ink-soft hover:border-ink/15 hover:text-ink",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** How many pictures one drop adds. More than this is better done in two goes than left waiting on one. */
const BULK_LIMIT = 30;

/**
 * The drop area above a list of pictures: every file dropped on it is uploaded
 * and becomes an item of its own, filed under the album given beside it.
 */
function BulkAdd({ config, onDone }: { config: ResourceConfig; onDone: () => void }) {
  const feedback = useFeedback();
  const fieldId = useId();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [publish, setPublish] = useState(true);
  const [category, setCategory] = useState("");
  const [version, setVersion] = useState(0);
  const albums = useSuggestions(config.key, "category", Boolean(config.bulk), version);
  const bulk = config.bulk;
  if (!bulk) return null;

  async function add(files: File[]) {
    const pictures = files.filter((file) => IMAGE_TYPES.includes(file.type));
    if (!pictures.length) {
      if (files.length) feedback.error("Those are not pictures. Choose JPG, PNG or WebP files.");
      return;
    }
    const batch = pictures.slice(0, BULK_LIMIT);
    setBusy(true);
    let done = 0;
    // A new item goes to the front of the list, so the last picture is sent first and the first one chosen ends up leading.
    for (const [position, file] of [...batch].reverse().entries()) {
      setProgress(`${position + 1} of ${batch.length}`);
      try {
        const item = await uploadImage(file);
        await api.post(`/api/admin/${config.key}`, { image: toAsset(item), category: category.trim(), status: publish ? "published" : "draft" });
        done++;
      } catch (failure) {
        feedback.error(`${file.name}: ${messageOf(failure)}`);
      }
    }
    setBusy(false);
    setProgress("");
    if (pictures.length > batch.length) feedback.error(`Only the first ${batch.length} pictures were added. Add the rest in another go.`);
    if (done) {
      const what = done === 1 ? `1 ${config.singular}` : `${done} ${config.singular}s`;
      feedback.success(publish ? `${what} added. The website is up to date.` : `${what} added as ${done === 1 ? "a draft" : "drafts"}.`);
      setVersion((value) => value + 1);
      onDone();
    }
  }

  return (
    <Card className="mb-6">
      <div className="grid items-start gap-x-6 gap-y-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <DropZone accept={IMAGE_TYPES.join(",")} multiple busy={busy} onFiles={add} hint={busy && progress ? `Adding ${config.singular} ${progress}` : bulk.hint} />
        <div className="space-y-4">
          <Field label={bulk.categoryLabel} htmlFor={fieldId} hint="Optional. It can be changed for each one afterwards.">
            <Input id={fieldId} list={albums.length ? `${fieldId}-list` : undefined} value={category} placeholder={bulk.categoryPlaceholder} maxLength={80} disabled={busy} onChange={(event) => setCategory(event.target.value)} />
            {albums.length ? (
              <datalist id={`${fieldId}-list`}>
                {albums.map((album) => (
                  <option key={album.value} value={album.value} />
                ))}
              </datalist>
            ) : null}
          </Field>
          <Switch checked={publish} onChange={setPublish} disabled={busy} label="Show on the website straight away" description="Switch off to add them as drafts and publish them when you are ready." />
          <p className="border-t border-ink/8 pt-3.5 text-[0.8rem] leading-relaxed text-ink-mute">{bulk.reminder}</p>
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ list */

/** How many rows a list shows on one page. */
const PAGE_SIZE = 20;

export function ResourceList({ resource }: { resource: ResourceKey }) {
  const config: ResourceConfig = RESOURCES[resource];
  const feedback = useFeedback();
  const lists = useOptionLists(usesCategories(config));

  const [rows, setRows] = useState<Row[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [working, setWorking] = useState("");

  const filtered = search.trim() !== "" || Object.values(filters).some(Boolean);
  // every list shows at most this many; the rest are on the following pages
  const pageSize = PAGE_SIZE;

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (search.trim()) query.set("q", search.trim());
      for (const [name, value] of Object.entries(filters)) if (value) query.set(name, value);
      api
        .get<Row[]>(`/api/admin/${config.key}?${query}`, controller.signal)
        .then((result) => {
          const count = Number(result.meta.total ?? 0);
          // the last item of the last page was deleted or moved away: step back to the page that is now last
          if (!result.data.length && count > 0 && page > 1) {
            setPage(Math.ceil(count / pageSize));
            return;
          }
          setRows(result.data);
          setTotal(count);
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
  }, [config.key, page, pageSize, search, filters, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const nameOf = (row: Row) => String(row[config.titleField] ?? "").slice(0, 60) || `this ${config.singular}`;

  async function change(row: Row, body: Row, done: string) {
    setWorking(row.id);
    try {
      const result = await api.patch<Row>(`/api/admin/${config.key}/${row.id}`, body);
      setRows((current) => current?.map((item) => (item.id === row.id ? { ...item, ...result.data } : item)) ?? null);
      feedback.success(done);
    } catch (failure) {
      feedback.error(messageOf(failure));
    } finally {
      setWorking("");
    }
  }

  async function remove(row: Row) {
    const confirmed = await feedback.confirm({
      title: `Delete this ${config.singular}?`,
      body: `"${nameOf(row)}" will be removed from the website and cannot be brought back.`,
      confirmLabel: "Delete",
      danger: true,
    });
    if (!confirmed) return;
    setWorking(row.id);
    try {
      await api.delete(`/api/admin/${config.key}/${row.id}`);
      feedback.success(`The ${config.singular} was deleted.`);
      reload();
    } catch (failure) {
      feedback.error(messageOf(failure));
    } finally {
      setWorking("");
    }
  }

  /**
   * Moves an item a place up or down. Within the page the rows swap at once. From
   * the top or bottom row the neighbour is on the next page, so the server makes
   * the move and the list follows the item there.
   */
  async function move(index: number, by: -1 | 1) {
    if (!rows) return;
    const row = rows[index];
    const onThisPage = index + by >= 0 && index + by < rows.length;
    if (onThisPage) {
      const next = [...rows];
      next.splice(index, 1);
      next.splice(index + by, 0, row);
      setRows(next);
    } else {
      setWorking(row.id);
    }
    try {
      const result = await api.post<{ position: number }>(`/api/admin/${config.key}/reorder`, { id: row.id, by });
      if (!onThisPage) {
        const landed = Math.floor(result.data.position / pageSize) + 1;
        if (landed !== page) setPage(landed);
        else reload();
      }
    } catch (failure) {
      feedback.error(messageOf(failure));
      reload();
    } finally {
      if (!onThisPage) setWorking("");
    }
  }

  const editHref = (row: Row) => `${config.path}/edit?id=${row.id}`;

  return (
    <>
      <PageHeader
        title={config.group?.label ?? config.plural}
        description={config.description}
        crumbs={[{ label: config.group?.label ?? config.plural }]}
        actions={
          <Button href={`${config.path}/edit`} variant="primary" icon="plus">
            Add {config.singular}
          </Button>
        }
      />
      <GroupTabs config={config} />
      <BulkAdd config={config} onDone={reload} />

      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-ink/8 px-5 py-3.5">
          <Input
            type="search"
            placeholder={config.searchPlaceholder}
            aria-label={config.searchPlaceholder}
            value={search}
            onChange={(event) => {
              setPage(1);
              setSearch(event.target.value);
            }}
            className="h-9 w-full sm:w-72"
          />
          {config.filters.map((filter: Filter) => (
            <div key={filter.name} className="w-full sm:w-auto sm:min-w-44">
              <Select
                aria-label={filter.label}
                value={filters[filter.name] ?? ""}
                onChange={(event) => {
                  setPage(1);
                  setFilters((current) => ({ ...current, [filter.name]: event.target.value }));
                }}
                className="h-9"
              >
                <option value="">{filter.label}: all</option>
                {optionsOf(filter.options, lists).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>
          ))}
          {filtered ? (
            <Button
              size="sm"
              variant="ghost"
              icon="close"
              onClick={() => {
                setSearch("");
                setFilters({});
                setPage(1);
              }}
            >
              Clear
            </Button>
          ) : null}
          <p className="ml-auto text-[0.84rem] tabular-nums text-ink-mute" aria-live="polite">
            {rows === null ? "" : `${total} ${total === 1 ? config.singular : `${config.singular}s`.replace(/ys$/, "ies").replace(/entrys$/, "entries")}`}
          </p>
        </div>

        {error ? (
          <div className="p-5">
            <Notice tone="error" action={<Button size="sm" onClick={reload}>Try again</Button>}>
              {error}
            </Notice>
          </div>
        ) : rows === null ? (
          <Loading />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={config.icon}
            title={filtered ? "Nothing matches" : `No ${config.plural.toLowerCase()} yet`}
            body={filtered ? "Try a different search, or clear the filters." : config.emptyBody}
            action={
              filtered ? null : (
                <Button href={`${config.path}/edit`} variant="primary" icon="plus">
                  Add {config.singular}
                </Button>
              )
            }
          />
        ) : (
          // relative: the hidden "Actions" label is positioned, and without this it sits outside the scroll box and widens the page on a phone
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[34rem] border-collapse text-left text-[0.9rem]">
              <thead>
                <tr className="border-b border-ink/8 text-[0.74rem] font-semibold uppercase tracking-[0.08em] text-ink-mute">
                  {config.ordered ? <th scope="col" className="w-20 py-3 pl-5 font-semibold">Order</th> : null}
                  {config.columns.map((column) => (
                    <th key={column.key} scope="col" className={cn("px-4 py-3 font-semibold first:pl-5", column.className)}>
                      {column.label}
                    </th>
                  ))}
                  {config.hasStatus ? <th scope="col" className="px-4 py-3 font-semibold">Status</th> : null}
                  <th scope="col" className="py-3 pl-4 pr-5 text-right font-semibold">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => {
                  const busy = working === row.id;
                  const published = row.status === "published";
                  const site = config.publicUrl?.(row);
                  return (
                    <tr key={row.id} className={cn("border-b border-ink/6 transition-colors last:border-b-0 hover:bg-emerald-50/40", busy && "opacity-60")}>
                      {config.ordered ? (
                        <td className="py-2.5 pl-3">
                          <span className="flex">
                            <IconButton
                              icon="arrowUp"
                              label={index === 0 && page > 1 ? "Move up, to the previous page" : "Move up"}
                              disabled={filtered || busy || (page === 1 && index === 0)}
                              onClick={() => move(index, -1)}
                            />
                            <IconButton
                              icon="arrowDown"
                              label={index === rows.length - 1 && (page - 1) * pageSize + index < total - 1 ? "Move down, to the next page" : "Move down"}
                              disabled={filtered || busy || (page - 1) * pageSize + index >= total - 1}
                              onClick={() => move(index, 1)}
                            />
                          </span>
                        </td>
                      ) : null}
                      {config.columns.map((column, position) => (
                        <td key={column.key} className={cn("max-w-[26rem] px-4 py-3 first:pl-5", column.className)}>
                          {position === 0 ? (
                            <a href={editHref(row)} className="block rounded-md outline-offset-4">
                              {column.render(row)}
                            </a>
                          ) : (
                            column.render(row)
                          )}
                        </td>
                      ))}
                      {config.hasStatus ? (
                        <td className="px-4 py-3">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge row={row} />
                            {config.hasFeatured && row.isFeatured ? <Badge tone="blue">Featured</Badge> : null}
                          </span>
                        </td>
                      ) : null}
                      <td className="py-2.5 pl-4 pr-3">
                        <span className="flex items-center justify-end">
                          {config.hasFeatured ? (
                            <IconButton
                              icon="star"
                              label={row.isFeatured ? "Remove from featured" : "Feature"}
                              disabled={busy}
                              className={row.isFeatured ? "text-[#b7791f] hover:text-[#8a5a12]" : undefined}
                              onClick={() => change(row, { isFeatured: !row.isFeatured }, row.isFeatured ? "No longer featured." : "Featured.")}
                            />
                          ) : null}
                          {config.hasStatus ? (
                            <IconButton
                              icon={published ? "eyeOff" : "eye"}
                              label={published ? "Unpublish" : "Publish"}
                              disabled={busy}
                              onClick={() => change(row, { status: published ? "draft" : "published" }, published ? "Unpublished. It is no longer on the website." : "Published. It is now on the website.")}
                            />
                          ) : null}
                          {site && published ? (
                            <a href={site} target="_blank" rel="noopener noreferrer" aria-label="View on the website" title="View on the website" className="grid size-9 place-items-center rounded-lg text-ink-soft transition-colors hover:bg-ink/6 hover:text-ink">
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="size-[1.15rem]">
                                <path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />
                              </svg>
                            </a>
                          ) : null}
                          <a href={editHref(row)} aria-label={`Edit ${nameOf(row)}`} title="Edit" className="grid size-9 place-items-center rounded-lg text-ink-soft transition-colors hover:bg-ink/6 hover:text-ink">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="size-[1.15rem]">
                              <path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4" />
                            </svg>
                          </a>
                          <IconButton icon="trash" label={`Delete ${nameOf(row)}`} tone="danger" disabled={busy} onClick={() => remove(row)} />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {config.ordered && filtered && rows?.length ? <p className="border-t border-ink/8 px-5 py-2.5 text-[0.8rem] text-ink-mute">Clear the search and filters to change the order.</p> : null}
        <Pagination page={page} pageSize={pageSize} total={total} onPage={setPage} />
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ form fields */

/** A date-time for <input type="datetime-local">, in the browser's own timezone. */
function toLocalInput(value: unknown): string {
  if (!value) return "";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

type ControlProps = { field: FieldDef; id: string; value: unknown; error?: string; values: Row; lists: Record<string, Option[]>; onChange: (value: unknown) => void };

function Control({ field, id, value, error, lists, onChange }: ControlProps) {
  const invalid = Boolean(error);
  switch (field.type) {
    case "textarea":
      return <Textarea id={id} rows={field.rows ?? 4} value={String(value ?? "")} placeholder={field.placeholder} invalid={invalid} onChange={(event) => onChange(event.target.value)} />;
    case "lines":
      return (
        <Textarea
          id={id}
          rows={field.rows ?? 5}
          value={Array.isArray(value) ? value.join("\n") : ""}
          placeholder={field.placeholder}
          invalid={invalid}
          onChange={(event) => onChange(event.target.value.split("\n"))}
        />
      );
    case "select":
      return (
        <Select id={id} value={String(value ?? "")} invalid={invalid} onChange={(event) => onChange(field.options === "post-categories" ? event.target.value || null : event.target.value)}>
          {field.options === "post-categories" ? <option value="">No category</option> : null}
          {optionsOf(field.options, lists).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      );
    case "number":
      return <Input id={id} type="number" min={0} value={String(value ?? 0)} invalid={invalid} onChange={(event) => onChange(Number(event.target.value) || 0)} className="max-w-32" />;
    case "datetime":
      return (
        <div className="flex gap-2">
          <Input id={id} type="datetime-local" value={toLocalInput(value)} invalid={invalid} onChange={(event) => onChange(event.target.value ? new Date(event.target.value).toISOString() : null)} />
          {value ? <IconButton icon="close" label="Clear the date" onClick={() => onChange(null)} /> : null}
        </div>
      );
    case "date":
      return <Input id={id} type="date" value={String(value ?? "")} invalid={invalid} onChange={(event) => onChange(event.target.value)} className="max-w-52" />;
    case "slug":
      return (
        <Input
          id={id}
          value={String(value ?? "")}
          placeholder="made-from-the-title"
          invalid={invalid}
          spellCheck={false}
          autoCapitalize="none"
          onChange={(event) => onChange(event.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-{2,}/g, "-").replace(/^-/, ""))}
        />
      );
    case "image":
      return <ImageField value={(value as never) ?? null} onChange={onChange} />;
    case "gallery":
      return <GalleryField value={Array.isArray(value) ? (value as never) : []} onChange={onChange} max={field.maxItems} whole={field.uncropped} />;
    case "richtext":
      return <RichTextEditor value={value as never} onChange={onChange} invalid={invalid} />;
    default: {
      const offered = field.suggest ? (lists[suggestKey(field.name)] ?? []) : [];
      return (
        <>
          <Input id={id} list={offered.length ? `${id}-list` : undefined} value={String(value ?? "")} placeholder={field.placeholder} invalid={invalid} onChange={(event) => onChange(event.target.value)} />
          {offered.length ? (
            <datalist id={`${id}-list`}>
              {offered.map((option) => (
                <option key={option.value} value={option.value} />
              ))}
            </datalist>
          ) : null}
        </>
      );
    }
  }
}

function FormField({ field, values, errors, lists, onChange }: { field: FieldDef; values: Row; errors: Record<string, string>; lists: Record<string, Option[]>; onChange: (name: string, value: unknown) => void }) {
  const id = `field-${field.name}-${field.type}`;
  const value = values[field.name];
  const error = errors[field.name];
  if (field.type === "switch") {
    return (
      <div>
        <Switch id={id} checked={Boolean(value)} onChange={(next) => onChange(field.name, next)} label={field.label} description={field.description} />
        {error ? (
          <p role="alert" className="mt-1.5 text-[0.8rem] font-medium text-alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }
  const length = typeof value === "string" ? value.length : 0;
  return (
    <Field label={field.label} htmlFor={id} hint={field.hint} error={error} required={field.required} count={field.max ? { value: length, max: field.max } : undefined}>
      <Control field={field} id={id} value={value} error={error} values={values} lists={lists} onChange={(next) => onChange(field.name, next)} />
    </Field>
  );
}

/* ------------------------------------------------------------------ editor */

/**
 * The add / edit screen of one kind of content.
 *
 * A form belongs to one item. The screen itself outlives that: moving from one
 * item to another, or from an item to "Add", only changes the address, and a
 * screen that was left a moment ago is kept in the page, hidden, and shown again
 * as it was. So the form inside is started afresh whenever the item changes, and
 * again after a new item has been saved. Otherwise "Add" would open with the
 * last item's fields still in it.
 */
export function ResourceEditor({ resource }: { resource: ResourceKey }) {
  const id = useSearchParams().get("id");
  const [round, setRound] = useState(0);
  return <EditorForm key={`${resource}:${id ?? "new"}:${round}`} resource={resource} id={id} onCreated={() => setRound((value) => value + 1)} />;
}

function EditorForm({ resource, id, onCreated }: { resource: ResourceKey; id: string | null; onCreated: () => void }) {
  const config: ResourceConfig = RESOURCES[resource];
  const router = useRouter();
  const feedback = useFeedback();
  const categories = useOptionLists(usesCategories(config));
  const suggested = config.sections.flatMap((section) => section.fields).find((field) => field.suggest)?.name ?? "";
  const suggestions = useSuggestions(config.key, suggested, Boolean(suggested));
  const lists = useMemo(() => (suggested ? { ...categories, [suggestKey(suggested)]: suggestions } : categories), [categories, suggested, suggestions]);

  const [values, setValues] = useState<Row | null>(id ? null : { ...config.defaults });
  const [saved, setSaved] = useState<string>(id ? "" : JSON.stringify(config.defaults));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  // its own id: a screen left a moment ago can still be in the page, hidden, with a form of its own
  const formId = useId();

  useEffect(() => {
    if (!id) return;
    let active = true;
    api
      .get<Row>(`/api/admin/${config.key}/${id}`)
      .then((result) => {
        if (!active) return;
        setValues(result.data);
        setSaved(JSON.stringify(result.data));
      })
      .catch((failure) => active && setLoadError(messageOf(failure)));
    return () => {
      active = false;
    };
  }, [config.key, id]);

  const dirty = useMemo(() => values !== null && JSON.stringify(values) !== saved, [values, saved]);

  // leaving with unsaved changes asks first
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const change = useCallback((name: string, value: unknown) => {
    setValues((current) => (current ? { ...current, [name]: value } : current));
    setErrors((current) => (current[name] ? { ...current, [name]: "" } : current));
  }, []);

  /** Only the fields this form shows are sent; the server decides the rest. */
  function payload(source: Row): Row {
    const body: Row = {};
    for (const section of config.sections) for (const field of section.fields) body[field.name] = source[field.name];
    return body;
  }

  async function save(event?: FormEvent, extra: Row = {}) {
    event?.preventDefault();
    if (!values) return;
    setSaving(true);
    setErrors({});
    const next = { ...values, ...extra };
    try {
      const result = id ? await api.patch<Row>(`/api/admin/${config.key}/${id}`, payload(next)) : await api.post<Row>(`/api/admin/${config.key}`, payload(next));
      // A saved form has nothing more to ask: back to the list it came from, where the item now shows.
      setValues(result.data);
      setSaved(JSON.stringify(result.data));
      feedback.success(result.data.status === "published" ? "Saved. The website is up to date." : config.hasStatus ? "Saved as a draft." : "Saved.");
      router.push(config.path);
      // the "Add" form starts afresh, so the next item does not open with this one's fields in it
      if (!id) onCreated();
    } catch (failure) {
      if (failure instanceof ApiError && Object.keys(failure.fields).length) {
        setErrors(failure.fields);
        // bring the first problem into view
        window.setTimeout(() => form.current?.querySelector('[aria-invalid="true"], [role="alert"]')?.scrollIntoView({ block: "center", behavior: "smooth" }), 50);
      }
      feedback.error(messageOf(failure));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!id || !values) return;
    const confirmed = await feedback.confirm({ title: `Delete this ${config.singular}?`, body: "It will be removed from the website and cannot be brought back.", confirmLabel: "Delete", danger: true });
    if (!confirmed) return;
    try {
      await api.delete(`/api/admin/${config.key}/${id}`);
      feedback.success(`The ${config.singular} was deleted.`);
      setSaved(JSON.stringify(values));
      router.replace(config.path);
    } catch (failure) {
      feedback.error(messageOf(failure));
    }
  }

  const crumbs = [{ label: config.plural, href: config.path }, { label: id ? "Edit" : "Add" }];

  if (loadError) {
    return (
      <>
        <PageHeader title={`Edit ${config.singular}`} crumbs={crumbs} />
        <Notice tone="error" action={<Button size="sm" href={config.path}>Back to the list</Button>}>
          {loadError}
        </Notice>
      </>
    );
  }
  if (!values) {
    return (
      <>
        <PageHeader title={`Edit ${config.singular}`} crumbs={crumbs} />
        <Loading />
      </>
    );
  }

  const published = values.status === "published";
  const site = id ? config.publicUrl?.(values) : null;
  const main = config.sections.filter((section) => !section.aside);
  const aside = config.sections.filter((section) => section.aside);
  const name = String(values[config.titleField] ?? "").trim();

  const renderSection = (section: (typeof config.sections)[number]) => (
    <CardSection key={section.title} title={section.title} description={section.description}>
      <div className="space-y-5">
        {section.notice}
        {section.fields
          .filter((field) => !field.showIf || field.showIf(values))
          .map((field) => (
            <FormField key={`${field.name}-${field.type}-${field.label}`} field={field} values={values} errors={errors} lists={lists} onChange={change} />
          ))}
      </div>
    </CardSection>
  );

  return (
    <form ref={form} id={formId} onSubmit={save} noValidate>
      <PageHeader
        title={id ? name || `Edit ${config.singular}` : `Add ${config.singular}`}
        crumbs={crumbs}
        actions={
          <>
            {config.hasStatus ? <StatusBadge row={values} /> : null}
            {site && published && !dirty ? (
              <Button href={site} external icon="external">
                View on website
              </Button>
            ) : null}
          </>
        }
      />
      <ActionBar dirty={dirty} saving={saving} unsaved={!id}>
        {config.hasStatus && !published ? (
          <Button disabled={saving} onClick={() => save(undefined, { status: "published" })}>
            Save and publish
          </Button>
        ) : null}
        <Button type="submit" form={formId} variant="primary" icon="check" loading={saving}>
          {id ? "Save changes" : config.hasStatus && !published ? "Save draft" : "Save"}
        </Button>
      </ActionBar>

      {errors._ ? (
        <div className="mb-5">
          <Notice tone="error">{errors._}</Notice>
        </div>
      ) : null}

      <div className={cn("grid items-start gap-6", aside.length ? "lg:grid-cols-[minmax(0,1fr)_22rem]" : "max-w-3xl")}>
        <div className="min-w-0 space-y-6">{main.map(renderSection)}</div>
        {aside.length ? <div className="min-w-0 space-y-6">{aside.map(renderSection)}</div> : null}
      </div>

      {id ? (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-alert/20 bg-alert-soft/50 px-5 py-4">
          <div>
            <p className="text-[0.92rem] font-semibold text-ink">Delete this {config.singular}</p>
            <p className="mt-0.5 text-[0.84rem] text-ink-soft">It is removed from the website straight away. This cannot be undone.</p>
          </div>
          <Button variant="danger" icon="trash" onClick={remove}>
            Delete
          </Button>
        </div>
      ) : null}
    </form>
  );
}
