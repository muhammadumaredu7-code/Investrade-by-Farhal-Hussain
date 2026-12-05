import { GoogleLogin } from "@react-oauth/google";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

const GoogleSignInButton = ({ onCredential, disabled = false }) => {
  if (!GOOGLE_CLIENT_ID) {
    return (
      <p role="alert" className="rounded-lg border border-amber-300/20 bg-amber-300/10 px-4 py-3 text-center text-xs text-amber-100">
        Google sign-in needs VITE_GOOGLE_CLIENT_ID in client/.env.
      </p>
    );
  }

  return (
    <div className={`flex justify-center transition-opacity ${disabled ? "pointer-events-none opacity-60" : ""}`}>
      <GoogleLogin
        onSuccess={({ credential }) => {
          if (credential) void onCredential(credential);
        }}
        onError={() => onCredential(null, "Google could not complete sign-in. Please try again.")}
        theme="outline"
        size="large"
        text="continue_with"
        shape="rect"
        logo_alignment="left"
        width="360"
        locale="en"
      />
    </div>
  );
};

export default GoogleSignInButton;
