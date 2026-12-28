import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <h1 className="font-serif text-3xl">Not found</h1>
      <p className="mt-2 text-muted">This page doesn&apos;t exist, or it isn&apos;t yours to see.</p>
      <Link href="/home" className="mt-6 inline-block text-accent hover:underline">Back to home</Link>
    </div>
  );
}
