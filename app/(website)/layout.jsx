import Link from "next/link";
import Icon from "../../components/Icon";

export default function WebsiteLayout({ children }) {
  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          <Link className="brand" href="/" aria-label="HouseInKigali home">
            <span>HOUSE<span>IN</span>KIGALI</span>
          </Link>
          <nav className="main-nav" aria-label="Main navigation">
            <Link href="/">Homes</Link>
            <Link href="/services">Services</Link>
            <Link href="/about">About</Link>
            <Link href="/contact">Contact</Link>
            <Link href="/submit-property">List a property</Link>
          </nav>
          <details className="mobile-menu">
            <summary aria-label="Open navigation menu">Menu</summary>
            <nav aria-label="Mobile navigation">
              <Link href="/">Homes</Link>
              <Link href="/services">Services</Link>
              <Link href="/about">About</Link>
              <Link href="/contact">Contact</Link>
              <Link href="/submit-property">List a property</Link>
            </nav>
          </details>
          <a className="header-contact" href="tel:+250782359111"><Icon name="phone" size={16} />Call our team</a>
        </div>
      </header>
      <main>{children}</main>
      <footer className="site-footer">
        <div className="footer-inner">
          <section className="footer-column footer-about">
            <Link className="brand footer-brand" href="/">HOUSE<span>IN</span>KIGALI</Link>
            <p>Local knowledge. A better way to find your place in Kigali.</p>
          </section>
          <section className="footer-column">
            <h2>Contact</h2>
            <address><Icon name="pin" size={16} /><span>KN1RD Shema House, 1st Floor<br />Kigali, Rwanda</span></address>
            <a className="footer-icon-link" href="tel:+250782359111"><Icon name="phone" size={15} />+250 782 359 111</a>
            <a className="footer-icon-link" href="mailto:houseinkigali@gmail.com"><Icon name="mail" size={15} />houseinkigali@gmail.com</a>
          </section>
          <nav className="footer-column" aria-label="Company links">
            <h2>Explore</h2>
            <Link href="/about">About us</Link>
            <Link href="/services">Services</Link>
            <Link href="/contact">Contact</Link>
            <Link href="/submit-property">List a property</Link>
          </nav>
          <nav className="footer-column" aria-label="Social and account links">
            <h2>Follow us</h2>
            <a href="https://www.instagram.com/houseinkigali/">Instagram</a>
            <a href="https://www.threads.com/@houseinkigali">Threads</a>
            <Link href="/admin/login">Admin sign in</Link>
          </nav>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} HouseInKigali</span>
          <span>Live local. Feel at home.</span>
        </div>
      </footer>
    </>
  );
}
