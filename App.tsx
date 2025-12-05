import { useState, useCallback, useEffect } from 'react';
import Login from './components/Login';
import Dashboard from './components/Dashboard';

export type Theme = 'light' | 'dark';

function App() {
  const [currentUser, setCurrentUser] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>(() => {
    const savedTheme = localStorage.getItem('theme') as Theme | null;
    if (savedTheme) return savedTheme;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prevTheme => (prevTheme === 'light' ? 'dark' : 'light'));
  };

  const handleLoginSuccess = useCallback((email: string) => {
    setCurrentUser(email);
  }, []);
  
  const handleLogout = useCallback(() => {
    setCurrentUser(null);
  }, []);
  
  const handleContinueAsGuest = useCallback(() => {
    setCurrentUser('Guest');
  }, []);

  return (
    <div className="min-h-screen bg-gray-100 dark:bg-gray-950 text-gray-900 dark:text-gray-100 transition-colors duration-300">
      {!currentUser ? (
        <Login onLoginSuccess={handleLoginSuccess} onContinueAsGuest={handleContinueAsGuest} />
      ) : (
        <Dashboard 
          onLogout={handleLogout} 
          currentUser={currentUser} 
          theme={theme}
          toggleTheme={toggleTheme}
        />
      )}
    </div>
  );
}

export default App;