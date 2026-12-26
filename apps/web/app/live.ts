"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { io } from "socket.io-client";
export function useLive(orgId?: string) {
  const cache = useQueryClient();
  const [connected, set] = useState(false);
  useEffect(() => {
    if (!orgId) return;
    const socket = io(
      location.port === "3300"
        ? "http://127.0.0.1:4300"
        : "http://127.0.0.1:4000",
      {
        auth: { orgId },
        transports: ["websocket"],
        reconnectionDelayMax: 8000,
      },
    );
    const refresh = () => void cache.invalidateQueries();
    socket.on("connect", () => {
      set(true);
      refresh();
    });
    socket.on("workspace.changed", refresh);
    socket.on("disconnect", (reason) => {
      set(false);
      if (reason === "io server disconnect") refresh();
    });
    socket.on("connect_error", () => set(false));
    // Reconnect after cookie rotation. Network failures use Socket.IO's own backoff.
    const timer = setInterval(() => {
      if (!socket.active) socket.connect();
    }, 15000);
    return () => {
      clearInterval(timer);
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [orgId, cache]);
  return connected;
}
