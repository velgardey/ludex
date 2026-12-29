import Link from "next/link";
export default function Privacy() {
  return (
    <main className="privacy-page">
      <Link href="/" className="brand">
        ludex
      </Link>
      <h1>Your journal, on your terms.</h1>
      <p>
        Ludex stores the library entries, progress, reviews, collections and
        social interactions you choose to create. Progress is private by
        default. Publishing a review, sharing progress, following someone and
        live presence have separate controls.
      </p>
      <h2>Private and public content</h2>
      <p>
        Public shelves and reviews disclose their selected titles and text.
        Friends-only content is available to accepted friends. Blocking
        overrides those relationships. Spoiler rules can conceal details until
        the viewer meets the recorded progress requirements.
      </p>
      <h2>Your data</h2>
      <p>
        Signed-in users can export their journal and request account deletion in
        Settings. Deletion immediately removes account access and public
        visibility while cleanup runs.
      </p>
      <h2>Chat and cloud replies</h2>
      <p>
        Cloud replies are optional. When you chat about a title, Ludex sends
        Azure the title, year, format, spoiler preference, your question and
        recent messages from that conversation. Ludex tracks usage for limits.
        The web app keeps these chats in memory until you refresh or sign out.
        Spoiler preferences guide Luna’s replies, but the model can make mistakes.
      </p>
      <p>
        The same permission lets the journal companion use relevant library
        entries and notes for cloud replies. Its conversation is saved separately.
        Open Manage cloud context in Settings to clear that conversation or turn off
        cloud context.
      </p>
      <h2>Tracker imports</h2>
      <p>
        The list preview reads your file on this device. Looking up missing
        titles sends search terms to the catalog. Saving a list creates a
        private collection. Journal history imports use a separate review and
        send the submitted records to Ludex.
      </p>
      <h2>Report a problem</h2>
      <p>
        Use activity options to report content or block an account. A moderator
        can review reports using the restricted workspace.
      </p>
      <Link className="button" href="/settings/">
        Open privacy and account settings
      </Link>
    </main>
  );
}
