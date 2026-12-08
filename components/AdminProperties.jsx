"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import AdminShell from "./AdminShell";
import { uploadPropertyImages } from "../lib/property-images.js";

function messageFrom(response, fallback) {
  return response.json().then((result) => {
    if (!response.ok) throw new Error(result.error || fallback);
    return result;
  });
}

export default function AdminProperties() {
  const formRef = useRef(null);
  const [properties, setProperties] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadProperties = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/properties");
      const result = await messageFrom(response, "Unable to load properties.");
      setProperties(Array.isArray(result) ? result : []);
      setError("");
    } catch (cause) {
      setError(cause.message || "Unable to load properties.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadProperties(); }, [loadProperties]);

  function resetForm() {
    formRef.current?.reset();
    setEditingId(null);
    setNotice("");
  }

  function editProperty(property) {
    const form = formRef.current;
    if (!form) return;
    for (const field of ["title", "description", "price", "location", "city", "type", "for_sale_or_rent", "beds", "baths"]) {
      form.elements.namedItem(field).value = property[field] ?? (field === "for_sale_or_rent" ? "sale" : "");
    }
    form.elements.namedItem("available").checked = Boolean(property.available);
    form.elements.namedItem("images").value = "";
    setEditingId(property.id);
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submitProperty(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    const form = event.currentTarget;
    const formData = new FormData(form);
    const images = formData.getAll("images").filter((file) => file.size > 0);
    const values = Object.fromEntries([...formData.entries()].filter(([name]) => name !== "images"));
    values.available = form.elements.namedItem("available").checked ? "1" : "0";
    const token = localStorage.getItem("admin_token");
    setBusy(true);
    try {
      values.images = await uploadPropertyImages(images, { adminToken: token });
      const response = await fetch(editingId ? `/api/properties/${editingId}` : "/api/properties", {
        method: editingId ? "PUT" : "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(values),
      });
      await messageFrom(response, "Unable to save property.");
      resetForm();
      setNotice(editingId ? "Property updated." : "Property added.");
      await loadProperties();
    } catch (cause) {
      setError(cause.message || "Unable to save property.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteProperty(id) {
    if (!window.confirm("Delete this property? This cannot be undone.")) return;
    setError("");
    try {
      const response = await fetch(`/api/properties/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${localStorage.getItem("admin_token")}` },
      });
      await messageFrom(response, "Unable to delete property.");
      if (String(editingId) === String(id)) resetForm();
      await loadProperties();
    } catch (cause) {
      setError(cause.message || "Unable to delete property.");
    }
  }

  return (
    <AdminShell>
      <div className="admin-page-heading">
        <div><p className="eyebrow eyebrow-dark">Your catalogue</p><h1>Properties</h1><p>Add a listing or update property details and photos.</p></div>
      </div>
      <div className="admin-properties-layout">
        <section className="admin-panel admin-editor">
          <div className="admin-panel-heading">
            <div><p className="eyebrow eyebrow-dark">{editingId ? "Update listing" : "New listing"}</p><h2>{editingId ? "Edit property" : "Add a property"}</h2></div>
          </div>
          <form className="admin-form" ref={formRef} onSubmit={submitProperty}>
            <label>Property title<input name="title" required placeholder="e.g. Three-bedroom home in Nyarutarama" /></label>
            <label>Description<textarea name="description" rows="4" placeholder="Describe the property for people looking for a home." /></label>
            <div className="form-two-column">
              <label>Price (RWF)<input name="price" type="number" min="0" step="1" placeholder="Price" /></label>
              <label>Location<input name="location" required placeholder="Neighbourhood, Kigali" /></label>
            </div>
            <div className="form-two-column">
              <label>City<input name="city" defaultValue="Kigali" /></label>
              <label>Property type<input name="type" placeholder="House, apartment…" /></label>
            </div>
            <div className="form-two-column">
              <label>Offer<select name="for_sale_or_rent" defaultValue="sale"><option value="sale">For sale</option><option value="rent">For rent</option></select></label>
              <label>Bedrooms<input name="beds" type="number" min="0" defaultValue="0" /></label>
            </div>
            <div className="form-two-column">
              <label>Bathrooms<input name="baths" type="number" min="0" defaultValue="0" /></label>
              <label className="admin-check"><input name="available" type="checkbox" defaultChecked /> Available to view</label>
            </div>
            <label>Property photos<input className="admin-file-input" name="images" type="file" accept="image/*" multiple /><small>Up to 20 photos, 8 MB each. The first is used on listing cards.</small></label>
            {error && <p className="form-error" role="alert">{error}</p>}
            {notice && <p className="form-success" role="status">{notice}</p>}
            <div className="admin-form-actions">
              <button className="button button-dark" type="submit" disabled={busy}>{busy ? "Saving…" : editingId ? "Save changes" : "Publish property"}</button>
              {editingId && <button className="admin-text-button" type="button" onClick={resetForm}>Cancel edit</button>}
            </div>
          </form>
        </section>
        <section className="admin-listings">
          <div className="admin-panel-heading"><div><p className="eyebrow eyebrow-dark">Live catalogue</p><h2>{properties.length} {properties.length === 1 ? "property" : "properties"}</h2></div></div>
          {loading && <p className="admin-muted">Loading properties…</p>}
          {!loading && !properties.length && <p className="admin-empty">No properties yet. Add your first listing using the form.</p>}
          <div className="managed-property-list">
            {properties.map((property) => (
              <article className="managed-property" key={property.id}>
                <img src={property.images?.[0]?.url || "/images/img_1.jpg"} alt={property.title || "Property"} />
                <div className="managed-property-details">
                  <span className={property.available ? "admin-status available" : "admin-status unavailable"}>{property.available ? "Available" : "Unavailable"}</span>
                  <h3>{property.title || "Untitled property"}</h3>
                  <p>{property.location || "Kigali"} · {property.for_sale_or_rent === "rent" ? "For rent" : "For sale"}</p>
                  <small>{property.images?.length || 0} photos</small>
                  <div className="managed-actions">
                    <button type="button" onClick={() => editProperty(property)}>Edit</button>
                    <Link href={`/property/${property.id}`} target="_blank">View website ↗</Link>
                    <button className="delete-action" type="button" onClick={() => deleteProperty(property.id)}>Delete</button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </AdminShell>
  );
}
