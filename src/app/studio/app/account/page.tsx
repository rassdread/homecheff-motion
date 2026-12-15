import Link from "next/link";

const LINKS = [
  { href: "/account", label: "Mijn profiel" },
  { href: "/account/credits", label: "Tegoed" },
  { href: "/pricing", label: "Abonnement" },
  { href: "/help", label: "Hulp" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Voorwaarden" },
  { href: "/cookies", label: "Cookies" },
];

export default function AccountPage() {
  return (
    <main>
      <h1>Account</h1>
      <p className="s2-muted">Je tegoed komt uit de centrale portemonnee. Er wordt hier niets gekocht.</p>
      <div className="s2-grid">
        {LINKS.map((item) => (
          <Link key={item.href} className="s2-card" href={item.href}>
            <div className="s2-cap"><strong>{item.label}</strong></div>
          </Link>
        ))}
      </div>
      <p className="s2-muted">Afmelden blijft via het bestaande accountmenu, zodat de sessie op de juiste plek wordt gesloten.</p>
    </main>
  );
}
