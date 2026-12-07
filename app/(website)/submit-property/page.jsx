import PropertySubmissionForm from "../../../components/PropertySubmissionForm";

export const metadata = {
  title: "List your property",
  description: "Share your Kigali property details with HouseInKigali for review.",
};

export default function SubmitPropertyPage() {
  return (
    <section className="submission-page">
      <div className="submission-intro">
        <p className="eyebrow eyebrow-dark">For property owners</p>
        <h1>Let’s find the<br />right people for your place.</h1>
        <p>Tell us a little about your property. Our Kigali team will review the details and get in touch with you.</p>
        <a href="tel:+250782359111">Questions? Call +250 782 359 111</a>
      </div>
      <div className="submission-card">
        <PropertySubmissionForm />
      </div>
    </section>
  );
}
