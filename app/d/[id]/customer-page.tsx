"use client";
import { useEffect, useState } from "react";
import type { Drop } from "../../../lib/drops/drop";
import { CustomerDrop } from "../../drops/drop-views";
import { loadDrops } from "../../drops/store";

export function CustomerPage({ id }: { id: string }) {
  const [drop, setDrop] = useState<Drop | null | undefined>(undefined);
  useEffect(() => { setDrop(loadDrops().find((d) => d.id === id) ?? null); }, [id]);
  if (drop === undefined) return null;
  if (drop === null) return <main style={{ padding: 16 }}>Drop not found.</main>;
  return <CustomerDrop drop={drop} />;
}
