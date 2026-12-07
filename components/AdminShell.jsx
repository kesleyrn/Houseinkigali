"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const navigation = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/properties", label: "Properties" },
  { href: "/admin/bookings", label: "Viewing requests" },
];

export default function AdminShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("admin_token")) {
      router.replace("/admin/login");
      return;
    }
    setReady(true);
  }, [router]);

  function logout() {
    localStorage.removeItem("admin_token");
    router.replace("/admin/login");
  }

  if (!ready) return <div className="admin-loading" role="status">Loading your workspace…</div>;

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <Link className="admin-brand" href="/">
          <span>HOUSE<span>IN</span>KIGALI<small>PROPERTY DESK</small></span>
        </Link>
        <nav className="admin-navigation" aria-label="Admin navigation">
          {navigation.map((item) => {
            const active = item.href === "/admin"
              ? pathname === item.href
              : pathname.startsWith(item.href);
            return (
              <Link className={active ? "admin-nav-link active" : "admin-nav-link"} href={item.href} key={item.href}>
                <span aria-hidden="true">{item.href === "/admin" ? "⌂" : item.href.endsWith("properties") ? "▦" : "✉"}</span>
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="admin-sidebar-bottom">
          <Link href="/">← View website</Link>
          <button type="button" onClick={logout}>Sign out</button>
        </div>
      </aside>
      <main className="admin-main">
        <header className="admin-topbar">
          <span>HouseInKigali / Admin</span>
          <Link href="/admin/properties" className="admin-top-action">+ Add a property</Link>
        </header>
        <div className="admin-content">{children}</div>
      </main>
    </div>
  );
}
