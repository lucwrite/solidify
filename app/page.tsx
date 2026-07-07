"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { Generation } from "@/lib/db/schema";
import { downloadAsStl } from "@/lib/exportStl";

const ModelViewer = dynamic(() => import("@/components/ModelViewer"), { ssr: false });

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [current, setCurrent] = useState<Generation | null>(null);
  const [history, setHistory] = useState<Generation[]>([]);
  const [stats, setStats] = useState<{
    totalCost: number;
    totalCount: number;
    usedToday: number;
    dailyLimit: number;
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function loadData() {
    fetch("/api/generate")
      .then((r) => r.json())
      .then((data) => {
        setHistory(data.generations);
        setStats({
          totalCost: data.totalCost,
          totalCount: data.totalCount,
          usedToday: data.usedToday,
          dailyLimit: data.dailyLimit,
        });
      })
      .catch(() => {});
  }

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setPreviewUrl(URL.createObjectURL(f));
    setCurrent(null);
    setError(null);
  }

  function pollGeneration(id: number) {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      const res = await fetch(`/api/generate/${id}`);
      const data: Generation = await res.json();
      setCurrent(data);
      if (data.status !== "processing") {
        clearInterval(pollRef.current!);
        setHistory((h) => [data, ...h.filter((g) => g.id !== data.id)]);
      }
    }, 4000);
  }

  async function handleGenerate() {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("image", file);
      const res = await fetch("/api/generate", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to start generation");
      setCurrent(data);
      pollGeneration(data.id);
      loadData(); // a new generation was just charged — refresh cost/quota
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start generation");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-6 py-16 sm:px-8">
      <h1 className="text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-50">Solidify</h1>
      <p className="mt-2 text-stone-500 dark:text-stone-400">
        Turn a 2D image into a full 3D model — preview it, then download for printing.
      </p>

      {stats && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
          <span>
            Total spent: ${stats.totalCost.toFixed(2)} ({stats.totalCount} generation
            {stats.totalCount === 1 ? "" : "s"})
          </span>
          <span>
            Today: {stats.usedToday}/{stats.dailyLimit} used
          </span>
        </div>
      )}

      <div className="mt-8 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm dark:border-stone-800 dark:bg-stone-900">
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-stone-300 py-10 text-center dark:border-stone-700">
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFileChange} className="hidden" />
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt="Selected" className="max-h-48 rounded-lg object-contain" />
          ) : (
            <span className="text-sm text-stone-500 dark:text-stone-400">
              Click to choose an image — simple background, single object, centered works best
            </span>
          )}
        </label>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={
            !file ||
            uploading ||
            current?.status === "processing" ||
            (stats ? stats.usedToday >= stats.dailyLimit : false)
          }
          className="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
        >
          {uploading
            ? "Starting…"
            : current?.status === "processing"
              ? "Generating — this takes 2–3 minutes…"
              : stats && stats.usedToday >= stats.dailyLimit
                ? "Daily limit reached"
                : "Generate 3D model"}
        </button>
        {error && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
      </div>

      {current?.status === "succeeded" && current.glbUrl && (
        <div className="mt-8">
          <ModelViewer url={current.glbUrl} />
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => downloadAsStl(current.glbUrl!, `solidify-${current.id}.stl`)}
              className="rounded-lg bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-stone-700 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              Download STL (for printing)
            </button>
            <a
              href={current.glbUrl}
              download={`solidify-${current.id}.glb`}
              className="rounded-lg border border-stone-200 px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
            >
              Download GLB (with color)
            </a>
          </div>
          <p className="mt-2 text-xs text-stone-400 dark:text-stone-500">
            STL is geometry-only (no color) — the standard format for slicers. GLB keeps the
            texture, for viewing or color-capable printers.
          </p>
        </div>
      )}

      {current?.status === "failed" && (
        <p className="mt-6 text-sm text-red-600 dark:text-red-400">
          Generation failed: {current.errorMessage}
        </p>
      )}

      {history.length > 0 && (
        <div className="mt-12">
          <h2 className="mb-3 text-sm font-semibold text-stone-500 dark:text-stone-400">Past generations</h2>
          <div className="flex flex-wrap gap-3">
            {history.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setCurrent(g)}
                className="flex flex-col items-center gap-1 rounded-lg border border-stone-200 p-2 text-xs hover:border-indigo-300 dark:border-stone-800 dark:hover:border-indigo-700"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={g.inputImageUrl} alt="" className="h-16 w-16 rounded object-cover" />
                <span className="text-stone-500 dark:text-stone-400">{g.status}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
