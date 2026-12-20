// app/layout.jsx
import "@foldspace_npm/agentic-ui/agentic-ui.css";

// Before the first paint: the user's saved mode ("light" or "dark"), else "auto" (the OS setting).
// Read it from wherever your app keeps the choice; "aui-mode" in localStorage is only an example.
const prePaint = `try{document.documentElement.setAttribute("data-aui-mode",localStorage.getItem("aui-mode")||"auto")}catch(e){}`;

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: prePaint }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
