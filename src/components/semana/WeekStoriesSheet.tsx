import { lazy, Suspense } from "react";
import { useApp } from "../../lib/context";
import type { WeekRecap } from "../../lib/week-recap";
import { STORIES_LOAD_ERROR, StoriesBoundary } from "./StoriesBoundary";

// Stories, partes e imagem carregam só ao abrir.
const WeekStories = lazy(() => import("./WeekStories").then((m) => ({ default: m.WeekStories })));

/** A semana em partes, aberta pelo ícone "Semana" do Hoje (às segundas) e da Evolução. */
export function WeekStoriesSheet({ recap, onClose }: { recap: WeekRecap; onClose: () => void }) {
  const { notify } = useApp();
  return (
    <StoriesBoundary
      onError={() => {
        onClose();
        notify(STORIES_LOAD_ERROR, "warning");
      }}
    >
      <Suspense fallback={null}>
        <WeekStories recap={recap} onClose={onClose} />
      </Suspense>
    </StoriesBoundary>
  );
}
