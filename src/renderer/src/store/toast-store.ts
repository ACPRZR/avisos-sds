import { create } from 'zustand'

/** Avisos breves en pantalla ("Aviso registrado"). Se van solos a los 4 s. */

export type ToastTone = 'neutral' | 'calm'
export type ToastItem = { id: number; message: string; tone: ToastTone }

type ToastStore = {
  toasts: ToastItem[]
  push: (message: string, tone?: ToastTone) => void
  dismiss: (id: number) => void
}

let nextId = 1

export const useToasts = create<ToastStore>()((set, get) => ({
  toasts: [],
  push: (message, tone = 'neutral') => {
    const id = nextId++
    set({ toasts: [...get().toasts, { id, message, tone }] })
    setTimeout(() => get().dismiss(id), 4000)
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) })
}))

export function toast(message: string, tone?: ToastTone): void {
  useToasts.getState().push(message, tone)
}
