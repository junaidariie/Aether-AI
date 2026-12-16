import { useRef, useState } from 'react';
import { Eye, EyeOff, Sparkles } from 'lucide-react';
import logo from '../assets/logo.svg';
import { login, register } from '../services/authService';

export default function AuthModal({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const usernameRef = useRef(null);

  const switchMode = (next) => {
    setMode(next);
    setError('');
    setUsername('');
    setPassword('');
    setTimeout(() => usernameRef.current?.focus(), 0);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = mode === 'login'
        ? await login(username.trim(), password)
        : await register(username.trim(), password);
      onAuth(data);
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const isLogin = mode === 'login';

  return (
    <div className="modal-backdrop auth-backdrop">
      <form className="modal auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title" onSubmit={submit}>

        <div className="auth-brand">
          <img src={logo} alt="" width="52" height="52" />
          <h1 className="auth-product-name">Aether AI</h1>
          <p className="auth-tagline">
            <Sparkles size={13} aria-hidden="true" />
            Your private AI workspace — research, documents, and conversation in one place.
          </p>
        </div>

        <div className="auth-card">
          <h2 id="auth-title" className="auth-heading">
            {isLogin ? 'Welcome back' : 'Create your account'}
          </h2>
          <p className="muted auth-sub">
            {isLogin
              ? 'Sign in to access your private chats and documents.'
              : 'Pick a username and password to get started. No email needed.'}
          </p>

          <div className="auth-fields">
            <div className="auth-field-wrap">
              <label htmlFor="auth-username" className="auth-label">Username</label>
              <input
                id="auth-username"
                ref={usernameRef}
                className="field"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={isLogin ? 'Your username' : 'Choose a username (letters, numbers, _)'}
                autoComplete="username"
                maxLength={40}
                required
                autoFocus
              />
            </div>

            <div className="auth-field-wrap">
              <label htmlFor="auth-password" className="auth-label">Password</label>
              <div className="auth-password-wrap">
                <input
                  id="auth-password"
                  className="field"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isLogin ? 'Your password' : 'At least 6 characters'}
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  minLength={6}
                  maxLength={128}
                  required
                  style={{ paddingRight: '44px' }}
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          </div>

          {error && <p className="error-text auth-error" role="alert">{error}</p>}

          <button
            type="submit"
            className="btn btn-primary auth-submit"
            disabled={loading || !username.trim() || password.length < 6}
          >
            {loading ? 'Please wait…' : isLogin ? 'Sign in' : 'Create account'}
          </button>
        </div>

        <p className="auth-switch">
          {isLogin ? "Don't have an account?" : 'Already have an account?'}{' '}
          <button type="button" className="auth-switch-btn" onClick={() => switchMode(isLogin ? 'register' : 'login')}>
            {isLogin ? 'Register' : 'Sign in'}
          </button>
        </p>

        <p className="muted auth-privacy">
          Your chats and documents are private to your account and never shared with other users.
        </p>
      </form>
    </div>
  );
}
