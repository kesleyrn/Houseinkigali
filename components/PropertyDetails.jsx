"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import Icon from "./Icon";

function formatPrice(value) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0
    ? `${new Intl.NumberFormat("en-US").format(amount)} RWF`
    : "Contact for price";
}

export default function PropertyDetails() {
  const { id } = useParams();
  const [property, setProperty] = useState(null);
  const [imageIndex, setImageIndex] = useState(0);
  const [settings, setSettings] = useState({});
  const [error, setError] = useState("");
  const [bookingStatus, setBookingStatus] = useState("");
  const [bookingError, setBookingError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetch(`/api/properties/${encodeURIComponent(id)}`, { signal: controller.signal }),
      fetch("/api/settings", { signal: controller.signal }),
    ])
      .then(async ([propertyResponse, settingsResponse]) => {
        const propertyResult = await propertyResponse.json();
        if (!propertyResponse.ok) {
          throw new Error(propertyResult.error || "Could not find this property.");
        }
        const settingsResult = settingsResponse.ok ? await settingsResponse.json() : {};
        setProperty(propertyResult);
        setSettings(settingsResult);
      })
      .catch((cause) => {
        if (cause.name !== "AbortError") setError(cause.message || "Could not load this property.");
      });
    return () => controller.abort();
  }, [id]);

  async function submitBooking(event) {
    event.preventDefault();
    setBookingStatus("");
    setBookingError("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          property_id: id,
          customer_name: form.get("name"),
          customer_email: form.get("email"),
          customer_phone: form.get("phone"),
          message: form.get("message"),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not send your request.");
      setBookingStatus("Thanks. Your viewing request has been sent to our team.");
      formElement.reset();
    } catch (cause) {
      setBookingError(cause.message || "Could not send your request. Please try again.");
    }
  }

  if (error) {
    return (
      <section className="detail-error">
        <p className="eyebrow eyebrow-dark">Property details</p>
        <h1>We couldn’t find this home.</h1>
        <p>{error}</p>
        <Link className="button button-dark" href="/">Back to homes</Link>
      </section>
    );
  }

  if (!property) {
    return <div className="detail-loading" role="status">Loading property details…</div>;
  }

  const images = property.images?.length
    ? property.images.map((image) => typeof image === "string" ? image : image.url)
    : ["/images/img_1.jpg"];
  const currentImage = images[Math.min(imageIndex, images.length - 1)];

  return (
    <div className="detail-page">
      <div className="detail-breadcrumb"><Link href="/">Homes</Link><span>/</span><span>{property.location || "Kigali"}</span></div>
      <div className="detail-gallery">
        <div className="detail-main-image">
          <img src={currentImage} alt={`${property.title || "Property"} photo ${imageIndex + 1}`} />
          {images.length > 1 && <span className="gallery-count">{imageIndex + 1} / {images.length}</span>}
        </div>
        {images.length > 1 && (
          <div className="detail-thumbnails" aria-label="Property photos">
            {images.map((image, index) => (
              <button
                type="button"
                key={`${image}-${index}`}
                className={`thumbnail ${imageIndex === index ? "thumbnail-active" : ""}`}
                onClick={() => setImageIndex(index)}
                aria-label={`Show property photo ${index + 1}`}
                aria-pressed={imageIndex === index}
              >
                <img src={image} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="detail-content">
        <article className="detail-copy">
          <p className="eyebrow eyebrow-dark">{property.for_sale_or_rent === "rent" ? "For rent" : "For sale"} · {property.city || "Kigali, Rwanda"}</p>
          <h1>{property.title || "Kigali home"}</h1>
          <p className="detail-location">{property.location || "Kigali, Rwanda"}</p>
          <p className="detail-price">{formatPrice(property.price)}</p>
          <div className="detail-specs">
            <span className="detail-spec-item"><Icon name="bed" size={17} /><strong>{property.beds || 0}</strong> bedrooms</span>
            <span className="detail-spec-item"><Icon name="bath" size={17} /><strong>{property.baths || 0}</strong> bathrooms</span>
            {property.type && <span>{property.type}</span>}
            <span className={`availability ${property.available ? "is-available" : "is-booked"}`}>
              {property.available ? "Available" : "Unavailable"}
            </span>
          </div>
          <section className="description-section">
            <h2>About this home</h2>
            <p>{property.description || "Contact our team for more information about this home."}</p>
          </section>
        </article>

        <aside className="viewing-card">
          <p className="eyebrow eyebrow-dark">Make it yours</p>
          <h2>Arrange a viewing</h2>
          <p>Send us a few details and our Kigali team will get back to you.</p>
          <form onSubmit={submitBooking}>
            <label htmlFor="booking-name">Your name</label>
            <input id="booking-name" name="name" autoComplete="name" required />
            <label htmlFor="booking-email">Email address</label>
            <input id="booking-email" name="email" type="email" autoComplete="email" required />
            <label htmlFor="booking-phone">Phone number</label>
            <input id="booking-phone" name="phone" type="tel" autoComplete="tel" />
            <label htmlFor="booking-message">Message</label>
            <textarea id="booking-message" name="message" rows="3" placeholder="When would you like to visit?" />
            <button className="button button-dark button-full" type="submit">Request a viewing</button>
            {bookingStatus && <p className="form-success" role="status">{bookingStatus}</p>}
            {bookingError && <p className="form-error" role="alert">{bookingError}</p>}
          </form>
          <div className="contact-card-links">
            <a href={`tel:${(settings.contact_phone || "+250 782 359 111").replace(/\s/g, "")}`}><Icon name="phone" size={16} />Call {settings.contact_phone || "+250 782 359 111"}</a>
            <a href={`mailto:${settings.contact_email || "houseinkigali@gmail.com"}`}><Icon name="mail" size={16} />Email our team</a>
          </div>
        </aside>
      </div>
    </div>
  );
}
