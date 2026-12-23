import dynamic from "next/dynamic";
import { FC, useEffect, useState } from "react";
import { create } from "zustand";

type ToastType = {
  id: string;
  timestamp: number;
  message: string;
  onDismiss?: (e: MouseEvent) => void;
  error?: boolean;
};

type ToastStore = {
  toasts: ToastType[];
  addToast: (notification: ToastType) => void;
  removeToast: (id: ToastType["id"]) => void;
};

export const useToast = create<ToastStore>((set) => ({
  toasts: [],
  addToast: (toast) => {
    set((state) => ({
      toasts: [...state.toasts.filter(({ id }) => id !== toast.id).slice(0, 4), toast],
    }));

    setTimeout(
      () => {
        set((state) => {
          if (
            !state.toasts.some(
              ({ id, timestamp }) => id === toast.id && timestamp === toast.timestamp
            )
          ) {
            return state;
          }
          return {
            ...state,
            toasts: state.toasts.filter(
              ({ id, timestamp }) => id !== toast.id || timestamp !== toast.timestamp
            ),
          };
        });
      },
      2500
    );
  },
  removeToast: (id) => {
    set((state) => ({ toasts: state.toasts.filter((toast) => id !== toast.id) }));
  },
}));

/* Split out so the transition library only loads once there is a toast to show. */
const ToastList = dynamic(() => import("components/toast-list").then((mod) => mod.ToastList), {
  ssr: false,
});

export const Toast: FC = () => {
  const hasToasts = useToast(({ toasts }) => toasts.length > 0);
  // Stays mounted after the first toast, so the last one can animate out.
  const [isNeeded, setIsNeeded] = useState(false);

  useEffect(() => {
    if (hasToasts) setIsNeeded(true);
  }, [hasToasts]);

  return (
    <div
      aria-live="assertive"
      className="pointer-events-none fixed inset-0 z-20 flex items-end px-4 py-6 sm:p-6"
    >
      <div className="flex w-full flex-col items-center space-y-4">
        {isNeeded ? <ToastList /> : null}
      </div>
    </div>
  );
};

export default Toast;
