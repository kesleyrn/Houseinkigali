"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Icon from "./Icon";

function formatPrice(value) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0
    ? `${new Intl.NumberFormat("en-US").format(amount)} RWF`
    : "Contact for price";
}

export default function PropertySearch() {
  const [properties, setProperties] = useState([]);
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const initializedSearch = useRef(false);

  useEffect(() => {
    const initialSearch = new URLSearchParams(window.location.search).get("search");
    if (!initializedSearch.current) {
      initializedSearch.current = true;
      if (initialSearch) {
        setQuery(initialSearch);
        setSubmittedQuery(initialSearch);
        return;
      }
    }
    const controller = new AbortController();
    const search = submittedQuery
      ? `?search=${encodeURIComponent(submittedQuery)}`
      : "";

    setStatus("loading");
    setError("");
    fetch(`/api/properties${search}`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.error || "Could not load property listings.");
        }
        return result;
      })
      .then((result) => {
        setProperties(Array.isArray(result) ? result : []);
        setStatus("ready");
      })
      .catch((cause) => {
        if (cause.name === "AbortError") return;
        setError(cause.message || "Could not load property listings.");
        setStatus("error");
      });

    return () => controller.abort();
  }, [submittedQuery, retryCount]);

  function submitSearch(event) {
    event.preventDefault();
    setSubmittedQuery(query.trim());
  }

  return (
    <>
      <form className="property-search" onSubmit={submitSearch} role="search">
        <label className="sr-only" htmlFor="property-search">Search Kigali homes</label>
        <span className="search-icon"><Icon name="search" size={20} /></span>
        <input
          id="property-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by area, home type, or rent / sale"
        />
        <button className="button button-dark" type="submit">Search homes</button>
      </form>

      <div className="results-meta" aria-live="polite">
        {status === "ready" && `${properties.length} ${properties.length === 1 ? "home" : "homes"} found`}
        {status === "loading" && "Finding available homes…"}
        {status === "error" && error}
      </div>

      {status === "error" ? (
        <div className="empty-state error-state">
          <h3>Listings are temporarily unavailable</h3>
          <p>{error} Please try again in a moment or contact our team.</p>
          <button className="button button-dark" type="button" onClick={() => setRetryCount((count) => count + 1)}>
            Try again
          </button>
        </div>
      ) : status === "ready" && properties.length === 0 ? (
        <div className="empty-state">
          <h3>{submittedQuery ? "No homes match that search yet." : "New homes are coming soon."}</h3>
          <p>Try another neighbourhood or get in touch and we’ll help with your search.</p>
          <Link className="text-link" href="/contact">Talk to our team <span aria-hidden="true">↗</span></Link>
        </div>
      ) : (
        <div className="property-grid">
          {properties.map((property) => {
            const firstImage = property.images?.[0];
            const imageUrl = typeof firstImage === "string" ? firstImage : firstImage?.url;
            const image = imageUrl || "/images/img_1.jpg";
            return (
              <article className="property-card" key={property.id}>
                <Link className="property-image-link" href={`/property/${property.id}`}>
                  <img
                    className="property-image"
                    src={image}
                    alt={property.title ? `${property.title} in ${property.location || "Kigali"}` : "Home in Kigali"}
                    loading="lazy"
                  />
                  <span className="image-label">{property.for_sale_or_rent === "rent" ? "For rent" : "For sale"}</span>
                </Link>
                <div className="property-card-body">
                  <div className="property-card-top">
                    <p className="property-location">{property.location || "Kigali, Rwanda"}</p>
                    <span className={`availability ${property.available ? "is-available" : "is-booked"}`}>
                      {property.available ? "Available" : "Unavailable"}
                    </span>
                  </div>
                  <h3><Link href={`/property/${property.id}`}>{property.title || "Kigali home"}</Link></h3>
                  <p className="property-price">{formatPrice(property.price)}</p>
                  <div className="property-specs">
                    <span className="property-spec-item"><Icon name="bed" size={15} />{property.beds || 0} bedrooms</span>
                    <span className="property-spec-item"><Icon name="bath" size={15} />{property.baths || 0} bathrooms</span>
                    {property.type && <span>{property.type}</span>}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
