import type { Metadata } from "next";
import { Nunito } from "next/font/google";
import { headers } from "next/headers";
import Link from "next/link";
import { signOut } from "@/app/login/actions";
import { teacherContext } from "@/lib/teacher";
import { PageShell } from "./page-shell";
import "./theme.css";
import "./globals.css";

const nunito = Nunito({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800", "900"],
  display: "swap",
});

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: { default: "Homeroom", template: "%s · Homeroom" },
  description: "Lesson decks for teachers, drafted from the sources you already use.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get("x-homeroom-path") ?? "";
  const session = path === "/demo/mvp" ? null : await teacherContext();
  const name = session?.ok ? session.teacher.name : "Signed out";
  return (
    <html lang="en">
      <body className={nunito.className}>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <PageShell
          header={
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
                {session?.ok ? (
                  <form action={signOut}>
                    <button className="text-button" type="submit">
                      Sign out
                    </button>
                  </form>
                ) : null}
              </div>
            </header>
          }
        >
          {children}
        </PageShell>
      </body>
    </html>
  );
}
