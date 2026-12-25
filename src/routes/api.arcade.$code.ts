import { createFileRoute } from "@tanstack/react-router";

import { getRoom, postRoom } from "@/lib/arcade/server";

// Live AR Arcade table: GET a peek or my mailbox, POST join / rejoin / send / beat / claim / leave.

export const Route = createFileRoute("/api/arcade/$code")({
  server: {
    handlers: {
      GET: ({ request, params }) => getRoom(request, params.code),
      POST: ({ request, params }) => postRoom(request, params.code),
    },
  },
});
