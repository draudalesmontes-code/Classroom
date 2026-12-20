import type { Metadata } from "next";
import {
  Inter,
  Lato,
  Lora,
  Merriweather,
  Montserrat,
  Nunito,
  Playfair_Display,
  Poppins,
  Raleway,
  Roboto_Mono,
} from "next/font/google";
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
  variable: "--font-nunito",
  display: "swap",
});
const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-inter",
  display: "swap",
});
const lato = Lato({
  subsets: ["latin"],
  weight: ["400", "700", "900"],
  variable: "--font-lato",
  display: "swap",
});
const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-montserrat",
  display: "swap",
});
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-poppins",
  display: "swap",
});
const raleway = Raleway({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-raleway",
  display: "swap",
});
const merriweather = Merriweather({
  subsets: ["latin"],
  weight: ["400", "700", "900"],
  variable: "--font-merriweather",
  display: "swap",
});
const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-playfair",
  display: "swap",
});
const lora = Lora({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-lora",
  display: "swap",
});
const robotoMono = Roboto_Mono({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-roboto-mono",
  display: "swap",
});

const fontVariables = [
  nunito.variable,
  inter.variable,
  lato.variable,
  montserrat.variable,
  poppins.variable,
  raleway.variable,
  merriweather.variable,
  playfair.variable,
  lora.variable,
  robotoMono.variable,
].join(" ");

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
    <html lang="en" className={fontVariables}>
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
