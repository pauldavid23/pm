"use client";

import { useEffect, useState } from "react";
import { CHAT_READ_KEY } from "@/components/ChatWidget";
import { KanbanBoard } from "@/components/KanbanBoard";
import { LoginForm } from "@/components/LoginForm";
import { getMe, logout } from "@/lib/api";

export default function Home() {
  // undefined while checking the session
  const [user, setUser] = useState<string | null>();

  useEffect(() => {
    getMe().then(setUser);
  }, []);

  if (user === undefined) {
    return null;
  }

  const handleLogin = (username: string) => {
    localStorage.removeItem(CHAT_READ_KEY);
    setUser(username);
  };

  if (user === null) {
    return <LoginForm onLogin={handleLogin} />;
  }

  const handleLogout = async () => {
    await logout();
    setUser(null);
  };

  return <KanbanBoard onLogout={handleLogout} />;
}
