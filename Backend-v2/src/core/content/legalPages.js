import { CmsPage } from './cms.models.js';

/**
 * The Terms and Privacy text each app shows. The admin writes them in Master > CMS - Pages, one text per app (the User /
 * Restaurant / Delivery tabs), stored in `cms_pages` as `terms`, `terms_restaurant`, `terms_delivery`, and the same for privacy.
 * The website reads those pages directly (/food/pages/:key); the apps read them through here.
 *
 * A page with no text falls back to the same kind in the platform profile (`legal.*`), which is also where refund,
 * cancellation and shipping are read from.
 */
const SUFFIX = { user: '', restaurant: '_restaurant', delivery: '_delivery' };
const PER_APP = ['terms', 'privacy'];

/** HTML as the plain text the apps show in a native sheet: one line per block, a bullet before each list item. */
export const legalText = (html) => String(html || '')
    .replace(/<\s*li\b[^>]*>/gi, '• ')
    .replace(/<\s*(br|\/p|\/div|\/h[1-6]|\/li)\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n').trim();

/** `legal` (the platform profile's pages) with Terms and Privacy replaced by the given app's own CMS text. An unknown app gets the customer's. */
export const legalForApp = async (app, legal = {}) => {
    const suffix = Object.hasOwn(SUFFIX, app) ? SUFFIX[app] : '';
    const pages = await CmsPage.find({ key: { $in: PER_APP.map((k) => k + suffix) } }).select('key content').lean();
    const out = { ...legal };
    for (const kind of PER_APP) {
        const content = pages.find((p) => p.key === kind + suffix)?.content;
        if (legalText(content)) out[kind] = content;
    }
    return out;
};
