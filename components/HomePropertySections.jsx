"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Icon from "./Icon";

function formatPrice(value) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0
    ? `${new Intl.NumberFormat("en-US").format(amount)} RWF`
    : "Contact for price";
}

function PropertyGrid({ properties, emptyMessage }) {
  if (!properties.length) {
    return <p className="home-listings-empty">{emptyMessage}</p>;
  }

  return (
    <div className="property-grid">
      {properties.map((property) => {
        const firstImage = property.images?.[0];
        const image = typeof firstImage === "string" ? firstImage : firstImage?.url;

        return (
          <article className="property-card" key={property.id}>
            <Link className="property-image-link" href={`/property/${property.id}`}>
              <img
                className="property-image"
                src={image || "/images/img_1.jpg"}
                alt={`${property.title || "Home"} in ${property.location || "Kigali"}`}
                loading="lazy"
              />
              <span className="image-label">
                {property.for_sale_or_rent === "rent" ? "For rent" : "For sale"}
              </span>
            </Link>
            <div className="property-card-body">
              <p className="property-location">{property.location || property.city || "Kigali, Rwanda"}</p>
              <h3><Link href={`/property/${property.id}`}>{property.title || "Kigali home"}</Link></h3>
              <p className="property-price">{formatPrice(property.price)}</p>
              <div className="property-specs">
                <span className="property-spec-item"><Icon name="bed" size={15} />{property.beds || 0} bedrooms</span>
                <span className="property-spec-item"><Icon name="bath" size={15} />{property.baths || 0} bathrooms</span>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

export default function HomePropertySections() {
  const [properties, setProperties] = useState({ popular: [], recent: [] });
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/home-properties", { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.error || "Unable to load properties.");
        }
        if (!Array.isArray(result.popular) || !Array.isArray(result.recent)) {
          throw new Error("The homepage property response was invalid.");
        }
        return result;
      })
      .then((homeProperties) => {
        setProperties(homeProperties);
        setStatus("ready");
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        setError(error.message || "Unable to load properties.");
        setStatus("error");
      });

    return () => controller.abort();
  }, []);

  const popularProperties = properties.popular;
  const recentProperties = properties.recent;
  const unavailableMessage = status === "error"
    ? `${error} Please try again shortly.`
    : "";
  const popularEmptyMessage = unavailableMessage || "No homes have received booking requests yet.";
  const recentEmptyMessage = unavailableMessage || "No newer listings outside the popular homes are available yet.";

  return (
    <div className="home-property-sections">
      <section className="home-property-section" aria-labelledby="popular-properties-heading">
        <div className="home-property-heading">
          <h2 id="popular-properties-heading"><Icon name="star" size={22} />Popular property</h2>
          <p>Homes ordered by booking requests.</p>
        </div>
        {status === "loading" ? (
          <p className="home-listings-empty" role="status">Loading properties…</p>
        ) : (
          <PropertyGrid properties={popularProperties} emptyMessage={popularEmptyMessage} />
        )}
      </section>

      <section className="home-property-section recent-property-section" aria-labelledby="recent-properties-heading">
        <div className="home-property-heading">
          <h2 id="recent-properties-heading"><Icon name="clock" size={22} />Recent property</h2>
          <p>The latest listings, separate from homes already receiving requests.</p>
        </div>
        {status === "loading" ? (
          <p className="home-listings-empty" role="status">Loading properties…</p>
        ) : (
          <PropertyGrid properties={recentProperties} emptyMessage={recentEmptyMessage} />
        )}
      </section>
    </div>
  );
}
