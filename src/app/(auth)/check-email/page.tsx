import Link from "next/link";
import { MailCheck } from "lucide-react";

export default async function CheckEmail({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  return (
    <div className="space-y-4 text-center">
      <MailCheck className="mx-auto size-8 text-accent" aria-hidden />
      <h1 className="font-serif text-2xl">Check your email</h1>
      <p className="text-sm text-ink-2">
        We sent a link to {email ? <strong>{email}</strong> : "your inbox"}. Open it on this device to finish setting up your
        account.
      </p>
      <p className="text-sm text-muted">
        Nothing arrived? Check spam, or <Link href="/signup" className="text-accent hover:underline">try again</Link>.
      </p>
    </div>
  );
}
