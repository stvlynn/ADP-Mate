import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import CreateApp from './pages/CreateApp';
import EditApp from './pages/EditApp';
import ChatApp from './pages/ChatApp';
import Settings from './pages/Settings';
import ChatDemo from './pages/chat-demo/ChatDemo';
import './styles/common.less';
import './styles/tailwind.css';

const App: React.FC = () => {
  return (
    <AuthProvider>
      <Router>
        <div className="App">
          <Routes>
            {/* Public routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            
            {/* Chat routes - public access by slug */}
            <Route path="/chat/:slug" element={<ChatApp />} />
            
            {/* Legacy demo route - keep for backward compatibility */}
            <Route path="/demo" element={<ChatDemo />} />
            
            {/* Protected routes */}
            <Route path="/dashboard" element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            } />
            
            <Route path="/apps/new" element={
              <ProtectedRoute>
                <CreateApp />
              </ProtectedRoute>
            } />
            
            <Route path="/apps/:slug/edit" element={
              <ProtectedRoute>
                <EditApp />
              </ProtectedRoute>
            } />
            
            <Route path="/settings" element={
              <ProtectedRoute>
                <Settings />
              </ProtectedRoute>
            } />
            
            {/* Default redirect */}
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            
            {/* Catch all - redirect to dashboard */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </div>
      </Router>
    </AuthProvider>
  );
};

export default App;
