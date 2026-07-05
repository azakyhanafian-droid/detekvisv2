"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, X, LayoutDashboard, Camera } from "lucide-react";
import { usePathname } from "next/navigation";

export default function ClientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  const menu = [
    {
      name: "Dashboard",
      href: "/dashboard",
      icon: LayoutDashboard,
    },
    {
      name: "Camera",
      href: "/kamera",
      icon: Camera,
    },
  ];

  return (
    <div className="flex min-h-screen bg-gray-50">
      {/* ================= MOBILE BUTTON ================= */}
      <button
        onClick={() => setOpen(true)}
        className="fixed top-4 left-4 z-50 bg-black text-white p-2 rounded md:hidden"
      >
        <Menu size={20} />
      </button>

      {/* ================= OVERLAY ================= */}
      {open && (
        <div
          className="fixed inset-0 bg-black/40 z-40 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      {/* ================= SIDEBAR ================= */}
      <aside
        className={`
          fixed md:static top-0 left-0 h-full w-64 bg-white shadow-lg z-50
          transform transition-transform duration-300
          ${open ? "translate-x-0" : "-translate-x-full"}
          md:translate-x-0
        `}
      >
        {/* HEADER */}
        <div className="flex items-center justify-between p-4 border-b">
          <h1 className="text-lg font-bold text-green-600">🌿 OtoNova</h1>

          <button onClick={() => setOpen(false)} className="md:hidden">
            <X size={20} />
          </button>
        </div>

        {/* MENU */}
        <nav className="p-4 space-y-2">
          {menu.map((item, i) => {
            const Icon = item.icon;
            const active = pathname === item.href;

            return (
              <Link
                key={i}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`
                  flex items-center gap-3 p-3 rounded-lg transition
                  ${
                    active
                      ? "bg-green-100 text-green-600 font-semibold"
                      : "hover:bg-gray-100"
                  }
                `}
              >
                <Icon size={18} />
                {item.name}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* ================= MAIN ================= */}
      <main className="flex-1 p-4 md:ml-64">{children}</main>
    </div>
  );
}
