import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Ban, Loader2, MessageCircle, Sparkles, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/shortlist/Logo";
import { startDemo } from "@/lib/trips.functions";
import postcards from "@/assets/postcards.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Shortlist — pick a trip together, without the group-chat chaos" },
      {
        name: "description",
        content: "AI drafts a few real trip options, your friends vote with stars and vetoes, and you lock a pick everyone can live with.",
      },
      { property: "og:title", content: "Shortlist — pick a trip together" },
      { property: "og:description", content: "AI trip options + structured group voting. Stars, one veto each, hidden tallies." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

function Landing() {
  const navigate = useNavigate();
  const demo = useServerFn(startDemo);
  const [loading, setLoading] = useState(false);

  async function tryDemo() {
    setLoading(true);
    const res = await demo();
    if (!res.ok) {
      setLoading(false);
      toast.error(res.error);
      return;
    }
    navigate({ to: "/t/$code/results", params: { code: res.data.code } });
  }

  return (
    <main className="mx-auto min-h-screen max-w-md px-5 pb-16 pt-5">
      <header className="flex items-center justify-between">
        <Logo />
      </header>

      <section className="mt-8">
        <h1 className="text-[2.6rem] font-extrabold leading-[0.95]">
          Pick the trip <span className="text-primary">together.</span>
        </h1>
        <p className="mt-4 text-lg leading-snug text-muted-foreground">
          AI drafts a few genuinely different options. Your group votes. Nobody gets steamrolled.
        </p>
        <img
          src={postcards}
          alt="Three travel postcards with a star and a check mark"
          width={1024}
          height={768}
          className="mt-6 w-full rounded-2xl border-2 border-ink shadow-hard"
        />
        <div className="mt-6 grid gap-3">
          <Button asChild variant="hero" size="xl">
            <Link to="/new">Plan a trip</Link>
          </Button>
          <Button variant="chunky" size="xl" onClick={tryDemo} disabled={loading}>
            {loading ? <Loader2 className="animate-spin" /> : null}
            Try the demo: a 6-person bachelorette
          </Button>
        </div>
      </section>

      <section className="mt-12 space-y-3">
        <h2 className="text-2xl font-bold">How voting works</h2>
        <Rule icon={<span className="font-display text-sm font-extrabold">+1</span>} title="“I'm in” on any number" body="Each option you'd happily do earns 1 point." />
        <Rule icon={<Star className="size-4 fill-ink" />} title="Star exactly one favorite" body="Your favorite earns 2 extra points." tone="bg-star-soft" />
        <Rule icon={<Ban className="size-4" />} title="One veto per trip" body="Knock an option out for good — with a written reason." tone="bg-veto-soft" />
        <Rule icon={<MessageCircle className="size-4" />} title="Hidden until it closes" body="No tallies until the deadline or everyone's voted. No herd effect." tone="bg-approve-soft" />
        <Rule icon={<Sparkles className="size-4" />} title="Refine, then lock" body="AI drops vetoed options, reads your comments, and proposes better ones." />
      </section>
    </main>
  );
}

function Rule({ icon, title, body, tone = "bg-muted" }: { icon: React.ReactNode; title: string; body: string; tone?: string }) {
  return (
    <div className="sticker flex gap-3 rounded-2xl p-4">
      <span className={`grid size-9 shrink-0 place-items-center rounded-full border-2 border-ink ${tone}`}>{icon}</span>
      <div>
        <div className="font-bold">{title}</div>
        <div className="text-sm text-muted-foreground">{body}</div>
      </div>
    </div>
  );
}
