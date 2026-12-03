import { DocumentsIcon, ReconcileIcon, ReportIcon } from './Icons.jsx';

const WORKFLOW_STAGES = [
  {
    id: 'gather',
    title: 'Gather billing paperwork',
    description:
      'Bring together invoices, purchase orders, and delivery receipts into one case record instead of searching across email threads and folders.',
    Icon: DocumentsIcon,
  },
  {
    id: 'reconcile',
    title: 'Reconcile and spot gaps',
    description:
      'Extract structured line items, cross-check payment documents, and flag mismatches or missing delivery proof before follow-ups begin.',
    Icon: ReconcileIcon,
  },
  {
    id: 'recover',
    title: 'Prepare recovery dossiers',
    description:
      'Compile evidence-backed recovery summaries and keep payment follow-up reminders organized until overdue dues are settled.',
    Icon: ReportIcon,
  },
];

export function WorkflowOverview() {
  return (
    <section
      className="workflow-section"
      id="workflow"
      aria-labelledby="workflow-heading"
    >
      <div className="container">
        <div className="section-header">
          <h2 className="section-title" id="workflow-heading">
            How DuesDesk structures payment recovery
          </h2>
          <p className="section-subtitle">
            This Phase 1 foundation sets up the core web workspace and API
            health link. Document intake and AI reconciliation arrive in later
            phases.
          </p>
        </div>

        <div className="workflow-grid">
          {WORKFLOW_STAGES.map(({ id, title, description, Icon }) => (
            <article className="workflow-item" key={id}>
              <div className="workflow-item__icon">
                <Icon />
              </div>
              <h3 className="workflow-item__title">{title}</h3>
              <p className="workflow-item__body">{description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
