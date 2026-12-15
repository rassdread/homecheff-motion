import Link from "next/link";
import { homecheffForgotPasswordHref } from "@/lib/identity/homecheff-origin";

export default function SecurityPage() {
  return (
    <main>
      <p><Link href="/studio/app/account">Account</Link></p>
      <h1>Beveiliging</h1>
      <p>E-mail, wachtwoord en accountherstel lopen via het bestaande HomeCheff-account. Studio bewaart dat wachtwoord niet.</p>
      <div className="s2-stack">
        <a className="s2-row" href={homecheffForgotPasswordHref()}><span>Wachtwoord herstellen</span></a>
        <Link className="s2-row" href="/signup"><span>Account aanmaken</span></Link>
      </div>
    </main>
  );
}
