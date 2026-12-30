"use client";
import { useEffect, useState } from "react";
import type { FriendRating, LudexClient, User } from "@ludex/client";
import { Star } from "@phosphor-icons/react";
import { Avatar } from "./Primitives";
import s from "./FriendRatings.module.css";

export function FriendRatings({ titleId, client, onProfile }: { titleId: string; client: LudexClient; onProfile: (user: User) => void }) {
  const [rows, setRows] = useState<FriendRating[]>([]);
  useEffect(() => {
    let active = true;
    client.readFriendRatings(titleId).then(
      ratings => { if (active) setRows(ratings); },
      () => { if (active) setRows([]); },
    );
    return () => { active = false; };
  }, [titleId, client]);
  if (!rows.length) return null;
  const average = rows.reduce((sum, row) => sum + row.rating, 0) / rows.length;
  return (
    <section className={s.friends} aria-label="Friends’ ratings">
      <header>
        <h3>Friends’ ratings</h3>
        {rows.length > 1 && <span>Average {average.toFixed(1)} / 10</span>}
      </header>
      <ul>
        {rows.map(({ author, rating }) => (
          <li key={author.id}>
            <button type="button" onClick={() => onProfile(author)}>
            <span aria-hidden><Avatar name={author.displayName} size={32} /></span>
            <strong>{author.displayName}</strong>
            <span><Star size={15} weight="fill" aria-hidden />{rating} / 10</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
