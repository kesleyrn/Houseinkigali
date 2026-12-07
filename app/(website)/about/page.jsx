export const metadata = {
  title: "About",
  description: "Meet HouseInKigali, a local real estate and property-management team in Kigali, Rwanda.",
};

const commitments = [
  {
    number: "01",
    title: "Local insight",
    text: "We live and work in Kigali, and understand the neighbourhoods, homes, and questions that matter when moving.",
  },
  {
    number: "02",
    title: "Clear communication",
    text: "From the first enquiry to arranging a viewing, we keep the next steps simple and straightforward.",
  },
  {
    number: "03",
    title: "Care for your property",
    text: "Our team supports owners with property management and helps connect their homes with prospective tenants.",
  },
];

export default function AboutPage() {
  return (
    <>
      <section className="page-hero page-hero-about">
        <p className="eyebrow">Real estate in Rwanda</p>
        <h1>Rooted in Kigali.<br />Here to help you feel at home.</h1>
      </section>
      <section className="content-intro">
        <div>
          <p className="eyebrow eyebrow-dark">About HouseInKigali</p>
          <h2>Good homes start with good people.</h2>
        </div>
        <div className="content-prose">
          <p>HouseInKigali is a local real estate and property-management team helping people find a place to live in Kigali, Rwanda.</p>
          <p>We connect renters and buyers with homes, and support property owners with practical, responsive management.</p>
          <p>Tell us what you are looking for and our team will help you take the next step.</p>
        </div>
      </section>
      <section className="commitments-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow eyebrow-dark">How we work</p>
            <h2>Local service, with care.</h2>
          </div>
        </div>
        <div className="commitment-grid">
          {commitments.map((item) => (
            <article className="commitment-card" key={item.number}>
              <span>{item.number}</span>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
