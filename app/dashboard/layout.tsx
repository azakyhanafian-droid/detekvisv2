"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

import {
  LayoutDashboard,
  Camera,
  LogOut,
  Menu,
  X,
  Leaf,
  User,
  Activity,
  ListOrdered,
} from "lucide-react";

/* =========================
   MENU UTAMA
========================= */
const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/dashboard/chart", label: "Chart (Sensor + Graph)", icon: Activity },
  { href: "/dashboard/logs", label: "Event Logs", icon: ListOrdered },
  { href: "/dashboard/camera", label: "Camera YOLO", icon: Camera },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, logout, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const [sidebarOpen, setSidebarOpen] = useState(false);

  /* =========================
     CUACA STATE
  ========================= */
  const [cuaca, setCuaca] = useState<any>(null);

  const fetchCuaca = async () => {
    try {
      const res = await fetch("/api/cuaca");
      const data = await res.json();
      setCuaca(data);
    } catch (err) {
      console.error("Cuaca error:", err);
    }
  };

  const getWeatherIcon = (text: string) => {
    if (!text) return "🌦️";
    if (text.toLowerCase().includes("hujan")) return "🌧️";
    if (text.toLowerCase().includes("cerah")) return "☀️";
    if (text.toLowerCase().includes("berawan")) return "☁️";
    return "🌦️";
  };

  /* =========================
     AUTH CHECK
  ========================= */
  useEffect(() => {
    if (!isLoading && !user) {
      router.push("/login");
    }
  }, [user, isLoading, router]);

  /* =========================
     FETCH CUACA LOOP
  ========================= */
  useEffect(() => {
    fetchCuaca();

    const interval = setInterval(fetchCuaca, 30000);
    return () => clearInterval(interval);
  }, []);

  /* =========================
     ESC CLOSE SIDEBAR
  ========================= */
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSidebarOpen(false);
    };

    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen flex bg-background">
      {/* =========================
          OVERLAY MOBILE
      ========================= */}
      <div
        onClick={() => setSidebarOpen(false)}
        className={cn(
          "fixed inset-0 bg-black/40 z-40 transition-all",
          sidebarOpen ? "opacity-100 visible" : "opacity-0 invisible",
        )}
      />

      {/* =========================
          SIDEBAR
      ========================= */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 bg-white border-r",
          "transform transition-transform duration-300",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex flex-col h-full">
          {/* HEADER */}
          <div className="flex items-center gap-3 px-6 py-5 border-b">
            <Leaf className="h-5 w-5 text-green-600" />
            <span className="font-semibold">OtoNova</span>

            <Button
              variant="ghost"
              size="icon"
              className="ml-auto"
              onClick={() => setSidebarOpen(false)}
            >
              <X />
            </Button>
          </div>

          {/* MENU */}
          <nav className="flex-1 px-4 py-6">
            <ul className="space-y-2">
              {navItems.map((item) => {
                const isActive = pathname.startsWith(item.href);

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setSidebarOpen(false)}
                      className={cn(
                        "flex items-center gap-3 px-4 py-2 rounded-lg transition",
                        isActive
                          ? "bg-green-100 text-green-700 font-medium"
                          : "hover:bg-gray-100",
                      )}
                    >
                      <item.icon className="h-4 w-4" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* LOGOUT */}
          <div className="p-4 border-t">
            <Button
              variant="ghost"
              className="w-full justify-start gap-2"
              onClick={logout}
            >
              <LogOut className="h-4 w-4" />
              Logout
            </Button>
          </div>
        </div>
      </aside>

      {/* =========================
          MAIN
      ========================= */}
      <div className="flex-1 flex flex-col">
        {/* =========================
            TOPBAR
        ========================= */}
        <header className="flex items-center justify-between px-4 py-3 border-b bg-white">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>

            <h1 className="font-semibold">
              {navItems.find((i) => pathname.startsWith(i.href))?.label ||
                "Dashboard"}
            </h1>
          </div>

          {/* RIGHT SIDE */}
          <div className="flex items-center gap-4">
            {/* 🌦️ CUACA MINI */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-lg bg-blue-500/10 border text-sm">
              {!cuaca ? (
                <span className="text-muted-foreground">Loading...</span>
              ) : cuaca.error ? (
                <span className="text-red-500">Error</span>
              ) : (
                <>
                  <span>{getWeatherIcon(cuaca.cuaca)}</span>
                  <span className="font-medium">{cuaca.suhu}°C</span>
                  <span className="text-muted-foreground">{cuaca.cuaca}</span>
                </>
              )}
            </div>

            {/* USER */}
            <div className="flex items-center gap-2">
              <User className="h-4 w-4" />
              <span>{user.name}</span>
            </div>
          </div>
        </header>

        {/* CONTENT */}
        <main className="flex-1 p-4">{children}</main>
      </div>
    </div>
  );
}
