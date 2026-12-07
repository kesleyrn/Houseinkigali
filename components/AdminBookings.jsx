"use client";

import { useCallback, useEffect, useState } from "react";
import AdminShell from "./AdminShell";

export default function AdminBookings() {
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/bookings", {
        headers: { Authorization: `Bearer ${localStorage.getItem("admin_token")}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to load viewing requests.");
      setBookings(Array.isArray(result) ? result : []);
      setError("");
    } catch (cause) {
      setError(cause.message || "Unable to load viewing requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadBookings(); }, [loadBookings]);

  async function confirmBooking(id) {
    if (!window.confirm("Confirm this request and mark the property unavailable?")) return;
    try {
      const response = await fetch(`/api/bookings/${id}/confirm`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${localStorage.getItem("admin_token")}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to confirm request.");
      await loadBookings();
    } catch (cause) {
      setError(cause.message || "Unable to confirm request.");
    }
  }

  return (
    <AdminShell>
      <div className="admin-page-heading">
        <div><p className="eyebrow eyebrow-dark">Customer enquiries</p><h1>Viewing requests</h1><p>Review people interested in your properties.</p></div>
        <button className="admin-refresh" type="button" onClick={loadBookings}>Refresh</button>
      </div>
      {error && <p className="form-error admin-inline-error" role="alert">{error}</p>}
      {loading && <p className="admin-muted">Loading requests…</p>}
      {!loading && !bookings.length && <div className="admin-empty">No viewing requests yet.</div>}
      <div className="booking-list">
        {bookings.map((booking) => (
          <article className="admin-panel booking-card" key={booking.id}>
            <div className="booking-card-image">
              <img src={booking.image_filename ? `/uploads/${encodeURIComponent(booking.image_filename)}` : "/images/img_1.jpg"} alt={booking.title || "Property"} />
            </div>
            <div className="booking-card-body">
              <div className="booking-heading">
                <div><p className="eyebrow eyebrow-dark">Viewing request</p><h2>{booking.customer_name || "Customer"}</h2></div>
                <span className={booking.status === "confirmed" ? "admin-status unavailable" : "admin-status available"}>{booking.status || "Pending"}</span>
              </div>
              <p><strong>Property:</strong> {booking.title || "Unknown"} · {booking.location || "Kigali"}</p>
              <p><strong>Email:</strong> <a href={`mailto:${booking.customer_email}`}>{booking.customer_email}</a></p>
              {booking.customer_phone && <p><strong>Phone:</strong> <a href={`tel:${booking.customer_phone}`}>{booking.customer_phone}</a></p>}
              <p className="booking-message">{booking.message || "No additional message."}</p>
              <small>{booking.created_at ? new Date(`${booking.created_at}Z`).toLocaleString() : ""}</small>
              {booking.status === "pending" && <button className="button button-dark booking-confirm" type="button" onClick={() => confirmBooking(booking.id)}>Confirm request</button>}
            </div>
          </article>
        ))}
      </div>
    </AdminShell>
  );
}
