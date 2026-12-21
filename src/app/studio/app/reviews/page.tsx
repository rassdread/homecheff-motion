"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/client";

type Waiting = { projectId: string; title: string | null; status: string };
type Notice = { id: string; title: string; href: string; createdAt: string };

export default function ReviewsPage() {
  const [locale] = useLocale();
  const en = locale === "en";
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  const [items, setItems] = useState<Notice[]>([]);

  useEffect(() => {
    void fetch("/api/studio/notifications", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const body = await response.json() as { waiting?: Waiting[]; items?: Notice[] };
        setWaiting(body.waiting ?? []);
        setItems(body.items ?? []);
      })
      .catch(() => undefined);
  }, []);

  return (
    <main>
      <h1>{en ? "Waiting for review" : "Wacht op beoordeling"}</h1>
      <ul>
        {waiting.map((row) => (
          <li key={row.projectId}>
            <Link href={`/studio/app/projects/${row.projectId}/review`}>{row.title || row.projectId}</Link>
            {" · "}
            {row.status === "awaiting_first_approval" ? (en ? "Pictures and sound" : "Beelden en geluid") : (en ? "Final video" : "Definitieve video")}
          </li>
        ))}
      </ul>
      <h2>{en ? "Notifications" : "Meldingen"}</h2>
      <ul>
        {items.map((item) => (
          <li key={item.id}><Link href={item.href}>{item.title}</Link></li>
        ))}
      </ul>
    </main>
  );
}
