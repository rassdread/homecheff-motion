import Link from "next/link";

const SECTIONS = [
  { href: "/studio/characters", label: "Personages", note: "Bestaande personages, zonder marketingheader." },
  { href: "/studio/assets", label: "Media", note: "Foto’s en bestanden." },
  { href: "/studio/app/presets", label: "Presets", note: "Creatieve ervaringen." },
  { href: "/studio/locations", label: "Locaties", note: "Bestaande locaties, zonder marketingheader." },
  { href: "/studio/photo-video", label: "Foto naar video", note: "Bestaande functie, zonder marketingheader." },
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
