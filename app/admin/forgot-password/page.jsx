import AdminAccessForm from "../../../components/AdminAccessForm";

export const metadata = { title: "Password recovery" };

export default function ForgotPasswordPage() {
  return <AdminAccessForm mode="forgot" />;
}
