import React from 'react';
import { Dashboard } from './components/Dashboard';

export const App: React.FC = () => {
  return (
    <div className="app-container animate-fade-in">
      <div className="container-inner">
        <Dashboard />
      </div>
      <footer className="app-footer">
        <p>Built with React, TypeScript, and Nginx. Managed by Docker Compose.</p>
      </footer>
    </div>
  );
};

export default App;
