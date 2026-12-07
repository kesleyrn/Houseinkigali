import PropertySearch from "../../components/PropertySearch";
import HomePropertySections from "../../components/HomePropertySections";
import Icon from "../../components/Icon";

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="hero-photo" aria-hidden="true" />
        <div className="hero-content">
          <p className="eyebrow">Real estate in Rwanda</p>
          <h1>A place to call home,<br />right here in Kigali.</h1>
          <p className="hero-description">
            Find a home to rent or buy, or let our local team take care of your property.
          </p>
          <a className="button button-light" href="#homes">Explore homes <Icon name="arrow" size={16} /></a>
          <div className="hero-note">
            <span className="online-dot" />
            Kigali based. Here to help.
          </div>
        </div>
        <div className="hero-location">KIGALI, RWANDA <span>02°S 30°E</span></div>
      </section>

      <HomePropertySections />

      <section className="intro-section">
        <div>
          <p className="eyebrow eyebrow-dark">Your next chapter</p>
          <h2>Good homes.<br />Good guidance.</h2>
        </div>
        <p>
          Finding the right home should feel straightforward. Explore current
          listings and connect with people who know Kigali.
        </p>
      </section>

      <section className="listings-section" id="homes">
        <div className="section-heading">
          <div>
            <p className="eyebrow eyebrow-dark">Find your place</p>
            <h2>Homes in Kigali</h2>
          </div>
          <span className="section-caption">Rent · Buy · Make it yours</span>
        </div>
        <PropertySearch />
      </section>

      <section className="management-banner">
        <div>
          <p className="eyebrow">For property owners</p>
          <h2>Better care for your property.</h2>
          <p>Let us help manage your home and connect it with the right people.</p>
        </div>
        <a className="button button-outline-light" href="/contact">Talk to our team <Icon name="arrow" size={16} /></a>
      </section>
    </>
  );
}
