import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "INRPP Preliminary Conceptual Model | Computer Networks Project" },
      {
        name: "description",
        content:
          "Preliminary web demonstration comparing traditional congestion control with an INRPP-inspired in-network resource pooling approach.",
      },
      { property: "og:title", content: "INRPP Preliminary Conceptual Model" },
      {
        property: "og:description",
        content:
          "Interactive conceptual model of store & detour and backpressure versus traditional end-to-end congestion control.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  useEffect(() => {
    window.location.replace("/inrpp/index.html");
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <a href="/inrpp/index.html" className="text-sm underline">
        Open the INRPP demonstration
      </a>
    </div>
  );
}
