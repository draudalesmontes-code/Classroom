"use client";

import { usePathname } from "next/navigation";

export function PageShell({ header, children }: { header: React.ReactNode; children: React.ReactNode }) {
  // Root layouts persist across client navigation. Re-evaluate the chrome on each route.
  const path = usePathname();
  const fullWidth =
    path === "/" || path === "/demo/editor" || path === "/demo/mvp" || /^\/plans\/[^/]+\/days\/\d+$/.test(path);
  return (
    <>
      {!fullWidth && header}
      <div className={fullWidth ? "home-root" : "content"} id="main">
        {children}
      </div>
      {!fullWidth && <p className="foot">No third-party analytics.</p>}
    </>
  );
}
