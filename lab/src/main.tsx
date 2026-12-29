import { createRoot } from 'react-dom/client';
import { lazy, Suspense } from 'react';
import '@fontsource-variable/open-sans';
import '@fontsource/big-shoulders-display/700';
import '@fontsource/big-shoulders-display/800';
import './styles.css';
import Loader from './loader/Loader';
import { report } from './loader/state';

// The loading film is in the small first bundle, so it is on screen while the lab (three.js and the model) is still coming in.
const App = lazy(() => import('./App').catch(e => {
  report({ error: true }); console.error(e);
  return { default: () => <p style={{ padding: '30vh 24px', textAlign: 'center' }}>The page could not load. Check your connection, then <a href="">try again</a>.</p> };
}));
createRoot(document.getElementById('root')!).render(<><Suspense fallback={null}><App /></Suspense><Loader /></>);
