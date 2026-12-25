import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

/** Every state of the Check screen, from labelled fixtures. Does not exist in production. */
export default function StatesPage({ searchParams }: PageProps<"/check/states">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense fallback={null}>
      <States searchParams={searchParams} />
    </Suspense>
  );
}

async function States({ searchParams }: Pick<PageProps<"/check/states">, "searchParams">) {
  if (process.env.NODE_ENV !== "production") {
    const [{ STATES }, { CheckScreen }] = await Promise.all([
      import("@/components/check/__fixtures__"),
      import("@/components/check/check-screen"),
    ]);
    const wanted = (await searchParams).state;
    const name = typeof wanted === "string" && wanted in STATES ? wanted : null;
    if (name) {
      const { state, sample, held } = STATES[name];
      return <CheckScreen key={name} sample={sample ?? null} initial={state} held={held} />;
    }
    return (
      <main className="p-8">
        <h1 className="text-2xl font-bold">Fixtures: every state of the Check screen</h1>
        <ul className="mt-4">
          {Object.keys(STATES).map((key) => (
            <li key={key}>
              <Link className="inline-block py-2 text-action underline" href={`/check/states?state=${key}`}>
                {key}
              </Link>
            </li>
          ))}
        </ul>
      </main>
    );
  }
  notFound();
}
