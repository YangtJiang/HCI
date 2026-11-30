import { useState } from 'react';
import { USER_TYPES, type UserType } from './logic/userTypes';
import { PreferenceForm } from './components/PreferenceForm';
import { WorkoutScreen } from './components/WorkoutScreen';

export default function App() {
  const [userType, setUserType] = useState<UserType | null>(null);
  const [page, setPage] = useState<'form' | 'workout'>('form');
  const typeInfo = USER_TYPES.find((t) => t.id === userType);

  return (
    <div className="page">
      <header className="topbar">
        <span className="topbar__title">Adaptive Workout Planner</span>
        {page === 'workout' && typeInfo && (
          <span className="topbar__type">
            {typeInfo.name}
            <button type="button" className="link" onClick={() => setPage('form')}>
              Change
            </button>
          </span>
        )}
      </header>

      <div className="stage">
      {page === 'form' && (
        <PreferenceForm
          initial={userType}
          onSubmit={(type) => {
            setUserType(type);
            setPage('workout');
          }}
        />
      )}

      {page === 'workout' && userType && <WorkoutScreen key={userType} userType={userType} />}
      </div>
    </div>
  );
}
