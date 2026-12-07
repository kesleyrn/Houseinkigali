"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AdminShell from "./AdminShell";

export default function AdminDashboard() {
  const [properties, setProperties] = useState([]);
  const [settings, setSettings] = useState({ contact_phone: "", contact_email: "" });
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      fetch("/api/properties"),
      fetch("/api/settings"),
    ]).then(async ([propertiesResponse, settingsResponse]) => {
      const propertyData = await propertiesResponse.json();
      const settingsData = await settingsResponse.json();
      if (!propertiesResponse.ok) throw new Error(propertyData.error || "Unable to load properties.");
      if (!settingsResponse.ok) throw new Error(settingsData.error || "Unable to load contact details.");
      setProperties(Array.isArray(propertyData) ? propertyData : []);
      setSettings(settingsData);
    }).catch((cause) => setError(cause.message || "Unable to load your dashboard."));
  }, []);

  async function saveSettings(event) {
    event.preventDefault();
    setStatus("");
    setError("");
    const form = new FormData(event.currentTarget);
    const token = localStorage.getItem("admin_token");
    try {
      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          contact_phone: form.get("contact_phone"),
          contact_email: form.get("contact_email"),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save contact details.");
      setStatus("Contact details saved.");
    } catch (cause) {
      setError(cause.message || "Unable to save contact details.");
    }
  }

  return (
    <AdminShell>
      <div className="admin-page-heading">
        <div><p className="eyebrow eyebrow-dark">Property desk</p><h1>Overview</h1><p>Keep your listings and contact details up to date.</p></div>
        <Link className="button button-dark" href="/admin/properties">+ Add a property</Link>
      </div>
      <div className="admin-stat-grid">
        <article className="admin-stat"><span>All properties</span><strong>{properties.length}</strong><small>Listings in your catalogue</small></article>
        <article className="admin-stat"><span>Available</span><strong>{properties.filter((item) => item.available).length}</strong><small>Visible to home seekers</small></article>
        <article className="admin-stat"><span>Unavailable</span><strong>{properties.filter((item) => !item.available).length}</strong><small>Booked or not currently available</small></article>
      </div>
      <div className="admin-dashboard-grid">
        <section className="admin-panel">
          <div className="admin-panel-heading"><div><p className="eyebrow eyebrow-dark">Listings</p><h2>Recent properties</h2></div><Link href="/admin/properties">Manage all →</Link></div>
          {properties.length ? (
            <div className="recent-property-list">
              {properties.slice(0, 5).map((property) => (
                <Link href="/admin/properties" className="recent-property" key={property.id}>
                  <img src={property.images?.[0]?.url || "/images/img_1.jpg"} alt="" />
                  <span><strong>{property.title || "Untitled property"}</strong><small>{property.location || "Kigali"}</small></span>
                  <b className={property.available ? "admin-status available" : "admin-status unavailable"}>{property.available ? "Available" : "Unavailable"}</b>
                </Link>
              ))}
            </div>
          ) : <p className="admin-muted">Your listings will appear here. Add a property to get started.</p>}
        </section>
        <section className="admin-panel">
          <div className="admin-panel-heading"><div><p className="eyebrow eyebrow-dark">Website details</p><h2>Contact information</h2></div></div>
          <p className="admin-muted">These details are shown to people enquiring about your properties.</p>
          <form className="admin-form" onSubmit={saveSettings}>
            <label>Phone<input name="contact_phone" type="tel" defaultValue={settings.contact_phone} key={settings.contact_phone} required /></label>
            <label>Email<input name="contact_email" type="email" defaultValue={settings.contact_email} key={settings.contact_email} required /></label>
            <button type="submit" className="button button-dark">Save details</button>
            {status && <p className="form-success" role="status">{status}</p>}
            {error && <p className="form-error" role="alert">{error}</p>}
          </form>
        </section>
      </div>
    </AdminShell>
  );
}
