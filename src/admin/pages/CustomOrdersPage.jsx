/*
  CUSTOM ORDERS — what customers send from the custom-order form on the
  Contact page. Lara reads each request, then marks it:
    New -> Contacted (she has replied) -> Closed (done or dropped)
*/
import { useEffect, useState } from "react";
import { getCustomOrders, sendCustomOrderUpdate, updateCustomOrderStatus } from "../../api";
import { useAdmin } from "../AdminData";
import { Btn, Card, CardHead, useToast } from "../ui";
import Select from "../../components/Select";

const STATUSES = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "closed", label: "Closed" },
];

// shown at /admin?demo so you can preview the page without real requests
const DEMO_ROWS = [
  {
    _id: "demo1",
    customerEmail: "ada@example.com",
    garmentType: "Two-piece",
    sizeChoice: "Custom",
    customMeasurements: { size: "M", bust: "36", waist: "28", hip: "40" },
    colorNote: "Deep green with gold trim",
    customDetails: "Beach holiday in December, would like a matching cover-up.",
    photoUrls: [],
    status: "new",
    updates: [],
    createdAt: new Date().toISOString(),
  },
];

/* ---------- SEND UPDATE (email the customer from this page) ----------
   TIP — HOW THE READY-MADE MESSAGES WORK
   Each template below is only a starting point: picking one fills the subject and message
   boxes, and Lara can change every word before sending. Anything written in [square
   brackets] is a gap she must fill in (the Send button stays off until she has).
   To add or reword a template, edit this list — `piece` is the garment the customer asked
   for, e.g. "two-piece".  Replies from the customer go to Lara's own email. */
const PLACEHOLDER = /\[[^\]\n]+\]/;

const UPDATE_TEMPLATES = [
  {
    id: "started",
    label: "We've started your piece",
    subject: (piece) => `We've started your custom ${piece}`,
    message: (piece) =>
      `Hi,\n\nGood news! I've started crocheting your custom ${piece}.\n\nI'll send you another update as soon as it's ready. If you have any questions in the meantime, just reply to this email.\n\nLara`,
  },
  {
    id: "question",
    label: "I have a question",
    subject: () => "A quick question about your custom order",
    message: () =>
      `Hi,\n\nThank you for your custom order request. Before I start, I have a quick question:\n\n[type your question here]\n\nJust reply to this email with your answer.\n\nLara`,
  },
  {
    id: "quote",
    label: "Price and timeline",
    subject: (piece) => `Your custom ${piece}: price and timeline`,
    message: (piece) =>
      `Hi,\n\nThank you for your custom order request. Here are the details for your ${piece}:\n\nPrice: ₦[amount]\nTime to make: [number] days\n\n[how to pay and what happens next]\n\nReply to this email if you'd like to go ahead, or if you'd like to change anything.\n\nLara`,
  },
  {
    id: "ready",
    label: "It's ready",
    subject: (piece) => `Your custom ${piece} is ready`,
    message: (piece) =>
      `Hi,\n\nYour custom ${piece} is finished and ready!\n\nPlease reply to this email to confirm your delivery address and phone number so I can arrange delivery.\n\nLara`,
  },
  {
    id: "shipped",
    label: "It's on its way",
    subject: (piece) => `Your custom ${piece} is on its way`,
    message: (piece) =>
      `Hi,\n\nYour custom ${piece} is on its way to you.\n\nCourier / tracking details: [courier name and tracking number]\nExpected delivery: [date or number of days]\n\nThank you so much for ordering from Lara's Crochet. I'd love to see it on you!\n\nLara`,
  },
  {
    id: "blank",
    label: "Write my own",
    subject: () => "An update on your custom order",
    message: () => "Hi,\n\n\n\nLara",
  },
];

const pieceName = (request) => (request.garmentType || "piece").toLowerCase();

const field =
  "w-full rounded-md border border-[#e1e4e8] bg-[var(--a-bg)] px-3 text-[15px] text-[var(--a-ink)] outline-none focus:border-[var(--a-maroon)]";

function UpdatePanel({ request, demo, onSent, onClose, showToast }) {
  const piece = pieceName(request);
  const [templateId, setTemplateId] = useState("started");
  const [subject, setSubject] = useState(UPDATE_TEMPLATES[0].subject(piece));
  const [message, setMessage] = useState(UPDATE_TEMPLATES[0].message(piece));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const current = UPDATE_TEMPLATES.find((t) => t.id === templateId);
  const edited = subject !== current.subject(piece) || message !== current.message(piece);
  const hasGaps = PLACEHOLDER.test(subject) || PLACEHOLDER.test(message);
  const canSend = subject.trim() && message.trim() && !hasGaps && !sending;

  function pickTemplate(id) {
    if (id === templateId) return;
    if (edited && !window.confirm("Replace what you've written with this ready-made message?")) return;
    const next = UPDATE_TEMPLATES.find((t) => t.id === id);
    setTemplateId(id);
    setSubject(next.subject(piece));
    setMessage(next.message(piece));
    setError("");
  }

  async function send() {
    setSending(true);
    setError("");
    try {
      let updated;
      if (demo) {
        updated = {
          ...request,
          status: request.status === "new" ? "contacted" : request.status,
          updates: [...(request.updates || []), { subject: subject.trim(), message: message.trim(), sentAt: new Date().toISOString() }],
        };
      } else {
        updated = await sendCustomOrderUpdate(request._id, { subject: subject.trim(), message: message.trim() });
      }
      onSent(updated);
      showToast(demo ? "Sample data, nothing was really sent in demo mode." : `Update sent to ${request.customerEmail}.`);
    } catch (err) {
      setError(err.message === "SESSION_EXPIRED" ? "Please sign in again." : err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mt-5 rounded-md border border-[#e1e4e8] p-4 sm:p-5">
      <p className="text-[16px] font-bold text-[var(--a-ink)]">Send an update to {request.customerEmail}</p>

      <label className="mt-4 block text-[13px] font-bold text-[var(--a-muted)]">
        Start from a ready-made message
        <Select value={templateId} onChange={(e) => pickTemplate(e.target.value)} className={`${select} mt-1 block w-full sm:w-72`}>
          {UPDATE_TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </Select>
      </label>

      <label className="mt-4 block text-[13px] font-bold text-[var(--a-muted)]">
        Subject
        <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={150} className={`${field} mt-1 h-10`} />
      </label>

      <label className="mt-4 block text-[13px] font-bold text-[var(--a-muted)]">
        Message
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={5000}
          rows={10}
          className={`${field} mt-1 min-h-[220px] resize-y py-2 leading-6`}
        />
      </label>

      {hasGaps && (
        <p role="alert" className="mt-3 rounded-md bg-[#fffbeb] px-3 py-2 text-[14px] text-[#92400e]">
          Replace the parts in [square brackets] with your own details, then you can send.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-md bg-[#fff1f2] px-3 py-2 text-[14px] text-[var(--a-red)]">
          {error}
        </p>
      )}

      <p className="mt-3 text-[13px] leading-5 text-[var(--a-muted)]">
        It is sent from the website in Lara&apos;s Crochet&apos;s look, and the customer&apos;s reply comes to your own email. Each
        update uses 1 of the 100 emails the website can send per day.
      </p>

      <div className="mt-4 flex flex-wrap gap-3">
        <Btn className="h-11 rounded-md px-6" disabled={!canSend} onClick={send}>
          {sending ? "Sending…" : "Send update"}
        </Btn>
        <Btn variant="outline" className="h-11 rounded-md px-6" disabled={sending} onClick={onClose}>
          Cancel
        </Btn>
      </div>
    </div>
  );
}

// TIP: to change how the dropdown or filter buttons look, edit this one
// class string (h-10 = height, rounded-md = corners, px-3 = side padding).
const select =
  "h-10 rounded-md border border-[#e1e4e8] bg-[var(--a-bg)] px-3 text-[15px] text-[var(--a-ink)] outline-none focus:border-[var(--a-maroon)]";

const fmtDate = (iso) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function Field({ label, children }) {
  if (!children) return null;
  return (
    <div>
      <p className="text-[13px] font-bold text-[var(--a-muted)]">{label}</p>
      <p className="text-[15px] leading-6 text-[var(--a-ink)]">{children}</p>
    </div>
  );
}

export default function CustomOrdersPage() {
  const { demo } = useAdmin();
  const [showToast, toastNode] = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState("all");
  const [openId, setOpenId] = useState(null); // which request's "Send update" panel is open

  useEffect(() => {
    if (demo) {
      setRows(DEMO_ROWS);
      setLoading(false);
      return;
    }
    let cancelled = false;
    getCustomOrders()
      .then((list) => !cancelled && setRows(list))
      .catch((err) => {
        if (!cancelled) setLoadError(err.message === "SESSION_EXPIRED" ? "Please sign in again." : err.message);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [demo]);

  async function changeStatus(id, status) {
    if (demo) {
      setRows((r) => r.map((x) => (x._id === id ? { ...x, status } : x)));
      return showToast("Sample data, nothing is saved in demo mode.");
    }
    try {
      const updated = await updateCustomOrderStatus(id, status);
      setRows((r) => r.map((x) => (x._id === id ? updated : x)));
      showToast("Status updated.");
    } catch (err) {
      showToast(err.message === "SESSION_EXPIRED" ? "Please sign in again." : err.message, "error");
    }
  }

  function handleSent(updated) {
    setRows((r) => r.map((x) => (x._id === updated._id ? updated : x)));
    setOpenId(null);
  }

  if (loading) return <p className="py-24 text-center text-[16px] text-[var(--a-muted)]">Loading custom orders…</p>;
  if (loadError) {
    return (
      <p role="alert" className="rounded-md bg-[#fff1f2] px-4 py-3 text-[14px] text-[var(--a-red)]">
        {loadError}
      </p>
    );
  }

  const shown = filter === "all" ? rows : rows.filter((r) => r.status === filter);
  const count = (value) => rows.filter((r) => r.status === value).length;

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <CardHead title="Custom orders" />
        <p className="mt-2 text-[14px] leading-5 text-[var(--a-muted)]">
          Requests customers send from the custom-order form. Use <strong>Send update</strong> to email a customer from
          here (or click their email to reply from your own mail), then set the status so you can see what still needs an
          answer.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {[{ value: "all", label: `All (${rows.length})` }, ...STATUSES.map((s) => ({ value: s.value, label: `${s.label} (${count(s.value)})` }))].map(
            (f) =>
              filter === f.value ? (
                <Btn key={f.value} className="h-10 rounded-md px-4" onClick={() => setFilter(f.value)}>
                  {f.label}
                </Btn>
              ) : (
                <Btn key={f.value} variant="outline" className="h-10 rounded-md px-4" onClick={() => setFilter(f.value)}>
                  {f.label}
                </Btn>
              )
          )}
        </div>
      </Card>

      {shown.length === 0 && (
        <p className="py-12 text-center text-[16px] text-[var(--a-muted)]">No custom orders here yet.</p>
      )}

      {shown.map((r) => {
        const m = r.customMeasurements || {};
        const measurements = [
          m.size && `Size ${m.size}`,
          m.bust && `Bust ${m.bust}`,
          m.waist && `Waist ${m.waist}`,
          m.hip && `Hip ${m.hip}`,
        ]
          .filter(Boolean)
          .join(" · ");

        return (
          <Card key={r._id} className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>                
                <a href={`mailto:${r.customerEmail}`}
                  className="text-[17px] font-bold text-[var(--a-maroon)] underline"
                >
                  {r.customerEmail}
                </a>
                <p className="text-[13px] text-[var(--a-muted)]">Sent {fmtDate(r.createdAt)}</p>
              </div>
              <label className="text-[13px] text-[var(--a-muted)]">
                Status
                <Select
                  value={r.status}
                  onChange={(e) => changeStatus(r._id, e.target.value)}
                  className={`${select} mt-1 block w-40`}
                >
                  {STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </Select>
              </label>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Piece">{r.garmentType}</Field>
              <Field label="Size">{r.sizeChoice}</Field>
              <Field label="Measurements">{measurements}</Field>
              <Field label="Colour">{r.colorNote}</Field>
            </div>
            <div className="mt-4">
              <Field label="Details">{r.customDetails}</Field>
            </div>

            {r.photoUrls?.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-3">
                {r.photoUrls.map((url) => (
                  <a key={url} href={url} target="_blank" rel="noreferrer" aria-label="Open photo full size">
                    <img src={url} alt="Customer reference" className="h-24 w-24 rounded-md object-cover" />
                  </a>
                ))}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Btn
                variant="outline"
                className="h-10 rounded-md px-5"
                onClick={() => setOpenId(openId === r._id ? null : r._id)}
                aria-expanded={openId === r._id}
              >
                {openId === r._id ? "Close" : "Send update"}
              </Btn>
              {r.updates?.length > 0 && (
                <span className="text-[13px] text-[var(--a-muted)]">
                  {r.updates.length} update{r.updates.length === 1 ? "" : "s"} sent
                </span>
              )}
            </div>

            {openId === r._id && (
              <UpdatePanel
                key={r._id}
                request={r}
                demo={demo}
                showToast={showToast}
                onSent={handleSent}
                onClose={() => setOpenId(null)}
              />
            )}

            {r.updates?.length > 0 && (
              <div className="mt-5 border-t border-[#e1e4e8] pt-4">
                <p className="text-[13px] font-bold text-[var(--a-muted)]">Updates sent to this customer</p>
                <ul className="mt-2 space-y-2">
                  {[...r.updates].reverse().map((u, i) => (
                    <li key={u._id || i} className="text-[14px] text-[var(--a-ink)]">
                      <details>
                        <summary className="cursor-pointer">
                          <span className="font-bold">{u.subject}</span>
                          <span className="text-[var(--a-muted)]"> · {fmtDate(u.sentAt)}</span>
                        </summary>
                        <p className="mt-2 whitespace-pre-wrap rounded-md bg-[var(--a-bg)] p-3 leading-6">{u.message}</p>
                      </details>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        );
      })}
      {toastNode}
    </div>
  );
}