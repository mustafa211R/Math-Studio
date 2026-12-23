import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { installNativeDownloads } from './nativeFiles';

installNativeDownloads();

createRoot(document.getElementById('root')!).render(<App />);
