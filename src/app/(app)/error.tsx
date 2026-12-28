"use client";

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <h1 className="font-serif text-3xl">Something went wrong</h1>
      <p className="mt-2 text-muted">{error.message || "Please try again."} Your saved notes are safe.</p>
      <button onClick={reset} className="mt-6 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-ink">Try again</button>
    </div>
  );
}
