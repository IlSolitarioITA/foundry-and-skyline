import { GameCanvas } from './scene/GameCanvas';
import { GameHUD } from './ui/GameHUD';

export function App() {
  return (
    <main className="relative h-screen w-screen overflow-hidden bg-slate-950">
      <GameCanvas />
      <GameHUD />
    </main>
  );
}

export default App;
