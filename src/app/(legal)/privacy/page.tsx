import type { Metadata } from "next";
import Link from "next/link";
import { contact, LEGAL_UPDATED, MIN_AGE, operatorName } from "@/lib/legal";

export const metadata: Metadata = { title: "Privacy Policy · Scriptr" };

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy Policy</h1>
      <p>Last updated {LEGAL_UPDATED}</p>
      <p>
        Scriptr is a journal for sermons and Bible study, run by {operatorName()}. Your notes are private unless you share one with a group.
        This page explains what we collect, why, who helps us run Scriptr, and the choices you have.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account:</strong> your name, email address, password (stored hashed by our sign-in provider) and time zone.</li>
        <li><strong>Profile, if you add it:</strong> photo, bio, city and phone number.</li>
        <li><strong>Your notes:</strong> titles, text, preachers, series, dates, places and Scripture references, plus notes you save or move to trash.</li>
        <li><strong>Recordings:</strong> audio you record in a note, and its transcript.</li>
        <li><strong>Photos you scan:</strong> a photo of handwritten notes is sent to be read and then discarded. We keep only the text.</li>
        <li><strong>Community:</strong> your friends, groups, group challenges, notes you share, encouragements and reactions, and people you block or report.</li>
        <li><strong>Progress:</strong> days you wrote, streaks, badges and which books you studied.</li>
        <li><strong>Settings</strong> such as your Bible translation and reminder time. Reminders are scheduled on your phone.</li>
      </ul>
      <p>We don&rsquo;t use advertising or analytics trackers, and we don&rsquo;t track you across other apps or websites.</p>

      <h2>Things that stay on your phone</h2>
      <ul>
        <li>
          <strong>Contacts:</strong> if you choose Find friends in your contacts, the app sends the email addresses and phone numbers in your
          contacts to check which belong to Scriptr users. Only exact matches come back. We don&rsquo;t store your contacts.
        </li>
        <li>
          <strong>Location:</strong> if you tap Use my current location, your phone turns your position into a place name (using Apple&rsquo;s or
          Google&rsquo;s maps service on your phone). Only the place name you pick is saved on the note, never your coordinates.
        </li>
        <li><strong>Offline copies:</strong> notes and Bible text are kept on your phone so Scriptr works without a connection. Signing out removes them.</li>
      </ul>

      <h2>Why we use it</h2>
      <p>
        To run Scriptr for you: keep your notes in sync, find Scripture in them, show your progress, let you share with friends and groups,
        and make summaries and transcripts when you ask. We also use it to keep Scriptr safe, for example to review reports. We never sell
        your data.
      </p>

      <h2>AI features and who sees your content</h2>
      <p>These features only run when you use them. When they do, the content involved is sent to the service named:</p>
      <ul>
        <li><strong>Summaries and insights</strong> of a note or series: the note text goes to Google (Gemini API), or Cloudflare Workers AI if Google is unavailable.</li>
        <li><strong>Transcripts</strong> of recordings: the audio goes to Cloudflare Workers AI (Whisper).</li>
        <li><strong>Reading handwriting</strong> from a photo: the photo goes to Google (Gemini API).</li>
      </ul>
      <p>
        Cloudflare doesn&rsquo;t use this content to train AI models. Scriptr currently uses Google&rsquo;s free Gemini API tier, and under
        Google&rsquo;s terms for that tier Google may use what&rsquo;s sent to improve its products, and trained reviewers may read it. So
        don&rsquo;t use summaries or photo reading on anything you want no one else to see. We keep the result (the summary, transcript or
        text) with your note.
      </p>

      <h2>Services that help run Scriptr</h2>
      <ul>
        <li><strong>Supabase:</strong> database, sign-in and file storage (notes, profile photos, recordings).</li>
        <li><strong>Cloudflare:</strong> hosting the website and the app&rsquo;s server, and the AI features above.</li>
        <li><strong>Google:</strong> the AI features above.</li>
        <li><strong>Bible text:</strong> passages not already on your phone are fetched from a free Bible service (bible.helloao.org). Only the passage reference is sent.</li>
        <li><strong>Expo:</strong> delivers app updates to your phone. It sees your device&rsquo;s basic details, not your notes.</li>
      </ul>

      <h2>Who else can see your things</h2>
      <ul>
        <li>A note is seen by others only when you share it with a group, and only by that group&rsquo;s members. You can unshare it any time.</li>
        <li>Friends and group members see your name, photo, and your week of days written and challenge progress. Never your notes unless you share them.</li>
        <li>Settings › What others can see controls whether people can find you by email or phone number.</li>
        <li>We may disclose information if the law requires it, or to protect someone&rsquo;s safety.</li>
      </ul>

      <h2>How long we keep it</h2>
      <ul>
        <li>Until you delete it. Notes in Trash are removed for good after 30 days.</li>
        <li>Encouragements are shown for 30 days. Reports are kept while they&rsquo;re reviewed and for our safety records.</li>
        <li>Deleting your account removes your notes, recordings, photos, friendships, groups you own and everything else tied to it straight away. Backups held by our database provider expire on their normal schedule.</li>
      </ul>

      <h2>Your choices</h2>
      <ul>
        <li><strong>See and download</strong> your notes: Settings › Export my notes.</li>
        <li><strong>Correct</strong> your details: Profile › Edit profile.</li>
        <li><strong>Delete</strong> your account and data: Profile › Edit profile › Delete account.</li>
        <li><strong>Turn off</strong> contacts, location, microphone, photos or notifications in your phone&rsquo;s settings at any time.</li>
        <li>Depending on where you live (for example the UK, EU or California) you have further rights, such as to object or to ask what we hold. Contact us and we&rsquo;ll help.</li>
      </ul>

      <h2>Children</h2>
      <p>Scriptr isn&rsquo;t meant for children under {MIN_AGE}, and we don&rsquo;t knowingly collect their data. If you think a child has an account, contact us and we&rsquo;ll delete it.</p>

      <h2>Security</h2>
      <p>Everything travels over encrypted connections, and the database only lets each person read their own notes and what&rsquo;s been shared with them.</p>

      <h2>Changes</h2>
      <p>If we change this policy in a way that matters, we&rsquo;ll tell you in the app before it applies. See also our <Link href="/terms">Terms of Use</Link>.</p>

      <h2>Contact</h2>
      <p>{contact()}</p>
    </>
  );
}
