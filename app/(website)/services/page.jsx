import Link from "next/link";

export const metadata = {
  title: "Property services",
  description: "Explore rentals, homes for sale, and property management services from HouseInKigali.",
};

const services = [
  {
    number: "01",
    title: "Homes for rent",
    text: "Browse rental homes across Kigali and contact our team to arrange a viewing.",
    link: "/?search=rent#homes",
  },
  {
    number: "02",
    title: "Homes for sale",
    text: "Explore available properties and get local support as you consider your next home.",
    link: "/?search=sale#homes",
  },
  {
    number: "03",
    title: "Property management",
    text: "We help property owners manage their homes and connect with prospective tenants.",
    link: "/contact",
  },
];

export default function ServicesPage() {
  return (
    <>
      <section className="page-hero page-hero-services">
        <p className="eyebrow">The right support, right here</p>
        <h1>Real estate, made<br />more straightforward.</h1>
      </section>
      <section className="services-section">
        <div className="content-heading">
          <p className="eyebrow eyebrow-dark">What we do</p>
          <h2>Find a home. Manage a property.<br />Let’s make your next move.</h2>
        </div>
        <div className="service-list">
          {services.map((service) => (
            <article className="service-row" key={service.number}>
              <span className="service-number">{service.number}</span>
              <h3>{service.title}</h3>
              <p>{service.text}</p>
              <Link href={service.link} aria-label={`Learn about ${service.title}`}>↗</Link>
            </article>
          ))}
        </div>
      </section>
      <section className="service-contact">
        <p className="eyebrow">Let’s talk</p>
        <h2>Looking for something specific?</h2>
        <Link className="button button-light" href="/contact">Talk to our team <span aria-hidden="true">↗</span></Link>
      </section>
    </>
  );
}
