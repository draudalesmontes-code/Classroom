export function Icon({
  name,
  size = 20,
  color = "currentColor",
}: {
  name: string;
  size?: number;
  color?: string;
}) {
  const props = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };
  switch (name) {
    case "undo":
      return <svg {...props}><path d="M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2" /></svg>;
    case "redo":
      return <svg {...props}><path d="m15 5 6 6-6 6m6-6H10a6 6 0 0 0-6 6v2" /></svg>;
    case "play":
      return <svg {...props}><path d="M6 4v16l14-8z" /></svg>;
    case "slides":
      return <svg {...props}><path d="M3 4h18v12H3zM12 16v4m-4 0h8M7 8h6M7 12h4" /></svg>;
    case "download":
      return <svg {...props}><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" /></svg>;
    case "image":
      return <svg {...props}><path d="M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M15 8h1v1h-1z" /></svg>;
    case "motion":
      return <svg {...props}><path d="M3 6h6M2 12h5m-4 6h6M12 5v14l10-7z" /></svg>;
    case "flag":
      return <svg {...props}><path d="M5 22V3q4-2 8 0t8 0v11q-4 2-8 0t-8 0" /></svg>;
    case "back":
      return <svg {...props}><path d="M20 12H4m7-7-7 7 7 7" /></svg>;
    case "list":
      return <svg {...props}><path d="M8 5h13M8 12h13M8 19h13M3 5h.2M3 12h.2M3 19h.2" /></svg>;
    case "lock":
      return <svg {...props}><path d="M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 15v2" /></svg>;
    case "unlock":
      return <svg {...props}><path d="M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0M12 15v2" /></svg>;
    case "stars":
      return <svg {...props}><path d="M10 4q0 9 8 9-8 0-8 9 0-9-8-9 8 0 8-9M19 2v6m-3-3h6" /></svg>;
    case "clip":
      return (
        <svg {...props}>
          <path d="M21 11.5 12.5 20a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L10.2 17.7a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" />
        </svg>
      );
    case "chevron":
      return (
        <svg {...props}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      );
    case "folder":
      return (
        <svg {...props}>
          <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        </svg>
      );
    case "plus":
      return (
        <svg {...props}>
          <path d="M12 5v14M5 12h14" />
        </svg>
      );
    case "check":
      return (
        <svg {...props}>
          <path d="m5 12 4 4 10-10" />
        </svg>
      );
    case "spark":
      return (
        <svg {...props}>
          <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />
        </svg>
      );
    case "arrow":
      return (
        <svg {...props}>
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      );
    case "pencil":
      return (
        <svg {...props}>
          <path d="M4 20h4L19 9l-4-4L4 16z" />
          <path d="m13.5 6.5 4 4" />
        </svg>
      );
    case "leaf":
      return (
        <svg {...props}>
          <path d="M5 19c0-8 5-14 14-14 0 9-5 14-14 14z" />
          <path d="M5 19c3-4 6-7 10-9" />
        </svg>
      );
    case "book":
      return (
        <svg {...props}>
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
          <path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20" />
        </svg>
      );
    case "home":
      return (
        <svg {...props}>
          <path d="M4 11 12 4l8 7" />
          <path d="M6 9.5V20h12V9.5" />
        </svg>
      );
    case "help":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7" />
          <path d="M12 17h.01" />
        </svg>
      );
    case "wave":
      return (
        <svg {...props}>
          <path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V11" />
          <path d="M11 10.5V5a1.5 1.5 0 0 1 3 0v5.5" />
          <path d="M14 10.5V6.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-.5a6 6 0 0 1-5.2-3l-1.6-2.8a1.5 1.5 0 0 1 2.5-1.6L8 14" />
        </svg>
      );
    case "chat":
      return (
        <svg {...props}>
          <path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-5 4z" />
          <path d="M8 9h8M8 12h5" />
        </svg>
      );
    case "upload":
      return (
        <svg {...props}>
          <path d="M12 15V4m-4 4 4-4 4 4M4 16v4h16v-4" />
        </svg>
      );
    case "document":
      return (
        <svg {...props}>
          <path d="M6 3h8l4 4v14H6z" />
          <path d="M14 3v4h4M9 12h6M9 16h4" />
        </svg>
      );
    case "refresh":
      return (
        <svg {...props}>
          <path d="M20 11a8 8 0 0 0-14.6-4.5M4 4v4h4" />
          <path d="M4 13a8 8 0 0 0 14.6 4.5M20 20v-4h-4" />
        </svg>
      );
    case "link":
      return (
        <svg {...props}>
          <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
          <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
        </svg>
      );
    case "search":
      return (
        <svg {...props}>
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4 4" />
        </svg>
      );
    case "trash":
      return (
        <svg {...props}>
          <path d="M4 7h16" />
          <path d="M9 7V4h6v3" />
          <path d="M6 7l1 13h10l1-13" />
          <path d="M10 11v6M14 11v6" />
        </svg>
      );
    case "printer":
      return (
        <svg {...props}>
          <path d="M7 9V4h10v5" />
          <rect x="4" y="9" width="16" height="8" rx="2" />
          <path d="M7 14h10v6H7z" />
        </svg>
      );
    case "x":
      return (
        <svg {...props}>
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      );
    default:
      return null;
  }
}
