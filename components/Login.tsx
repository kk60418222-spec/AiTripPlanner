import React, { useState, useEffect } from 'react';
import { PlaneIcon } from './icons';
import { User } from '../types';

interface LoginProps {
  onLoginSuccess: (email: string) => void;
  onContinueAsGuest: () => void;
}

const USERS_DB_KEY = 'ai_trip_planner_users';

const backgroundImages = [
  'https://images.unsplash.com/photo-1501785888041-af3ef285b470?q=80&w=2070&auto=format&fit=crop', // Lake in Italy
  'https://images.unsplash.com/photo-1523906834658-6e24ef2386f9?q=80&w=1966&auto=format&fit=crop', // Venice canal
  'https://images.unsplash.com/photo-1530789253388-582c481c54b0?q=80&w=2070&auto=format&fit=crop', // Person on a cliff
  'https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?q=80&w=2070&auto=format&fit=crop', // Canoe on a lake
];

const Login: React.FC<LoginProps> = ({ onLoginSuccess, onContinueAsGuest }) => {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [showForgotPasswordLink, setShowForgotPasswordLink] = useState(false);
  const [forgotPasswordView, setForgotPasswordView] = useState(false);
  const [resetMessage, setResetMessage] = useState('');
  const [backgroundImage, setBackgroundImage] = useState('');

  useEffect(() => {
    // Select a random background image on component mount
    const randomImage = backgroundImages[Math.floor(Math.random() * backgroundImages.length)];
    setBackgroundImage(randomImage);
  }, []);

  const handleSignUp = () => {
    if (!email.toLowerCase().endsWith('@gmail.com')) {
      setError('Please use a valid Gmail address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    const users: User[] = JSON.parse(localStorage.getItem(USERS_DB_KEY) || '[]');
    const userExists = users.find(user => user.email.toLowerCase() === email.toLowerCase());

    if (userExists) {
      setError('An account with this email already exists. Please sign in.');
      return;
    }
    
    // In a real app, you would hash the password before saving.
    const newUser: User = { email: email.toLowerCase(), password };
    users.push(newUser);
    localStorage.setItem(USERS_DB_KEY, JSON.stringify(users));

    setError('');
    onLoginSuccess(newUser.email);
  };

  const handleSignIn = () => {
    if (!email || !password) {
        setError("Please enter your email and password.");
        return;
    }
    
    const users: User[] = JSON.parse(localStorage.getItem(USERS_DB_KEY) || '[]');
    const user = users.find(u => u.email.toLowerCase() === email.toLowerCase());

    if (!user) {
      setError('No account found with this email. Please sign up.');
      return;
    }

    if (user.password !== password) {
      setError('Incorrect password. Please try again.');
      setShowForgotPasswordLink(true);
      return;
    }

    setError('');
    onLoginSuccess(user.email);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowForgotPasswordLink(false);
    if (isSignUp) {
      handleSignUp();
    } else {
      handleSignIn();
    }
  };

  const handleForgotPassword = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResetMessage('');

    if (!email) {
        setError('Please enter your email address.');
        return;
    }

    const users: User[] = JSON.parse(localStorage.getItem(USERS_DB_KEY) || '[]');
    const userIndex = users.findIndex(u => u.email.toLowerCase() === email.toLowerCase());

    if (userIndex === -1) {
        setError('No account found with this email.');
        return;
    }

    // In a real app, you'd send an email. Here we'll reset and show the password.
    const newPassword = 'password123';
    users[userIndex].password = newPassword;
    localStorage.setItem(USERS_DB_KEY, JSON.stringify(users));

    setResetMessage(`Password reset successfully. Your new temporary password is: "${newPassword}". Please use it to sign in.`);
  };

  if (forgotPasswordView) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cover bg-center p-4 bg-fixed transition-all duration-1000 relative">
        <img src={backgroundImage} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-black opacity-50"></div>
        <div className="relative z-10 w-full max-w-md p-8 space-y-6 bg-white/10 dark:bg-black/20 backdrop-blur-lg rounded-2xl shadow-2xl border border-white/20">
          <div className="text-center">
              <div className="flex justify-center items-center gap-3 mb-4">
                  <PlaneIcon className="w-10 h-10 text-white" />
                  <h1 className="text-4xl font-bold text-white tracking-tight text-shadow">Reset Password</h1>
              </div>
            <p className="text-gray-200">Enter your email and we'll reset your password.</p>
          </div>

          <form onSubmit={handleForgotPassword} className="space-y-6">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-gray-200"
              >
                Gmail Address
              </label>
              <div className="mt-1">
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="w-full px-4 py-2 text-gray-900 dark:text-white bg-white/20 dark:bg-black/30 border border-transparent rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:outline-none placeholder-gray-400 dark:placeholder-gray-500 transition"
                />
              </div>
            </div>
            
            {error && <p className="text-sm text-red-400 text-center">{error}</p>}
            {resetMessage && <p className="text-sm text-green-300 text-center">{resetMessage}</p>}


            <div>
              <button
                type="submit"
                className="w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-800 focus:ring-blue-500 transition duration-300"
              >
                Reset Password
              </button>
            </div>
          </form>
          
          <div className="text-center">
              <button 
                  onClick={() => {
                      setForgotPasswordView(false);
                      setError('');
                      setResetMessage('');
                  }}
                  className="text-sm text-blue-300 hover:text-blue-100 transition-colors"
              >
                  Back to Sign In
              </button>
          </div>

        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-cover bg-center p-4 bg-fixed transition-all duration-1000 relative">
      <img src={backgroundImage} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover" />
      <div className="absolute inset-0 bg-black opacity-50"></div>
      <div className="relative z-10 w-full max-w-md p-8 space-y-6 bg-white/10 dark:bg-black/20 backdrop-blur-lg rounded-2xl shadow-2xl border border-white/20">
        <div className="text-center">
            <div className="flex justify-center items-center gap-3 mb-4">
                <PlaneIcon className="w-10 h-10 text-white" />
                <h1 className="text-4xl font-bold text-white tracking-tight text-shadow">AI Trip Planner</h1>
            </div>
          <p className="text-gray-200">{isSignUp ? 'Create your account to get started' : 'Sign in to plan your next adventure.'}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-gray-200"
            >
              Gmail Address
            </label>
            <div className="mt-1">
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com"
                className="w-full px-4 py-2 text-gray-900 dark:text-white bg-white/20 dark:bg-black/30 border border-transparent rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:outline-none placeholder-gray-400 dark:placeholder-gray-500 transition"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-gray-200"
            >
              Password
            </label>
            <div className="mt-1">
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-2 text-gray-900 dark:text-white bg-white/20 dark:bg-black/30 border border-transparent rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:outline-none placeholder-gray-400 dark:placeholder-gray-500 transition"
              />
            </div>
          </div>
          
          {error && (
            <div className="text-center">
                <p className="text-sm text-red-400">{error}</p>
                {showForgotPasswordLink && !isSignUp && (
                    <button
                        type="button"
                        onClick={() => {
                            setForgotPasswordView(true);
                            setError('');
                        }}
                        className="text-sm text-blue-300 hover:text-blue-100 transition-colors font-semibold mt-1"
                    >
                        Forgot Password?
                    </button>
                )}
            </div>
          )}

          <div>
            <button
              type="submit"
              className="w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-800 focus:ring-blue-500 transition duration-300"
            >
              {isSignUp ? 'Sign Up' : 'Sign In'}
            </button>
          </div>
        </form>
        
        <div className="relative">
            <div className="absolute inset-0 flex items-center" aria-hidden="true">
                <div className="w-full border-t border-white/30" />
            </div>
            <div className="relative flex justify-center">
                <span className="bg-gray-800/50 px-2 text-sm text-gray-300 backdrop-blur-sm">Or</span>
            </div>
        </div>
        
        <button
            type="button"
            onClick={onContinueAsGuest}
            className="w-full flex justify-center py-3 px-4 border border-white/40 rounded-lg shadow-sm text-sm font-medium text-white bg-white/10 hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-800 focus:ring-blue-500 transition duration-300"
        >
            Continue as Guest
        </button>
        
        <div className="text-center">
            <button 
                onClick={() => {
                    setIsSignUp(!isSignUp);
                    setError('');
                    setShowForgotPasswordLink(false);
                    setResetMessage('');
                }}
                className="text-sm text-blue-300 hover:text-blue-100 transition-colors"
            >
                {isSignUp ? 'Already have an account? Sign In' : "Don't have an account? Sign Up"}
            </button>
        </div>

      </div>
    </div>
  );
};

export default Login;