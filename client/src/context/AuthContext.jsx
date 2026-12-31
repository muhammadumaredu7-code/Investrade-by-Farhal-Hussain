import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  API_BASE_URL,
  apiFetch,
  clearAuthToken,
  setAuthToken
} from "../config/api.js";
import { AuthContext } from "./authContext.js";

const readResponse = async (response) => {
  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw new Error(
      "The authentication service returned an invalid response. Please try again later.",
      { cause: error }
    );
  }
  if (!response.ok || !result.success) {
    throw new Error(result.message || "Authentication request failed.");
  }
  return result;
};

const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const authRevisionRef = useRef(0);

  const refreshUser = useCallback(async () => {
    const requestRevision = authRevisionRef.current;
    const response = await apiFetch(`${API_BASE_URL}/api/users/me`, {
      credentials: "include",
      cache: "no-store"
    });
    if (response.status === 401) {
      if (requestRevision === authRevisionRef.current) clearAuthToken();
      setUser((currentUser) => (
        requestRevision === authRevisionRef.current ? null : currentUser
      ));
      return null;
    }
    const result = await readResponse(response);
    if (requestRevision === authRevisionRef.current && !result.user) clearAuthToken();
    setUser((currentUser) => (
      requestRevision === authRevisionRef.current ? result.user : currentUser
    ));
    return result.user;
  }, []);

  const updateUser = useCallback((updatedUser) => {
    if (!updatedUser || typeof updatedUser !== "object") {
      throw new Error("The updated profile could not be synchronized.");
    }
    setUser((currentUser) => currentUser
      ? { ...currentUser, ...updatedUser }
      : updatedUser);
    return updatedUser;
  }, []);

  useEffect(() => {
    let active = true;
    const loadSession = async () => {
      try {
        await refreshUser();
      } catch (error) {
        if (active) console.error("Unable to restore the Investrade session.", error);
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void loadSession();
    return () => {
      active = false;
    };
  }, [refreshUser]);

  useEffect(() => {
    const handleSessionExpired = () => {
      authRevisionRef.current += 1;
      setUser(null);
    };
    window.addEventListener("investrade:session-expired", handleSessionExpired);
    return () => {
      window.removeEventListener("investrade:session-expired", handleSessionExpired);
    };
  }, []);

  const requestAuth = useCallback(async (path, credentials) => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 45000);
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/${path}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials),
        signal: controller.signal
      });
      return await readResponse(response);
    } catch (error) {
      if (error.name === "AbortError") {
        throw new Error(
          "The server is taking too long to respond. Please try again.",
          { cause: error }
        );
      }
      throw error;
    } finally {
      window.clearTimeout(timeoutId);
    }
  }, []);

  const authenticate = useCallback(async (path, credentials) => {
    const result = await requestAuth(path, credentials);
    setAuthToken(result.token);
    authRevisionRef.current += 1;
    setUser(result.user);
    return result.user;
  }, [requestAuth]);

  const signInWithGoogle = useCallback(
    (credential) => authenticate("google", { credential }),
    [authenticate]
  );
  const signInWithEmail = useCallback(
    (email, password) => authenticate("login", { email, password }),
    [authenticate]
  );
  const signUpWithEmail = useCallback(
    (name, email, password) => requestAuth("signup", { name, email, password }),
    [requestAuth]
  );
  const verifyEmailCode = useCallback(
    (email, code) => authenticate("verify-email", { email, code }),
    [authenticate]
  );
  const resendVerificationCode = useCallback(
    (email) => requestAuth("resend-verification", { email }),
    [requestAuth]
  );
  const requestPasswordReset = useCallback(
    (email) => requestAuth("password-reset/request", { email }),
    [requestAuth]
  );
  const verifyPasswordResetCode = useCallback(
    (email, code) => requestAuth("password-reset/verify", { email, code }),
    [requestAuth]
  );
  const completePasswordReset = useCallback(
    (email, verificationToken, newPassword) => requestAuth(
      "password-reset/complete",
      { email, verificationToken, newPassword }
    ),
    [requestAuth]
  );

  const signOut = useCallback(async () => {
    const response = await apiFetch(`${API_BASE_URL}/api/auth/logout`, {
      method: "POST",
      credentials: "include"
    });
    await readResponse(response);
    clearAuthToken();
    authRevisionRef.current += 1;
    setUser(null);
  }, []);

  const clearLocalUser = useCallback(() => {
    clearAuthToken();
    authRevisionRef.current += 1;
    setUser(null);
  }, []);

  const value = useMemo(() => ({
    user,
    isLoading,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    verifyEmailCode,
    resendVerificationCode,
    requestPasswordReset,
    verifyPasswordResetCode,
    completePasswordReset,
    signOut,
    clearLocalUser,
    refreshUser,
    updateUser
  }), [
    user,
    isLoading,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    verifyEmailCode,
    resendVerificationCode,
    requestPasswordReset,
    verifyPasswordResetCode,
    completePasswordReset,
    signOut,
    clearLocalUser,
    refreshUser,
    updateUser
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default AuthProvider;
