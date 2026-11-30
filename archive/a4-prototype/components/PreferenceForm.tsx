import { useState } from 'react';
import { USER_TYPES, type UserType } from '../logic/userTypes';

interface Props {
  initial: UserType | null;
  onSubmit: (type: UserType) => void;
}

export function PreferenceForm({ initial, onSubmit }: Props) {
  const [selected, setSelected] = useState<UserType | null>(initial);
  const result = USER_TYPES.find((t) => t.id === selected);

  return (
    <form
      className="prefs"
      onSubmit={(e) => {
        e.preventDefault();
        if (selected) onSubmit(selected);
      }}
    >
      <fieldset className="prefs__set">
        <legend className="prefs__question">When the machine you need is taken, what matters most to you?</legend>
        {USER_TYPES.map((t) => (
          <label key={t.id} className={`option${selected === t.id ? ' option--selected' : ''}`}>
            <input
              type="radio"
              name="preference"
              value={t.id}
              checked={selected === t.id}
              onChange={() => setSelected(t.id)}
            />
            <span className="option__text">
              <span className="option__title">{t.choice}</span>
              <span className="option__detail">{t.detail}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="prefs__foot">
        <p className="prefs__result" aria-live="polite">
          {result ? (
            <>
              You're a <strong>{result.name}</strong>
            </>
          ) : (
            'Pick one to continue'
          )}
        </p>
        <button type="submit" className="btn" disabled={!selected}>
          Go to workout
        </button>
      </div>
    </form>
  );
}
