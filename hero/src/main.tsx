import { createRoot } from 'react-dom/client';
import './index.css';
// Hero 26 (React Bits Pro) is mounted here once installed:
//   npx shadcn@latest add @reactbits-pro/hero-26
function Placeholder() { return null; }
const el = document.getElementById('hero-root');
if (el) createRoot(el).render(<Placeholder />);
