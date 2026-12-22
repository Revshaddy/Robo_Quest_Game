import '@fontsource/baloo-2/latin-500.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/latin-800.css';
import { createRoot } from 'react-dom/client';
import { startSync } from './class/student';
import { catchTeacherLink } from './class/link';
import { App } from './ui/App';
import './ui/styles.css';

catchTeacherLink();
// The link may also open in a tab that already shows the game.
addEventListener('hashchange', () => catchTeacherLink() && location.reload());
startSync();
createRoot(document.getElementById('root')!).render(<App />);
