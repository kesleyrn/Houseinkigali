import AdminAccessForm from "../../../components/AdminAccessForm";

export const metadata = { title: "Admin sign in" };

export default function AdminLoginPage() {
  return <AdminAccessForm mode="login" />;
}
