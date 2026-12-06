import { toast } from '@heroui/react'

function extractMessage(error: unknown): string {
  if (!error) return 'unknown error'
  if (typeof error === 'string') return error
  if (error instanceof Error) return error.message
  const value = error as any
  return value.message || value.error || String(error)
}

export const notify = {
  success(message: string, description?: string) {
    return toast.success(message, { description })
  },
  info(message: string, description?: string) {
    return toast.info(message, { description })
  },
  warning(message: string, description?: string) {
    return toast.warning(message, { description })
  },
  error(message: string, error?: unknown) {
    const description = error === undefined ? undefined : typeof error === 'string' ? error : extractMessage(error)
    return toast.danger(message, { description })
  },
  promise<T>(promise: Promise<T>, messages: { loading: string; success: string; error: string }) {
    return toast.promise(promise, {
      loading: messages.loading,
      success: messages.success,
      error: (error: unknown) => `${messages.error}: ${extractMessage(error)}`,
    })
  },
}

export { extractMessage }
