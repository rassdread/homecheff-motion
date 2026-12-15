"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Transaction = {
  id: string;
  createdAt: string;
  description: string;
  deltaHc: number;
  product: string | null;
};

export default function CreditsPage() {
  const [balance, setBalance] = useState("Onbekend");
  const [reserved, setReserved] = useState<number | null>(null);
  const [known, setKnown] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[] | null>(null);
  const [historyNote, setHistoryNote] = useState("");

  useEffect(() => {
    void fetch("/api/me/hc-wallet", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          setHistoryNote("Het saldo en de transacties zijn nu niet beschikbaar.");
          return;
        }
        const body = (await response.json()) as {
          availableHc?: number | null;
          reservedHc?: number | null;
          transactionsAvailable?: boolean;
          transactions?: Transaction[] | null;
        };
        if (typeof body.availableHc === "number") {
          setBalance(`${body.availableHc} HC`);
          setKnown(true);
        }
        setReserved(typeof body.reservedHc === "number" ? body.reservedHc : null);
        if (body.transactionsAvailable && Array.isArray(body.transactions)) {
          setTransactions(body.transactions);
          setHistoryNote("");
        } else {
          setTransactions(null);
          setHistoryNote("De centrale transactielijst is nu niet beschikbaar. Er wordt geen geschiedenis verzonnen.");
        }
      })
      .catch(() => {
        setBalance("Onbekend");
        setHistoryNote("Het saldo en de transacties zijn nu niet beschikbaar.");
      });
  }, []);

  return (
    <main>
      <p><Link href="/studio/app/account">Account</Link></p>
      <h1>Mijn HC</h1>
      <p className="s2-price">{balance}</p>
      {known && reserved != null ? <p className="s2-muted">Gereserveerd: {reserved} HC</p> : null}
      <div className="s2-actions">
        <Link className="s2-quiet" href="/pricing">HC kopen</Link>
      </div>
      <p className="s2-muted">Een aankoop wordt op deze pagina niet gestart.</p>
      <h2>Transacties</h2>
      {transactions && transactions.length > 0 ? (
        <div className="s2-stack">
          {transactions.map((row) => (
            <div className="s2-row" key={row.id}>
              <span>
                {new Date(row.createdAt).toLocaleDateString("nl-NL")}
                {" · "}
                {row.description}
                {row.product ? ` · ${row.product}` : ""}
              </span>
              <span>{row.deltaHc > 0 ? `+${row.deltaHc}` : row.deltaHc} HC</span>
            </div>
          ))}
        </div>
      ) : null}
      {transactions && transactions.length === 0 ? <p className="s2-muted">Nog geen transacties.</p> : null}
      {historyNote ? <p className="s2-muted">{historyNote}</p> : null}
      <p className="s2-muted">Affiliateverdiensten, providerkosten en ontvangen omzet staan hier niet bij.</p>
    </main>
  );
}
