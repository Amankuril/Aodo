import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { CmsPage } from '../src/core/content/cms.models.js';

/**
 * Puts the Privacy Policy and Terms of each app (scripts/data/legal/*.md) into Master > CMS - Pages (`cms_pages`).
 * The website and the apps read them from there. WRITES TO THE DATABASE IN .env, which is the live one for aodo.in.
 *
 *   node scripts/publishLegalPages.js --email <e> [--address "<a>"] [--phone <p>] [--officer "<name>"] [--company "<c>"] [--site <url>]
 *       only builds the pages into --out (default <repo>/releases/legal-pages, not in git): .txt to paste into the admin editor, .html to look at
 *   ... --apply     also publishes them, after saving the pages that were there to <out>/backup-<time>.json
 *   node scripts/publishLegalPages.js --restore <backup file>   puts a backup back
 *
 * A contact line whose detail is not given (address, phone, officer) is left out; email is required.
 */
const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'data/legal');
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../releases/legal-pages');
export const PAGES = {
    privacy: 'Privacy Policy', privacy_restaurant: 'Partner Privacy Policy', privacy_delivery: 'Delivery Partner Privacy Policy',
    terms: 'Terms & Conditions', terms_restaurant: 'Partner Terms & Conditions', terms_delivery: 'Delivery Partner Terms & Conditions',
};

/** Fills {{name}}. A bullet whose detail is missing is dropped; anywhere else a missing detail is an error. */
export const fill = (md, values) => md.split('\n').filter((line) => {
    const missing = [...line.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).filter((k) => !values[k]);
    if (!missing.length) return true;
    if (/^- [\w ]+: \{\{\w+\}\}$/.test(line)) return false;
    throw new Error(`Missing detail: ${missing.join(', ')}`);
}).join('\n').replace(/\{\{(\w+)\}\}/g, (_, k) => values[k]);

const inline = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

/** The small markup the admin editor understands (#, ##, "- ", **bold**) as HTML. The blank paragraphs are the line gaps of the apps' plain text. */
export const toHtml = (md) => md.trim().split(/\n\s*\n/).map((block) => {
    const h = block.match(/^(#{1,3}) (.*)$/);
    if (h) return `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`;
    const lines = block.split('\n');
    if (lines.every((l) => l.startsWith('- '))) return `<ul>${lines.map((l) => `<li>${inline(l.slice(2))}</li>`).join('')}</ul>`;
    return lines.map((l) => `<p>${inline(l)}</p>`).join('');
}).join('<p><br></p>');

const main = async () => {
    const { values: o } = parseArgs({ options: {
        company: { type: 'string', default: 'Aodo India Pvt Ltd' }, site: { type: 'string', default: 'https://aodo.in' }, email: { type: 'string' }, address: { type: 'string' },
        phone: { type: 'string' }, officer: { type: 'string' }, out: { type: 'string', default: OUT }, apply: { type: 'boolean', default: false }, restore: { type: 'string' },
    } });
    const db = async (work) => {
        const { connectMongo, disconnectMongo } = await import('../src/platform/db/mongo.js');
        await connectMongo();
        try { await work(); } finally { await disconnectMongo(); }
    };

    if (o.restore) {
        const old = JSON.parse(await fs.readFile(o.restore, 'utf8'));
        await db(async () => {
            for (const key of Object.keys(PAGES)) {
                const p = old.find((x) => x.key === key);
                if (p) await CmsPage.updateOne({ key }, { $set: { title: p.title, content: p.content } }, { upsert: true });
                else await CmsPage.deleteOne({ key });
            }
        });
        console.log('Restored.');
        return;
    }

    if (!/^\S+@\S+\.\S+$/.test(o.email || '')) throw new Error('Give --email: the stores expect a real contact in the policy.');
    await fs.mkdir(o.out, { recursive: true });
    const built = {};
    for (const key of Object.keys(PAGES)) {
        const text = fill(await fs.readFile(path.join(DATA, `${key}.md`), 'utf8'), o);
        built[key] = toHtml(text);
        await fs.writeFile(path.join(o.out, `${key}.txt`), text);
        await fs.writeFile(path.join(o.out, `${key}.html`), `<!doctype html><meta charset="utf-8"><title>${inline(PAGES[key])}</title><body style="max-width:760px;margin:40px auto;font:16px/1.6 sans-serif">${built[key]}`);
    }
    console.log(`Built ${Object.keys(built).length} pages in ${path.resolve(o.out)}`);
    if (!o.apply) { console.log('Nothing published. Add --apply to publish.'); return; }

    await db(async () => {
        const backup = path.join(o.out, `backup-${Date.now()}.json`);
        await fs.writeFile(backup, JSON.stringify(await CmsPage.find({ key: { $in: Object.keys(PAGES) } }).lean(), null, 2), { flag: 'wx' });
        for (const [key, content] of Object.entries(built)) {
            await CmsPage.findOneAndUpdate({ key }, { $set: { title: PAGES[key], content, updatedBy: 'publishLegalPages' } }, { upsert: true, runValidators: true });
        }
        console.log(`Published. The old pages are in ${path.resolve(backup)}`);
    });
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
