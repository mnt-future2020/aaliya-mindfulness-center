"use client";

/**
 * The admin home screen and the enquiries screens.
 * Every number here is counted from the database when the screen opens.
 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { api, messageOf } from "./api";
import { Icon, type IconName } from "./icons";
import { Badge, Button, Card, CardSection, EmptyState, Field, IconButton, Input, Loading, Notice, PageHeader, Pagination, Select, Textarea, formatDate, formatDateTime, useFeedback } from "./ui";

/* ------------------------------------------------------------------ dashboard */

type Dashboard = {
  counts: {
    postsPublished: number;
    postsDraft: number;
    postsScheduled: number;
    videos: number;
    galleryPhotos: number;
    portfolio: number;
    services: number;
    testimonials: number;
    enquiries: number;
    enquiriesNew: number;
    enquiriesOpen: number;
  };
  recentEnquiries: Array<{ id: string; name: string; subject: string; status: EnquiryStatus; createdAt: string }>;
  recentContent: Array<{ id: string; kind: "posts" | "videos" | "gallery" | "portfolio" | "services"; title: string; status: string; updatedAt: string }>;
  notices: {
    sampleContent: number;
    sampleTestimonials: number;
    previewMode: boolean;
    emailConfigured: boolean;
    emailNoRecipient: boolean;
    emailLastTestFailed: boolean;
    storage: "cloudinary" | "blob" | "local" | "unavailable";
    secretsReady: boolean;
  };
};

const KIND: Record<Dashboard["recentContent"][number]["kind"], { label: string; path: string; icon: IconName }> = {
  posts: { label: "Article", path: "/admin/blogs", icon: "article" },
  videos: { label: "Gallery video", path: "/admin/gallery/videos", icon: "video" },
  gallery: { label: "Gallery photo", path: "/admin/gallery/photos", icon: "gallery" },
  portfolio: { label: "Portfolio", path: "/admin/portfolio", icon: "portfolio" },
  services: { label: "Service", path: "/admin/services", icon: "services" },
};

function Stat({ label, value, detail, href, icon, highlight }: { label: string; value: number; detail?: string; href: string; icon: IconName; highlight?: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex flex-col rounded-2xl border p-5 transition-shadow hover:shadow-[0_14px_30px_-18px_rgb(5_58_37/0.45)]",
        highlight ? "border-emerald-700 bg-emerald-800 text-white" : "border-ink/8 bg-white text-ink",
      )}
    >
      <span className="flex items-center justify-between">
        <span className={cn("text-[0.84rem] font-medium", highlight ? "text-emerald-100" : "text-ink-soft")}>{label}</span>
        <span className={cn("grid size-9 place-items-center rounded-lg", highlight ? "bg-white/12 text-white" : "bg-emerald-50 text-emerald-700")}>
          <Icon name={icon} className="size-[1.15rem]" />
        </span>
      </span>
      <span className="mt-3 font-display text-[2rem] font-semibold leading-none tracking-[-0.02em] tabular-nums">{value}</span>
      <span className={cn("mt-2 min-h-[1.2em] text-[0.8rem]", highlight ? "text-emerald-100/80" : "text-ink-mute")}>{detail}</span>
    </Link>
  );
}

export function DashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api
      .get<Dashboard>("/api/admin/dashboard")
      .then((result) => active && setData(result.data))
      .catch((failure) => active && setError(messageOf(failure)));
    return () => {
      active = false;
    };
  }, []);

  const today = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());

  if (error) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <Notice tone="error">{error}</Notice>
      </>
    );
  }
  if (!data) {
    return (
      <>
        <PageHeader title="Dashboard" description={today} />
        <Loading />
      </>
    );
  }

  const { counts, notices } = data;
  return (
    <>
      <PageHeader
        title="Dashboard"
        description={today}
        actions={
          <>
            <Button href="/admin/blogs/edit" icon="plus">
              New article
            </Button>
            <Button href="/admin/enquiries" variant="primary" icon="inbox">
              Enquiries
            </Button>
          </>
        }
      />

      {/* things worth knowing, each worked out from the real state of the site */}
      <div className="mb-6 space-y-3">
        {notices.storage === "unavailable" ? (
          <Notice tone="error" title="File storage is not connected">
            Pictures cannot be uploaded until the Cloudinary settings are added to the site&apos;s environment variables.
          </Notice>
        ) : null}
        {!notices.secretsReady ? (
          <Notice tone="error" title="APP_SECRET is not set">
            The email password cannot be stored until APP_SECRET is added to the site&apos;s environment variables.
          </Notice>
        ) : null}
        {!notices.emailConfigured ? (
          <Notice tone="warning" title="Email is not set up" action={<Button size="sm" href="/admin/email">Set up email</Button>}>
            Enquiries are saved here, but no notification email is sent until the SMTP details are entered.
          </Notice>
        ) : notices.emailLastTestFailed ? (
          <Notice tone="warning" title="The last email test failed" action={<Button size="sm" href="/admin/email">Check email</Button>}>
            Enquiry notifications may not be arriving.
          </Notice>
        ) : notices.emailNoRecipient ? (
          <Notice tone="warning" title="Enquiry emails have nowhere to go" action={<Button size="sm" href="/admin/email">Add an address</Button>}>
            Enquiries are saved here, but no notification email is sent until an address is entered in Email settings.
          </Notice>
        ) : null}
        {notices.sampleContent + notices.sampleTestimonials > 0 ? (
          <Notice tone="info" title="Sample content is on the website">
            {notices.sampleContent > 0 ? `${notices.sampleContent} sample articles, gallery photos and videos, and portfolio entries` : ""}
            {notices.sampleContent > 0 && notices.sampleTestimonials > 0 ? " and " : ""}
            {notices.sampleTestimonials > 0 ? `${notices.sampleTestimonials} sample testimonials` : ""} are published as stand-ins. Replace or unpublish them before launch
            {notices.previewMode ? "; while preview mode is on they carry a \"Sample\" mark." : ". Preview mode is off, so they are shown without a \"Sample\" mark."}
          </Notice>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="New enquiries" value={counts.enquiriesNew} detail={`${counts.enquiriesOpen} in progress · ${counts.enquiries} in total`} href="/admin/enquiries?status=new" icon="inbox" highlight={counts.enquiriesNew > 0} />
        <Stat
          label="Published articles"
          value={counts.postsPublished}
          detail={[counts.postsDraft ? `${counts.postsDraft} draft${counts.postsDraft === 1 ? "" : "s"}` : "", counts.postsScheduled ? `${counts.postsScheduled} scheduled` : ""].filter(Boolean).join(" · ")}
          href="/admin/blogs"
          icon="article"
        />
        <Stat
          label="Gallery"
          value={counts.galleryPhotos + counts.videos}
          detail={`${counts.galleryPhotos} photo${counts.galleryPhotos === 1 ? "" : "s"} · ${counts.videos} video${counts.videos === 1 ? "" : "s"} published`}
          href="/admin/gallery/photos"
          icon="gallery"
        />
        <Stat label="Portfolio entries" value={counts.portfolio} detail="Published" href="/admin/portfolio" icon="portfolio" />
        <Stat label="Active services" value={counts.services} detail="Published and active" href="/admin/services" icon="services" />
        <Stat label="Testimonials" value={counts.testimonials} detail="Published" href="/admin/testimonials" icon="quote" />
        <Stat label="All enquiries" value={counts.enquiries} detail="Since the website went live" href="/admin/enquiries" icon="mail" />
        <Link href="/admin/media" className="flex flex-col justify-center rounded-2xl border border-dashed border-ink/15 bg-white/60 p-5 text-ink-soft transition-colors hover:border-emerald-600 hover:text-emerald-800">
          <Icon name="image" className="size-6" />
          <span className="mt-3 font-display text-[1.02rem] font-semibold">Media library</span>
          <span className="mt-1 text-[0.8rem]">Upload and manage pictures</span>
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between border-b border-ink/8 px-5 py-4">
            <h2 className="font-display text-[1.02rem] font-semibold">Recent enquiries</h2>
            <Link href="/admin/enquiries" className="text-[0.84rem] font-medium text-emerald-700 hover:text-emerald-800">
              View all
            </Link>
          </div>
          {data.recentEnquiries.length === 0 ? (
            <EmptyState icon="inbox" title="No enquiries yet" body="When a visitor sends the appointment form, it appears here." />
          ) : (
            <ul>
              {data.recentEnquiries.map((enquiry) => (
                <li key={enquiry.id} className="border-b border-ink/6 last:border-b-0">
                  <Link href={`/admin/enquiries/view?id=${enquiry.id}`} className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-emerald-50/50">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.92rem] font-medium text-ink">{enquiry.name}</span>
                      <span className="mt-0.5 block truncate text-[0.8rem] text-ink-mute">
                        {enquiry.subject || "General enquiry"} · {formatDateTime(enquiry.createdAt)}
                      </span>
                    </span>
                    <EnquiryBadge status={enquiry.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="border-b border-ink/8 px-5 py-4">
            <h2 className="font-display text-[1.02rem] font-semibold">Recently updated content</h2>
          </div>
          {data.recentContent.length === 0 ? (
            <EmptyState icon="article" title="Nothing yet" body="Content you add or edit appears here." />
          ) : (
            <ul>
              {data.recentContent.map((item) => (
                <li key={`${item.kind}-${item.id}`} className="border-b border-ink/6 last:border-b-0">
                  <Link href={`${KIND[item.kind].path}/edit?id=${item.id}`} className="flex items-center gap-3.5 px-5 py-3.5 transition-colors hover:bg-emerald-50/50">
                    <span className="grid size-9 flex-none place-items-center rounded-lg bg-emerald-50 text-emerald-700">
                      <Icon name={KIND[item.kind].icon} className="size-[1.1rem]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.92rem] font-medium text-ink">{item.title}</span>
                      <span className="mt-0.5 block text-[0.8rem] text-ink-mute">
                        {KIND[item.kind].label} · updated {formatDate(item.updatedAt)}
                      </span>
                    </span>
                    <Badge tone={item.status === "published" ? "green" : "grey"}>{item.status === "published" ? "Published" : "Draft"}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ enquiries */

type EnquiryStatus = "new" | "contacted" | "in_progress" | "resolved";

type Enquiry = {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  preferredDate: string;
  message: string;
  consent: boolean;
  status: EnquiryStatus;
  notes: string;
  emailStatus: "pending" | "sent" | "failed" | "not_configured";
  createdAt: string;
  updatedAt: string;
};

const STATUSES: Array<{ value: EnquiryStatus; label: string; tone: "green" | "grey" | "amber" | "blue" }> = [
  { value: "new", label: "New", tone: "amber" },
  { value: "contacted", label: "Contacted", tone: "blue" },
  { value: "in_progress", label: "In progress", tone: "blue" },
  { value: "resolved", label: "Resolved", tone: "green" },
];

export function EnquiryBadge({ status }: { status: EnquiryStatus }) {
  const item = STATUSES.find((entry) => entry.value === status) ?? STATUSES[0];
  return <Badge tone={item.tone}>{item.label}</Badge>;
}

const announce = () => window.dispatchEvent(new Event("amc:enquiries-changed"));

export function EnquiriesPage() {
  const params = useSearchParams();
  const feedback = useFeedback();
  const [rows, setRows] = useState<Enquiry[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const query = new URLSearchParams({ page: String(page), pageSize: "20" });
      if (search.trim()) query.set("q", search.trim());
      if (status) query.set("status", status);
      if (from) query.set("from", from);
      if (to) query.set("to", to);
      api
        .get<Enquiry[]>(`/api/admin/enquiries?${query}`, controller.signal)
        .then((result) => {
          const count = Number(result.meta.total ?? 0);
          // the last enquiry on the last page was deleted: step back to the page that is now last
          if (!result.data.length && count > 0 && page > 1) {
            setPage(Math.ceil(count / 20));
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
  }, [page, search, status, from, to, version]);

  const filtered = Boolean(search.trim() || status || from || to);

  async function remove(enquiry: Enquiry) {
    if (!(await feedback.confirm({ title: "Delete this enquiry?", body: `The enquiry from ${enquiry.name} and your notes on it will be removed for good.`, confirmLabel: "Delete", danger: true }))) return;
    try {
      await api.delete(`/api/admin/enquiries/${enquiry.id}`);
      feedback.success("Enquiry deleted.");
      setVersion((value) => value + 1);
      announce();
    } catch (failure) {
      feedback.error(messageOf(failure));
    }
  }

  return (
    <>
      <PageHeader title="Enquiries" description="Requests sent through the website's appointment form. They are private: only signed-in administrators can see them." crumbs={[{ label: "Enquiries" }]} />
      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-ink/8 px-5 py-3.5">
          <Input
            type="search"
            placeholder="Search by name, phone, email or message"
            aria-label="Search enquiries"
            value={search}
            onChange={(event) => {
              setPage(1);
              setSearch(event.target.value);
            }}
            className="h-9 w-full sm:w-80"
          />
          <div className="w-full sm:w-44">
            <Select
              aria-label="Status"
              value={status}
              onChange={(event) => {
                setPage(1);
                setStatus(event.target.value);
              }}
              className="h-9"
            >
              <option value="">Status: all</option>
              {STATUSES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          </div>
          <label className="flex items-center gap-2 text-[0.84rem] text-ink-soft">
            From
            <Input type="date" value={from} max={to || undefined} onChange={(event) => (setPage(1), setFrom(event.target.value))} className="h-9 w-40" />
          </label>
          <label className="flex items-center gap-2 text-[0.84rem] text-ink-soft">
            To
            <Input type="date" value={to} min={from || undefined} onChange={(event) => (setPage(1), setTo(event.target.value))} className="h-9 w-40" />
          </label>
          {filtered ? (
            <Button
              size="sm"
              variant="ghost"
              icon="close"
              onClick={() => {
                setSearch("");
                setStatus("");
                setFrom("");
                setTo("");
                setPage(1);
              }}
            >
              Clear
            </Button>
          ) : null}
        </div>

        {error ? (
          <div className="p-5">
            <Notice tone="error">{error}</Notice>
          </div>
        ) : rows === null ? (
          <Loading />
        ) : rows.length === 0 ? (
          <EmptyState icon="inbox" title={filtered ? "No enquiries match" : "No enquiries yet"} body={filtered ? "Try a different search, or clear the filters." : "When a visitor sends the appointment form on the Contact page, it appears here."} />
        ) : (
          // relative: the hidden "Actions" label is positioned, and without this it sits outside the scroll box and widens the page on a phone
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[40rem] border-collapse text-left text-[0.9rem]">
              <thead>
                <tr className="border-b border-ink/8 text-[0.74rem] font-semibold uppercase tracking-[0.08em] text-ink-mute">
                  <th scope="col" className="py-3 pl-5 pr-4 font-semibold">From</th>
                  <th scope="col" className="hidden px-4 py-3 font-semibold md:table-cell">Contact</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Received</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="py-3 pl-4 pr-5">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((enquiry) => (
                  <tr key={enquiry.id} className="border-b border-ink/6 transition-colors last:border-b-0 hover:bg-emerald-50/40">
                    <td className="max-w-[22rem] py-3 pl-5 pr-4">
                      <Link href={`/admin/enquiries/view?id=${enquiry.id}`} className="block">
                        <span className={cn("block truncate text-ink", enquiry.status === "new" ? "font-semibold" : "font-medium")}>{enquiry.name}</span>
                        <span className="mt-0.5 block truncate text-[0.8rem] text-ink-mute">{enquiry.subject || "General enquiry"}</span>
                      </Link>
                    </td>
                    <td className="hidden px-4 py-3 text-ink-soft md:table-cell">
                      <span className="block">{enquiry.phone}</span>
                      {enquiry.email ? <span className="mt-0.5 block truncate text-[0.8rem] text-ink-mute">{enquiry.email}</span> : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink-soft">{formatDateTime(enquiry.createdAt)}</td>
                    <td className="px-4 py-3">
                      <EnquiryBadge status={enquiry.status} />
                    </td>
                    <td className="py-2.5 pl-4 pr-3">
                      <span className="flex items-center justify-end">
                        <Button size="sm" variant="ghost" href={`/admin/enquiries/view?id=${enquiry.id}`}>
                          Open
                        </Button>
                        <IconButton icon="trash" label={`Delete the enquiry from ${enquiry.name}`} tone="danger" onClick={() => remove(enquiry)} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} pageSize={20} total={total} onPage={setPage} />
      </Card>
    </>
  );
}

export function EnquiryPage() {
  const router = useRouter();
  const id = useSearchParams().get("id");
  const feedback = useFeedback();
  const [enquiry, setEnquiry] = useState<Enquiry | null>(null);
  const [status, setStatus] = useState<EnquiryStatus>("new");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState(id ? "" : "No enquiry was chosen.");
  const [saving, setSaving] = useState(false);

  const apply = useCallback((value: Enquiry) => {
    setEnquiry(value);
    setStatus(value.status);
    setNotes(value.notes);
  }, []);

  useEffect(() => {
    if (!id) return;
    let active = true;
    api
      .get<Enquiry>(`/api/admin/enquiries/${id}`)
      .then((result) => active && apply(result.data))
      .catch((failure) => active && setError(messageOf(failure)));
    return () => {
      active = false;
    };
  }, [id, apply]);

  const crumbs = [{ label: "Enquiries", href: "/admin/enquiries" }, { label: enquiry?.name ?? "Enquiry" }];

  async function save(next?: EnquiryStatus) {
    if (!enquiry) return;
    setSaving(true);
    try {
      const result = await api.patch<Enquiry>(`/api/admin/enquiries/${enquiry.id}`, { status: next ?? status, notes });
      apply(result.data);
      feedback.success("Saved.");
      announce();
      // saved: back to the list of enquiries, as every other form goes back to its list
      router.push("/admin/enquiries");
    } catch (failure) {
      feedback.error(messageOf(failure));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!enquiry) return;
    if (!(await feedback.confirm({ title: "Delete this enquiry?", body: "The enquiry and your notes on it will be removed for good.", confirmLabel: "Delete", danger: true }))) return;
    try {
      await api.delete(`/api/admin/enquiries/${enquiry.id}`);
      feedback.success("Enquiry deleted.");
      announce();
      router.replace("/admin/enquiries");
    } catch (failure) {
      feedback.error(messageOf(failure));
    }
  }

  if (error) {
    return (
      <>
        <PageHeader title="Enquiry" crumbs={crumbs} />
        <Notice tone="error" action={<Button size="sm" href="/admin/enquiries">Back to enquiries</Button>}>
          {error}
        </Notice>
      </>
    );
  }
  if (!enquiry) {
    return (
      <>
        <PageHeader title="Enquiry" crumbs={crumbs} />
        <Loading />
      </>
    );
  }

  const changed = status !== enquiry.status || notes !== enquiry.notes;
  const emailNote = {
    sent: { tone: "green" as const, text: "Notification email sent" },
    failed: { tone: "red" as const, text: "Notification email failed" },
    not_configured: { tone: "grey" as const, text: "No notification email (email is not set up)" },
    pending: { tone: "grey" as const, text: "Notification email pending" },
  }[enquiry.emailStatus];

  return (
    <>
      <PageHeader
        title={enquiry.name}
        description={`Received ${formatDateTime(enquiry.createdAt)}`}
        crumbs={crumbs}
        actions={
          <>
            <EnquiryBadge status={enquiry.status} />
            <Button href={`tel:${enquiry.phone.replace(/[^\d+]/g, "")}`} external icon="phone">
              Call
            </Button>
            {enquiry.email ? (
              <Button href={`mailto:${enquiry.email}`} external icon="mail">
                Email
              </Button>
            ) : null}
          </>
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <CardSection title="Message">
            <p className="whitespace-pre-wrap text-[0.98rem] leading-relaxed text-ink">{enquiry.message}</p>
          </CardSection>
          <CardSection title="Details">
            <dl className="grid gap-x-8 gap-y-4 text-[0.92rem] sm:grid-cols-2">
              {(
                [
                  ["Name", enquiry.name],
                  ["Phone", enquiry.phone],
                  ["Email", enquiry.email || "Not given"],
                  ["Asked about", enquiry.subject || "Not sure yet"],
                  ["Preferred date", enquiry.preferredDate ? formatDate(enquiry.preferredDate) : "Not given"],
                  ["Agreed to be contacted", enquiry.consent ? "Yes" : "No"],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[0.78rem] font-semibold uppercase tracking-[0.08em] text-ink-mute">{label}</dt>
                  <dd className="mt-1 break-words text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-5 border-t border-ink/8 pt-4">
              <Badge tone={emailNote.tone}>{emailNote.text}</Badge>
            </div>
          </CardSection>
        </div>

        <div className="space-y-6">
          <CardSection title="Handling" description="For your own use. Visitors never see the status or your notes.">
            <div className="space-y-5">
              <Field label="Status" htmlFor="enquiry-status">
                <Select id="enquiry-status" value={status} onChange={(event) => setStatus(event.target.value as EnquiryStatus)}>
                  {STATUSES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Internal notes" htmlFor="enquiry-notes" hint="For example when you called and what was agreed.">
                <Textarea id="enquiry-notes" rows={6} value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={5000} />
              </Field>
              <div className="flex flex-wrap gap-2.5">
                <Button variant="primary" icon="check" loading={saving} disabled={!changed} onClick={() => save()}>
                  Save
                </Button>
                {enquiry.status !== "resolved" ? (
                  <Button disabled={saving} onClick={() => save("resolved")}>
                    Mark as resolved
                  </Button>
                ) : null}
              </div>
            </div>
          </CardSection>
          <div className="rounded-2xl border border-alert/20 bg-alert-soft/50 px-5 py-4">
            <p className="text-[0.92rem] font-semibold text-ink">Delete this enquiry</p>
            <p className="mt-0.5 text-[0.84rem] text-ink-soft">Remove it once it no longer needs to be kept.</p>
            <Button variant="danger" icon="trash" className="mt-3" onClick={remove}>
              Delete
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
