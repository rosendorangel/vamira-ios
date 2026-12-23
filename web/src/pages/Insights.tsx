import { Link } from 'react-router';
import { PageHead } from '../components/ui';

export default function Insights() {
  return (
    <div className="page narrow">
      <PageHead title="Financial Insights" sub="Planned. Not built yet." />
      <div className="card card-pad stack">
        <p style={{ margin: 0 }}>Vamira already extracts totals, taxes, invoice numbers and due dates from receipts and invoices. You can see them on each <Link className="link" to="/documents">document</Link>. These are next on the roadmap:</p>
        <ul className="plain-list muted">
          <li>Monthly spending, by category and by vendor</li><li>Recurring subscriptions and upcoming payments</li><li>Outstanding invoices and year-over-year trends</li>
          <li>Potential tax-deductible expenses</li><li>Excel / CSV export and QuickBooks or Xero sync</li><li>De-duplication so one purchase with several documents is counted once</li>
        </ul>
      </div>
    </div>
  );
}
