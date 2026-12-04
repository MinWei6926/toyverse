import { AccountActivationForm } from "../../components/account-activation-form";

export default async function ActivationPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const params = await searchParams;
  return <AccountActivationForm token={typeof params.token === "string" ? params.token : ""} />;
}
