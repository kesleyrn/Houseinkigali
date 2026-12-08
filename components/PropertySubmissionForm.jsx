"use client";

import { useState } from "react";
import { uploadPropertyImages } from "../lib/property-images.js";

export default function PropertySubmissionForm() {
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function submitProperty(event) {
    event.preventDefault();
    setStatus("");
    setError("");
    const form = event.currentTarget;
    const formData = new FormData(form);
    const images = formData.getAll("images").filter((file) => file.size > 0);
    try {
      const values = Object.fromEntries([...formData.entries()].filter(([name]) => name !== "images"));
      values.images = await uploadPropertyImages(images);
      const response = await fetch("/api/properties/public", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to submit your property.");
      form.reset();
      setStatus("Thank you. Your property details have been sent to our team.");
    } catch (cause) {
      setError(cause.message || "Unable to submit your property. Please try again.");
    }
  }

  return (
    <form className="submission-form" onSubmit={submitProperty}>
      <label htmlFor="listing-title">Property title</label>
      <input id="listing-title" name="title" placeholder="e.g. Three-bedroom home in Nyarutarama" required />
      <label htmlFor="listing-description">Tell us about the property</label>
      <textarea id="listing-description" name="description" rows="5" placeholder="Add the details prospective tenants or buyers should know." />
      <div className="form-two-column">
        <div>
          <label htmlFor="listing-price">Price (RWF)</label>
          <input id="listing-price" name="price" type="number" min="0" step="1" placeholder="Price" />
        </div>
        <div>
          <label htmlFor="listing-offer">Listing type</label>
          <select id="listing-offer" name="for_sale_or_rent" defaultValue="rent">
            <option value="rent">For rent</option>
            <option value="sale">For sale</option>
          </select>
        </div>
      </div>
      <div className="form-two-column">
        <div>
          <label htmlFor="listing-location">Location</label>
          <input id="listing-location" name="location" placeholder="Neighbourhood, Kigali" required />
        </div>
        <div>
          <label htmlFor="listing-type">Property type</label>
          <input id="listing-type" name="type" placeholder="House, apartment…" />
        </div>
      </div>
      <label htmlFor="listing-images">Property photos</label>
      <input id="listing-images" className="file-input" name="images" type="file" accept="image/*" multiple />
      <span className="form-hint">Up to 20 photos. Our team will review your submission before publishing.</span>
      <button className="button button-dark" type="submit">Send property details <span aria-hidden="true">↗</span></button>
      {status && <p className="form-success" role="status">{status}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  );
}
