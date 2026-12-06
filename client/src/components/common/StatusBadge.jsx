const STATUS_TONE_MAP = {
  Draft: 'draft',
  'Documents uploaded': 'uploaded',
  'Under review': 'review',
  'Awaiting payment': 'awaiting',
  'Follow-up required': 'followup',
  'Partially paid': 'partial',
  Paid: 'paid',
  Closed: 'closed',
};

export function StatusBadge({ status }) {
  const tone = STATUS_TONE_MAP[status] || 'draft';
  return (
    <span className={`status-chip status-chip--${tone}`}>
      {status}
    </span>
  );
}
