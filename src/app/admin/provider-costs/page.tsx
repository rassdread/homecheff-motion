"use client";

import { useEffect, useState } from "react";
import type { ProviderCostDashboard } from "@/server/admin/provider-cost-dashboard";

export default function AdminProviderCostsPage() {
  const [dashboard, setDashboard] = useState<ProviderCostDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/provider-costs", { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) throw new Error("load failed");
        const body = (await response.json()) as { dashboard: ProviderCostDashboard };
        setDashboard(body.dashboard);
      })
      .catch(() => setError("Providerkosten konden niet worden geladen."));
  }, []);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!dashboard) return <p className="text-sm text-zinc-600">Providerkosten laden…</p>;

  return (
    <main>
      <h1 className="text-2xl font-semibold text-zinc-900">Providerkosten</h1>
      <p className="mt-2 text-sm text-zinc-600">Gemeten saldo, berekende kosten en onbevestigde kosten blijven gescheiden.</p>
      <section className="mt-6 rounded-lg border border-zinc-200 p-4">
        <h2 className="text-lg font-semibold">Vidu</h2>
        <p className="mt-2 text-sm">Gemeten saldo: {dashboard.vidu.measuredBalanceCredits ?? "niet beschikbaar"} credits</p>
        <p className="text-sm">Resterende waarde: {dashboard.vidu.measuredBalanceUsd ?? "niet beschikbaar"} USD</p>
        <p className="text-sm">Geschatte resterende 1080p-seconden: {dashboard.vidu.remaining1080pSeconds ?? "niet beschikbaar"}</p>
        <p className="text-sm">Bron: {dashboard.vidu.measuredBalanceSource}</p>
        {dashboard.vidu.lowBalance ? <p className="mt-2 text-sm text-amber-700">Waarschuwing: Vidu-saldo is laag.</p> : null}
        {dashboard.vidu.error ? <p className="mt-2 text-sm text-red-600">{dashboard.vidu.error}</p> : null}
      </section>
      <section className="mt-6 rounded-lg border border-zinc-200 p-4">
        <h2 className="text-lg font-semibold">Geregistreerde kosten</h2>
        <p className="mt-2 text-sm">Vandaag: ${dashboard.periods.todayUsd}</p>
        <p className="text-sm">Deze week: ${dashboard.periods.weekUsd}</p>
        <p className="text-sm">Deze maand: ${dashboard.periods.monthUsd}</p>
        <p className="text-sm">Onbekende kosten: {dashboard.unknownCostEvents ?? dashboard.periods.unconfirmedEvents ?? 0}</p>
        <p className="text-sm">Controlekosten: ${dashboard.qcUsd ?? 0}</p>
        <p className="text-sm">Herstelkosten: ${dashboard.repairUsd ?? 0}</p>
        <p className="text-sm">Gereserveerd: ${dashboard.reservedUsd ?? 0}</p>
        <p className="text-sm">Afgeschreven: ${dashboard.chargedUsd ?? 0}</p>
        <p className="text-sm">Geschat: ${dashboard.estimatedUsd ?? 0}</p>
        <p className="text-sm">Terugbetaald: ${dashboard.refundedUsd ?? 0}</p>
        <p className="text-sm">Chat: ${dashboard.chatUsd ?? 0}</p>
        <p className="text-sm">Infrastructuur: ${dashboard.infraUsd ?? 0}</p>
        <p className="text-sm">Opslag: ${dashboard.storageUsd ?? 0}</p>
        <p className="text-sm">Notificaties: ${dashboard.notificationUsd ?? 0}</p>
        <p className="text-sm">Nog running: {dashboard.runningEvents ?? 0}</p>
      </section>
      {(dashboard.alerts ?? []).length ? (
        <section className="mt-6 rounded-lg border border-amber-200 p-4">
          <h2 className="text-lg font-semibold">Waarschuwingen</h2>
          <ul className="mt-2 list-disc pl-5 text-sm">
            {dashboard.alerts.map((alert) => <li key={alert}>{alert}</li>)}
          </ul>
        </section>
      ) : null}
      <section className="mt-6 rounded-lg border border-zinc-200 p-4">
        <h2 className="text-lg font-semibold">Per provider</h2>
        <ul className="mt-2 space-y-2 text-sm">
          {dashboard.providers.map((row) => (
            <li key={row.provider}>
              {row.provider}: {row.events} events · gemeten ${row.measuredUsd.toFixed(4)} · geschat ${row.estimatedUsd.toFixed(4)} · onbevestigd {row.unconfirmedEvents}
            </li>
          ))}
        </ul>
      </section>
      <section className="mt-6 rounded-lg border border-zinc-200 p-4">
        <h2 className="text-lg font-semibold">Per project</h2>
        <ul className="mt-2 space-y-2 text-sm">
          {dashboard.byProject.map((row) => (
            <li key={row.projectId}>{row.title || row.projectId}: ${row.usd.toFixed(4)} · {row.events} events</li>
          ))}
        </ul>
      </section>
      <ul className="mt-6 list-disc pl-5 text-sm text-zinc-600">
        {dashboard.notes.map((note) => <li key={note}>{note}</li>)}
      </ul>
    </main>
  );
}
