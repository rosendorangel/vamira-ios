export default function Insights() {
  return (
    <div className="page" style={{ maxWidth: 820 }}>
      <div className="page-head"><div><h1>Financial Insights</h1><div className="sub">Planned for Phase 2.</div></div></div>
      <div className="card card-pad stack">
        <p style={{ margin: 0 }}>Vamira already extracts totals, taxes, invoice numbers and due dates from receipts and invoices. You can see them on each document. The dashboards below are next on the roadmap:</p>
        <ul className="muted" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.9 }}>
          <li>Monthly spending, by category and by vendor</li><li>Recurring subscriptions and upcoming payments</li><li>Outstanding invoices and year-over-year trends</li>
          <li>Potential tax-deductible expenses</li><li>Excel / CSV export and QuickBooks or Xero sync</li><li>De-duplication so one purchase with several documents is counted once</li>
        </ul>
        <div className="sim" style={{ alignSelf: 'flex-start' }}>Not built yet. Nothing on this page is simulated.</div>
      </div>
    </div>
  );
}
