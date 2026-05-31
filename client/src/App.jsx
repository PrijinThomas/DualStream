/**
 * App.jsx — Root application component
 *
 * Routes:
 *   /        → Landing page (explains the workflow)
 *   /host    → Monitor / receiver (open first)
 *   /client  → Transmitter / streamer (open second)
 *   *        → Redirect to /
 */

import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Landing from './pages/Landing.jsx';
import Host    from './pages/Host.jsx';
import Client  from './pages/Client.jsx';

const App = () => (
  <BrowserRouter>
    <Routes>
      <Route path="/"       element={<Landing />} />
      <Route path="/host"   element={<Host />}    />
      <Route path="/client" element={<Client />}  />
      <Route path="*"       element={<Navigate to="/" replace />} />
    </Routes>
  </BrowserRouter>
);

export default App;
