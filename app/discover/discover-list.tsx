"use client";
import { useState } from "react";
import type { DiscoverEntry, Fact } from "../../lib/discover/shortlist-file";

const linkStyle = {
  display: "inline-flex",
  alignItems: "center",
  minHeight: 44,
  minWidth: 44,
  padding: "0 8px",
  fontSize: 14,
} as const;

function Source({ url }: { url: string | null }) {
  if (!url) return <span data-testid="no-source"> (no source)</span>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" style={linkStyle}>
      source
    </a>
  );
}

function FactLine({ fact, testId }: { fact: Fact; testId?: string }) {
  return (
    <div data-testid={testId} style={{ overflowWrap: "anywhere", fontSize: 14 }}>
      {fact.text} <Source url={fact.url} />
    </div>
  );
}

export function DiscoverList({ entries }: { entries: DiscoverEntry[] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const pickedEntry = entries.find((e) => e.rank === picked);
  return (
    <>
      <p
        data-testid="shortlist-status"
        style={{ fontWeight: 600, margin: "0 0 16px", overflowWrap: "anywhere" }}
      >
        {pickedEntry
          ? `Picked for a Hunter run: ${pickedEntry.name}. Nothing has been contacted or published.`
          : "Needs review: waiting on your pick."}
      </p>
      <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 16 }}>
        {entries.map((e) => (
          <li
            key={e.rank}
            data-testid="entry"
            style={{ border: "1px solid #ccc", borderRadius: 8, padding: 12, minWidth: 0 }}
          >
            <h2 data-testid="entry-name" style={{ fontSize: 18, margin: "0 0 4px", overflowWrap: "anywhere" }}>
              {e.rank}. {e.name}
            </h2>
            <div style={{ fontSize: 14 }}>
              <span data-testid="entry-cuisine">{e.cuisine}</span>
              {" · "}
              <span data-testid="entry-rating" style={{ fontWeight: 600 }}>
                {e.rating.text}
                <Source url={e.rating.url} />
              </span>
              {" · "}
              <span data-testid="entry-reviews">
                {e.reviews.text} reviews
                <Source url={e.reviews.url} />
              </span>
            </div>
            <div data-testid="entry-takeout-fit" style={{ fontWeight: 600, margin: "4px 0" }}>
              Takeout fit: {e.takeoutFit}
            </div>
            {pickedEntry?.rank === e.rank ? (
              <div data-testid="picked-badge" style={{ minHeight: 44, display: "flex", alignItems: "center" }}>
                Picked for a Hunter run
              </div>
            ) : (
              <button
                type="button"
                data-testid="pick"
                onClick={() => setPicked(e.rank)}
                style={{ minHeight: 44, minWidth: 44, padding: "0 16px", fontSize: 16, width: "100%" }}
              >
                Pick {e.name}
              </button>
            )}
            <div style={{ marginTop: 8 }}>
              <h3 style={{ fontSize: 14, margin: "8px 0 2px" }}>Takeout evidence</h3>
              {e.takeoutEvidence.map((f, i) => (
                <FactLine key={i} fact={f} testId="evidence" />
              ))}
              <h3 style={{ fontSize: 14, margin: "8px 0 2px" }}>Red flags</h3>
              {e.redFlags.length === 0 ? (
                <div data-testid="no-red-flags" style={{ fontSize: 14 }}>No red flags</div>
              ) : (
                e.redFlags.map((f, i) => <FactLine key={i} fact={f} testId="evidence" />)
              )}
              <h3 style={{ fontSize: 14, margin: "8px 0 2px" }}>Reason to talk to them</h3>
              {e.reasons.map((f, i) => (
                <FactLine key={i} fact={f} testId="reason" />
              ))}
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
