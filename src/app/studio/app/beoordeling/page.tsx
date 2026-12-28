import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser } from "@/server/auth/session";
import { collectIdentityVariants } from "@/lib/studio-character-identity-variants";
import { CharacterVariantCompare } from "@/components/studio-2/character-variant-compare";

export default async function CharacterReviewPage() {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login?next=/studio/app/beoordeling");
  const characters = await prisma.studioCharacter.findMany({
    where: { ownerId: user.id },
    select: {
      id: true,
      name: true,
      description: true,
      appearanceMemory: true,
      visualKeywords: true,
      referenceImageUrl: true,
      defaultClothing: true,
      voiceProfile: true,
      createdAt: true,
    },
    orderBy: { name: "asc" },
    take: 80,
  });
  const identities = collectIdentityVariants(characters.map((character) => ({
    ...character,
    createdAt: character.createdAt.toISOString(),
  })));
  const productions = await prisma.animationProject.findMany({
    where: { ownerId: user.id },
    select: { id: true, title: true },
    orderBy: { updatedAt: "desc" },
    take: 40,
  });
  const withProductions = identities.map((group) => ({
    ...group,
    variants: group.variants.map((variant) => ({
      ...variant,
      productions: productions
        .filter((project) => `${project.title ?? ""}`.toLocaleLowerCase("nl").includes(group.identityName.toLocaleLowerCase("nl")))
        .map((project) => project.title || project.id)
        .slice(0, 4),
    })),
  }));
  return (
    <main style={{ padding: 24, display: "grid", gap: 28 }}>
      <p><Link href="/studio/app">← Studio</Link></p>
      <h1>Personages naast elkaar</h1>
      <p>Elke uitvoering blijft staan. Een kandidaat wordt niet automatisch de standaard. Selecteren start geen generatie en kost 0 HC.</p>
      <CharacterVariantCompare identities={withProductions} />
    </main>
  );
}
