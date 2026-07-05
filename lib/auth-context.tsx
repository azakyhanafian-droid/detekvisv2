"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";

interface User {
  email: string;
  name: string;
}

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<boolean>;
  register: (email: string, password: string, name: string) => Promise<boolean>;
  logout: () => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const storedUser = localStorage.getItem("iot_user");
    if (storedUser) {
      setUser(JSON.parse(storedUser));
    }
    setIsLoading(false);
  }, []);

  // =========================
  // LOGIN (FIX)
  // =========================
  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email, // ✅ FIX (bukan username)
          password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        console.error("Login failed:", data);
        return false;
      }

      setUser({
        email: data.email,
        name: data.name,
      });

      localStorage.setItem(
        "iot_user",
        JSON.stringify({
          email: data.email,
          name: data.name,
        }),
      );

      return true;
    } catch (error) {
      console.error("Login error:", error);
      return false;
    }
  };

  // =========================
  // REGISTER (FIX)
  // =========================
  const register = async (
    email: string,
    password: string,
    name: string,
  ): Promise<boolean> => {
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name, // ✅ FIX
          email, // ✅ FIX
          password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        console.error("Register failed:", data);
        return false;
      }

      setUser({
        email: data.email,
        name: data.name,
      });

      localStorage.setItem(
        "iot_user",
        JSON.stringify({
          email: data.email,
          name: data.name,
        }),
      );

      return true;
    } catch (error) {
      console.error("Register error:", error);
      return false;
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem("iot_user");
    router.push("/login");
  };

  return (
    <AuthContext.Provider value={{ user, login, register, logout, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
