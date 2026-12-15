import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource/fraunces/latin-600.css";
import "@fontsource/source-sans-3/latin-400.css";
import "@fontsource/source-sans-3/latin-600.css";
import { signOut } from "@/app/login/actions";
import { teacherContext } from "@/lib/teacher";
import "./globals.css";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: { default: "Homeroom", template: "%s · Homeroom" },
  description: "Lesson decks for teachers, drafted from the sources you already use.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await teacherContext();
  const name = session.ok ? session.teacher.name : "Signed out";
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <header className="topbar">
          <Link href="/" className="wordmark">
            Home<span>room</span>
          </Link>
          <nav>
            <Link href="/">Decks</Link>
            <Link href="/plans/new">New plan</Link>
            <Link href="/settings">Usage</Link>
          </nav>
          <div className="who">
            <span>{name}</span>
            {session.ok ? (
              <form action={signOut}>
                <button className="text-button" type="submit">
                  Sign out
                </button>
              </form>
            ) : null}
          </div>
        </header>
        <div className="content" id="main">
          {children}
        </div>
        <p className="foot">No third-party analytics.</p>
      </body>
    </html>
  );
}
