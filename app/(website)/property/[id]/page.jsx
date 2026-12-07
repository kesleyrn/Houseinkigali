import PropertyDetails from "../../../../components/PropertyDetails";

export async function generateMetadata({ params }) {
  const { id } = await params;
  return {
    title: `Property ${id} in Kigali`,
    description: "View property details, photos, and viewing information for a home in Kigali, Rwanda.",
  };
}

export default function PropertyPage() {
  return <PropertyDetails />;
}
