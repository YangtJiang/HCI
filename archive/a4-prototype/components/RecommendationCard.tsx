import type { PlanRow } from '../logic/recommend';

interface Props {
  next: PlanRow | null;
  why: string;
  fallback: string | null;
  accepted: boolean;
  onAccept: () => void;
  onUndo: () => void;
}

export function RecommendationCard({ next, why, fallback, accepted, onAccept, onUndo }: Props) {
  return (
    <section className={`rec${accepted ? ' rec--accepted' : ''}`} aria-labelledby="rec-title">
      <p className="label">Next exercise</p>
      <h1 id="rec-title" className="rec__name">
        {next ? next.name : 'Nothing fits right now'}
      </h1>
      {next && (
        <p className="rec__time">
          {next.minutes} min{next.note && <span className="rec__note"> · {next.note}</span>}
        </p>
      )}

      <p className="label rec__label">Why</p>
      <p className="rec__why">{why}</p>

      {fallback && (
        <p className="rec__fallback">
          <strong>If they'd rather not share:</strong> {fallback}
        </p>
      )}

      {next && (
        <div className="rec__actions">
          {accepted ? (
            <p className="rec__ack" role="status">
              ✓ Accepted{' '}
              <button type="button" className="link" onClick={onUndo}>
                Undo
              </button>
            </p>
          ) : (
            <button type="button" className="btn" onClick={onAccept}>
              Accept
            </button>
          )}
        </div>
      )}
    </section>
  );
}
