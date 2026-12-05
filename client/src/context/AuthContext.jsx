import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../config/api.js";
import { AuthContext } from "./authContext.js";

axios.defaults.withCredentials = true;

const readResponse = async (response) => {
  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error(result.message || "Authentication request failed.");
  }
  return result;
};

const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const response = await fetch(`${API_BASE_URL}/api/users/me`, {
      credentials: "include"
    });
    if (response.status === 401) {
      setUser(null);
      return null;
    }
    const result = await readResponse(response);
    setUser(result.user);
    return result.user;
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

  const requestAuth = useCallback(async (path, credentials) => {
    const response = await fetch(`${API_BASE_URL}/api/auth/${path}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(credentials)
    });
    return readResponse(response);
  }, []);

  const authenticate = useCallback(async (path, credentials) => {
    const result = await requestAuth(path, credentials);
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

  const signOut = useCallback(async () => {
    const response = await fetch(`${API_BASE_URL}/api/auth/logout`, {
      method: "POST",
      credentials: "include"
    });
    await readResponse(response);
    setUser(null);
  }, []);

  const clearLocalUser = useCallback(() => setUser(null), []);

  const value = useMemo(() => ({
    user,
    isLoading,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    verifyEmailCode,
    resendVerificationCode,
    signOut,
    clearLocalUser,
    refreshUser
  }), [
    user,
    isLoading,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    verifyEmailCode,
    resendVerificationCode,
    signOut,
    clearLocalUser,
    refreshUser
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default AuthProvider;
