import { GameCanvas } from './scene/GameCanvas';
import { useGameStore } from './store/useGameStore';
import { GameHUD } from './ui/GameHUD';
import { MainMenu } from './ui/MainMenu';

export function App() {
  const screen = useGameStore((s) => s.screen);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-slate-950">
      <GameCanvas />
      {screen === 'menu' ? <MainMenu /> : <GameHUD />}
    </main>
  );
}

export default App;
