/**
 * Seeds a demo account with synthetic documents and processes them.
 * Usage: npm run seed   (demo@vamira.local / vamira-demo-2026)
 * All people, companies and numbers are fictional.
 */
import '../env.js';
import { createContext } from '../bootstrap.js';
import { ingestDocument } from '../ingest/service.js';
import { drain } from '../jobs/worker.js';
import { shutdownOcr } from '../ingest/ocr.js';
import { renderPage, HOMEOWNERS_POLICY, VENDOR_INVOICE_TXT, INJECTION_DOC_TXT } from './fixtures.js';

const ctx = await createContext();
const email = 'demo@vamira.local';
let uid = (await ctx.db.query<{ id: string }>('SELECT id FROM users WHERE email=$1', [email])).rows[0]?.id;
if (!uid) uid = await ctx.auth.register(email, 'vamira-demo-2026', 'Demo User');
const ws = (await ctx.db.query<{ id: string; kind: string }>('SELECT w.id, w.kind FROM workspaces w JOIN workspace_members m ON m.workspace_id=w.id WHERE m.user_id=$1', [uid])).rows;
const personal = ws.find((w) => w.kind === 'personal')!.id;
const business = ws.find((w) => w.kind === 'business')!.id;

const pages = await Promise.all(HOMEOWNERS_POLICY.map((p, i) => renderPage(p, { rotate: i === 0 ? 2 : 0 })));
await ingestDocument(ctx, personal, uid, pages.map((data, i) => ({ name: `policy-page-${i + 1}.jpg`, data })), true);
await ingestDocument(ctx, personal, uid, [{ name: 'registration.jpg', data: await renderPage([
  'STATE DEPARTMENT OF MOTOR VEHICLES', 'Vehicle Registration Card', 'Owner: Jordan Avery', 'Vehicle: 2022 Subaru Outback  VIN: 4S4BTAPC0N3100001',
  'Plate: 8KXR214', 'Registration Number: VR-2208841', 'Issued: 2026-02-10', 'Registration expires 2027-02-28', 'Fee paid: $212.00']) }], false);
await ingestDocument(ctx, personal, uid, [{ name: 'fridge-receipt.txt', data: Buffer.from(`COASTLINE APPLIANCE CO.\nReceipt Number: R-55120\nPurchase date: 2026-06-14\nItem: Frostline 28 cu ft refrigerator, serial number FL28-7731\nSubtotal: $1,899.00\nTax: $161.42\nTotal: $2,060.42\nManufacturer warranty: 2 years parts and labor. Warranty expires 2028-06-14.\nThank you for your purchase!`) }], false);
await ingestDocument(ctx, personal, uid, [{ name: 'electric-bill.txt', data: Buffer.from(`CASCADE ELECTRIC UTILITIES\nAccount Number: CE-4410-22\nService period: 2026-10-15 to 2026-11-14\nElectricity usage: 642 kWh\nAmount due $96.18 by 2026-12-20\nPay online or by mail.`) }], false);
await ingestDocument(ctx, personal, uid, [{ name: 'parcel-notice.txt', data: Buffer.from(INJECTION_DOC_TXT) }], false);
await ingestDocument(ctx, business, uid, [{ name: 'northwind-invoice.txt', data: Buffer.from(VENDOR_INVOICE_TXT) }], false);
await ingestDocument(ctx, business, uid, [{ name: 'consulting-agreement.txt', data: Buffer.from(`MASTER CONSULTING AGREEMENT\nThis Agreement is between Avery Consulting LLC and Brightwater Holdings Inc.\nEffective date: 2026-01-15\nTerm: twelve months. This agreement expires on 2027-01-15 unless renewed in writing.\nPayment terms: Net 15 from invoice date.\nCancellation: either party may terminate with 30 days written notice.\nGoverning law: State of Oregon.`) }], false);
await drain(ctx);
console.log(`Seeded ${email} / vamira-demo-2026`);
await shutdownOcr();
await ctx.db.close();
