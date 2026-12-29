import { useLayoutEffect, useRef, useState } from "react";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const MAX_GOOGLE_BUTTON_WIDTH = 360;
const GOOGLE_SCRIPT_ID = "google-identity-services";

let googleScriptPromise;
let initializedClientId;

const loadGoogleIdentityServices = () => {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  if (googleScriptPromise) return googleScriptPromise;

  googleScriptPromise = new Promise((resolve, reject) => {
    const existingScript = document.getElementById(GOOGLE_SCRIPT_ID);
    if (existingScript) {
      existingScript.addEventListener("load", () => resolve(window.google), { once: true });
      existingScript.addEventListener("error", reject, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.id = GOOGLE_SCRIPT_ID;
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.google);
    script.onerror = () => reject(new Error("Google sign-in could not be loaded."));
    document.head.appendChild(script);
  });

  return googleScriptPromise;
};

const GoogleSignInButton = ({ onCredential, disabled = false }) => {
  const containerRef = useRef(null);
  const buttonRef = useRef(null);
  const credentialInFlightRef = useRef(false);
  const onCredentialRef = useRef(onCredential);
  const [buttonWidth, setButtonWidth] = useState(MAX_GOOGLE_BUTTON_WIDTH);
  const [isScriptLoading, setIsScriptLoading] = useState(true);
  const [scriptError, setScriptError] = useState("");

  onCredentialRef.current = onCredential;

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

  useLayoutEffect(() => {
    let active = true;

    if (!GOOGLE_CLIENT_ID) {
      setIsScriptLoading(false);
      return undefined;
    }

    loadGoogleIdentityServices()
      .then((google) => {
        if (!active || !google?.accounts?.id || !buttonRef.current) return;

        if (initializedClientId !== GOOGLE_CLIENT_ID) {
          google.accounts.id.initialize({
            client_id: GOOGLE_CLIENT_ID,
            callback: ({ credential }) => {
              if (!credential || credentialInFlightRef.current) return;
              credentialInFlightRef.current = true;
              Promise.resolve(onCredentialRef.current(credential))
                .finally(() => {
                  credentialInFlightRef.current = false;
                });
            },
          });
          initializedClientId = GOOGLE_CLIENT_ID;
        }

        buttonRef.current.replaceChildren();
        google.accounts.id.renderButton(buttonRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rect",
          logo_alignment: "left",
          width: buttonWidth,
          locale: "en",
        });
        setScriptError("");
        setIsScriptLoading(false);
      })
      .catch((error) => {
        if (!active) return;
        setScriptError(error.message || "Google sign-in could not be loaded.");
        setIsScriptLoading(false);
      });

    return () => {
      active = false;
    };
  }, [buttonWidth]);

  if (!GOOGLE_CLIENT_ID) {
    return (
      <p role="alert" className="rounded-lg border border-amber-300/20 bg-amber-300/10 px-4 py-3 text-center text-xs text-amber-100">
        Google sign-in needs VITE_GOOGLE_CLIENT_ID in client/.env.
      </p>
    );
  }

  if (scriptError) {
    return (
      <p role="alert" className="rounded-lg border border-amber-300/20 bg-amber-300/10 px-4 py-3 text-center text-xs text-amber-100">
        {scriptError}
      </p>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative flex w-full min-w-0 justify-center transition-opacity ${disabled ? "pointer-events-none opacity-60" : ""}`}
      aria-busy={disabled || isScriptLoading}
    >
      {isScriptLoading && (
        <div className="h-10 w-full max-w-[360px] animate-pulse rounded-md border border-white/10 bg-white/[0.06]" />
      )}
      <div ref={buttonRef} className={isScriptLoading ? "absolute inset-0 invisible" : "flex justify-center"} />
    </div>
  );
};

export default GoogleSignInButton;
