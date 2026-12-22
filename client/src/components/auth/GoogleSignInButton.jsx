import { useLayoutEffect, useRef, useState } from "react";
import { GoogleLogin } from "@react-oauth/google";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const MAX_GOOGLE_BUTTON_WIDTH = 360;

const GoogleSignInButton = ({ onCredential, disabled = false }) => {
  const containerRef = useRef(null);
  const [buttonWidth, setButtonWidth] = useState(MAX_GOOGLE_BUTTON_WIDTH);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const updateButtonWidth = () => {
      const availableWidth = Math.floor(container.getBoundingClientRect().width);
      if (availableWidth > 0) {
        setButtonWidth(Math.min(MAX_GOOGLE_BUTTON_WIDTH, availableWidth));
      }
    };

    updateButtonWidth();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateButtonWidth);
      return () => window.removeEventListener("resize", updateButtonWidth);
    }

    const resizeObserver = new ResizeObserver(updateButtonWidth);
    resizeObserver.observe(container);
    return () => resizeObserver.disconnect();
  }, []);

  if (!GOOGLE_CLIENT_ID) {
    return (
      <p role="alert" className="rounded-lg border border-amber-300/20 bg-amber-300/10 px-4 py-3 text-center text-xs text-amber-100">
        Google sign-in needs VITE_GOOGLE_CLIENT_ID in client/.env.
      </p>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`flex w-full min-w-0 justify-center transition-opacity ${disabled ? "pointer-events-none opacity-60" : ""}`}
    >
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
        width={String(buttonWidth)}
        locale="en"
      />
    </div>
  );
};

export default GoogleSignInButton;
