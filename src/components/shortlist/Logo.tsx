import { Link } from "@tanstack/react-router";
import { Star } from "lucide-react";

export function Logo() {
  return (
    <Link to="/" className="inline-flex items-center gap-2 font-display text-lg font-extrabold tracking-tight">
      <span className="sticker grid size-8 place-items-center rounded-lg bg-accent shadow-hard-sm">
        <Star className="size-4 fill-ink text-ink" />
      </span>
      Shortlist
    </Link>
  );
}
