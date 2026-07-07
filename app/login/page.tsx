"use client";

import { useState } from "react";

export default function Login() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState(false);

  async function attempt() {
    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (res.ok) {
      window.location.href = "/";
    } else {
      setError(true);
      setPassword("");
    }
  }

  return (
    <div className="flex min-h-screen flex-1 items-center justify-center bg-stone-50 dark:bg-stone-950">
      <div className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-8 shadow-sm dark:border-stone-800 dark:bg-stone-900">
        <h1 className="text-xl font-bold text-stone-900 dark:text-stone-50">Solidify</h1>
        <p className="mb-6 mt-1 text-sm text-stone-500 dark:text-stone-400">Enter the password to continue</p>
        <input
          type="password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && attempt()}
          placeholder="Password"
          className="mb-3 w-full rounded-lg border border-stone-200 bg-stone-50 px-4 py-3 text-sm outline-none focus:border-indigo-400 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
        />
        <button
          type="button"
          onClick={attempt}
          className="w-full rounded-lg bg-stone-900 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-stone-700 dark:bg-indigo-600 dark:hover:bg-indigo-500"
        >
          Unlock
        </button>
        {error && <p className="mt-3 text-center text-sm text-red-600 dark:text-red-400">Wrong password</p>}
      </div>
    </div>
  );
}
