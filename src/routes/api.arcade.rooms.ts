import { createFileRoute } from "@tanstack/react-router";

import { createRoom } from "@/lib/arcade/server";

// Live AR Arcade: start a table (code + the host's token). See src/lib/arcade/server.ts.

export const Route = createFileRoute("/api/arcade/rooms")({
  server: {
    handlers: {
      POST: ({ request }) => createRoom(request),
    },
  },
});
