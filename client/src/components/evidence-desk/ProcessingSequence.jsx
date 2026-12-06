import holographicPanelsUrl from '../../assets/svg/evidence-desk/holographic-panels.svg';
import { PROCESSING_STAGES } from '../../data/evidenceCaseData.js';

export function ProcessingSequence({
  activeStageIdx,
  isScanning,
  onSelectStage,
  onReplayScan,
}) {
  return (
    <section
      className="process-strip"
      aria-label="Evidence transformation pipeline"
    >
      <img
        src={holographicPanelsUrl}
        alt=""
        aria-hidden="true"
        className="process-strip__conduit-bg"
      />

      <div className="process-strip__intro">
        <span className="process-strip__badge">Simulated Sample Processing</span>
      </div>

      <ol className="process-strip__steps">
        {PROCESSING_STAGES.map((stage, idx) => {
          const isActive = idx === activeStageIdx;
          const isReview = stage.id === 'review';

          return (
            <li key={stage.id}>
              <button
                type="button"
                className={[
                  'process-step',
                  isActive ? 'process-step--active' : '',
                  isActive && isReview ? 'process-step--review' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-current={isActive ? 'step' : undefined}
                onClick={() => onSelectStage(idx)}
              >
                <span className="process-step__index" aria-hidden="true">
                  {idx + 1}
                </span>
                <span className="process-step__body">
                  <span className="process-step__label">{stage.label}</span>
                  <span className="process-step__note">{stage.title}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="process-strip__actions">
        <button
          type="button"
          className="btn btn--compact"
          onClick={onReplayScan}
          disabled={isScanning}
        >
          {isScanning ? 'Scanning…' : 'Replay Scan'}
        </button>
      </div>
    </section>
  );
}
