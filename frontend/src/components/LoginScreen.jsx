import { useState, useEffect } from 'react';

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

const LOGIN_SCREEN_STYLES = `
.authPage {
  display: flex;
  min-height: 100vh;
  width: 100vw;
  align-items: stretch;
  padding: 0;
  margin: 0;
  background: #00120b;
  color: #edf5f1;
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  overflow: hidden;
  box-sizing: border-box;
  position: fixed;
  top: 0;
  left: 0;
}

.authPortal {
  display: grid;
  width: 100%;
  height: 100vh;
  grid-template-columns: 1.25fr 1fr;
  overflow: hidden;
  background: #00120b;
}

.authPortal.signupMode {
  grid-template-columns: 1fr;
}

/* =========================================================
   LEFT INTRO PANEL - Larger & Bolder Typography
   ========================================================= */
.portalIntro {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100vh;
  overflow: hidden;
  border-right: 1px solid #087b57;
  background:
    radial-gradient(ellipse at 0% 100%, #00583c66, transparent 42%),
    radial-gradient(ellipse at 100% 0%, #07483255, transparent 40%),
    #00120b;
  box-sizing: border-box;
}

.portalIntroContent {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
  padding: 44px clamp(36px, 5vw, 64px);
  width: 100%;
  box-sizing: border-box;
  overflow: hidden;
}

/* Header / Brand Left-Aligned */
.portalBrand {
  display: flex;
  width: 100%;
  max-width: 680px;
  align-items: center;
  justify-content: flex-start;
  gap: 18px;
  color: #f7faf8;
  margin-bottom: 28px;
  align-self: flex-start;
  text-align: left;
}

.portalBrandMark {
  display: block;
  width: 64px;
  height: 64px;
  flex: 0 0 auto;
  color: #ff5b12;
}

.portalBrandName {
  color: #f7faf8;
  font-size: clamp(38px, 4.2vw, 54px);
  font-weight: 900;
  letter-spacing: -.045em;
  line-height: 1;
  text-align: left;
}

.portalBrandName > span {
  color: #ff5b12;
}

.portalFormHeading h2 span {
  color: #ff5b12;
}

.portalBrandName small {
  display: block;
  margin: 6px 0 0 2px;
  color: #05c98a;
  font-size: 13.5px;
  font-weight: 850;
  letter-spacing: .2em;
  text-align: left;
}

/* Pitch & Headline left-aligned (Increased Size, Locked to 2 Lines) */
.portalPitch {
  margin-top: 14px;
  text-align: left;
  width: 100%;
  max-width: 680px;
  align-self: flex-start;
}

.portalEyebrow {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  padding: 9px 20px;
  border: 1px solid #064d39;
  border-radius: 20px;
  background: #003324;
  color: #00d296;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: .16em;
}

.portalEyebrow::before,
.portalEyebrow::after {
  width: 22px;
  height: 1px;
  background: #00c989;
  content: "";
}

.portalPitch h1 {
  margin: 0;
  color: #f7f9f6;
  font-family: Georgia, serif;
  font-size: clamp(28px, 3.2vw, 44px);
  font-weight: 700;
  letter-spacing: -.035em;
  line-height: 1.2;
  text-align: left;
  max-width: 620px;
  width: 100%;
}

.portalPitch h1 em {
  color: #00d296;
  font-style: italic;
}

.portalTagline {
  margin: 16px 0 0;
  color: #b0c7be;
  font-size: 18.5px;
  line-height: 1.55;
  max-width: 600px;
  text-align: left;
  font-weight: 500;
}

/* Features List */
.portalFeatures {
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin: 32px 0 0;
  padding: 0;
  list-style: none;
  width: 100%;
  max-width: 680px;
  align-self: flex-start;
}

.portalFeatures li {
  display: flex;
  align-items: center;
  gap: 18px;
  text-align: left;
  width: 100%;
  background: transparent;
  padding: 4px 0;
  border: none;
}

.featureIcon {
  display: grid;
  width: 48px;
  height: 48px;
  flex: 0 0 48px;
  place-items: center;
  border: 1.5px solid #08b77e;
  border-radius: 50%;
  background: #009d6e;
  color: #f1fff8;
}

.featureIcon svg {
  width: 22px;
  height: 22px;
}

.portalFeatures strong,
.portalFeatures small {
  display: block;
  text-align: left;
}

.portalFeatures strong {
  color: #f4f7f5;
  font-size: 16.5px;
  font-weight: 800;
}

.portalFeatures small {
  margin-top: 4px;
  color: #a2bcae;
  font-size: 14px;
}

/* =========================================================
   RIGHT FORM PANEL - Scaled Down Comfortably
   ========================================================= */
.portalFormPanel {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100vh;
  overflow-y: auto;
  padding: 24px;
  box-sizing: border-box;
}

.signinPanel {
  background:
    radial-gradient(ellipse at 100% 0%, #043a2a55, transparent 42%),
    #00160f;
}

/* Login Box */
.signinPanel .portalFormContent {
  box-sizing: border-box;
  display: flex;
  width: min(520px, 100%);
  flex-direction: column;
  justify-content: center;
  padding: 36px 40px;
  border: 1.5px solid #0f4735;
  border-radius: 20px;
  background: #001a12;
  box-shadow: 0 25px 70px rgba(0, 0, 0, 0.45);
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.signinPanel .portalFormContent:hover {
  border-color: #05c98a;
  border-width: 2px;
  box-shadow: 0 30px 85px rgba(5, 201, 138, 0.2);
  transform: translateY(-2px);
}

/* =========================================================
   REGISTRATION BOX - Clean & Slightly Smaller
   ========================================================= */
.authPortal.signupMode .portalFormPanel {
  padding: 24px 30px;
}

.authPortal.signupMode .portalFormContent {
  width: min(820px, 92vw);
  max-height: 90vh;
  padding: 32px 40px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.signupForm {
  display: flex;
  flex-direction: column;
  gap: 14px;
  flex: 1;
  max-height: none;
  overflow-y: auto;
  padding-right: 6px;
}

.signupSection {
  margin-top: 8px;
  text-align: left;
}

.signupSection h3 {
  margin: 0 0 10px;
  color: #05c98a;
  font-size: 11.5px;
  font-weight: 850;
  letter-spacing: .08em;
  text-transform: uppercase;
  text-align: left;
}

.signupFields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 18px;
}

.signupFields .authField {
  gap: 6px;
  text-align: left;
}

.signupFields .authField > span {
  min-height: 14px;
  color: #9cb5aa;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-align: left;
}

.signupFields .authField input {
  min-height: 42px;
  font-size: 13.5px;
  border-radius: 10px;
  padding: 0 14px;
}

.signupFields .signupWideField {
  grid-column: 1 / -1;
}

.signupForm .portalSubmit {
  margin-top: 18px;
  min-height: 48px;
  font-size: 14.5px;
  flex-shrink: 0;
}

/* Header & Form Details */
.portalPromise {
  position: absolute;
  top: 28px;
  right: 36px;
  display: flex;
  align-items: center;
  gap: 10px;
  color: #a5bbb2;
  font-size: 12.5px;
  line-height: 1.45;
}

.portalPromise > span {
  display: grid;
  width: 38px;
  height: 38px;
  place-items: center;
  border: 1px solid #0f4d39;
  border-radius: 50%;
  background: #042d20;
  color: #05c98a;
}

.portalPromise > span svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

.portalPromise > small {
  display: block;
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 800;
  line-height: 1.35;
}

.portalFormHeading {
  margin-bottom: 20px;
  text-align: center;
}

.portalFormHeading h2 {
  margin: 0 0 6px;
  color: #f6f8f6;
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  font-size: clamp(24px, 2.6vw, 30px);
  font-weight: 850;
  letter-spacing: -.035em;
  text-align: center;
}

.portalFormHeading p {
  margin: 0;
  color: #8da499;
  font-size: 13.5px;
  line-height: 1.5;
  text-align: center;
}

.authTabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 20px;
  padding: 5px;
  border: 1px solid #0f4232;
  border-radius: 12px;
  background: #00120a;
}

.authTabs button {
  min-height: 40px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: #7c9488;
  font-size: 13.5px;
  font-weight: 800;
  cursor: pointer;
  transition: all 0.2s;
}

.authTabs button.selected {
  background: #05c98a;
  color: #00160f;
  font-weight: 900;
  box-shadow: 0 3px 14px rgba(5, 201, 138, 0.3);
}

.portalAuthForm {
  display: flex;
  flex-direction: column;
  gap: 14px;
  text-align: left;
}

.authField {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 6px;
  text-align: left;
}

.authField > span,
.portalFieldLabel {
  min-height: 14px;
  color: #8fa69c;
  font-size: 11.5px;
  font-weight: 800;
  letter-spacing: .08em;
  text-align: left;
}

.authField i {
  color: #05c98a;
  font-style: normal;
}

.authField input {
  width: 100%;
  min-height: 46px;
  padding: 0 16px;
  border: 1.5px solid #0f4a37;
  border-radius: 11px;
  outline: 0;
  background: #00120a;
  color: #ffffff;
  font-size: 14.5px;
  font-weight: 600;
  transition: border-color .2s, box-shadow .2s;
  box-sizing: border-box;
}

.authField input::placeholder {
  color: #587168;
}

.authField input:focus {
  border-color: #05c98a;
  box-shadow: 0 0 0 3px rgba(5, 201, 138, 0.16);
}

.passwordLabelRow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 2px;
}

.authPasswordControl {
  position: relative;
  display: block;
}

.authPasswordControl input {
  padding-right: 48px;
}

.authPasswordToggle {
  position: absolute;
  top: 50%;
  right: 14px;
  display: grid;
  width: 28px;
  height: 28px;
  padding: 0;
  place-items: center;
  transform: translateY(-50%);
  border: 0;
  background: transparent;
  color: #7c9488;
  cursor: pointer;
}

.authPasswordToggle:hover,
.authPasswordToggle:focus-visible {
  color: #05c98a;
}

.authPasswordToggle svg {
  width: 18px;
  height: 18px;
}

.inlineFormLink,
.backToSignIn {
  padding: 0;
  border: 0;
  background: none;
  color: #05c98a;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
}

.rememberStation {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 6px 0 2px;
  color: #8da499;
  font-size: 13px;
  cursor: pointer;
  font-weight: 600;
  text-align: left;
}

.rememberStation input {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: #05c98a;
  cursor: pointer;
}

.portalSubmit {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 48px;
  margin-top: 6px;
  border: 0;
  border-radius: 11px;
  background: #05c98a;
  color: #00160f;
  font-size: 14.5px;
  font-weight: 900;
  letter-spacing: .03em;
  cursor: pointer;
  box-shadow: 0 6px 20px rgba(5, 201, 138, 0.3);
  transition: all .2s;
  width: 100%;
}

.portalSubmit svg {
  width: 19px;
  height: 19px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2.5;
}

.portalSubmit:hover {
  transform: translateY(-1px);
  background: #17d99b;
}

.portalSubmit:disabled {
  transform: none;
  cursor: wait;
  opacity: .65;
}

.portalOr {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 18px 0;
  color: #6b8277;
  font-size: 11px;
  font-weight: 850;
  letter-spacing: .05em;
  white-space: nowrap;
}

.portalOr::before,
.portalOr::after {
  height: 1px;
  flex: 1;
  background: #0f4232;
  content: "";
}

.portalGoogleButton {
  display: flex;
  width: 100%;
  min-height: 46px;
  align-items: center;
  justify-content: center;
  gap: 12px;
  border: 1.5px solid #0f4735;
  border-radius: 11px;
  background: #00120a;
  color: #ffffff;
  font-size: 14px;
  font-weight: 800;
  cursor: pointer;
  transition: all .2s;
}

.portalGoogleButton:hover {
  border-color: #05c98a;
  background: #032b1f;
}

.portalRegisterPrompt {
  margin: 20px 0 0;
  color: #8da499;
  font-size: 13px;
  text-align: center;
  font-weight: 600;
}

.portalRegisterPrompt button {
  padding: 0;
  border: 0;
  background: none;
  color: #05c98a;
  font-size: inherit;
  font-weight: 850;
  cursor: pointer;
}

.portalMessage {
  margin: 12px 0 0;
  padding: 12px 16px;
  border-radius: 10px;
  font-size: 12.5px;
  font-weight: 800;
  text-align: left;
}

.portalMessage.error {
  border: 1px solid #7f2b23;
  background: #3b1713;
  color: #ffb8b0;
}

.portalMessage.success {
  border: 1px solid #0e523b;
  background: #042d20;
  color: #8de0b4;
}

/* =========================================================
   FULL-SCREEN REGISTRATION MODE (Hides Left Panel)
   ========================================================= */
.authPage.signup-active {
  display: block !important;
  overflow-y: auto !important;
}

.authPage.signup-active .authPortal {
  display: block !important;
  height: auto !important;
  min-height: 100vh !important;
}

.authPage.signup-active .portalIntro {
  display: none !important;
}

.authPage.signup-active .portalFormPanel {
  width: 100vw !important;
  max-width: 100vw !important;
  min-height: 100vh !important;
  padding: 30px 16px !important;
  box-sizing: border-box !important;
}

.authPage.signup-active .portalFormContent {
  width: min(820px, 92vw) !important;
  max-width: 820px !important;
  margin: 0 auto !important;
  padding: 32px 40px !important;
}

@media (max-width: 1024px) {
  .authPortal {
    grid-template-columns: 1fr;
  }
}

/* =========================================================
   MOBILE VIEW - Compact Login Box (Desktop untouched)
   ========================================================= */
@media (max-width: 800px) {
  .authPage {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100dvh;
    min-height: 100dvh;
    overflow-y: auto;
    overflow-x: hidden;
  }

  .authPortal {
    display: flex;
    flex-direction: column;
    height: auto;
    min-height: 100dvh;
    overflow: visible;
  }

  .portalIntro {
    display: none;
  }

  .portalPromise {
    display: none;
  }

  .portalFormPanel {
    height: auto;
    min-height: 100dvh;
    padding: 16px 14px;
    align-items: center;
    justify-content: center;
    overflow: visible;
  }

  .signinPanel .portalFormContent {
    width: min(360px, 100%);
    padding: 20px 18px;
    border-radius: 16px;
    box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45);
  }

  .signinPanel .portalFormContent:hover {
    transform: none;
    border-width: 1.5px;
    box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45);
  }

  .portalFormHeading {
    margin-bottom: 14px;
  }

  .portalFormHeading h2 {
    font-size: 20px;
    margin-bottom: 4px;
  }

  .portalFormHeading p {
    font-size: 12px;
    line-height: 1.4;
  }

  .authTabs {
    margin-bottom: 14px;
    padding: 4px;
    gap: 6px;
    border-radius: 10px;
  }

  .authTabs button {
    min-height: 34px;
    font-size: 12.5px;
    border-radius: 8px;
  }

  .portalAuthForm {
    gap: 10px;
  }

  .authField {
    gap: 4px;
  }

  .authField > span,
  .portalFieldLabel {
    font-size: 10.5px;
  }

  .authField input,
  .signupFields .authField input {
    min-height: 40px;
    padding: 0 12px;
    font-size: 13.5px;
    border-radius: 9px;
  }

  .authPasswordControl input {
    padding-right: 40px;
  }

  .authPasswordToggle {
    right: 10px;
  }

  .inlineFormLink,
  .backToSignIn {
    font-size: 11.5px;
  }

  .rememberStation {
    margin: 2px 0;
    font-size: 11.5px;
    gap: 8px;
  }

  .rememberStation input {
    width: 14px;
    height: 14px;
  }

  .portalSubmit,
  .signupForm .portalSubmit {
    min-height: 40px;
    margin-top: 4px;
    font-size: 13px;
    border-radius: 9px;
  }

  .portalSubmit svg {
    width: 16px;
    height: 16px;
  }

  .portalOr {
    margin: 12px 0;
    font-size: 10px;
  }

  .portalGoogleButton {
    min-height: 40px;
    font-size: 13px;
    gap: 10px;
    border-radius: 9px;
  }

  .portalRegisterPrompt {
    margin: 12px 0 0;
    font-size: 12px;
  }

  .portalMessage {
    margin-top: 10px;
    padding: 9px 12px;
    font-size: 12px;
  }

  /* Compact Registration Mode on Mobile */
  .authPage.signup-active .portalFormPanel {
    width: 100% !important;
    max-width: 100% !important;
    min-height: 100dvh !important;
    padding: 16px 12px 24px !important;
  }

  .authPage.signup-active .portalFormContent {
    width: min(400px, 100%) !important;
    max-width: 100% !important;
    max-height: none !important;
    padding: 20px 16px !important;
    border-radius: 16px !important;
  }

  .signupForm {
    overflow-y: visible;
    padding-right: 0;
    gap: 10px;
  }

  .signupFields {
    grid-template-columns: 1fr;
    gap: 10px;
  }
}

@media (max-width: 480px) {
  .portalFormPanel {
    padding: 12px;
  }

  .signinPanel .portalFormContent {
    width: min(336px, 100%);
    padding: 18px 15px;
  }

  .portalFormHeading h2 {
    font-size: 19px;
  }
}
`;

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
      <style>{LOGIN_SCREEN_STYLES}</style>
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
