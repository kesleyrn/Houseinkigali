import "./globals.css";

export const metadata = {
  title: {
    default: "HouseInKigali | Find a home in Kigali",
    template: "%s | HouseInKigali",
  },
  description:
    "Explore homes for rent and sale in Kigali, Rwanda, with local real estate and property-management support from HouseInKigali.",
  keywords: [
    "Kigali houses for rent",
    "Kigali houses for sale",
    "Rwanda real estate",
    "property management Kigali",
  ],
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
