import { redirect } from "next/navigation";

/** Legacy account home now opens the Studio 2.0 account screen. */
export default function AccountOverviewPage() {
  redirect("/studio/app/account");
}
