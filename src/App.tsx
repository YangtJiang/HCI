import { useAppState } from './state/useAppState';
import { SetupScreen } from './ui/SetupScreen';
import { ReviewScreen } from './ui/ReviewScreen';
import { StrategyScreen } from './ui/StrategyScreen';
import { PriorityScreen } from './ui/PriorityScreen';
import { WorkoutScreen } from './ui/WorkoutScreen';
import { SummaryScreen } from './ui/SummaryScreen';

export default function App() {
  const [state, dispatch] = useAppState();
  const { screen, draft, session } = state;

  return (
    <div className="app">
      {screen === 'setup' && <SetupScreen state={state} dispatch={dispatch} />}
      {screen === 'review' && draft && <ReviewScreen draft={draft} dispatch={dispatch} />}
      {screen === 'strategy' && draft && <StrategyScreen state={state} draft={draft} dispatch={dispatch} />}
      {screen === 'priorities' && draft && <PriorityScreen draft={draft} dispatch={dispatch} />}
      {screen === 'workout' && session && <WorkoutScreen session={session} dispatch={dispatch} />}
      {screen === 'summary' && session && <SummaryScreen session={session} dispatch={dispatch} />}
      {!draft && ['review', 'strategy', 'priorities'].includes(screen) && <SetupScreen state={state} dispatch={dispatch} />}
    </div>
  );
}
