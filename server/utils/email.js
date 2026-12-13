import { Resend } from "resend";

// TIP: Resend's client is created once here, reading the API key
// from .env — same pattern as every other third-party client in this
// project (Cloudinary, Paystack all work the same way).
const resend = new Resend(process.env.RESEND_API_KEY);

// TIP: anything a customer typed (their email, the "details" box, a product
// name…) must be escaped before it goes inside an HTML email, otherwise someone
// could type <script> or a fake link into the form and it would land in Lara's
// inbox as real HTML.
export function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const FROM = () => process.env.RESEND_FROM_EMAIL || "Lara's Crochet <onboarding@resend.dev>";

// TIP: where a customer's "Reply" goes. Customer-facing emails are sent from a
// no-reply-style address, so we point replies at Lara's own inbox
// (ADMIN_NOTIFY_EMAIL on Render). Without it, replies would go nowhere useful.
const REPLY_TO = () => process.env.ADMIN_NOTIFY_EMAIL || undefined;

// TIP: the public address of THIS server, used for the unsubscribe link.
// Set API_PUBLIC_URL on Render (e.g. https://laras-api.onrender.com). Render
// also provides RENDER_EXTERNAL_URL automatically, which is the fallback.
const apiBase = () =>
  (process.env.API_PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5000').replace(/\/$/, '');
const siteBase = () => (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim().replace(/\/$/, '');
export const unsubscribeUrl = (token) => `${apiBase()}/api/newsletter/unsubscribe/${token}`;

/* ============================================================
   EMAIL LOOK — one shared design for every email the site sends
   ------------------------------------------------------------
   TIP — HOW TO RESTYLE EVERY EMAIL AT ONCE
   All the colours live in BRAND just below, and every email is built from the
   same few pieces (layout, heading, paragraph, button, details table). Change a
   colour here and every email changes with it.

   Email is not like a web page: most mail apps ignore <style> blocks and
   modern CSS, so everything is built from tables with inline styles. That is
   deliberate — it is what makes the emails look right in Gmail, Outlook and
   phone mail apps. The logo is served from the website itself
   (public/email/logo.png), so the site must be live for it to show.
   ============================================================ */
const BRAND = {
  maroon: '#412B2D', // headings, buttons, top bar
  ink: '#404040', // body text
  muted: '#737373', // secondary text
  faint: '#8A7F7B', // footer text
  page: '#F5F2F0', // the soft background behind the white card
  card: '#FFFFFF',
  line: '#ECE6E3', // thin dividers
  soft: '#FAF6F4', // pale boxes (details, notes)
};
const FONT = "Helvetica, Arial, sans-serif";

const logoUrl = () => `${siteBase()}/email/logo.png`;

// Wraps the body of an email in the branded page: logo, white card, footer.
// `preheader` is the grey preview line mail apps show next to the subject.
function layout({ preheader = '', title = "Lara's Crochet", bodyHtml, footerHtml }) {
  const footer =
    footerHtml ??
    `Lara's Crochet · handmade, made to order<br/>
     <a href="${siteBase()}" style="color:${BRAND.faint};text-decoration:underline;">${escapeHtml(siteBase().replace(/^https?:\/\//, ''))}</a>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta name="color-scheme" content="light"/>
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:${BRAND.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${BRAND.page};">${escapeHtml(preheader)}${'&nbsp;&zwnj;'.repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BRAND.page};">
  <tr><td align="center" style="padding:28px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
      <tr><td align="center" style="padding:0 0 20px;">
        <a href="${siteBase()}" style="text-decoration:none;"><img src="${logoUrl()}" width="120" alt="Lara's Crochet" style="display:block;border:0;outline:none;height:auto;font-family:${FONT};font-size:20px;font-weight:bold;color:${BRAND.maroon};"/></a>
      </td></tr>
      <tr><td style="background:${BRAND.card};border-top:4px solid ${BRAND.maroon};border-radius:4px;padding:32px 28px;font-family:${FONT};font-size:16px;line-height:1.6;color:${BRAND.ink};">
        ${bodyHtml}
      </td></tr>
      <tr><td align="center" style="padding:22px 10px 0;font-family:${FONT};font-size:12px;line-height:1.7;color:${BRAND.faint};">
        ${footer}
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

const heading = (text) =>
  `<h1 style="margin:0 0 14px;font-family:${FONT};font-size:23px;line-height:1.3;font-weight:700;color:${BRAND.maroon};">${text}</h1>`;
const para = (html, { muted = false, small = false } = {}) =>
  `<p style="margin:0 0 16px;font-size:${small ? '13px' : '16px'};color:${muted ? BRAND.muted : BRAND.ink};">${html}</p>`;

// A button that survives Outlook (it is a table cell with a background colour, not a styled link).
const button = (label, url) => `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 8px;">
    <tr><td bgcolor="${BRAND.maroon}" style="border-radius:3px;">
      <a href="${escapeHtml(url)}" style="display:inline-block;padding:13px 30px;font-family:${FONT};font-size:14px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;color:#FFFFFF;text-decoration:none;">${escapeHtml(label)}</a>
    </td></tr>
  </table>`;

// Customer-written / Lara-written plain text -> tidy paragraphs, with web addresses turned into links.
// Everything is escaped FIRST, so nothing typed can become real HTML.
function richText(text = '') {
  const safe = escapeHtml(String(text).trim());
  const linked = safe.replace(/https?:\/\/[^\s<&]+(?:&amp;[^\s<&]+)*/g, (url) => {
    const clean = url.replace(/[.,;:!?)\]]+$/, '');
    const tail = url.slice(clean.length);
    return `<a href="${clean}" style="color:${BRAND.maroon};text-decoration:underline;">${clean}</a>${tail}`;
  });
  return linked
    .split(/\n{2,}/)
    .map((block) => `<p style="margin:0 0 16px;">${block.replace(/\n/g, '<br/>')}</p>`)
    .join('');
}

// Label / value rows in a pale box (used for the notification emails Lara receives).
const detailsBox = (rows) => {
  const body = rows
    .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
    .map(
      ([label, html]) => `
      <tr>
        <td valign="top" style="padding:7px 12px 7px 0;font-family:${FONT};font-size:13px;color:${BRAND.muted};white-space:nowrap;">${escapeHtml(label)}</td>
        <td valign="top" style="padding:7px 0;font-family:${FONT};font-size:15px;color:${BRAND.ink};">${html}</td>
      </tr>`
    )
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;background:${BRAND.soft};border-radius:4px;"><tr><td style="padding:10px 16px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${body}</table></td></tr></table>`;
};

const naira = (amount) => `₦${Number(amount || 0).toLocaleString('en-US')}`;

// "2 × Amber (Gold, M)" rows with a line total, plus delivery and total underneath.
function itemsTable(order) {
  const rows = (order.items || [])
    .map((item) => {
      const options = [item.color, item.size].filter(Boolean).map(escapeHtml).join(' · ');
      const qty = Number(item.quantity) || 1;
      return `
      <tr>
        <td style="padding:12px 0;border-bottom:1px solid ${BRAND.line};font-family:${FONT};font-size:15px;color:${BRAND.ink};">
          <strong>${escapeHtml(item.name)}</strong>${options ? `<br/><span style="font-size:13px;color:${BRAND.muted};">${options}</span>` : ''}
          <br/><span style="font-size:13px;color:${BRAND.muted};">Qty ${qty}</span>
        </td>
        <td align="right" valign="top" style="padding:12px 0;border-bottom:1px solid ${BRAND.line};font-family:${FONT};font-size:15px;color:${BRAND.ink};white-space:nowrap;">${naira((Number(item.price) || 0) * qty)}</td>
      </tr>`;
    })
    .join('');
  const method = order.shippingMethod === 'express' ? 'Express' : 'Standard';
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;">
    ${rows}
    <tr>
      <td style="padding:12px 0 4px;font-family:${FONT};font-size:14px;color:${BRAND.muted};">Delivery (${method})</td>
      <td align="right" style="padding:12px 0 4px;font-family:${FONT};font-size:14px;color:${BRAND.muted};">${naira(order.shippingFee)}</td>
    </tr>
    <tr>
      <td style="padding:6px 0;font-family:${FONT};font-size:17px;font-weight:700;color:${BRAND.maroon};">Total</td>
      <td align="right" style="padding:6px 0;font-family:${FONT};font-size:17px;font-weight:700;color:${BRAND.maroon};">${naira(order.totalAmount)}</td>
    </tr>
  </table>`;
}

/* ============================================================
   SIGN-IN CODE
   ============================================================ */
export async function sendOtpEmail(email, code) {
  // TIP: "from" must be an address on a domain you've verified with
  // Resend — see server/README.md for the exact setup steps. Until
  // that's done, Resend's own onboarding@resend.dev address works
  // for testing, but only sends to the email you signed up to Resend
  // with (a safety limit on unverified accounts).
  const { error } = await resend.emails.send({
    from: FROM(),
    to: email,
    subject: `Your Lara's Crochet code: ${code}`,
    html: layout({
      title: 'Your sign-in code',
      preheader: `Your sign-in code is ${code}. It expires in 10 minutes.`,
      bodyHtml: `
        ${heading('Your sign-in code')}
        ${para('Use this code to sign in to Lara’s Crochet:', { muted: true })}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;"><tr>
          <td align="center" style="background:${BRAND.soft};border-radius:4px;padding:20px 12px;font-family:${FONT};font-size:34px;font-weight:700;letter-spacing:10px;color:${BRAND.maroon};">${escapeHtml(code)}</td>
        </tr></table>
        ${para('This code expires in 10 minutes. If you didn’t ask for it, you can safely ignore this email.', { muted: true, small: true })}`,
      footerHtml: `Lara's Crochet · you received this because someone entered your email on our website.`,
    }),
  });

  if (error) {
    // TIP: throwing here (instead of silently swallowing the error)
    // means the /request-code route's try/catch — wherever it's
    // wired to respond with an error — actually surfaces the failure
    // to the frontend, rather than telling the user "code sent" when
    // it wasn't.
    console.error("Resend failed to send OTP email:", error);
    throw new Error("Could not send verification email");
  }
}

/* ============================================================
   EMAILS LARA RECEIVES (new custom order / new order / enquiry)
   ============================================================ */
export async function sendCustomOrderNotification(request) {
  const to = process.env.ADMIN_NOTIFY_EMAIL;
  if (!to) return console.warn('ADMIN_NOTIFY_EMAIL not set — skipping notification');

  const photos = request.photoUrls?.length
    ? request.photoUrls
        .map((url, i) => `<a href="${escapeHtml(url)}" style="color:${BRAND.maroon};">Photo ${i + 1}</a>`)
        .join(' &nbsp;·&nbsp; ')
    : 'No photos attached';
  const colour = [request.colorNote, request.colorSwatch && `(${request.colorSwatch})`].filter(Boolean).join(' ');

  const { error } = await resend.emails.send({
    from: FROM(),
    to,
    replyTo: request.customerEmail,
    subject: `Custom order request — ${request.customerEmail}`,
    html: layout({
      title: 'New custom order request',
      preheader: `${request.garmentType || 'A custom piece'} from ${request.customerEmail}`,
      bodyHtml: `
        ${heading('New custom order request')}
        ${detailsBox([
          ['From', escapeHtml(request.customerEmail)],
          ['Piece', escapeHtml(request.garmentType)],
          ['Size', escapeHtml(request.sizeChoice)],
          ['It should be', escapeHtml(request.otherFitDetails)],
          ['Colour', escapeHtml(colour)],
          ['Details', richText(request.customDetails || '')],
          ['Photos', photos],
        ])}
        ${para('Hit <strong>Reply</strong> to answer the customer directly, or use <strong>Send update</strong> on the Custom orders page in your dashboard.', { muted: true, small: true })}`,
      footerHtml: `Lara's Crochet dashboard notification`,
    }),
  });
  if (error) console.error('Custom-order notification email failed:', error);
}

export async function sendAdminOrderNotification(order) {
  const to = process.env.ADMIN_NOTIFY_EMAIL; // set this to her Gmail address
  if (!to) return console.warn('ADMIN_NOTIFY_EMAIL not set — skipping order notification');

  const ref = order.orderNumber || order.paystackReference;
  const { error } = await resend.emails.send({
    from: FROM(),
    to,
    subject: `New order ${ref} — ${naira(order.totalAmount)}`,
    html: layout({
      title: 'New order received',
      preheader: `${order.customerName} ordered — ${naira(order.totalAmount)}`,
      bodyHtml: `
        ${heading('New order received')}
        ${detailsBox([
          ['Order', `<strong>${escapeHtml(ref)}</strong>`],
          ['Customer', `${escapeHtml(order.customerName)}<br/><span style="font-size:13px;color:${BRAND.muted};">${escapeHtml(order.customerEmail)}</span>`],
          ['Ship to', escapeHtml(order.shippingAddress)],
        ])}
        ${itemsTable(order)}
        ${
          order.customerNote
            ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px;background:#FFF7ED;border:1px solid #FED7AA;border-radius:4px;"><tr><td style="padding:12px 16px;font-family:${FONT};font-size:15px;color:${BRAND.ink};"><strong>Note from the customer</strong><br/>${escapeHtml(order.customerNote).replace(/\n/g, '<br/>')}</td></tr></table>`
            : ''
        }`,
      footerHtml: `Lara's Crochet dashboard notification`,
    }),
  });
  if (error) console.error('Order-notification email failed:', error);
}

// Lara gets the enquiry; hitting "Reply" in Gmail answers the customer directly.
export async function sendEnquiryNotification(enquiry) {
  const to = process.env.ADMIN_NOTIFY_EMAIL;
  if (!to) return console.warn('ADMIN_NOTIFY_EMAIL not set — skipping enquiry notification');

  const m = enquiry.sizingMeasurements || {};
  const measurements = [m.size && `Size ${m.size}`, m.bust && `Bust ${m.bust}`, m.waist && `Waist ${m.waist}`, m.hip && `Hip ${m.hip}`]
    .filter(Boolean)
    .join(' · ');

  const { error } = await resend.emails.send({
    from: FROM(),
    to,
    replyTo: enquiry.customerEmail,
    subject: `Enquiry (${enquiry.topic}) — ${enquiry.customerEmail}`,
    html: layout({
      title: 'New enquiry',
      preheader: `${enquiry.topic} — ${enquiry.customerEmail}`,
      bodyHtml: `
        ${heading('New enquiry')}
        ${detailsBox([
          ['From', escapeHtml(enquiry.customerEmail)],
          ['Topic', escapeHtml(enquiry.topic)],
          ['Item', escapeHtml(enquiry.itemName)],
          ['Order', escapeHtml(enquiry.orderRef)],
          ['Measurements', escapeHtml(measurements)],
          ['Message', enquiry.message ? richText(enquiry.message) : ''],
        ])}
        ${para('Just hit <strong>Reply</strong> — it goes straight to the customer.', { muted: true, small: true })}`,
      footerHtml: `Lara's Crochet dashboard notification`,
    }),
  });
  if (error) console.error('Enquiry notification email failed:', error);
}

/* ============================================================
   EMAILS CUSTOMERS RECEIVE
   ============================================================ */
export async function sendOrderConfirmationEmail(order) {
  const ref = order.orderNumber || order.paystackReference;
  const { error } = await resend.emails.send({
    from: FROM(),
    to: order.customerEmail,
    replyTo: REPLY_TO(),
    subject: `Order confirmed — ${ref}`,
    html: layout({
      title: 'Order confirmed',
      preheader: `Thank you ${order.customerName} — your order ${ref} is confirmed.`,
      bodyHtml: `
        ${heading(`Thank you, ${escapeHtml(order.customerName)}!`)}
        ${para(`Your order <strong>${escapeHtml(ref)}</strong> is confirmed. Each piece is crocheted by hand just for you, and we will have it on its way as soon as it is ready.`)}
        ${itemsTable(order)}
        ${detailsBox([['Shipping to', escapeHtml(order.shippingAddress)]])}
        ${para('To check on your order any time, open <strong>Contact</strong> on our website, choose <strong>Order status</strong> and enter your order number or Paystack reference. Questions? Just reply to this email.', { muted: true, small: true })}
        ${button('Visit the shop', `${siteBase()}/shop`)}`,
    }),
  });
  // TIP: don't throw. A failed customer email should never undo a
  // successful payment or crash markPaid — same pattern as the
  // notification functions above.
  if (error) console.error('Order-confirmation email failed:', error);
}

// Short "we got it" email to the customer, for both enquiries and custom orders.
export async function sendRequestReceived(email, kind) {
  const what = kind === 'custom' ? 'custom order request' : 'message';
  const { error } = await resend.emails.send({
    from: FROM(),
    to: email,
    replyTo: REPLY_TO(),
    subject: "We've got your " + what,
    html: layout({
      title: `We’ve got your ${what}`,
      preheader: `Lara has received your ${what} and will reply soon.`,
      bodyHtml: `
        ${heading('Thank you!')}
        ${para(`Lara has received your ${what} and will reply to this email address soon.`)}
        ${
          kind === 'custom'
            ? para('Every custom piece is made to your measurements, so she may come back to you with a question or two before she starts.', { muted: true })
            : ''
        }
        ${para('You can reply to this email if you want to add anything.', { muted: true, small: true })}`,
    }),
  });
  if (error) console.error('Request-received email failed:', error);
}

/* ============================================================
   CUSTOM ORDER UPDATES — sent from the "Send update" button in the dashboard
   ------------------------------------------------------------
   Lara writes (or picks and edits) a short message for ONE customer. It goes out
   in the same branded look, with the customer's original request summarised under
   it, and "Reply" comes back to Lara's own inbox.
   This one THROWS on failure so the dashboard can tell her it did not go out
   (e.g. the free plan's 100-emails-a-day limit was reached).
   ============================================================ */
export async function sendCustomOrderUpdate({ request, subject, message }) {
  const piece = request.garmentType || 'custom piece';
  const summary = detailsBox([
    ['Piece', escapeHtml(request.garmentType)],
    ['Size', escapeHtml(request.sizeChoice)],
    ['Colour', escapeHtml(request.colorNote)],
  ]);
  const hasSummary = [request.garmentType, request.sizeChoice, request.colorNote].some(Boolean);

  const { error } = await resend.emails.send({
    from: FROM(),
    to: request.customerEmail,
    replyTo: REPLY_TO(),
    subject,
    html: layout({
      title: subject,
      preheader: String(message).replace(/\s+/g, ' ').trim().slice(0, 110),
      bodyHtml: `
        ${richText(message)}
        ${
          hasSummary
            ? `${para(`About your custom ${escapeHtml(piece.toLowerCase())}:`, { muted: true, small: true })}${summary}`
            : ''
        }
        ${para('Just reply to this email to reach Lara.', { muted: true, small: true })}`,
    }),
  });

  if (error) {
    console.error('Custom order update email failed:', error);
    const err = new Error('Could not send the update email');
    err.code = error.name || error.statusCode || 'send_failed';
    throw err;
  }
}

/* ============================================================
   NEWSLETTER
   ============================================================ */

// Footer of every newsletter-type email: who it's from + a working unsubscribe.
const newsletterFooter = (token) =>
  `Lara's Crochet · handmade, made to order<br/>
   You’re receiving this because you subscribed to Lara’s Crochet news.<br/>
   <a href="${unsubscribeUrl(token)}" style="color:${BRAND.faint};text-decoration:underline;">Unsubscribe</a>`;

// "You're subscribed" — sent once, when someone newly subscribes (or comes back).
export async function sendSubscribeWelcome(subscriber) {
  const { error } = await resend.emails.send({
    from: FROM(),
    to: subscriber.email,
    replyTo: REPLY_TO(),
    subject: "You're subscribed to Lara's Crochet",
    html: layout({
      title: 'Welcome to Lara’s Crochet',
      preheader: 'You’ll be the first to hear about new pieces, restocks and exclusives.',
      bodyHtml: `
        ${heading('Welcome to Lara’s Crochet')}
        ${para('Thank you for subscribing. You’ll be the first to hear about new pieces, restocks and exclusives.')}
        ${button('Browse the shop', `${siteBase()}/shop`)}`,
      footerHtml: newsletterFooter(subscriber.unsubscribeToken),
    }),
    // Mail clients show a one-click "Unsubscribe" button when these are present.
    headers: { 'List-Unsubscribe': `<${unsubscribeUrl(subscriber.unsubscribeToken)}>` },
  });
  if (error) console.error('Subscribe welcome email failed:', error);
}

// A newsletter Lara wrote in the admin. Sent in batches of 100 (Resend's limit
// for one batch call) — one separate email per person, so nobody sees anyone
// else's address and each email carries that person's own unsubscribe link.
// Her text becomes tidy paragraphs (blank line = new paragraph, web addresses
// become links) inside the branded page, with a "Visit the shop" button at the end.
export async function sendCampaign({ subject, body }, subscribers) {
  const bodyHtml = `${richText(body)}${button('Visit the shop', `${siteBase()}/shop`)}`;
  const preheader = String(body).replace(/\s+/g, ' ').trim().slice(0, 110);
  let sent = 0;
  let failed = 0;

  for (let i = 0; i < subscribers.length; i += 100) {
    const chunk = subscribers.slice(i, i + 100);
    const payload = chunk.map((sub) => ({
      from: FROM(),
      to: sub.email,
      replyTo: REPLY_TO(),
      subject,
      html: layout({ title: subject, preheader, bodyHtml, footerHtml: newsletterFooter(sub.unsubscribeToken) }),
      headers: { 'List-Unsubscribe': `<${unsubscribeUrl(sub.unsubscribeToken)}>` },
    }));
    try {
      const { error } = await resend.batch.send(payload);
      if (error) {
        console.error('Newsletter batch failed:', error);
        failed += chunk.length;
      } else {
        sent += chunk.length;
      }
    } catch (err) {
      console.error('Newsletter batch threw:', err);
      failed += chunk.length;
    }
  }
  return { sent, failed };
}

// Invitation to join the admin dashboard. The link opens /admin?invite=TOKEN,
// where the person chooses their own password (no password is ever emailed).
export async function sendTeamInvite(email, accessLevel, link, days) {
  const roleText = { admin: 'an admin', editor: 'an editor', viewer: 'a viewer (view-only)' }[accessLevel] || 'a team member';
  const { error } = await resend.emails.send({
    from: FROM(),
    to: email,
    subject: "You've been invited to the Lara's Crochet dashboard",
    html: layout({
      title: 'Join the Lara’s Crochet dashboard',
      preheader: `You’ve been invited as ${roleText}.`,
      bodyHtml: `
        ${heading('Join the Lara’s Crochet dashboard')}
        ${para(`You’ve been invited as ${roleText}. Choose a password to get started:`)}
        ${button('Set my password', link)}
        ${para(`This link works for ${Number(days) || 7} days. If you weren’t expecting this, you can ignore the email.`, { muted: true, small: true })}`,
      footerHtml: `Lara's Crochet dashboard`,
    }),
  });
  // Unlike the other emails this one THROWS, so the admin sees "could not send" instead of a silent failure.
  if (error) {
    console.error('Team invite email failed:', error);
    throw new Error('Could not send invite email');
  }
}
