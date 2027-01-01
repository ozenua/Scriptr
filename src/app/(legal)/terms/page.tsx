import type { Metadata } from "next";
import Link from "next/link";
import { contact, LEGAL_UPDATED, MIN_AGE, operatorName } from "@/lib/legal";

export const metadata: Metadata = { title: "Terms of Use · Scriptr" };

export default function TermsPage() {
  return (
    <>
      <h1>Terms of Use</h1>
      <p>Last updated {LEGAL_UPDATED}</p>
      <p>
        These terms are an agreement between you and {operatorName()} (&ldquo;we&rdquo;) for using Scriptr on the web, iPhone and Android.
        By creating an account you agree to them and to our <Link href="/privacy">Privacy Policy</Link>.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>You must be at least {MIN_AGE} years old to use Scriptr.</li>
        <li>Keep your password to yourself. You&rsquo;re responsible for what happens in your account.</li>
        <li>You can delete your account at any time in Profile › Edit profile › Delete account. This permanently removes your notes, recordings and everything else tied to it.</li>
      </ul>

      <h2>Your notes are yours</h2>
      <p>
        You own what you write and record. You give us permission to store, process and show it only so Scriptr can work for you: saving
        and syncing your notes, finding Scripture references, making summaries and transcripts you ask for, and showing a note to a group
        when you share it there. We don&rsquo;t sell your content or use it to advertise to you.
      </p>

      <h2>No tolerance for objectionable content or abusive people</h2>
      <p>Groups, friends, shared notes and encouragements are for building each other up. When you use them you agree not to post or share anything that:</p>
      <ul>
        <li>harasses, bullies, threatens or intimidates anyone;</li>
        <li>is hateful towards people because of their race, ethnicity, religion, sex, sexual orientation, disability or similar;</li>
        <li>is sexually explicit, or exploits or endangers children in any way;</li>
        <li>promotes violence, self-harm or illegal activity;</li>
        <li>is spam, a scam, or impersonates someone else;</li>
        <li>shares someone else&rsquo;s private information without their permission, or infringes someone&rsquo;s copyright.</li>
      </ul>
      <p>
        You can <strong>report</strong> a shared note, a person or a group, and <strong>block</strong> anyone, from inside the app. We review
        reports within 24 hours. If something breaks these rules we remove it, and we may suspend or close the account of the person who
        posted it, without notice.
      </p>

      <h2>AI features</h2>
      <p>
        Summaries, transcripts of recordings and reading text from photos are made by AI services (see the <Link href="/privacy">Privacy
        Policy</Link> for which). They can be wrong. Check anything important against Scripture and your own notes. They aren&rsquo;t
        pastoral, medical, legal or other professional advice.
      </p>

      <h2>Bible text</h2>
      <p>Scripture comes from freely licensed translations and each translation&rsquo;s publisher keeps its rights. Quote it as their licence allows.</p>

      <h2>Using Scriptr fairly</h2>
      <ul>
        <li>Don&rsquo;t try to break, overload, scrape or get around the security of Scriptr, or use it to reach other people&rsquo;s data.</li>
        <li>Don&rsquo;t use automated tools to create accounts or send friend requests or encouragements.</li>
      </ul>

      <h2>Changes and availability</h2>
      <p>
        We&rsquo;re improving Scriptr all the time and may change or remove features. If we change these terms in a way that matters,
        we&rsquo;ll tell you in the app and ask you to agree again. Scriptr is provided &ldquo;as is&rdquo;. We work hard to keep your notes
        safe, but we can&rsquo;t promise the service will always be available or free of errors, so keep your own copy of anything
        precious (Settings › Export my notes). To the extent the law allows, we aren&rsquo;t liable for indirect or consequential losses.
      </p>

      <h2>Apple</h2>
      <p>
        If you got Scriptr from the App Store: these terms are between you and us, not Apple. Apple isn&rsquo;t responsible for Scriptr or
        for supporting it, and has no duty to provide maintenance or support. Apple and its subsidiaries are third-party beneficiaries of
        these terms and may enforce them against you. Apple&rsquo;s Standard Licensed Application End User License Agreement also applies
        where these terms don&rsquo;t cover something.
      </p>

      <h2>Contact</h2>
      <p>Questions, or something to report outside the app: {contact()}.</p>
    </>
  );
}
