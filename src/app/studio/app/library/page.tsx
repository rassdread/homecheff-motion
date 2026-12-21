"use client";

import Link from "next/link";
import { LibraryExperience } from "@/components/studio-2/library-view";

export default function LibraryPage() {
  return (
    <>
      <p style={{ padding: "12px 16px 0" }}>
        <Link href="/studio/app/library/muziek">Muziek beluisteren en kiezen</Link>
      </p>
      <LibraryExperience />
    </>
  );
}
