import { useState, useEffect } from 'react';
import './LoginScreen.css';

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  'http://localhost:8080'
).replace(/\/$/, '');

const GOOGLE_AUTH_URL = import.meta.env.VITE_GOOGLE_AUTH_URL;

const WHATSAPP_ADMIN_DEFAULT_MODULES = [
  'WHATSAPP_INBOX',
  'WHATSAPP_CONTACTS',
  'WHATSAPP_TEMPLATES',
  'WHATSAPP_AUTOMATION',
  'WHATSAPP_SETTINGS'
];

const INITIAL_FORM = {
  businessName: '',
  ownerName: '',
  email: '',
  password: '',
  phoneNumber: '',
  whatsappNumber: '',
  line1: '',
  line2: '',
  area: '',
  zipCode: '',
  state: '',
  latitude: '',
  longitude: ''
};

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" width="20" height="20">
      <path fill="#FFC107" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15Z" />
      <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.6-5.1c-1.8 1.2-4 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20 20 0 0 0 24 44Z" />
      <path fill="#4A90E2" d="M12.6 27.6a12 12 0 0 1 0-7.2v-5.3H5.8a20 20 0 0 0 0 17.8l6.8-5.3Z" />
      <path fill="#EA4335" d="M24 12c3 0 5.6 1 7.7 3l5.8-5.8A19.3 19.3 0 0 0 24 4 20 20 0 0 0 5.8 15.1l6.8 5.3C14.2 15.6 18.7 12 24 12Z" />
    </svg>
  );
}

function FeatureIcon({ type }) {
  const iconPaths = {
    sync: <path d="m13.2 2-9 11h6.1L9.8 22l9-12h-6.1L13.2 2Z" />,
    kitchen: (
      <>
        <path d="M3 11 12 4l9 7v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-8Z" />
        <path d="M8 20v-5a4 4 0 0 1 8 0v5M9 8l3 2 3-2" />
      </>
    ),
    secure: (
      <>
        <path d="M12 3 20 6v5c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10V6l8-3Z" />
        <path d="m8.5 12 2.2 2.2 4.8-4.8" />
      </>
    )
  };

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {iconPaths[type]}
    </svg>
  );
}

function FormField({
  label,
  name,
  value,
  onChange,
  type = 'text',
  required = false,
  placeholder = '',
  className = '',
  ...props
}) {
  return (
    <label className={`authField lg-field ${className}`.trim()}>
      <span>{label}{required && <i> *</i>}</span>
      <input
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        {...props}
      />
    </label>
  );
}

function PasswordField({
  label,
  name,
  value,
  onChange,
  required = false,
  placeholder = '',
  ...props
}) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <label className="authField lg-field">
      {label && <span>{label}{required && <i> *</i>}</span>}
      <span className="authPasswordControl">
        <input
          name={name}
          type={isVisible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          required={required}
          minLength={8}
          maxLength={16}
          {...props}
        />
        <button
          type="button"
          className="authPasswordToggle"
          aria-label={isVisible ? 'Hide password' : 'Show password'}
          aria-pressed={isVisible}
          onClick={() => setIsVisible(visible => !visible)}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {isVisible ? (
              <>
                <path d="M3 3l18 18" />
                <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5 0 8.5 4.2 9.5 7-.3.9-1 2-2 3" />
                <path d="M6.2 6.2C4.2 7.5 3 9.6 2.5 12c.8 2.4 3.8 7 9.5 7 1.1 0 2.1-.2 3-.5" />
              </>
            ) : (
              <>
                <path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" />
                <circle cx="12" cy="12" r="2.5" />
              </>
            )}
          </svg>
        </button>
      </span>
    </label>
  );
}

export default function LoginScreen({ onLoginSuccess }) {
  const [currentView, setCurrentView] = useState(() =>
    localStorage.getItem('open_forgot_password') === 'true' ? 'forgot' : 'signin'
  );
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [forgotEmail, setForgotEmail] = useState(() =>
    localStorage.getItem('open_forgot_password') === 'true'
      ? localStorage.getItem('user_email') || ''
      : ''
  );
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('error');
  const [loading, setLoading] = useState(false);
  const [rememberStation, setRememberStation] = useState(true);

  useEffect(() => {
    localStorage.removeItem('open_forgot_password');
    if (window.location.hash === '#forgot') {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const openView = (view) => {
    setCurrentView(view);
    setMessage('');
    setMessageType('error');
  };

  const handleInputChange = (event) => {
    const { name, value } = event.target;
    setFormData(current => ({ ...current, [name]: value }));
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword })
      });
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.message || 'Invalid email or password.');
        return;
      }
      if (!data.token) {
        setMessage('Login succeeded, but server did not return an auth token.');
        return;
      }
      await new Promise(resolve => window.setTimeout(resolve, 800));

      const storage = rememberStation ? localStorage : sessionStorage;
      storage.setItem('auth_token', data.token);
      storage.setItem('user_email', loginEmail);
      storage.setItem('userEmail', loginEmail);

      let resolvedRole = data.role || data.user?.role || '';
      let resolvedModules = Array.isArray(data.allowedModules)
        ? data.allowedModules
        : Array.isArray(data.user?.allowedModules)
        ? data.user.allowedModules
        : null;

      if (!resolvedRole || !Array.isArray(resolvedModules)) {
        try {
          const meRes = await fetch(
            `${API_BASE_URL}/api/v1/auth/me?email=${encodeURIComponent(loginEmail)}`,
            { headers: { Authorization: `Bearer ${data.token}` } }
          );
          if (meRes.ok) {
            const meData = await meRes.json();
            resolvedRole = meData.role || resolvedRole || 'RESTAURANT_USER';
            resolvedModules = Array.isArray(meData.allowedModules)
              ? meData.allowedModules
              : [];
          }
        } catch {
          // Ignore if /auth/me is unavailable
        }
      }

      resolvedRole = resolvedRole || 'RESTAURANT_USER';
      if (resolvedRole === 'WHATSAPP_ADMIN' && (!Array.isArray(resolvedModules) || resolvedModules.length === 0)) {
        resolvedModules = WHATSAPP_ADMIN_DEFAULT_MODULES;
      }

      storage.setItem('user_role', resolvedRole);
      if (Array.isArray(resolvedModules)) {
        storage.setItem('allowed_modules', JSON.stringify(resolvedModules));
      }

      onLoginSuccess({
        ...data,
        email: loginEmail,
        role: resolvedRole,
        allowedModules: resolvedModules,
        redirectTo: resolvedRole === 'WHATSAPP_ADMIN' ? '/whatsapp-dashboard' : undefined
      });
    } catch {
      setMessage('Could not connect to the server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (event) => {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: formData.email,
          password: formData.password,
          businessName: formData.businessName,
          ownerName: formData.ownerName,
          phoneNumber: formData.phoneNumber,
          whatsappNumber: formData.whatsappNumber,
          address: {
            line1: formData.line1,
            line2: formData.line2,
            area: formData.area,
            zipCode: formData.zipCode,
            state: formData.state
          },
          location: {
            latitude: Number.parseFloat(formData.latitude) || 0,
            longitude: Number.parseFloat(formData.longitude) || 0
          }
        })
      });
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.message || 'Registration failed. Please check your details.');
        return;
      }
      setMessageType('success');
      setMessage('Your account is ready. Sign in to continue.');
      setCurrentView('signin');
      setLoginEmail(formData.email);
    } catch {
      setMessage('Could not connect to the server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (event) => {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail })
      });
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.message || 'Unable to send OTP.');
        return;
      }
      setMessageType('success');
      setMessage('6-digit OTP sent to your email! Enter it below.');
      setCurrentView('verify-otp');
    } catch {
      setMessage('Could not connect to the server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndReset = async (event) => {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/reset-password-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail, otp: otpCode, newPassword })
      });
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.error || 'Failed to reset password.');
        return;
      }
      setMessageType('success');
      setMessage('Password successfully reset! Please sign in.');
      setTimeout(() => {
        setCurrentView('signin');
      }, 2000);
    } catch {
      setMessage('Could not connect to the server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = () => {
    if (!GOOGLE_AUTH_URL) {
      setMessage('Google sign-in is not configured yet. Set VITE_GOOGLE_AUTH_URL to your OAuth sign-in endpoint.');
      setMessageType('error');
      return;
    }
    window.location.assign(GOOGLE_AUTH_URL);
  };

  return (
    <main className={`authPage lg-auth-page ${currentView === 'signup' ? 'signup-active' : ''}`}>
      <section className={`authPortal lg-auth-portal${currentView === 'signup' ? ' signupMode lg-signup-mode' : ''}`} aria-label="Orders24 restaurant portal">
        <aside className="portalIntro lg-portal-intro">
          <div className="portalIntroContent lg-portal-intro-content">
            <div className="portalBrand lg-portal-brand">
              <svg aria-hidden="true" viewBox="0 0 64 64" className="portalBrandMark">
                <circle cx="31" cy="32" r="25" fill="none" stroke="currentColor" strokeWidth="7" strokeDasharray="130 30" transform="rotate(-42 31 32)" />
                <path d="m17 32 10 10 23-27" fill="none" stroke="#ff5b12" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="portalBrandName">Orders<span>24</span><small>BY AADVIK</small></span>
            </div>

            <div className="portalPitch">
              <span className="portalEyebrow">RESTAURANT MANAGEMENT SYSTEM</span>
              <h1>
                Good food, great operations,<br />
                <span style={{ whiteSpace: 'nowrap' }}><em>better dining.</em></span>
              </h1>
              <p className="portalTagline">Manage your restaurant, streamline operations, and give your customers an exceptional dining experience.</p>
            </div>

            <ul className="portalFeatures lg-portal-features">
              <li>
                <span className="featureIcon"><FeatureIcon type="sync" /></span>
                <span><strong>100% Real-Time Table Sync</strong><small>Instant order flow between floor and kitchen</small></span>
              </li>
              <li>
                <span className="featureIcon"><FeatureIcon type="kitchen" /></span>
                <span><strong>Kitchen & Bar Precision</strong><small>Smart ticket routing and prep timing</small></span>
              </li>
              <li>
                <span className="featureIcon"><FeatureIcon type="secure" /></span>
                <span><strong>Safe & Secure Payments</strong><small>Protected transactions and secure payment processing</small></span>
              </li>
            </ul>
          </div>
        </aside>

        <section className="portalFormPanel signinPanel lg-portal-form-panel">
          {currentView !== 'signup' && (
            <div className="portalPromise">
              <span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 3v8m3-8v8M5 3v5a4 4 0 0 0 8 0V3m-4 9v9m8-18v18m0-18c3 2 4 6 0 8" /></svg></span>
              <small>Smart Restaurant.<br />Better Tomorrow.</small>
            </div>
          )}
          <div className="portalFormContent lg-portal-form-content">
            {currentView === 'signup' && (
              <div className="authTabs" role="tablist" aria-label="Choose sign in or create account">
                <button type="button" role="tab" aria-selected={false} onClick={() => openView('signin')}>Sign In</button>
                <button type="button" role="tab" aria-selected className="selected" onClick={() => openView('signup')}>Create Account</button>
              </div>
            )}

            <header className="portalFormHeading">
              <h2>
                {currentView === 'signup'
                  ? 'Restaurant Onboarding'
                  : currentView === 'forgot'
                  ? 'Reset password'
                  : currentView === 'verify-otp'
                  ? 'Enter 6-digit code'
                  : <>Sign In to Orders<span>24</span></>}
              </h2>
              <p>
                {currentView === 'signup'
                  ? 'Register your restaurant and configure your administrative profile.'
                  : currentView === 'forgot'
                  ? 'Enter your email to receive a 6-digit verification code.'
                  : currentView === 'verify-otp'
                  ? 'Enter the OTP sent to your email and your new password.'
                  : 'Log in to your restaurant portal and management console'}
              </p>
            </header>

            {currentView === 'signin' && (
              <div className="authTabs" role="tablist" aria-label="Choose sign in or create account">
                <button type="button" role="tab" aria-selected className="selected" onClick={() => openView('signin')}>Sign In</button>
                <button type="button" role="tab" aria-selected={false} onClick={() => openView('signup')}>Create Account</button>
              </div>
            )}

            {currentView === 'signin' && (
              <form className="portalAuthForm lg-portal-auth-form" onSubmit={handleLogin}>
                <FormField className="signinEmailField" label="EMAIL ADDRESS" type="email" value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} placeholder="operator@restaurant.com" required autoComplete="email" />
                <div className="passwordLabelRow">
                  <span className="portalFieldLabel">PASSWORD <i>*</i></span>
                  <button type="button" className="inlineFormLink" onClick={() => openView('forgot')}>Forgot Password?</button>
                </div>
                <PasswordField label="" value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} placeholder="••••••••••••" required autoComplete="current-password" />
                <label className="rememberStation lg-remember-station">
                  <input type="checkbox" checked={rememberStation} onChange={(event) => setRememberStation(event.target.checked)} />
                  <span>Remember this station / Keep me signed in</span>
                </label>
                <button className="portalSubmit lg-portal-submit" type="submit" disabled={loading}>
                  <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5M10 17l5-5-5-5m5 5H3" /></svg>
                  {loading ? 'Signing in…' : 'SIGN IN TO PORTAL'}
                </button>
              </form>
            )}

            {currentView === 'signup' && (
              <form className="portalAuthForm signupForm lg-portal-auth-form lg-signup-form" onSubmit={handleRegister}>
                <div className="signupSection">
                  <h3>Business & Owner Information</h3>
                  <div className="signupFields lg-signup-fields">
                    <FormField label="Business Name" name="businessName" value={formData.businessName} onChange={handleInputChange} placeholder="e.g. Spice Garden" required />
                    <FormField label="Owner Name" name="ownerName" value={formData.ownerName} onChange={handleInputChange} placeholder="e.g. John Doe" required />
                    <FormField label="Email Address" name="email" type="email" value={formData.email} onChange={handleInputChange} placeholder="owner@restaurant.com" required />
                    <PasswordField label="Password (8-16 chars)" name="password" value={formData.password} onChange={handleInputChange} placeholder="••••••••" required />
                    <FormField label="Phone Number (10 digits)" name="phoneNumber" type="tel" value={formData.phoneNumber} onChange={handleInputChange} placeholder="9876543210" required />
                    <FormField label="WhatsApp Number" name="whatsappNumber" type="tel" value={formData.whatsappNumber} onChange={handleInputChange} placeholder="9876543210" />
                  </div>
                </div>
                <div className="signupSection">
                  <h3>Address & GPS Location</h3>
                  <div className="signupFields lg-signup-fields">
                    <FormField className="signupWideField" label="Address Line 1" name="line1" value={formData.line1} onChange={handleInputChange} placeholder="Street address or building name" required />
                    <FormField label="Address Line 2" name="line2" value={formData.line2} onChange={handleInputChange} placeholder="Suite, floor, etc. (optional)" />
                    <FormField label="Area" name="area" value={formData.area} onChange={handleInputChange} placeholder="Locality or neighborhood" />
                    <FormField label="Zip Code" name="zipCode" value={formData.zipCode} onChange={handleInputChange} placeholder="6-digit postal code" required />
                    <FormField label="State" name="state" value={formData.state} onChange={handleInputChange} placeholder="State/Province" required />
                    <FormField label="Latitude" name="latitude" type="number" step="any" value={formData.latitude} onChange={handleInputChange} placeholder="e.g. 28.6139" required />
                    <FormField label="Longitude" name="longitude" type="number" step="any" value={formData.longitude} onChange={handleInputChange} placeholder="e.g. 77.2090" required />
                  </div>
                </div>
                <button className="portalSubmit lg-portal-submit" type="submit" disabled={loading}>{loading ? 'Submitting…' : 'Complete Registration'}</button>
              </form>
            )}

            {currentView === 'forgot' && (
              <form className="portalAuthForm lg-portal-auth-form" onSubmit={handleForgotPassword}>
                <FormField label="EMAIL ADDRESS" type="email" value={forgotEmail} onChange={(event) => setForgotEmail(event.target.value)} placeholder="operator@restaurant.com" required />
                <button className="portalSubmit lg-portal-submit" type="submit" disabled={loading}>{loading ? 'Sending OTP…' : 'SEND 6-DIGIT OTP'}</button>
                <button type="button" className="backToSignIn" onClick={() => openView('signin')}>← Back to sign in</button>
              </form>
            )}

            {currentView === 'verify-otp' && (
              <form className="portalAuthForm lg-portal-auth-form" onSubmit={handleVerifyAndReset}>
                <FormField label="ENTER 6-DIGIT OTP" value={otpCode} onChange={(event) => setOtpCode(event.target.value)} placeholder="123456" maxLength={6} required />
                <PasswordField label="NEW PASSWORD (8-16 chars)" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="••••••••" required />
                <button className="portalSubmit lg-portal-submit" type="submit" disabled={loading}>{loading ? 'Verifying…' : 'UPDATE PASSWORD'}</button>
                <button type="button" className="backToSignIn" onClick={() => openView('signin')}>← Back to sign in</button>
              </form>
            )}

            {currentView !== 'signup' && currentView !== 'verify-otp' && currentView !== 'forgot' && (
              <>
                <div className="portalOr"><span>OR SIGN IN WITH</span></div>
                <button className="portalGoogleButton lg-google-btn" type="button" onClick={handleGoogleSignIn}><GoogleIcon />Continue with Google</button>
              </>
            )}

            {currentView !== 'signup' && currentView !== 'verify-otp' && currentView !== 'forgot' && (
              <p className="portalRegisterPrompt">
                Don’t have a restaurant account?{' '}
                <button type="button" onClick={() => openView('signup')}>
                  Register your restaurant
                </button>
              </p>
            )}

            {message && <p className={`portalMessage ${messageType}`} role="status">{message}</p>}
          </div>
        </section>
      </section>
    </main>
  );
}
