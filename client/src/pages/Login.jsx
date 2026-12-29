
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Logo from '../components/Logo.jsx';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const { error } = await login(email.trim(), password);

      if (error) {
        setError('Invalid email or password. Please try again.');
        return;
      }

      navigate('/', { replace: true });
    } catch (err) {
      setError('Unable to sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">

      <div className="login-card">

        {/* Branding */}
        <div className="login-brand">
          <Logo />
          <div className="login-brand-caption">
            INVENTORY MANAGEMENT SYSTEM
          </div>
        </div>

        {/* Form */}
        <div className="login-body">

          <div className="login-heading">
            <span className="login-eyebrow">ADMINISTRATOR ACCESS</span>
            <h2>Welcome Back</h2>
            <p>Sign in to manage your inventory and operations.</p>
          </div>

          <form onSubmit={handleLogin} className="login-form">

            <div className="login-field">
              <label htmlFor="admin-email">Email Address</label>

              <input
                id="admin-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your admin email"
                autoComplete="username"
                required
              />
            </div>

            <div className="login-field">
              <label htmlFor="admin-password">Password</label>

              <div className="password-wrapper">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                />

                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            {error && (
              <div className="login-error">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="login-submit"
              disabled={loading}
            >
              {loading ? 'Signing in...' : 'Sign In to Dashboard'}
            </button>

          </form>

          <div className="login-security">
            <span>🔒</span>
            Secure administrator access
          </div>

        </div>

        <div className="login-footer">
          SPECIAL LIFT GENERAL TRANSPORT
        </div>

      </div>

    </div>
  );
}
