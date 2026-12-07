import Link from "next/link";

export const metadata = {
  title: "Contact",
  description: "Contact HouseInKigali to arrange a viewing or ask about property management in Kigali.",
};

export default function ContactPage() {
  return (
    <>
      <section className="page-hero page-hero-contact">
        <p className="eyebrow">We’re right here in Kigali</p>
        <h1>Let’s find your<br />next place.</h1>
      </section>
      <section className="contact-section">
        <div className="contact-copy">
          <p className="eyebrow eyebrow-dark">Get in touch</p>
          <h2>Tell us what you need.<br />We’ll take it from there.</h2>
          <p>Ask us about a property, arrange a viewing, or discuss management for your home. Our local team is ready to help.</p>
          <div className="contact-actions">
            <a className="button button-dark" href="tel:+250782359111">Call our team <span aria-hidden="true">↗</span></a>
            <a className="button button-outline-dark" href="mailto:houseinkigali@gmail.com">Send us an email <span aria-hidden="true">↗</span></a>
          </div>
        </div>
        <aside className="contact-details">
          <div>
            <span className="contact-label">Visit</span>
            <p>KN1RD Shema House, 1st Floor<br />Kigali, Rwanda</p>
          </div>
          <div>
            <span className="contact-label">Phone</span>
            <a href="tel:+250782359111">+250 782 359 111</a>
          </div>
          <div>
            <span className="contact-label">Email</span>
            <a href="mailto:houseinkigali@gmail.com">houseinkigali@gmail.com</a>
          </div>
          <div>
            <span className="contact-label">Social</span>
            <Link href="https://www.instagram.com/houseinkigali/">Instagram @houseinkigali ↗</Link>
          </div>
        </aside>
      </section>
    </>
  );
}
