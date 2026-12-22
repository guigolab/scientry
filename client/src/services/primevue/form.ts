import { ref } from 'vue'

type FormInstance = {
  validate?: () => boolean | Promise<boolean> | { valid: boolean }
  reset?: () => void
}

export function useForm<T extends FormInstance = FormInstance>() {
  const formRef = ref<T | HTMLFormElement | null>(null)

  const validate = async () => {
    const instance = formRef.value as FormInstance | HTMLFormElement | null

    if (!instance) {
      return true
    }

    if (typeof instance.validate === 'function') {
      const result = instance.validate()
      if (typeof result === 'boolean') {
        return result
      }
      if (result && typeof (result as any).valid === 'boolean') {
        return (result as any).valid
      }
      if (result instanceof Promise) {
        const resolved = await result
        if (typeof resolved === 'boolean') {
          return resolved
        }
        if (resolved && typeof (resolved as any).valid === 'boolean') {
          return (resolved as any).valid
        }
      }
    }

    if (instance instanceof HTMLFormElement) {
      return instance.checkValidity()
    }

    return true
  }

  const reset = () => {
    const instance = formRef.value as FormInstance | HTMLFormElement | null
    instance?.reset?.()
  }

  return { formRef, validate, reset }
}

export default useForm

