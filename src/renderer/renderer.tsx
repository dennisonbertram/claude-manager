import React from 'react';
import { createRoot } from 'react-dom/client';

function App() {
  return (
    <div style={{ padding: 24, fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system' }}>
      <h1>Hello World</h1>
      <p>Electron + React is running on a high dev port.</p>
    </div>
  );
}

const root = createRoot(document.getElementById('root')!);
root.render(<App />);


