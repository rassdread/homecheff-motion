import Link from "next/link";

const SECTIONS = [
  { href: "/studio/characters", label: "Personages", note: "Bestaande bibliotheek, nog in de vorige vormgeving." },
  { href: "/studio/assets", label: "Media", note: "Foto's en bestanden." },
  { href: "/studio/app/presets", label: "Presets", note: "Creatieve ervaringen in Studio 2.0." },
  { href: "/studio/locations", label: "Locaties", note: "Bestaande bibliotheek, nog in de vorige vormgeving." },
];

export default function LibraryPage() {
  return (
    <main>
      <h1>Bibliotheek</h1>
      <div className="s2-grid">
        {SECTIONS.map((section) => (
          <Link key={section.href} className="s2-card" href={section.href}>
            <div className="s2-cap">
              <strong>{section.label}</strong>
              <div className="s2-muted">{section.note}</div>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
